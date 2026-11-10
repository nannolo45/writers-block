//! Sync commands for the screen (PLAN, section 8): settings, a check of the repository, taking over Simple GitHub
//! Sync's settings and records from Obsidian, and running a pass on its own thread with progress as events.
//!
//! What this device knows about the last sync (and the token) lives in the app's own config folder, one file per
//! vault, never in the vault: two devices never write it, and the token never reaches GitHub.

use serde::{Deserialize, Serialize};
use std::collections::BTreeSet;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri_specta::Event;
use wb_sync::engine::{Approved, Mode, Progress, RunOpts, Stats};
use wb_sync::github::{GitHub, RepoInfo};
use wb_sync::{Settings, State, VaultLocal};
use wb_vault::{Keeper, Vault};

/// Everything kept for one vault on this device.
#[derive(Debug, Clone, Default, Serialize, Deserialize, specta::Type)]
pub struct SyncFile {
    #[serde(default)]
    pub settings: Settings,
    #[serde(default)]
    pub token: String,
    #[serde(default)]
    pub state: State,
    #[serde(default)]
    pub last: Option<LastRun>,
}

#[derive(Debug, Clone, Serialize, Deserialize, specta::Type)]
pub struct LastRun {
    pub at: i64,
    pub ok: bool,
    pub text: String,
}

pub struct SyncBox {
    pub file: PathBuf,
    pub data: SyncFile,
    pub running: bool,
    /// Renames made while a sync was running: added to the records when it ends.
    pub pending_renames: Vec<(String, String)>,
}

pub type Shared = Arc<Mutex<Option<SyncBox>>>;

pub(crate) fn hash(s: &str) -> String {
    // FNV-1a, enough to give each vault its own file.
    let mut h: u64 = 0xcbf29ce484222325;
    for b in s.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x100000001b3);
    }
    format!("{h:016x}")
}

pub fn file_for(config: &Path, vault: &Path) -> PathBuf {
    config
        .join("sync")
        .join(format!("{}.json", hash(&vault.to_string_lossy())))
}

pub fn load(file: &Path) -> SyncFile {
    std::fs::read_to_string(file)
        .ok()
        .and_then(|t| serde_json::from_str(&t).ok())
        .unwrap_or_default()
}

pub fn store(file: &Path, data: &SyncFile) -> Result<(), String> {
    if let Some(d) = file.parent() {
        std::fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    let tmp = file.with_extension("json.tmp");
    let text = serde_json::to_string(data).map_err(|e| e.to_string())?;
    std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
    std::fs::rename(&tmp, file).map_err(|e| e.to_string())
}

/// What the screen shows about sync. The token itself never goes back to the screen.
#[derive(Serialize, specta::Type)]
pub struct SyncInfo {
    pub settings: Settings,
    pub has_token: bool,
    pub configured: bool,
    pub running: bool,
    pub last: Option<LastRun>,
    /// Simple GitHub Sync's settings are in this vault (Obsidian), ready to take over.
    pub obsidian: bool,
    /// Files known from the last sync (0: never synced on this device).
    pub known: usize,
}

const OBSIDIAN: &str = ".obsidian/plugins/simple-github-sync/data.json";

pub fn info(b: &SyncBox, vault: &Vault) -> SyncInfo {
    SyncInfo {
        settings: b.data.settings.clone(),
        has_token: !b.data.token.is_empty(),
        configured: b.data.settings.configured() && !b.data.token.is_empty(),
        running: b.running,
        last: b.data.last.clone(),
        obsidian: vault.root().join(OBSIDIAN).is_file(),
        known: b.data.state.files.len(),
    }
}

/// Takes over the plugin's settings, token and records, so the first sync here goes on from where Obsidian was.
pub fn take_from_obsidian(b: &mut SyncBox, vault: &Vault) -> Result<(), String> {
    let text = std::fs::read_to_string(vault.root().join(OBSIDIAN))
        .map_err(|_| "Simple GitHub Sync's settings were not found in this vault.".to_string())?;
    let f = wb_sync::state::from_obsidian(&text)
        .ok_or("Simple GitHub Sync's settings could not be read.")?;
    let device = if b.data.settings.device.trim().is_empty() {
        f.settings.device.clone()
    } else {
        b.data.settings.device.clone()
    };
    b.data.settings = Settings {
        device,
        paused: b.data.settings.paused,
        ..f.settings
    };
    if !f.token.is_empty() {
        b.data.token = f.token;
    }
    // The records only describe this device if they are for the same repository and branch.
    if f.state.key == b.data.settings.key() {
        b.data.state = f.state;
    }
    store(&b.file, &b.data)
}

#[derive(Debug, Clone, Default, Deserialize, specta::Type)]
pub struct RunIn {
    #[serde(default)]
    pub mode: Mode,
    #[serde(default)]
    pub recheck: bool,
    #[serde(default)]
    pub repair: bool,
    #[serde(default)]
    pub preview: bool,
    #[serde(default)]
    pub scope: Option<String>,
    #[serde(default)]
    pub approved: Option<Approved>,
    /// Minutes east of UTC (the screen knows the device's time zone).
    #[serde(default)]
    pub offset_min: i32,
    /// File Organizer's tags each file counts as having (its own and its folders'), for the ask rules on tags.
    /// Only sent when a rule needs them.
    #[serde(default)]
    pub tags: Option<std::collections::HashMap<String, Vec<String>>>,
}

fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// Runs one sync. Called on a blocking thread; the screen gets "sync-progress" events.
pub fn run(
    shared: &Shared,
    vault: Arc<Vault>,
    keeper: Arc<dyn Keeper>,
    app: tauri::AppHandle,
    input: RunIn,
) -> Result<Stats, String> {
    let (settings, token, mut state, file) = {
        let mut g = shared.lock().unwrap();
        let b = g.as_mut().ok_or("No vault is open.")?;
        if b.running {
            return Err("A sync is already running.".into());
        }
        if !b.data.settings.configured() || b.data.token.is_empty() {
            return Err(
                "Sync is not set up yet: add the repository and the token in Settings › Sync."
                    .into(),
            );
        }
        b.running = true;
        (
            b.data.settings.clone(),
            b.data.token.clone(),
            b.data.state.clone(),
            b.file.clone(),
        )
    };
    let gh = GitHub::new(&token, &settings.repo, &settings.branch);
    let local = VaultLocal {
        vault: &vault,
        keeper: Some(keeper),
    };
    let opts = RunOpts {
        mode: input.mode,
        scope: input.scope,
        repair: input.repair,
        recheck: input.recheck,
        approved: input.approved,
        preview: input.preview,
    };
    let emit = |p: &Progress| {
        let _ = SyncProgress(p.clone()).emit(&app);
    };
    let save_shared = shared.clone();
    let save_file = file.clone();
    let save = move |s: &State| {
        let g = save_shared.lock().unwrap();
        if let Some(b) = g.as_ref() {
            let mut d = b.data.clone();
            d.state = s.clone();
            for (from, to) in &b.pending_renames {
                d.state.note_rename(from, to);
            }
            let _ = store(&save_file, &d);
        }
    };
    let env = wb_sync::Env {
        now: &now_ms,
        offset_min: input.offset_min,
        tags_of: &|p: &str| -> BTreeSet<String> {
            input
                .tags
                .as_ref()
                .and_then(|t| t.get(p))
                .map(|v| v.iter().cloned().collect())
                .unwrap_or_default()
        },
        progress: &emit,
        save: &save,
        sleep_ms: &|ms| std::thread::sleep(std::time::Duration::from_millis(ms)),
    };
    let result = wb_sync::run(&local, &gh, &settings, &mut state, &opts, &env);
    let mut g = shared.lock().unwrap();
    let Some(b) = g.as_mut() else {
        return result.map_err(|e| e.to_string());
    };
    b.running = false;
    // The records from this run, plus renames made meanwhile.
    for (from, to) in std::mem::take(&mut b.pending_renames) {
        state.note_rename(&from, &to);
    }
    b.data.state = state;
    if !input.preview {
        b.data.last = Some(LastRun {
            at: now_ms(),
            ok: result.is_ok(),
            text: match &result {
                Ok(s) => summary(s),
                Err(e) => e.to_string(),
            },
        });
    }
    let _ = store(&b.file, &b.data);
    result.map_err(|e| e.to_string())
}

/// "3 received, 1 sent, 1 merged" for the panel and the log.
pub fn summary(s: &Stats) -> String {
    let mut parts = Vec::new();
    if s.pulled > 0 {
        parts.push(format!("{} received", s.pulled));
    }
    if s.pushed > 0 {
        parts.push(format!("{} sent", s.pushed));
    }
    if s.deleted > 0 {
        parts.push(format!("{} deleted", s.deleted));
    }
    if !s.merged.is_empty() {
        parts.push(format!("{} merged", s.merged.len()));
    }
    if parts.is_empty() {
        "Up to date".into()
    } else {
        parts.join(", ")
    }
}

pub fn check(settings: &Settings, token: &str) -> Result<RepoInfo, String> {
    if !settings.configured() {
        return Err("Write the repository as owner/name, for example tom/notes.".into());
    }
    if token.trim().is_empty() {
        return Err("Add a GitHub token first.".into());
    }
    GitHub::new(token, &settings.repo, &settings.branch)
        .repo_info()
        .map_err(|e| e.to_string())
}

// ── backup and restore (crates/sync/src/backup.rs) ───────────────────────────────────────────────────────────

/// The settings and token, or why a backup cannot run now.
fn ready(shared: &Shared) -> Result<(Settings, String), String> {
    let g = shared.lock().unwrap();
    let b = g.as_ref().ok_or("No vault is open.")?;
    if b.running {
        return Err("A sync is running. Try again in a moment.".into());
    }
    if !b.data.settings.configured() || b.data.token.is_empty() {
        return Err(
            "Sync is not set up yet: add the repository and the token in Settings › Sync.".into(),
        );
    }
    Ok((b.data.settings.clone(), b.data.token.clone()))
}

pub fn backup_info(shared: &Shared) -> Result<Option<wb_sync::backup::BackupInfo>, String> {
    let (settings, token) = ready(shared)?;
    wb_sync::backup::info(&GitHub::new(&token, &settings.repo, &settings.branch))
}

pub fn backup_now(
    shared: &Shared,
    vault: &Vault,
    offset_min: i32,
) -> Result<wb_sync::backup::BackupDone, String> {
    let (settings, token) = ready(shared)?;
    let local = VaultLocal {
        vault,
        keeper: None,
    };
    wb_sync::backup::backup_now(
        &local,
        &GitHub::new(&token, &settings.repo, &settings.branch),
        &settings,
        now_ms(),
        offset_min,
        true,
    )
}

pub fn restore_plan(
    shared: &Shared,
    vault: &Vault,
) -> Result<Vec<wb_sync::backup::RestoreItem>, String> {
    let (settings, token) = ready(shared)?;
    let local = VaultLocal {
        vault,
        keeper: None,
    };
    wb_sync::backup::restore_plan(
        &local,
        &GitHub::new(&token, &settings.repo, &settings.branch),
        &settings,
    )
}

/// How far a sync has got: the event `sync-progress`.
#[derive(Serialize, Clone, specta::Type, tauri_specta::Event)]
#[tauri_specta(event_name = "sync-progress")]
pub struct SyncProgress(pub Progress);

#[derive(Serialize, specta::Type)]
pub struct Restored {
    pub restored: usize,
    pub failed: Vec<(String, String)>,
}

pub fn restore(
    shared: &Shared,
    vault: &Vault,
    keeper: Arc<dyn Keeper>,
    paths: Vec<String>,
) -> Result<Restored, String> {
    let (settings, token) = ready(shared)?;
    let local = VaultLocal {
        vault,
        keeper: Some(keeper),
    };
    let (restored, failed) = wb_sync::backup::restore(
        &local,
        &GitHub::new(&token, &settings.repo, &settings.branch),
        &settings,
        &paths,
    )?;
    Ok(Restored { restored, failed })
}
