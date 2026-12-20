//! The Tauri app: thin glue between the screen and the Rust crates (PLAN, section 4).
//!
//! The screen talks to the device only through these commands (its `TauriPlatform` in `ui/src/host.ts`):
//! the vault (`wb-vault`: every write is atomic and keeps the old text first), the local history and the recovery
//! journal (`wb-history`), the saved file list, the folder chooser and the device's own settings. Changes made
//! outside the app come back as `vault-change` events.

mod index;
mod sync;
mod update;

use serde::Serialize;
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use tauri::Manager;
use tauri_specta::Event;
use wb_history::{now_ms, History, Recovery};
use wb_vault::watch::{Change, Watcher};
use wb_vault::{Entry, Kind, Vault};

struct Open {
    vault: Arc<Vault>,
    _watcher: Option<Watcher>,
}

struct AppState {
    history: Arc<History>,
    open: Mutex<Option<Open>>,
    config_dir: PathBuf,
    closing: Mutex<bool>,
    sync: sync::Shared,
    spell: Arc<wb_spell::Speller>,
    index: index::Shared,
    data_dir: PathBuf,
    /// Where Android's share sheet and the "New note" shortcut leave what they bring (MainActivity writes it; see
    /// `scripts/android-activity.mjs`), until the screen takes it into the vault's Inbox.
    inbox_dir: PathBuf,
    /// Publish's preview: the book last laid out, whose pages are drawn one at a time.
    book: Arc<Mutex<Option<wb_typeset::Book>>>,
}

impl AppState {
    fn vault(&self) -> Result<Arc<Vault>, String> {
        self.open
            .lock()
            .unwrap()
            .as_ref()
            .map(|o| o.vault.clone())
            .ok_or_else(|| "No vault is open.".to_string())
    }
}

type St<'a> = tauri::State<'a, AppState>;

/// Runs blocking file work off the screen's thread.
async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> Result<T, String> + Send + 'static,
) -> Result<T, String> {
    tauri::async_runtime::spawn_blocking(f)
        .await
        .map_err(|e| e.to_string())?
}

// ── what crosses to the screen (ui/src/host.ts has the same shapes) ─────────────────────────────────────────

#[derive(Serialize, Clone, specta::Type)]
struct EntryOut {
    path: String,
    kind: EntryKind,
    size: u64,
    mtime: i64,
    ctime: i64,
}

#[derive(Serialize, Clone, Copy, specta::Type)]
#[serde(rename_all = "lowercase")]
enum EntryKind {
    File,
    Folder,
}

#[derive(Serialize, Clone, Copy, specta::Type)]
#[serde(rename_all = "lowercase")]
enum ChangeKind {
    Created,
    Modified,
    Deleted,
    Renamed,
}

fn out(e: Entry) -> EntryOut {
    EntryOut {
        path: e.path,
        kind: if e.kind == Kind::Folder {
            EntryKind::Folder
        } else {
            EntryKind::File
        },
        size: e.size,
        mtime: e.mtime,
        ctime: e.ctime,
    }
}

/// A file changed outside the app (or was written by it): the event `vault-change`.
#[derive(Serialize, Clone, specta::Type, tauri_specta::Event)]
#[tauri_specta(event_name = "vault-change")]
struct ChangeOut {
    #[serde(rename = "type")]
    kind: ChangeKind,
    path: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    from: Option<String>,
}

fn change_out(c: Change) -> ChangeOut {
    match c {
        Change::Created(p) => ChangeOut {
            kind: ChangeKind::Created,
            path: p,
            from: None,
        },
        Change::Modified(p) => ChangeOut {
            kind: ChangeKind::Modified,
            path: p,
            from: None,
        },
        Change::Deleted(p) => ChangeOut {
            kind: ChangeKind::Deleted,
            path: p,
            from: None,
        },
        Change::Renamed { from, to } => ChangeOut {
            kind: ChangeKind::Renamed,
            path: to,
            from: Some(from),
        },
    }
}

#[derive(Serialize, specta::Type)]
struct RecoveredOut {
    path: String,
    how: RecoveryHow,
}

/// "restored": put back into the note; "kept": the note had changed, the text is in its history.
#[derive(Serialize, specta::Type)]
#[serde(rename_all = "lowercase")]
enum RecoveryHow {
    Restored,
    Kept,
}

#[derive(Serialize, specta::Type)]
struct Opened {
    root: String,
    name: String,
    /// The file list as last seen on this device (empty the first time): shown at once, checked in the background.
    entries: Vec<EntryOut>,
    recovered: Vec<RecoveredOut>,
}

#[derive(Serialize, specta::Type)]
struct KeptOut {
    id: i64,
    at: i64,
    reason: String,
    size: i64,
}

#[derive(Serialize, specta::Type)]
struct AppInfo {
    version: &'static str,
    os: &'static str,
    arch: &'static str,
}

#[derive(Serialize, specta::Type)]
struct FolderItem {
    name: String,
    path: String,
    is_vault: bool,
}

#[derive(Serialize, specta::Type)]
struct FolderListing {
    path: String,
    parent: Option<String>,
    folders: Vec<FolderItem>,
    notes: u64,
    is_vault: bool,
}

fn item(f: wb_vault::folders::Folder) -> FolderItem {
    FolderItem {
        name: f.name,
        path: f.path,
        is_vault: f.is_vault,
    }
}

// ── app and folder chooser ───────────────────────────────────────────────────────────────────────────────────

#[tauri::command]
#[specta::specta]
fn app_info() -> AppInfo {
    AppInfo {
        version: env!("CARGO_PKG_VERSION"),
        os: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

/// Where the vault is expected by default: Documents/Vault (open question 2: a normal folder on the phone).
#[tauri::command]
#[specta::specta]
fn default_vault() -> String {
    let base: PathBuf = if cfg!(target_os = "android") {
        PathBuf::from("/storage/emulated/0/Documents")
    } else {
        std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" })
            .map(|h| PathBuf::from(h).join("Documents"))
            .unwrap_or_else(|| PathBuf::from("."))
    };
    base.join("Vault").to_string_lossy().into_owned()
}

/// The places the folder chooser starts from: the phone's storage and SD cards, or home, Documents and drives.
#[tauri::command]
#[specta::specta]
fn folder_roots() -> Vec<FolderItem> {
    wb_vault::folders::roots().into_iter().map(item).collect()
}

/// The folders inside one folder, for the folder chooser. Errors are sentences to show as they are.
#[tauri::command]
#[specta::specta]
async fn list_folders(path: String) -> Result<FolderListing, String> {
    let l = blocking(move || wb_vault::folders::list(std::path::Path::new(&path))).await?;
    Ok(FolderListing {
        path: l.path,
        parent: l.parent,
        folders: l.folders.into_iter().map(item).collect(),
        notes: l.notes,
        is_vault: l.is_vault,
    })
}

/// First setup: makes a new, empty folder for the vault (and the folders above it). Errors are sentences to show.
#[tauri::command]
#[specta::specta]
async fn make_folder(path: String) -> Result<String, String> {
    blocking(move || {
        let p = std::path::PathBuf::from(&path);
        std::fs::create_dir_all(&p).map_err(|e| format!("Could not make {}: {e}", p.display()))?;
        Ok(p.to_string_lossy().into_owned())
    })
    .await
}

// ── the vault ────────────────────────────────────────────────────────────────────────────────────────────────

/// Opens a vault: puts back text typed but not saved last time, starts watching, returns the saved file list.
#[tauri::command]
#[specta::specta]
async fn vault_open(app: tauri::AppHandle, st: St<'_>, root: String) -> Result<Opened, String> {
    let history = st.history.clone();
    let (vault, recovered, entries) = blocking(move || {
        let vault = Arc::new(
            Vault::open(&root)
                .map_err(|e| e.0)?
                .with_keeper(history.clone()),
        );
        let recovered = history.recover(&vault, now_ms());
        history.prune(now_ms());
        let entries = history.load_listing(vault.root());
        Ok((vault, recovered, entries))
    })
    .await?;
    let emitter = app.clone();
    *st.index.lock().unwrap() = None;
    let idx = index::start(
        app.clone(),
        index::file_for(&st.data_dir, vault.root()),
        vault.clone(),
    );
    *st.index.lock().unwrap() = idx.clone();
    let watched = vault.clone();
    // On Android shared storage the watcher may be refused or miss changes; the screen also checks again when the
    // app comes back to the front, so a failure here is not fatal.
    let watcher = wb_vault::watch::watch(vault.root(), move |c| {
        if let Some(i) = &idx {
            index::on_change(i, &watched, &c);
        }
        let _ = change_out(c).emit(&emitter);
    })
    .ok();
    let sync_file = sync::file_for(&st.config_dir, vault.root());
    let data = blocking({
        let f = sync_file.clone();
        move || Ok(sync::load(&f))
    })
    .await?;
    *st.sync.lock().unwrap() = Some(sync::SyncBox {
        file: sync_file,
        data,
        running: false,
        pending_renames: vec![],
    });
    let root = vault.root().to_string_lossy().into_owned();
    let name = vault
        .root()
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| root.clone());
    *st.open.lock().unwrap() = Some(Open {
        vault,
        _watcher: watcher,
    });
    Ok(Opened {
        root,
        name,
        entries: entries.into_iter().map(out).collect(),
        recovered: recovered
            .into_iter()
            .map(|r| RecoveredOut {
                path: r.path,
                how: match r.how {
                    Recovery::Restored => RecoveryHow::Restored,
                    Recovery::KeptInHistory => RecoveryHow::Kept,
                },
            })
            .collect(),
    })
}

/// Lists the vault (or one folder). A full list is also saved, so the next start shows it at once.
#[tauri::command]
#[specta::specta]
async fn vault_list(st: St<'_>, folder: String, deep: bool) -> Result<Vec<EntryOut>, String> {
    let v = st.vault()?;
    let h = st.history.clone();
    blocking(move || {
        let list = v.list(&folder, deep).map_err(|e| e.0)?;
        if folder.is_empty() && deep {
            h.save_listing(v.root(), &list);
        }
        Ok(list.into_iter().map(out).collect())
    })
    .await
}

#[tauri::command]
#[specta::specta]
async fn vault_read(st: St<'_>, path: String) -> Result<Option<String>, String> {
    let v = st.vault()?;
    blocking(move || v.read_text(&path).map_err(|e| e.0)).await
}

/// Writes a whole note safely; its old text goes to the local history first ("before saving", or `reason`).
#[tauri::command]
#[specta::specta]
async fn vault_write(
    st: St<'_>,
    path: String,
    text: String,
    reason: Option<String>,
) -> Result<(), String> {
    let v = st.vault()?;
    let p = path.clone();
    blocking(move || {
        v.write_because(
            &path,
            text.as_bytes(),
            reason.as_deref().unwrap_or("before saving"),
        )
        .map(|_| ())
        .map_err(|e| e.0)
    })
    .await?;
    index::after(&st, &[&p]);
    Ok(())
}

/// A file the PDF's markup refers to (a picture), as base64.
#[derive(serde::Deserialize, specta::Type)]
struct ExportFile {
    name: String,
    base64: String,
}

/// Export as… PDF (Phase 6): the Typst markup made from the note (`core/export/typst.ts`) and its pictures, typeset
/// with the fonts bundled in the app, written into the vault at `path` (safely, as every write).
#[tauri::command]
#[specta::specta]
async fn export_pdf(
    st: St<'_>,
    path: String,
    source: String,
    files: Vec<ExportFile>,
) -> Result<(), String> {
    use base64::Engine;
    let v = st.vault()?;
    let p = path.clone();
    blocking(move || {
        let mut map = std::collections::HashMap::new();
        for f in files {
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(f.base64.as_bytes())
                .map_err(|e| e.to_string())?;
            map.insert(f.name, bytes);
        }
        let pdf = wb_typeset::pdf_with(&source, map)?;
        v.write_because(&path, &pdf, "before exporting")
            .map(|_| ())
            .map_err(|e| e.0)
    })
    .await?;
    index::after(&st, &[&p]);
    Ok(())
}

/// A laid-out book, as Publish's preview needs it.
#[derive(serde::Serialize, specta::Type)]
struct BookLayout {
    pages: u32,
    /// The first page's size in points.
    width: f64,
    height: f64,
    /// Each marker's number (the heading it is before) and its page, from 0.
    marks: Vec<(i32, u32)>,
}

/// Publish (Phase 6): lays out the book's Typst markup (made by `core/export/compile.ts`) with its pictures and keeps
/// it, so `book_page` can draw its pages one at a time. Nothing is written.
#[tauri::command]
#[specta::specta]
async fn book_layout(
    st: St<'_>,
    source: String,
    files: Vec<ExportFile>,
) -> Result<BookLayout, String> {
    use base64::Engine;
    let keep = st.book.clone();
    blocking(move || {
        let mut map = std::collections::HashMap::new();
        for f in files {
            let bytes = base64::engine::general_purpose::STANDARD
                .decode(f.base64.as_bytes())
                .map_err(|e| e.to_string())?;
            map.insert(f.name, bytes);
        }
        let (book, info) = wb_typeset::Book::layout(&source, map)?;
        *keep.lock().map_err(|e| e.to_string())? = Some(book);
        Ok(BookLayout {
            pages: info.pages as u32,
            width: info.width,
            height: info.height,
            marks: info
                .marks
                .into_iter()
                .map(|(n, p)| (n as i32, p as u32))
                .collect(),
        })
    })
    .await
}

/// One page of the book last laid out, as SVG (from 0).
#[tauri::command]
#[specta::specta]
async fn book_page(st: St<'_>, page: u32) -> Result<String, String> {
    let keep = st.book.clone();
    blocking(move || {
        let g = keep.lock().map_err(|e| e.to_string())?;
        let book = g.as_ref().ok_or("No book has been laid out yet.")?;
        book.svg(page as usize)
            .ok_or_else(|| format!("The book has no page {}.", page + 1))
    })
    .await
}

/// Opens a file of the vault (an export) in the device's own app for it.
#[tauri::command]
#[specta::specta]
fn open_file(app: tauri::AppHandle, st: St<'_>, path: String) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;
    let abs = st.vault()?.abs(&path).map_err(|e| e.0)?;
    app.opener()
        .open_path(abs.to_string_lossy().to_string(), None::<&str>)
        .map_err(|e| e.to_string())
}

/// Reads a file's bytes (a picture, a PDF), as base64: JSON carries a string far faster than a list of numbers.
#[tauri::command]
#[specta::specta]
async fn vault_read_bytes(st: St<'_>, path: String) -> Result<Option<String>, String> {
    use base64::Engine;
    let v = st.vault()?;
    blocking(move || {
        Ok(v.read(&path)
            .map_err(|e| e.0)?
            .map(|b| base64::engine::general_purpose::STANDARD.encode(b)))
    })
    .await
}

/// Writes bytes (a pasted or dropped picture), sent as base64; safely, as every write.
#[tauri::command]
#[specta::specta]
async fn vault_write_bytes(st: St<'_>, path: String, base64: String) -> Result<(), String> {
    use base64::Engine;
    let v = st.vault()?;
    let p = path.clone();
    blocking(move || {
        let bytes = base64::engine::general_purpose::STANDARD
            .decode(base64.as_bytes())
            .map_err(|e| e.to_string())?;
        v.write_because(&path, &bytes, "before saving")
            .map(|_| ())
            .map_err(|e| e.0)
    })
    .await?;
    index::after(&st, &[&p]);
    Ok(())
}

#[tauri::command]
#[specta::specta]
async fn vault_create(st: St<'_>, path: String, text: String) -> Result<String, String> {
    let v = st.vault()?;
    let made = blocking(move || v.create(&path, text.as_bytes()).map_err(|e| e.0)).await?;
    index::after(&st, &[&made]);
    Ok(made)
}

#[tauri::command]
#[specta::specta]
async fn vault_mkdir(st: St<'_>, path: String) -> Result<String, String> {
    let v = st.vault()?;
    blocking(move || v.mkdir(&path).map_err(|e| e.0)).await
}

/// Renames or moves; never overwrites. The history of the note (or of every note in the folder) follows it.
#[tauri::command]
#[specta::specta]
async fn vault_rename(st: St<'_>, from: String, to: String) -> Result<String, String> {
    let v = st.vault()?;
    let h = st.history.clone();
    let shared = st.sync.clone();
    let old = from.clone();
    let to = blocking(move || {
        let to = v.rename(&from, &to).map_err(|e| e.0)?;
        h.renamed(v.root(), &from, &to);
        // The sync is told, so the old name goes away on GitHub quietly instead of into the trash.
        if let Some(b) = shared.lock().unwrap().as_mut() {
            if b.running {
                b.pending_renames.push((from.clone(), to.clone()));
            } else {
                b.data.state.note_rename(&from, &to);
                b.data.device.renames.push((from.clone(), to.clone()));
                let _ = sync::store(&b.file, &b.data);
            }
        }
        Ok(to)
    })
    .await?;
    index::after(&st, &[&old, &to]);
    Ok(to)
}

#[tauri::command]
#[specta::specta]
async fn vault_trash(st: St<'_>, path: String) -> Result<String, String> {
    let v = st.vault()?;
    let p = path.clone();
    let to = blocking(move || v.trash(&path).map_err(|e| e.0)).await?;
    index::after(&st, &[&p, &to]);
    Ok(to)
}

/// Destroys something in the trash (Empty the trash); nothing outside the trash.
#[tauri::command]
#[specta::specta]
async fn vault_erase(st: St<'_>, path: String) -> Result<(), String> {
    let v = st.vault()?;
    blocking(move || v.erase(&path).map_err(|e| e.0)).await
}

#[tauri::command]
#[specta::specta]
async fn vault_stat(st: St<'_>, path: String) -> Result<Option<EntryOut>, String> {
    let v = st.vault()?;
    blocking(move || v.stat(&path).map(|e| e.map(out)).map_err(|e| e.0)).await
}

// ── the journal and the history ──────────────────────────────────────────────────────────────────────────────

/// The editor's unsaved text (or, with no text, "saved up to edit `seq`"). Never fails: it is a safety net.
#[tauri::command]
#[specta::specta]
async fn journal(st: St<'_>, path: String, text: Option<String>, seq: i64) -> Result<(), String> {
    let Ok(v) = st.vault() else { return Ok(()) };
    let h = st.history.clone();
    blocking(move || {
        match text {
            Some(t) => h.journal_put(&v, &path, &t, seq, now_ms()),
            None => h.journal_saved(&v, &path, seq),
        }
        Ok(())
    })
    .await
}

#[tauri::command]
#[specta::specta]
async fn history_list(st: St<'_>, path: String) -> Result<Vec<KeptOut>, String> {
    let v = st.vault()?;
    let h = st.history.clone();
    blocking(move || {
        Ok(h.list(v.root(), &path)
            .into_iter()
            .map(|k| KeptOut {
                id: k.id,
                at: k.at,
                reason: k.reason,
                size: k.size,
            })
            .collect())
    })
    .await
}

#[tauri::command]
#[specta::specta]
async fn history_read(st: St<'_>, id: i64) -> Result<String, String> {
    let h = st.history.clone();
    blocking(move || {
        h.get(id)
            .map(|b| String::from_utf8_lossy(&b).into_owned())
            .ok_or_else(|| "This text is no longer in the history.".to_string())
    })
    .await
}

#[tauri::command]
#[specta::specta]
fn history_keep_days(st: St<'_>, days: u32) {
    st.history.set_keep_days(days);
}

// ── spelling (wb-spell) and find in the vault ─────────────────────────────────────────────────────────────────

/// Reads the languages' dictionaries in the background, so the first check does not wait.
#[tauri::command]
#[specta::specta]
fn spell_warm(st: St<'_>, langs: Vec<String>) {
    let sp = st.spell.clone();
    std::thread::spawn(move || {
        for l in langs {
            sp.warm(&l);
        }
    });
}

#[tauri::command]
#[specta::specta]
async fn spell_check(
    st: St<'_>,
    words: Vec<String>,
    langs: Vec<String>,
) -> Result<Vec<bool>, String> {
    let sp = st.spell.clone();
    blocking(move || Ok(sp.check_all(&words, &langs))).await
}

#[tauri::command]
#[specta::specta]
async fn spell_suggest(
    st: St<'_>,
    word: String,
    langs: Vec<String>,
) -> Result<Vec<String>, String> {
    let sp = st.spell.clone();
    blocking(move || Ok(sp.suggest(&word, &langs, 7))).await
}

#[tauri::command]
#[specta::specta]
async fn vault_find(
    st: St<'_>,
    query: wb_vault::find::Query,
) -> Result<wb_vault::find::Found, String> {
    let v = st.vault()?;
    blocking(move || Ok(v.find(&query))).await
}

// ── sync with GitHub (PLAN, section 8) ────────────────────────────────────────────────────────────────────────

#[tauri::command]
#[specta::specta]
fn sync_get(st: St<'_>) -> Result<sync::SyncInfo, String> {
    let v = st.vault()?;
    let g = st.sync.lock().unwrap();
    let b = g.as_ref().ok_or("No vault is open.")?;
    Ok(sync::info(b, &v))
}

/// Saves the sync settings; `token` only when a new one was typed (it is never sent back to the screen).
#[tauri::command]
#[specta::specta]
async fn sync_set(
    st: St<'_>,
    settings: wb_sync::Settings,
    token: Option<String>,
) -> Result<sync::SyncInfo, String> {
    let v = st.vault()?;
    let shared = st.sync.clone();
    blocking(move || {
        let mut g = shared.lock().unwrap();
        let b = g.as_mut().ok_or("No vault is open.")?;
        b.data.settings = settings;
        if let Some(t) = token {
            b.data.token = t.trim().to_string();
        }
        sync::store(&b.file, &b.data)?;
        Ok(sync::info(b, &v))
    })
    .await
}

/// Saves the device-sync settings (the storage folder on his NAS); passwords only when new ones were typed.
#[tauri::command]
#[specta::specta]
async fn device_set(st: St<'_>, input: sync::DeviceIn) -> Result<sync::SyncInfo, String> {
    let v = st.vault()?;
    let shared = st.sync.clone();
    blocking(move || {
        let mut g = shared.lock().unwrap();
        let b = g.as_mut().ok_or("No vault is open.")?;
        sync::device_set(b, input)?;
        Ok(sync::info(b, &v))
    })
    .await
}

/// Reaches the storage folder, checks the login and the sync password, and sets the folder up when it is empty.
#[tauri::command]
#[specta::specta]
async fn device_check(st: St<'_>, input: sync::DeviceIn) -> Result<String, String> {
    let stored = st
        .sync
        .lock()
        .unwrap()
        .as_ref()
        .map(|b| b.data.device.clone())
        .unwrap_or_default();
    blocking(move || sync::device_check(&stored, &input)).await
}

/// Asks GitHub whether the repository is there and the token may write to it.
#[tauri::command]
#[specta::specta]
async fn sync_check(
    st: St<'_>,
    settings: wb_sync::Settings,
    token: Option<String>,
) -> Result<wb_sync::github::RepoInfo, String> {
    let stored = st
        .sync
        .lock()
        .unwrap()
        .as_ref()
        .map(|b| b.data.token.clone())
        .unwrap_or_default();
    let token = token.filter(|t| !t.trim().is_empty()).unwrap_or(stored);
    blocking(move || sync::check(&settings, &token)).await
}

/// Takes over Simple GitHub Sync's settings, token and records from this vault's Obsidian folder.
#[tauri::command]
#[specta::specta]
async fn sync_from_obsidian(st: St<'_>) -> Result<sync::SyncInfo, String> {
    let v = st.vault()?;
    let shared = st.sync.clone();
    blocking(move || {
        let mut g = shared.lock().unwrap();
        let b = g.as_mut().ok_or("No vault is open.")?;
        sync::take_from_obsidian(b, &v)?;
        Ok(sync::info(b, &v))
    })
    .await
}

/// One sync pass, on its own thread; progress comes as "sync-progress" events.
#[tauri::command]
#[specta::specta]
async fn sync_run(
    app: tauri::AppHandle,
    st: St<'_>,
    input: sync::RunIn,
) -> Result<wb_sync::Stats, String> {
    let v = st.vault()?;
    let shared = st.sync.clone();
    let keeper: Arc<dyn wb_vault::Keeper> = st.history.clone();
    blocking(move || sync::run(&shared, v, keeper, app, input)).await
}

/// When the last backup was made (read from the backup on GitHub), or none yet.
#[tauri::command]
#[specta::specta]
async fn backup_info(st: St<'_>) -> Result<Option<wb_sync::backup::BackupInfo>, String> {
    let shared = st.sync.clone();
    blocking(move || sync::backup_info(&shared)).await
}

/// A backup of everything that is synced, in `_sync-backup/` on GitHub.
#[tauri::command]
#[specta::specta]
async fn backup_now(st: St<'_>, offset_min: i32) -> Result<wb_sync::backup::BackupDone, String> {
    let v = st.vault()?;
    let shared = st.sync.clone();
    blocking(move || sync::backup_now(&shared, &v, offset_min)).await
}

/// What restoring the last backup would put back.
#[tauri::command]
#[specta::specta]
async fn backup_restore_plan(st: St<'_>) -> Result<Vec<wb_sync::backup::RestoreItem>, String> {
    let v = st.vault()?;
    let shared = st.sync.clone();
    blocking(move || sync::restore_plan(&shared, &v)).await
}

/// Puts these files back from the last backup.
#[tauri::command]
#[specta::specta]
async fn backup_restore(st: St<'_>, paths: Vec<String>) -> Result<sync::Restored, String> {
    let v = st.vault()?;
    let shared = st.sync.clone();
    let keeper: Arc<dyn wb_vault::Keeper> = st.history.clone();
    blocking(move || sync::restore(&shared, &v, keeper, paths)).await
}

// ── this device's settings (not synced: theme, text size, the vault's folder, open notes) ───────────────────

#[tauri::command]
#[specta::specta]
async fn settings_read(st: St<'_>) -> Result<String, String> {
    let f = st.config_dir.join("settings.json");
    blocking(move || Ok(std::fs::read_to_string(f).unwrap_or_else(|_| "{}".into()))).await
}

#[tauri::command]
#[specta::specta]
async fn settings_write(st: St<'_>, text: String) -> Result<(), String> {
    let dir = st.config_dir.clone();
    blocking(move || {
        std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let tmp = dir.join("settings.json.tmp");
        std::fs::write(&tmp, text).map_err(|e| e.to_string())?;
        std::fs::rename(&tmp, dir.join("settings.json")).map_err(|e| e.to_string())
    })
    .await
}

// ── the share sheet and quick capture (Phase 8) ────────────────────────────────────────────────────────────

/// Something another app shared with Writer's Block, or a tap on its "New note" shortcut.
#[derive(Serialize, specta::Type)]
struct SharedItem {
    /// "share" (text from another app) or "capture" (the home-screen shortcut: an empty note in the Inbox).
    kind: String,
    /// The shared text's subject (a web page's title, an email's subject), when the other app gave one.
    subject: Option<String>,
    text: String,
    /// When it was shared, in milliseconds since 1970.
    at: f64,
}

/// What was shared since the last call, oldest first. Each item is taken once: its file is removed as it is read.
fn take_shared(dir: &std::path::Path) -> Vec<SharedItem> {
    let Ok(rd) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    let mut files: Vec<PathBuf> = rd.filter_map(|e| e.ok().map(|e| e.path())).collect();
    files.sort();
    let mut out = Vec::new();
    for f in files {
        let ext = f
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("")
            .to_string();
        if ext != "share" && ext != "capture" {
            continue;
        }
        let at = f
            .file_stem()
            .and_then(|s| s.to_str())
            .and_then(|s| s.parse::<f64>().ok())
            .unwrap_or(0.0);
        let raw = std::fs::read_to_string(&f).unwrap_or_default();
        if std::fs::remove_file(&f).is_err() {
            continue; // never the same item twice
        }
        if ext == "capture" {
            out.push(SharedItem {
                kind: "capture".into(),
                subject: None,
                text: String::new(),
                at,
            });
            continue;
        }
        let v: serde_json::Value = serde_json::from_str(&raw).unwrap_or(serde_json::Value::Null);
        let get = |k: &str| {
            v.get(k)
                .and_then(|x| x.as_str())
                .map(|x| x.trim().to_string())
                .filter(|x| !x.is_empty())
        };
        let text = get("text").unwrap_or_default();
        let subject = get("subject");
        if text.is_empty() && subject.is_none() {
            continue;
        }
        out.push(SharedItem {
            kind: "share".into(),
            subject,
            text,
            at,
        });
    }
    out
}

#[tauri::command]
#[specta::specta]
async fn shared_take(st: St<'_>) -> Result<Vec<SharedItem>, String> {
    let dir = st.inbox_dir.clone();
    blocking(move || Ok(take_shared(&dir))).await
}

/// The phone's launcher icon in the look's accent (0.29.2): MainActivity switches to it when the app goes out of sight.
#[tauri::command]
#[specta::specta]
async fn launcher_icon(st: St<'_>, name: String) -> Result<(), String> {
    // Where MainActivity looks (the app's data folder, beside wb-inbox), and Tauri's own data folder.
    let files = [
        st.inbox_dir.with_file_name("wb-icon"),
        st.data_dir.join("wb-icon"),
    ];
    blocking(move || {
        let mut last = Ok(());
        for f in files.iter() {
            if let Some(dir) = f.parent() {
                let _ = std::fs::create_dir_all(dir);
            }
            last = std::fs::write(f, &name).map_err(|e| e.to_string());
        }
        last
    })
    .await
}

/// Which release file updates this installation (`update.rs`): windows, appimage, deb, rpm, android or none.
#[tauri::command]
#[specta::specta]
fn update_kind() -> String {
    update::kind().to_string()
}

/// Starts downloading an update (a file of this repository's releases); `update_state` follows it.
#[tauri::command]
#[specta::specta]
fn update_download(url: String) -> Result<(), String> {
    update::download(url)
}

/// How far the update's download is.
#[tauri::command]
#[specta::specta]
fn update_state() -> update::UpdateState {
    update::state()
}

/// Stops the update's download (or drops a downloaded one not installed yet).
#[tauri::command]
#[specta::specta]
fn update_cancel() {
    update::cancel()
}

/// Installs the downloaded update and starts the new version (the screen has saved everything first).
#[tauri::command]
#[specta::specta]
async fn update_apply(app: tauri::AppHandle) -> Result<(), String> {
    update::apply(&app)
}

/// The screen has saved everything after "close-requested": close for real.
#[tauri::command]
#[specta::specta]
fn app_quit(app: tauri::AppHandle) {
    app.exit(0);
}

/// The window is closing: the screen saves, then calls `app_quit` (the event `close-requested`).
#[derive(Serialize, Clone, specta::Type, tauri_specta::Event)]
#[tauri_specta(event_name = "close-requested")]
struct CloseRequested;

/// Every command and event the screen can use, declared once (PLAN, section 4, rule 6). `app/ui/src/bindings.ts` is
/// generated from this by the test `bindings_are_current`; a renamed field or command then fails the screen's type
/// check instead of failing silently.
fn bindings() -> tauri_specta::Builder<tauri::Wry> {
    tauri_specta::Builder::<tauri::Wry>::new()
        .commands(tauri_specta::collect_commands![
            app_info,
            default_vault,
            folder_roots,
            list_folders,
            make_folder,
            vault_open,
            vault_list,
            vault_read,
            vault_write,
            vault_create,
            vault_read_bytes,
            vault_write_bytes,
            export_pdf,
            book_layout,
            book_page,
            open_file,
            vault_mkdir,
            vault_rename,
            vault_trash,
            vault_erase,
            vault_stat,
            journal,
            history_list,
            history_read,
            history_keep_days,
            settings_read,
            settings_write,
            spell_warm,
            spell_check,
            spell_suggest,
            vault_find,
            sync_get,
            sync_set,
            sync_check,
            device_set,
            device_check,
            sync_from_obsidian,
            sync_run,
            backup_info,
            backup_now,
            backup_restore_plan,
            backup_restore,
            app_quit,
            update_kind,
            update_download,
            update_state,
            update_apply,
            update_cancel,
            shared_take,
            launcher_icon,
            index::index_status,
            index::index_rebuild,
            index::index_search,
            index::index_links,
            index::index_names,
            index::index_headings,
            index::index_linkers,
            index::index_mentions,
            index::index_hashtags
        ])
        .events(tauri_specta::collect_events![
            ChangeOut,
            CloseRequested,
            sync::SyncProgress,
            index::IndexProgress,
            index::IndexReady
        ])
        .error_handling(tauri_specta::ErrorHandlingMode::Throw)
        // Times in milliseconds and sizes: far below 2^53, so plain numbers are exact.
        .dangerously_cast_bigints_to_number()
}

#[cfg(test)]
mod tests {
    #[test]
    fn shared_items_are_taken_once_oldest_first() {
        let dir = std::env::temp_dir().join(format!("wb-inbox-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        std::fs::write(
            dir.join("2000.share"),
            r#"{"subject":"A page","text":"https://example.com"}"#,
        )
        .unwrap();
        std::fs::write(dir.join("1000.capture"), "").unwrap();
        std::fs::write(dir.join("3000.share"), r#"{"subject":"","text":"  "}"#).unwrap();
        std::fs::write(dir.join("notes.txt"), "not ours").unwrap();
        let got = super::take_shared(&dir);
        assert_eq!(got.len(), 2);
        assert_eq!(got[0].kind, "capture");
        assert_eq!(got[0].at, 1000.0);
        assert_eq!(got[1].subject.as_deref(), Some("A page"));
        assert_eq!(got[1].text, "https://example.com");
        assert!(super::take_shared(&dir).is_empty());
        assert!(dir.join("notes.txt").exists());
        let _ = std::fs::remove_dir_all(&dir);
    }

    /// Writes `app/ui/src/bindings.ts` from the commands and events above. CI runs this and fails if the file it
    /// wrote differs from the one in the repository (someone changed Rust without regenerating).
    #[test]
    fn bindings_are_current() {
        let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../ui/src/bindings.ts");
        super::bindings()
            .export(
                specta_typescript::Typescript::default().header(
                    "// Generated from app/src-tauri/src/lib.rs by `cargo test bindings_are_current`. Do not edit.\n\n/* eslint-disable */",
                ),
                path,
            )
            .expect("bindings.ts could not be written");
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // Linux: WebKitGTK shows a blank window with some NVIDIA drivers; this is Tauri's documented workaround.
    #[cfg(target_os = "linux")]
    if std::path::Path::new("/proc/driver/nvidia").exists()
        && std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()
    {
        std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
    }

    let builder = bindings();
    let handler = builder.invoke_handler();
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(move |app| {
            builder.mount_events(app);
            let data = app.path().app_data_dir()?;
            let config = app.path().app_config_dir()?;
            // Tests can point the app at a throwaway data folder.
            let data = std::env::var_os("WB_DATA_DIR")
                .map(PathBuf::from)
                .unwrap_or(data);
            let config = std::env::var_os("WB_DATA_DIR")
                .map(PathBuf::from)
                .unwrap_or(config);
            let history = History::open(&data.join("history.db"))?;
            let data_dir = data.clone();
            // Android: MainActivity writes into the app's own data folder (Context.dataDir), which is Tauri's
            // data_dir there; elsewhere nothing writes it, and the app's data folder serves.
            let inbox_dir = if cfg!(target_os = "android") {
                app.path().data_dir()?
            } else {
                data.clone()
            }
            .join("wb-inbox");
            app.manage(AppState {
                inbox_dir,
                history: Arc::new(history),
                open: Mutex::new(None),
                config_dir: config,
                closing: Mutex::new(false),
                sync: Arc::new(Mutex::new(None)),
                spell: Arc::new(wb_spell::Speller::new()),
                index: Arc::new(Mutex::new(None)),
                data_dir,
                book: Arc::new(Mutex::new(None)),
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window: let the screen save first, then it calls app_quit. If the screen does not answer
            // within 3 seconds the window closes anyway; the journal still has the text.
            if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                let st = window.state::<AppState>();
                let mut closing = st.closing.lock().unwrap();
                if !*closing {
                    *closing = true;
                    api.prevent_close();
                    let _ = CloseRequested.emit(window.app_handle());
                    let app = window.app_handle().clone();
                    std::thread::spawn(move || {
                        std::thread::sleep(std::time::Duration::from_secs(3));
                        app.exit(0);
                    });
                }
            }
        })
        .invoke_handler(handler)
        .run(tauri::generate_context!())
        .expect("error while running Writer’s Block");
}
