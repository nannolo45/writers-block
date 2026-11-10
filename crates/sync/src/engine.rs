//! One sync pass: receive what changed on GitHub, merge what changed on both sides, send what changed here.
//!
//! Ported from Simple GitHub Sync 1.13.0, `src/sync.ts` (`syncOnce` and its helpers), with the lessons kept:
//! - three-way comparison, never a file's age;
//! - GitHub's real listing is read unless the records were checked against it in this session; a record GitHub
//!   lacks is a deletion made elsewhere only when the records were known to match GitHub;
//! - names Windows cannot store get look-alike characters, here and on GitHub;
//! - deleted files go to `_trash/`, here and on GitHub; renamed files go quietly;
//! - commits in chunks (40 files or 8 MB), each with "Device:" in its message (other devices read it);
//! - after sending, every file the records say is on GitHub must really be there, or the author is told.
//!
//! New: a note changed on both devices is merged (`crate::merge`) instead of the later edit winning; where both
//! changed the same words, the other device's whole text is also kept as a Note Versions version.

use crate::ask::{remove_held, what_needs_ok, AskMode, Facts};
use crate::local::{Local, LocalFile};
use crate::merge::{merge_file, How};
use crate::plan::{
    exclude_paths, find_conflicts, find_renames, limit_push, mirror_plan, plan_sync, summarize,
    Direction, PlanView, Shas, SyncPlan,
};
use crate::remote::{
    git_blob_sha, rename_line, renames_in, Addition, RResult, Remote, RemoteError,
};
use crate::state::{FileRecord, Settings, State};
use crate::time;
use crate::versions;
use serde::Serialize;
use std::collections::{BTreeMap, BTreeSet};
use wb_vault::names::{free_safe_path, is_safe_path, is_safe_segment, safe_path};

pub const MAX_FILE_BYTES: u64 = 20 * 1024 * 1024;
const CHUNK_FILES: usize = 40;
const CHUNK_BYTES: usize = 8 * 1024 * 1024;
const TRASH_COPY_MAX: usize = 5 * 1024 * 1024;
/// The backup on GitHub; the normal sync never touches it.
pub const BACKUP_DIR: &str = "_sync-backup";
pub const TRASH: &str = wb_vault::TRASH;

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Mode {
    /// Receive, then send.
    #[default]
    Both,
    Pull,
    Push,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, serde::Deserialize)]
pub struct Approved {
    /// What the panel showed.
    pub paths: BTreeSet<String>,
    /// What the author un-ticked.
    pub excluded: BTreeSet<String>,
}

#[derive(Debug, Clone, Default)]
pub struct RunOpts {
    pub mode: Mode,
    /// Send only this file, or everything in this folder.
    pub scope: Option<String>,
    /// Make one side exactly like the other: `Pull`, this device like GitHub; `Push`, GitHub like this device.
    pub repair: bool,
    /// Read GitHub's real listing even when the records look current (a button, opening the app).
    pub recheck: bool,
    /// What the author looked at and allowed in the panel: only that is done.
    pub approved: Option<Approved>,
    /// Only work out what would happen (`Stats::view`); change nothing.
    pub preview: bool,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Default, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Stage {
    #[default]
    Checking,
    Receiving,
    Sending,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, Serialize)]
pub struct Progress {
    pub stage: Stage,
    /// 0..1
    pub pull: f32,
    pub push: f32,
    /// "Receiving 12 of 40".
    pub text: String,
}

/// What the engine needs from the app around it.
pub struct Env<'a> {
    pub now: &'a dyn Fn() -> i64,
    /// Minutes east of UTC, for dates in commit messages and version names.
    pub offset_min: i32,
    /// File Organizer tags of a file (ask rules).
    pub tags_of: &'a dyn Fn(&str) -> BTreeSet<String>,
    pub progress: &'a dyn Fn(&Progress),
    /// Called whenever the records changed in a way worth keeping at once.
    pub save: &'a dyn Fn(&State),
    pub sleep_ms: &'a dyn Fn(u64),
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Serialize)]
pub struct MergeReport {
    pub path: String,
    /// The other device.
    pub with: String,
    pub how: How,
    /// Places where both changed the same words (kept both, marked).
    pub conflicts: usize,
    /// The version holding the other device's whole text, when one was saved.
    pub version: Option<String>,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, Serialize)]
pub struct Moved {
    pub pulled: Vec<String>,
    pub pushed: Vec<String>,
    pub deleted: Vec<String>,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, Serialize)]
pub struct Stats {
    pub pulled: usize,
    pub pushed: usize,
    pub deleted: usize,
    /// Files that differed at the first sync: GitHub's kept, this device's saved as "(local copy)".
    pub copies: usize,
    pub merged: Vec<MergeReport>,
    /// Files that could not be saved on this device: (path, why).
    pub failed: Vec<(String, String)>,
    pub files: Moved,
    pub warnings: Vec<String>,
    /// "old → new": names made storable on Windows.
    pub renamed: Vec<String>,
    /// Waiting for the author's OK (ask rules).
    pub held: PlanView,
    /// A preview: what would happen.
    pub view: PlanView,
    /// GitHub's commit, and the one this device was last in step with.
    pub head: String,
    pub prev: String,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SyncError {
    Remote(RemoteError),
    Local(String),
}

impl std::fmt::Display for SyncError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            SyncError::Remote(e) => e.fmt(f),
            SyncError::Local(s) => f.write_str(s),
        }
    }
}

impl From<RemoteError> for SyncError {
    fn from(e: RemoteError) -> Self {
        SyncError::Remote(e)
    }
}

/// Is this path left out of syncing? Names starting with `.` always are (the app never lists them, so it must
/// never delete them on GitHub either), and so is the backup folder.
pub fn excluded(settings: &Settings, path: &str) -> bool {
    if path.split('/').any(|s| s.starts_with('.')) {
        return true;
    }
    if path == BACKUP_DIR || path.starts_with(&format!("{BACKUP_DIR}/")) {
        return true;
    }
    let under = |x: &String| path == x || path.starts_with(&format!("{x}/"));
    if settings.includes().iter().any(under) {
        return false;
    }
    settings.excludes().iter().any(under)
}

fn in_trash(path: &str) -> bool {
    path == TRASH || path.starts_with(&format!("{TRASH}/"))
}

fn trash_path(path: &str) -> String {
    format!("{TRASH}/{path}")
}

/// Runs one sync, trying again (up to five times) when GitHub moved meanwhile.
pub fn run(
    local: &dyn Local,
    remote: &dyn Remote,
    settings: &Settings,
    state: &mut State,
    opts: &RunOpts,
    env: &Env,
) -> Result<Stats, SyncError> {
    let mut attempt = 0;
    loop {
        let mut pass = Pass {
            local,
            remote,
            settings,
            state: &mut *state,
            opts,
            env,
            stats: Stats::default(),
            partial: opts.scope.is_some(),
            on_github: BTreeSet::new(),
        };
        match pass.once() {
            Ok(()) => return Ok(pass.stats),
            Err(SyncError::Remote(e @ (RemoteError::Stale(_) | RemoteError::StaleRecord(_))))
                if attempt < 4 =>
            {
                if matches!(e, RemoteError::StaleRecord(_)) {
                    state.commit.clear();
                }
                attempt += 1;
                (env.sleep_ms)(1000 * attempt as u64);
            }
            Err(e) => {
                (env.save)(state);
                return Err(e);
            }
        }
    }
}

/// A note renamed on one device and edited on the other.
struct Move {
    old: String,
    new: String,
    /// Renamed on this device (else on GitHub, by another device).
    here: bool,
}

struct Scanned {
    sha: String,
    mtime: i64,
    size: u64,
}

struct Pass<'a, 'b> {
    local: &'a dyn Local,
    remote: &'a dyn Remote,
    settings: &'a Settings,
    state: &'b mut State,
    opts: &'a RunOpts,
    env: &'a Env<'a>,
    stats: Stats,
    /// Not everything was done: do not claim to be caught up with GitHub.
    partial: bool,
    /// Every path on GitHub now: new copies never take one of these names.
    on_github: BTreeSet<String>,
}

impl Pass<'_, '_> {
    fn me(&self) -> String {
        let d = self.settings.device.trim();
        if d.is_empty() {
            "this device".into()
        } else {
            d.into()
        }
    }

    fn progress(&self, stage: Stage, pull: f32, push: f32, text: impl Into<String>) {
        (self.env.progress)(&Progress {
            stage,
            pull,
            push,
            text: text.into(),
        });
    }

    fn excluded(&self, p: &str) -> bool {
        excluded(self.settings, p)
    }

    fn once(&mut self) -> Result<(), SyncError> {
        let mode = self.opts.mode;
        let do_pull = mode != Mode::Push;
        let do_push = mode != Mode::Pull;
        let preview = self.opts.preview;
        self.progress(Stage::Checking, 0.0, 0.0, "Checking GitHub…");

        let mut head = self.remote.head()?;
        self.stats.head = head.clone();
        self.stats.prev = self.state.commit.clone();

        // Another repository or branch, or another exclude list: the records no longer describe GitHub.
        let key = self.settings.key();
        if self.state.key != key {
            *self.state = State {
                key,
                ..State::default()
            };
        }
        let ex = self.settings.exclude_key();
        if self.state.exclude != ex {
            self.state.exclude = ex;
            self.state.commit.clear();
            self.state.verified = false;
        }
        let settings = self.settings;
        self.state.files.retain(|p, _| !excluded(settings, p));

        if !self.opts.repair && !preview {
            self.fix_local_names()?;
        }
        let local = self.scan()?;

        // GitHub's listing: only read when the branch moved, unless the records are not known to match it.
        let mut remote: Shas = Shas::new();
        let mirrored = head == self.state.commit && self.state.tree_checked && !self.opts.recheck;
        if mirrored {
            for (p, r) in &self.state.files {
                remote.insert(p.clone(), r.sha.clone());
            }
        } else {
            for e in self.remote.tree(&head)? {
                if !self.excluded(&e.path) && e.size <= MAX_FILE_BYTES {
                    remote.insert(e.path, e.sha);
                }
            }
            self.state.tree_checked = true;
        }

        self.on_github = remote.keys().cloned().collect();
        let mut base: Shas = self
            .state
            .files
            .iter()
            .map(|(p, r)| (p.clone(), r.sha.clone()))
            .collect();
        if !mirrored {
            // A record for a file GitHub does not have is a deletion made elsewhere only if the records were known
            // to match GitHub; otherwise it is a file that never got sent, so send it.
            let trusted = !self.state.commit.is_empty() && self.state.verified;
            if !trusted {
                let gone: Vec<String> = base
                    .keys()
                    .filter(|p| !remote.contains_key(*p))
                    .cloned()
                    .collect();
                if !gone.is_empty() {
                    let mut was: Option<Shas> = None;
                    if !self.state.commit.is_empty() {
                        match self.remote.tree(&self.state.commit) {
                            Ok(t) => was = Some(t.into_iter().map(|e| (e.path, e.sha)).collect()),
                            Err(e @ RemoteError::Denied(_)) => return Err(e.into()),
                            Err(_) => {}
                        }
                    }
                    for p in gone {
                        if was.as_ref().and_then(|w| w.get(&p)) != base.get(&p) {
                            base.remove(&p);
                        }
                    }
                }
            }
        }

        let local_sha: Shas = local
            .iter()
            .map(|(p, f)| (p.clone(), f.sha.clone()))
            .collect();

        // Files on GitHub whose names Windows cannot store (made on a phone): renamed there first.
        if do_push && !self.opts.repair && !preview {
            if let Some(next) = self.fix_remote_names(&head, &mut remote, &mut base, &local_sha)? {
                if self.state.commit == head {
                    self.state.commit = next.clone();
                }
                head = next;
                self.stats.head = head.clone();
            }
        }
        // Any left (a pass that only receives): left on GitHub for the next full pass.
        let unsafe_paths: Vec<String> = remote
            .keys()
            .filter(|p| !is_safe_path(p))
            .cloned()
            .collect();
        for p in unsafe_paths {
            let renamed_here = base.get(&p) == remote.get(&p) && local.contains_key(&safe_path(&p));
            if !local.contains_key(&p) && !(do_push && renamed_here) {
                remote.remove(&p);
                base.remove(&p);
            }
        }

        let mut plan = if self.opts.repair {
            let dir = if mode == Mode::Pull {
                Direction::Pull
            } else {
                Direction::Push
            };
            let mut p = mirror_plan(&local_sha, &remote, &base, dir, false);
            if dir == Direction::Pull {
                p.delete_local.retain(|x| !in_trash(x)); // the trash is this device's, not GitHub's
            }
            p
        } else {
            plan_sync(&base, &local_sha, &remote)
        };
        let conflicts: BTreeMap<String, String> = if self.opts.repair {
            BTreeMap::new()
        } else {
            find_conflicts(&base, &local_sha, &remote)
                .into_iter()
                .collect()
        };
        if !do_pull && !conflicts.is_empty() {
            // A pass that only sends cannot merge: leave those for the next full pass.
            plan.push.retain(|p| !conflicts.contains_key(p));
        }

        let mut renamed = if self.opts.repair {
            BTreeSet::new()
        } else {
            let st = &*self.state;
            find_renames(
                &plan,
                &base,
                &local_sha,
                &remote,
                |p| st.moved_to(p),
                in_trash,
            )
        };
        // A note renamed on one device and edited on the other: one note under the new name, both edits merged
        // into it (step 2b), instead of the old name coming back with one text and the new name with the other.
        let mut moves: Vec<Move> = Vec::new();
        if !self.opts.repair && do_pull && do_push {
            let (found, quiet) =
                self.find_moves(&plan, &base, &local_sha, &remote, &head, &renamed)?;
            moves = found;
            renamed.extend(quiet);
            for m in &moves {
                if m.here {
                    renamed.insert(m.old.clone()); // the old name goes on GitHub quietly: its edit is merged
                } else {
                    plan.push.retain(|p| p != &m.old);
                    plan.pull.retain(|x| x.0 != m.new);
                }
            }
        }
        let full_push: Vec<String> = plan
            .push
            .iter()
            .chain(plan.delete_remote.iter())
            .cloned()
            .collect();

        // Ask rules: what needs an OK waits in the panel, the rest goes ahead.
        let reviewed = self.opts.approved.is_some() || self.opts.repair;
        if !reviewed && self.settings.ask_mode != AskMode::Never {
            let now = (self.env.now)();
            let facts = Facts {
                tags_of: self.env.tags_of,
                mtime_of: &|p| local.get(p).map(|f| f.mtime),
                is_new: &|p, send| {
                    if send {
                        !remote.contains_key(p)
                    } else {
                        !local.contains_key(p)
                    }
                },
                in_trash: &in_trash,
                quiet: &renamed,
                now,
            };
            let h = what_needs_ok(
                self.settings.ask_mode,
                self.settings.ask_match,
                &self.settings.ask_rules,
                &plan,
                &facts,
                do_pull,
                do_push,
            );
            remove_held(&mut plan, &h.held);
            self.stats.held = summarize(&h.held, &local_sha, &remote, &base, do_pull, do_push);
            if !self.stats.held.is_empty() {
                self.partial = true;
            }
        }
        if let Some(scope) = &self.opts.scope {
            let s = scope.trim_matches('/').to_string();
            limit_push(&mut plan, |p| p == s || p.starts_with(&format!("{s}/")));
        }
        let mut view = summarize(&plan, &local_sha, &remote, &base, do_pull, do_push);
        view.send_delete.retain(|p| !renamed.contains(p));
        view.receive_delete.retain(|p| !renamed.contains(p));
        if let Some(ap) = &self.opts.approved {
            let mut ex = BTreeSet::new();
            for p in view.paths() {
                if !ap.paths.contains(&p) || ap.excluded.contains(&p) {
                    ex.insert(p);
                }
            }
            if exclude_paths(&mut plan, &ex) > 0 {
                self.partial = true;
            }
        }
        if preview {
            self.stats.view = summarize(&plan, &local_sha, &remote, &base, do_pull, do_push);
            self.stats.view.send_delete.retain(|p| !renamed.contains(p));
            self.stats
                .view
                .receive_delete
                .retain(|p| !renamed.contains(p));
            return Ok(());
        }

        let pull_total = if do_pull {
            plan.pull.len() + plan.backup_then_pull.len()
        } else {
            0
        };

        // 1. Bookkeeping.
        for (p, sha) in &plan.adopt {
            if let Some(f) = local.get(p) {
                self.state.files.insert(
                    p.clone(),
                    FileRecord {
                        sha: sha.clone(),
                        mtime: f.mtime,
                        size: f.size as i64,
                    },
                );
            }
        }
        for p in &plan.forget {
            self.state.files.remove(p);
        }

        // 2. Changed on both devices: merged.
        let to_merge: Vec<(String, String)> = conflicts
            .iter()
            .filter(|(p, _)| plan.push.contains(p))
            .map(|(p, r)| (p.clone(), r.clone()))
            .collect();
        if do_pull && !to_merge.is_empty() {
            self.merge_all(&to_merge, &mut plan, &base, &local, &head)?;
        }
        // 2b. Renamed on one device, edited on the other: merged under the new name.
        if !moves.is_empty() {
            self.merge_moves(&moves, &mut plan, &base, &local, &remote, &head)?;
        }

        // 3. Different at the first sync: this device's copy kept as "(local copy)", then GitHub's received.
        let clashes = if do_pull {
            plan.backup_then_pull.clone()
        } else {
            vec![]
        };
        for (p, _) in &clashes {
            if let Ok(Some(data)) = self.local.read(p) {
                let copy = self.copy_name(p, " (local copy)");
                self.local
                    .write(&copy, &data, "before sync", None)
                    .map_err(SyncError::Local)?;
                self.stats.copies += 1;
                if do_push {
                    plan.push.push(copy); // sent in this pass, so no other device takes the name meanwhile
                }
            }
        }

        // 4. Receive.
        let to_pull: Vec<(String, String)> = if do_pull {
            plan.pull.iter().chain(clashes.iter()).cloned().collect()
        } else {
            vec![]
        };
        let mut commit_at = None;
        if !to_pull.is_empty() {
            if let Ok(at) = self.remote.commit_time(&head) {
                if at > 0 && at <= (self.env.now)() {
                    commit_at = Some(at);
                }
            }
            self.progress(
                Stage::Receiving,
                0.0,
                0.0,
                format!("Receiving {pull_total} file{}", plural(pull_total)),
            );
        }
        for (path, sha) in &to_pull {
            let data = self.remote.blob(sha)?;
            if self.opts.repair {
                if let Some(mine) = local.get(path) {
                    if Some(&mine.sha) != base.get(path) {
                        // Changed here: kept in the trash before GitHub's replaces it.
                        let _ = self.keep_in_trash(path);
                    }
                }
            }
            let reason = "before sync received another version";
            match self.local.write(path, &data, reason, commit_at) {
                Ok(()) => {
                    let (size, mtime) = self.local.stat(path).unwrap_or((data.len() as u64, -1));
                    self.state.files.insert(
                        path.clone(),
                        FileRecord {
                            sha: sha.clone(),
                            mtime,
                            size: size as i64,
                        },
                    );
                    self.stats.pulled += 1;
                    self.stats.files.pulled.push(path.clone());
                }
                Err(e) => self.stats.failed.push((path.clone(), e)),
            }
            let done = self.stats.pulled + self.stats.failed.len();
            self.progress(
                Stage::Receiving,
                done as f32 / pull_total.max(1) as f32,
                0.0,
                format!("Receiving {} of {pull_total}", self.stats.pulled),
            );
        }
        if !self.stats.failed.is_empty() {
            self.partial = true;
        }
        let delete_local = if do_pull {
            plan.delete_local.clone()
        } else {
            vec![]
        };
        for p in &delete_local {
            if let Err(e) = self
                .local
                .remove(p, self.settings.use_trash && !renamed.contains(p))
            {
                self.stats.failed.push((p.clone(), e));
                self.partial = true;
                continue;
            }
            self.state.files.remove(p);
            self.stats.deleted += 1;
            self.stats.files.deleted.push(p.clone());
        }
        if !to_pull.is_empty() || !delete_local.is_empty() {
            (self.env.save)(self.state);
        }

        // 5. Send.
        let mut cursor = head.clone();
        let to_push: Vec<String> = if do_push { plan.push.clone() } else { vec![] };
        let mut delete_remote: Vec<String> = if do_push {
            plan.delete_remote.clone()
        } else {
            vec![]
        };
        if !delete_remote.is_empty() && mirrored {
            // Only assumed to be on GitHub: check before asking it to delete them.
            let real: BTreeSet<String> = self
                .remote
                .tree(&head)?
                .into_iter()
                .map(|e| e.path)
                .collect();
            for p in &delete_remote {
                if !real.contains(p) {
                    self.state.files.remove(p);
                }
            }
            delete_remote.retain(|p| real.contains(p));
        }
        // A copy of each file deleted on GitHub goes into the trash there (GitHub's newest text of it).
        let mut trash_adds: Vec<Addition> = Vec::new();
        if !delete_remote.is_empty() && self.settings.use_trash {
            let sending: BTreeSet<String> = to_push.iter().cloned().collect();
            for p in &delete_remote {
                if renamed.contains(p) || in_trash(p) {
                    continue;
                }
                let Some(sha) = remote.get(p).or(base.get(p)) else {
                    continue;
                };
                // Already in the trash with this very text (deleted here through the app): nothing to add.
                // Another text under that name: a free numbered name, never over it.
                let same = |q: &String| {
                    local.get(q).map(|f| &f.sha) == Some(sha) || remote.get(q) == Some(sha)
                };
                let first = trash_path(p);
                let taken = |q: &str| {
                    local.contains_key(q)
                        || remote.contains_key(q)
                        || sending.contains(&q.to_string())
                        || trash_adds.iter().any(|a| a.path == q)
                };
                if same(&first) || numbered_all(&first).take(20).any(|q| same(&q)) {
                    continue;
                }
                let t = if taken(&first) {
                    numbered_all(&first)
                        .find(|q| !taken(q))
                        .unwrap_or_else(|| first.clone())
                } else {
                    first
                };
                match self.remote.blob(sha) {
                    Ok(data) if data.len() <= TRASH_COPY_MAX => {
                        trash_adds.push(Addition { path: t, data })
                    }
                    Ok(_) => {}
                    Err(e @ RemoteError::Denied(_)) => return Err(e.into()),
                    Err(_) => {}
                }
            }
        }
        let push_total = to_push.len() + delete_remote.len();
        if push_total > 0 {
            self.progress(
                Stage::Sending,
                1.0,
                0.0,
                format!("Preparing {push_total} file{}", plural(push_total)),
            );
            let mut adds: Vec<(Addition, FileRecord)> = Vec::new();
            for (i, path) in to_push.iter().enumerate() {
                self.progress(
                    Stage::Sending,
                    1.0,
                    0.5 * i as f32 / to_push.len().max(1) as f32,
                    "",
                );
                let Ok(Some(data)) = self.local.read(path) else {
                    continue; // gone meanwhile: the next pass sees it
                };
                let sha = git_blob_sha(&data);
                let (mtime, size) = match local.get(path) {
                    Some(s) if s.sha == sha => (s.mtime, s.size as i64),
                    _ => (-1, -1),
                };
                adds.push((
                    Addition {
                        path: path.clone(),
                        data,
                    },
                    FileRecord { sha, mtime, size },
                ));
            }
            // Commits of bounded size and count: one huge commit can take so long that GitHub gives up.
            let mut chunks: Vec<(Vec<(Addition, FileRecord)>, Vec<String>)> = Vec::new();
            let mut cur: (Vec<(Addition, FileRecord)>, Vec<String>) = (vec![], vec![]);
            let mut bytes = 0;
            for a in adds {
                let n = cur.0.len() + cur.1.len();
                if n > 0 && (bytes + a.0.data.len() > CHUNK_BYTES || n >= CHUNK_FILES) {
                    chunks.push(std::mem::take(&mut cur));
                    bytes = 0;
                }
                bytes += a.0.data.len();
                cur.0.push(a);
            }
            for p in delete_remote {
                if cur.0.len() + cur.1.len() >= CHUNK_FILES {
                    chunks.push(std::mem::take(&mut cur));
                }
                cur.1.push(p);
            }
            if !cur.0.is_empty() || !cur.1.is_empty() || chunks.is_empty() {
                chunks.push(cur);
            }
            // Renames sent in this pass, written into the commit message, so another device that edited the old
            // name meanwhile knows where its edit belongs.
            let mut moved_to: BTreeMap<String, String> = BTreeMap::new();
            for m in moves.iter().filter(|m| m.here) {
                moved_to.insert(m.old.clone(), m.new.clone());
            }
            for (_, dels) in &chunks {
                for p in dels {
                    if !renamed.contains(p) || moved_to.contains_key(p) {
                        continue;
                    }
                    let to = self
                        .state
                        .moved_to(p)
                        .filter(|t| local.contains_key(t))
                        .or_else(|| {
                            let sha = base.get(p)?;
                            to_push
                                .iter()
                                .find(|q| {
                                    !base.contains_key(*q)
                                        && local.get(*q).map(|f| &f.sha) == Some(sha)
                                })
                                .cloned()
                        });
                    if let Some(to) = to {
                        moved_to.insert(p.clone(), to);
                    }
                }
            }
            let d = self.me();
            let n = chunks.len();
            for (i, (adds, dels)) in chunks.into_iter().enumerate() {
                let now = (self.env.now)();
                let summary = format!(
                    "{} updated{}",
                    adds.len(),
                    if dels.is_empty() {
                        String::new()
                    } else {
                        format!(", {} deleted", dels.len())
                    }
                );
                let part = if n > 1 {
                    format!(" [part {}/{n}]", i + 1)
                } else {
                    String::new()
                };
                let stamp = time::stamp(now, self.env.offset_min);
                let headline = format!("Sync from {d} on {stamp} ({summary}){part}");
                let mut body = format!(
                    "Device: {d}\nTime: {stamp} ({})\nChanges: {summary}",
                    time::zone(self.env.offset_min)
                );
                for p in &dels {
                    if let Some(to) = moved_to.get(p) {
                        body.push('\n');
                        body.push_str(&rename_line(p, to));
                    }
                }
                let extra: Vec<Addition> = if i == 0 {
                    std::mem::take(&mut trash_adds)
                } else {
                    vec![]
                };
                let mut all: Vec<Addition> = adds.iter().map(|a| a.0.clone()).collect();
                all.extend(extra.iter().cloned());
                cursor = self.remote.commit(&cursor, &headline, &body, &all, &dels)?;
                // The records describe the new commit only if nothing from GitHub was left unreceived.
                if ((do_pull && !self.partial) || mirrored) && extra.is_empty() {
                    self.state.commit = cursor.clone();
                }
                // The trash copies are in the trash here at once.
                for t in &extra {
                    if self
                        .local
                        .write(&t.path, &t.data, "before sync", None)
                        .is_ok()
                    {
                        let (size, mtime) = self
                            .local
                            .stat(&t.path)
                            .unwrap_or((t.data.len() as u64, -1));
                        self.state.files.insert(
                            t.path.clone(),
                            FileRecord {
                                sha: git_blob_sha(&t.data),
                                mtime,
                                size: size as i64,
                            },
                        );
                    }
                }
                for (a, rec) in &adds {
                    self.state.files.insert(a.path.clone(), rec.clone());
                    self.stats.files.pushed.push(a.path.clone());
                }
                for p in &dels {
                    self.state.files.remove(p);
                    self.stats.files.deleted.push(p.clone());
                }
                self.stats.pushed += adds.len();
                self.stats.deleted += dels.len();
                self.progress(
                    Stage::Sending,
                    1.0,
                    0.5 + 0.5 * (i + 1) as f32 / n as f32,
                    format!("Sent {} of {}", self.stats.pushed, to_push.len()),
                );
                (self.env.save)(self.state);
            }
        } else if do_pull {
            // Caught up with `head`, unless a receive-only pass left files edited here whose GitHub copy also
            // changed (they wait to be sent and must be checked again).
            let skipped = !do_push && full_push.iter().any(|p| remote.get(p) != base.get(p));
            if !skipped && !self.partial {
                self.state.commit = head.clone();
            }
        }

        // Everything the records say is on GitHub must really be there.
        if do_push && self.stats.pushed > 0 {
            let real: BTreeSet<String> = self
                .remote
                .tree(&cursor)?
                .into_iter()
                .map(|e| e.path)
                .collect();
            let missing: Vec<String> = self
                .state
                .files
                .keys()
                .filter(|p| !real.contains(*p) && !excluded(settings, p) && local.contains_key(*p))
                .cloned()
                .collect();
            if let Some(first) = missing.first() {
                self.partial = true;
                self.state.verified = false;
                self.state.commit.clear();
                self.stats.warnings.push(format!(
                    "{} file{} did not reach GitHub (for example {first}). It will be tried again.",
                    missing.len(),
                    plural(missing.len())
                ));
            }
        }
        let files = &self.state.files;
        self.state.renames.retain(|k, _| files.contains_key(k));
        if !mirrored && !self.partial {
            self.state.verified = true;
        }
        self.progress(Stage::Sending, 1.0, 1.0, "");
        (self.env.save)(self.state);
        Ok(())
    }

    /// What is here: every file not left out, with its hash (read only when its time or size changed).
    fn scan(&mut self) -> Result<BTreeMap<String, Scanned>, SyncError> {
        let mut out = BTreeMap::new();
        let mut items: Vec<LocalFile> = self.local.files().map_err(SyncError::Local)?;
        // Files the records know but the listing missed: if they are on disk they are still here.
        let listed: BTreeSet<String> = items.iter().map(|f| f.path.clone()).collect();
        for p in self.state.files.keys() {
            if !listed.contains(p) {
                if let Some((size, mtime)) = self.local.stat(p) {
                    items.push(LocalFile {
                        path: p.clone(),
                        size,
                        mtime,
                    });
                }
            }
        }
        for f in items {
            if self.excluded(&f.path) || f.size > MAX_FILE_BYTES {
                continue;
            }
            let sha = match self.state.files.get(&f.path) {
                Some(r) if r.mtime == f.mtime && r.size == f.size as i64 => r.sha.clone(),
                _ => match self.local.read(&f.path).map_err(SyncError::Local)? {
                    Some(d) => git_blob_sha(&d),
                    None => continue,
                },
            };
            out.insert(
                f.path,
                Scanned {
                    sha,
                    mtime: f.mtime,
                    size: f.size,
                },
            );
        }
        Ok(out)
    }

    /// Notes and folders here whose names Windows cannot store get look-alike characters.
    fn fix_local_names(&mut self) -> Result<(), SyncError> {
        let mut failed: BTreeSet<String> = BTreeSet::new();
        let mut done = Vec::new();
        for _ in 0..200 {
            let files = self.local.files().map_err(SyncError::Local)?;
            // The shallowest unsafe name first: a folder carries what is inside it.
            let mut best: Option<String> = None;
            for f in &files {
                if self.excluded(&f.path) {
                    continue;
                }
                let segs: Vec<&str> = f.path.split('/').collect();
                if let Some(i) = segs.iter().position(|s| !is_safe_segment(s)) {
                    let prefix = segs[..=i].join("/");
                    if failed.contains(&prefix) {
                        continue;
                    }
                    let depth = i + 1;
                    if best.as_ref().is_none_or(|b| b.split('/').count() > depth) {
                        best = Some(prefix);
                    }
                }
            }
            let Some(from) = best else { break };
            let to = free_safe_path(&from, |q| self.local.exists(q));
            match self.local.rename(&from, &to) {
                Ok(to) => {
                    if let Some(r) = self.state.files.remove(&from) {
                        self.state.files.insert(to.clone(), r);
                    }
                    self.state.note_rename(&from, &to);
                    done.push(format!("{from} → {to}"));
                }
                Err(_) => {
                    failed.insert(from);
                }
            }
        }
        self.stats.renamed.extend(done);
        Ok(())
    }

    /// Renames files on GitHub whose names Windows cannot store, in one commit. The new head, if any.
    fn fix_remote_names(
        &mut self,
        head: &str,
        remote: &mut Shas,
        base: &mut Shas,
        local: &Shas,
    ) -> RResult<Option<String>> {
        let mut todo: Vec<(String, String, String)> = Vec::new();
        for (p, sha) in remote.iter() {
            if is_safe_path(p) || local.contains_key(p) {
                continue;
            }
            let here = local.get(&safe_path(p));
            let to = if here == Some(sha) {
                safe_path(p) // renamed here already, same text: GitHub follows
            } else if here.is_some() && base.get(p) == Some(sha) {
                continue; // renamed here and edited since: the normal send replaces it
            } else {
                free_safe_path(p, |q| {
                    remote.contains_key(q) || local.contains_key(q) || todo.iter().any(|t| t.1 == q)
                })
            };
            todo.push((p.clone(), to, sha.clone()));
            if todo.len() >= CHUNK_FILES / 2 {
                break;
            }
        }
        if todo.is_empty() {
            return Ok(None);
        }
        let mut adds = Vec::new();
        for (_, to, sha) in &todo {
            adds.push(Addition {
                path: to.clone(),
                data: self.remote.blob(sha)?,
            });
        }
        let d = self.me();
        let now = (self.env.now)();
        let n = todo.len();
        let headline = format!(
            "Sync from {d} on {} ({n} renamed so Windows can store {})",
            time::stamp(now, self.env.offset_min),
            if n == 1 { "it" } else { "them" }
        );
        let body = todo
            .iter()
            .map(|t| format!("{} -> {}", t.0, t.1))
            .collect::<Vec<_>>()
            .join("\n");
        let dels: Vec<String> = todo.iter().map(|t| t.0.clone()).collect();
        let next = self.remote.commit(head, &headline, &body, &adds, &dels)?;
        for (from, to, sha) in &todo {
            remote.remove(from);
            remote.insert(to.clone(), sha.clone());
            if let Some(b) = base.remove(from) {
                base.insert(to.clone(), b);
            }
            if let Some(r) = self.state.files.remove(from) {
                self.state.files.insert(to.clone(), r);
            }
            self.stats.renamed.push(format!("{from} → {to}"));
        }
        Ok(Some(next))
    }

    /// Merges every file changed on both sides. The merged text is written here and sent; the records then say
    /// GitHub's text is the base, so a retry never merges the same edit twice.
    fn merge_all(
        &mut self,
        todo: &[(String, String)],
        plan: &mut SyncPlan,
        base: &Shas,
        local: &BTreeMap<String, Scanned>,
        head: &str,
    ) -> Result<(), SyncError> {
        let me = self.me();
        // A lost connection stops the pass: guessing here could drop the other device's words.
        let soft = |e: RemoteError| -> Result<(), SyncError> {
            match e {
                RemoteError::Other(_) => Ok(()),
                e => Err(e.into()),
            }
        };
        let head_at = match self.remote.commit_time(head) {
            Ok(t) => t,
            Err(e) => {
                soft(e)?;
                0
            }
        };
        for (path, rsha) in todo {
            let (Some(bsha), Some(mine)) = (base.get(path), local.get(path)) else {
                continue;
            };
            let theirs = self.remote.blob(rsha)?;
            let Some(ours) = self.local.read(path).map_err(SyncError::Local)? else {
                continue;
            };
            let (remote_at, remote_dev) = match self.remote.last_edit(path) {
                Ok(Some((t, d))) => (if t > 0 { t } else { head_at }, d),
                Ok(None) => (head_at, String::new()),
                Err(e) => {
                    soft(e)?;
                    (head_at, String::new())
                }
            };
            let there = if remote_dev.trim().is_empty() || remote_dev == me {
                "another device".to_string()
            } else {
                remote_dev
            };
            let remote_later = remote_at > mine.mtime;
            let base_data = match self.remote.blob(bsha) {
                Ok(b) => Some(b),
                Err(e) => {
                    soft(e)?;
                    None
                }
            };
            let (first, second) = if remote_later {
                ((&theirs[..], there.as_str()), (&ours[..], me.as_str()))
            } else {
                ((&ours[..], me.as_str()), (&theirs[..], there.as_str()))
            };
            let outcome = base_data
                .as_deref()
                .and_then(|b| merge_file(path, b, first, second));
            // The earlier edit, in case it has to be kept apart.
            let (other_text, other_dev, other_at) = if remote_later {
                (&ours, me.clone(), mine.mtime)
            } else {
                (&theirs, there.clone(), remote_at)
            };
            let mark_merged = |s: &mut State| {
                s.files.insert(
                    path.clone(),
                    FileRecord {
                        sha: rsha.clone(),
                        mtime: -1,
                        size: -1,
                    },
                );
            };
            let Some(out) = outcome else {
                // Not merged (a picture, a text that is not UTF-8, a data file that does not read): the later edit
                // stays, and the other is kept apart (a version for a note, a copy for other files, the local history
                // for a data file).
                if remote_later {
                    plan.push.retain(|p| p != path);
                    plan.pull.push((path.clone(), rsha.clone()));
                } else {
                    self.local.keep(
                        path,
                        &theirs,
                        &format!("from {there}, replaced by a later edit here"),
                    );
                    mark_merged(self.state);
                }
                let version =
                    self.keep_other(path, other_text, &other_dev, other_at, &there, plan, true);
                self.stats.merged.push(MergeReport {
                    path: path.clone(),
                    with: there,
                    how: How::Words,
                    conflicts: 1,
                    version,
                });
                continue;
            };
            let merged = out.text.into_bytes();
            if merged == theirs {
                plan.push.retain(|p| p != path);
                plan.pull.push((path.clone(), rsha.clone()));
            } else {
                if merged != ours {
                    self.local
                        .write(path, &merged, &format!("before merging with {there}"), None)
                        .map_err(SyncError::Local)?;
                }
                self.local
                    .keep(path, &theirs, &format!("from {there}, before merging"));
                mark_merged(self.state);
            }
            let version = if out.conflicts > 0 && out.how != How::Fields {
                self.keep_other(path, other_text, &other_dev, other_at, &there, plan, false)
            } else {
                None
            };
            self.stats.merged.push(MergeReport {
                path: path.clone(),
                with: there,
                how: out.how,
                conflicts: out.conflicts,
                version,
            });
        }
        (self.env.save)(self.state);
        Ok(())
    }

    /// Keeps the other device's whole text apart, and sends it with this pass: a Note Versions version "Edit on
    /// <device>, <day>" for a note; for another file (`whole`: not merged at all) a copy next to it; a data file
    /// only in the local history. The name of what was made.
    #[allow(clippy::too_many_arguments)]
    fn keep_other(
        &mut self,
        path: &str,
        text: &[u8],
        dev: &str,
        at: i64,
        there: &str,
        plan: &mut SyncPlan,
        whole: bool,
    ) -> Option<String> {
        let me = self.me();
        let now = (self.env.now)();
        let off = self.env.offset_min;
        let day = if at > 0 {
            time::day(at, off)
        } else {
            "earlier".into()
        };
        let data_file = path.split('/').any(|s| s.starts_with('_'));
        let note = !data_file
            && crate::merge::mergeable(path).is_some()
            && std::str::from_utf8(text).is_ok();
        if note {
            let taken = self.version_names(path);
            let desc = if whole {
                format!(
                    "This note was changed on {me} and on {there} before they synced, and the two could not be merged. The note has the later edit; this is the text from {dev} ({}).",
                    if at > 0 { time::day_time(at, off) } else { "an unknown time".into() }
                )
            } else {
                format!(
                    "This note was changed on {me} and on {there} before they synced. Both edits are in the note; where both changed the same words, both are kept, marked ⟦…⟧. This is the whole text from {dev} ({}), as it was before the merge.",
                    if at > 0 { time::day_time(at, off) } else { "an unknown time".into() }
                )
            };
            let name = format!("Edit on {dev}, {day}");
            let (vpath, vname, vtext) = versions::write(
                &versions::NewVersion {
                    note: path,
                    name: &name,
                    description: &desc,
                    content: &String::from_utf8_lossy(text),
                    author: &me,
                    now,
                },
                &taken,
            );
            if self
                .local
                .write(&vpath, vtext.as_bytes(), "before sync", None)
                .is_ok()
            {
                plan.push.push(vpath);
                return Some(vname);
            }
            return None;
        }
        if whole && !data_file {
            let copy = self.copy_name(path, &format!(" (Edit on {dev}, {day})"));
            if self.local.write(&copy, text, "before sync", None).is_ok() {
                plan.push.push(copy.clone());
                return Some(copy);
            }
        }
        None
    }

    /// Notes renamed on one device and edited on the other since they last synced.
    /// - Renamed here (the app saw it, or a new note here reads like the old one) while GitHub edited the old name.
    /// - Renamed on GitHub (its commit says so, or a new note there reads like the old one) while edited here.
    fn find_moves(
        &mut self,
        plan: &SyncPlan,
        base: &Shas,
        local: &Shas,
        remote: &Shas,
        head: &str,
        renamed: &BTreeSet<String>,
    ) -> Result<(Vec<Move>, BTreeSet<String>), SyncError> {
        let note = |p: &str| crate::merge::mergeable(p) == Some(false) && !in_trash(p);
        let mut out: Vec<Move> = Vec::new();
        let mut quiet: BTreeSet<String> = BTreeSet::new();
        // The renames GitHub's new commits record, read once and only when needed.
        let mut recorded: Option<Vec<(String, String)>> = None;
        let mut read_recorded = |this: &Self| -> Result<Vec<(String, String)>, SyncError> {
            if let Some(r) = &recorded {
                return Ok(r.clone());
            }
            let r = if this.state.commit.is_empty() {
                vec![]
            } else {
                match this.remote.messages_between(&this.state.commit, head) {
                    Ok(m) => renames_in(&m),
                    Err(RemoteError::Other(_)) => vec![],
                    Err(e) => return Err(e.into()),
                }
            };
            recorded = Some(r.clone());
            Ok(r)
        };
        let mut taken: BTreeSet<String> = BTreeSet::new();

        // Deleted here and still on GitHub: edited there meanwhile, or not yet known as a rename (renamed outside
        // the app, and edited, so its text is no longer the same).
        let edited_there: Vec<String> = plan
            .delete_remote
            .iter()
            .filter(|p| {
                note(p)
                    && remote.contains_key(*p)
                    && (remote.get(*p) != base.get(*p) || !renamed.contains(*p))
            })
            .cloned()
            .collect();
        if !edited_there.is_empty() {
            let new_here: Vec<String> = plan
                .push
                .iter()
                .filter(|p| note(p) && !base.contains_key(*p) && !remote.contains_key(*p))
                .cloned()
                .collect();
            for old in edited_there {
                let mut to = self.state.moved_to(&old).filter(|t| new_here.contains(t));
                if to.is_none() && !new_here.is_empty() {
                    let cands: Vec<String> = new_here
                        .iter()
                        .filter(|t| !taken.contains(*t))
                        .cloned()
                        .collect();
                    to = self.most_like(base.get(&old), &cands, |p| {
                        Ok(self.local.read(p).ok().flatten())
                    })?;
                }
                if let Some(t) = to.filter(|t| !taken.contains(t)) {
                    taken.insert(t.clone());
                    out.push(Move {
                        old,
                        new: t,
                        here: true,
                    });
                }
            }
        }

        let edited_here: Vec<String> = plan
            .push
            .iter()
            .filter(|p| note(p) && base.contains_key(*p) && !remote.contains_key(*p))
            .cloned()
            .collect();
        if !edited_here.is_empty() {
            let new_there: Vec<String> = plan
                .pull
                .iter()
                .map(|x| x.0.clone())
                .filter(|p| note(p) && !base.contains_key(p) && !local.contains_key(p))
                .collect();
            if !new_there.is_empty() {
                let recorded = read_recorded(self)?;
                for old in edited_here {
                    let mut to = recorded
                        .iter()
                        .find(|r| r.0 == old)
                        .map(|r| r.1.clone())
                        .filter(|t| new_there.contains(t));
                    if to.is_none() {
                        let cands: Vec<String> = new_there
                            .iter()
                            .filter(|t| !taken.contains(*t))
                            .cloned()
                            .collect();
                        to = self.most_like(base.get(&old), &cands, |p| match remote.get(p) {
                            Some(sha) => self.remote.blob(sha).map(Some),
                            None => Ok(None),
                        })?;
                    }
                    if let Some(t) = to.filter(|t| !taken.contains(t)) {
                        taken.insert(t.clone());
                        out.push(Move {
                            old,
                            new: t,
                            here: false,
                        });
                    }
                }
            }
        }

        // Renamed on GitHub and unchanged here: the old name goes quietly when GitHub's commit says where the note
        // went (its text is there, merged or edited), instead of a copy in the trash.
        let gone: Vec<&String> = plan
            .delete_local
            .iter()
            .filter(|p| note(p) && local.get(*p) == base.get(*p))
            .collect();
        if !gone.is_empty() {
            let recorded = read_recorded(self)?;
            for p in gone {
                if recorded
                    .iter()
                    .any(|r| &r.0 == p && remote.contains_key(&r.1))
                {
                    quiet.insert(p.clone());
                }
            }
        }
        Ok((out, quiet))
    }

    /// Of `cands`, the note that reads most like the text with hash `sha` (at least half the same words), if any.
    fn most_like(
        &self,
        sha: Option<&String>,
        cands: &[String],
        text_of: impl Fn(&str) -> RResult<Option<Vec<u8>>>,
    ) -> Result<Option<String>, SyncError> {
        let Some(sha) = sha else { return Ok(None) };
        if cands.is_empty() || cands.len() > 20 {
            return Ok(None);
        }
        let old = match self.remote.blob(sha) {
            Ok(b) => b,
            Err(RemoteError::Other(_)) => return Ok(None),
            Err(e) => return Err(e.into()),
        };
        let old = String::from_utf8_lossy(&old).into_owned();
        if old.split_whitespace().count() < 3 {
            return Ok(None); // too short to tell one note from another
        }
        let mut best: Option<(f32, String)> = None;
        for c in cands {
            let text = match text_of(c) {
                Ok(Some(t)) => String::from_utf8_lossy(&t).into_owned(),
                Ok(None) | Err(RemoteError::Other(_)) => continue,
                Err(e) => return Err(e.into()),
            };
            let r = similar::TextDiff::from_words(old.as_str(), text.as_str()).ratio();
            if r >= 0.5 && best.as_ref().is_none_or(|b| r > b.0) {
                best = Some((r, c.clone()));
            }
        }
        Ok(best.map(|b| b.1))
    }

    /// Merges each renamed-and-edited note under its new name.
    fn merge_moves(
        &mut self,
        moves: &[Move],
        plan: &mut SyncPlan,
        base: &Shas,
        local: &BTreeMap<String, Scanned>,
        remote: &Shas,
        head: &str,
    ) -> Result<(), SyncError> {
        let me = self.me();
        let soft = |e: RemoteError| -> Result<(), SyncError> {
            match e {
                RemoteError::Other(_) => Ok(()),
                e => Err(e.into()),
            }
        };
        let head_at = match self.remote.commit_time(head) {
            Ok(t) => t,
            Err(e) => {
                soft(e)?;
                0
            }
        };
        for m in moves {
            // Ours: the text here (new name if renamed here, old name if edited here); theirs: GitHub's.
            let (our_path, their_path) = if m.here {
                (&m.new, &m.old)
            } else {
                (&m.old, &m.new)
            };
            let (Some(their_sha), Some(mine)) = (remote.get(their_path), local.get(our_path))
            else {
                continue;
            };
            let Some(ours) = self.local.read(our_path).map_err(SyncError::Local)? else {
                continue;
            };
            let theirs = self.remote.blob(their_sha)?;
            let base_text = match base.get(&m.old).map(|b| self.remote.blob(b)) {
                Some(Ok(b)) => Some(b),
                Some(Err(e)) => {
                    soft(e)?;
                    None
                }
                None => None,
            };
            let (remote_at, remote_dev) = match self.remote.last_edit(their_path) {
                Ok(Some((t, d))) => (if t > 0 { t } else { head_at }, d),
                Ok(None) => (head_at, String::new()),
                Err(e) => {
                    soft(e)?;
                    (head_at, String::new())
                }
            };
            let there = if remote_dev.trim().is_empty() || remote_dev == me {
                "another device".to_string()
            } else {
                remote_dev
            };
            let remote_later = remote_at > mine.mtime;
            let (first, second) = if remote_later {
                ((&theirs[..], there.as_str()), (&ours[..], me.as_str()))
            } else {
                ((&ours[..], me.as_str()), (&theirs[..], there.as_str()))
            };
            let out = base_text
                .as_deref()
                .and_then(|b| merge_file(&m.new, b, first, second));
            let merged: Vec<u8> = match &out {
                Some(o) => o.text.clone().into_bytes(),
                None if remote_later => theirs.clone(),
                None => ours.clone(),
            };
            let why = format!("before merging with {there}");
            if m.here {
                // The new name is here and goes to GitHub; the old name goes from GitHub quietly.
                if merged != ours {
                    self.local
                        .write(&m.new, &merged, &why, None)
                        .map_err(SyncError::Local)?;
                }
            } else {
                if merged == theirs {
                    plan.pull.push((m.new.clone(), their_sha.clone()));
                } else {
                    self.local
                        .write(&m.new, &merged, &why, None)
                        .map_err(SyncError::Local)?;
                    self.state.files.insert(
                        m.new.clone(),
                        FileRecord {
                            sha: their_sha.clone(),
                            mtime: -1,
                            size: -1,
                        },
                    );
                    plan.push.push(m.new.clone());
                }
                // The old name is gone on GitHub; here its text lives on in the merged note (and in the history).
                self.local.remove(&m.old, false).map_err(SyncError::Local)?;
                self.state.files.remove(&m.old);
                self.state.renames.remove(&m.old);
            }
            if base.get(&m.old) != Some(their_sha) {
                self.local
                    .keep(&m.new, &theirs, &format!("from {there}, before merging"));
            }
            let conflicts = out.as_ref().map(|o| o.conflicts).unwrap_or(1);
            let version = if conflicts > 0 {
                let (other, dev, at) = if remote_later {
                    (&ours, me.clone(), mine.mtime)
                } else {
                    (&theirs, there.clone(), remote_at)
                };
                self.keep_other(&m.new, other, &dev, at, &there, plan, out.is_none())
            } else {
                None
            };
            if base.get(&m.old) == Some(their_sha) {
                continue; // only renamed (outside the app): nothing came from the other device
            }
            self.stats.merged.push(MergeReport {
                path: m.new.clone(),
                with: there,
                how: out.as_ref().map(|o| o.how).unwrap_or(How::Words),
                conflicts,
                version,
            });
        }
        (self.env.save)(self.state);
        Ok(())
    }

    fn version_names(&self, note: &str) -> Vec<String> {
        let dir = format!("{}/", versions::dir(note));
        self.local
            .files()
            .unwrap_or_default()
            .into_iter()
            .filter(|f| f.path.starts_with(&dir))
            .filter_map(|f| self.local.read(&f.path).ok().flatten())
            .filter_map(|d| versions::name_of(&String::from_utf8_lossy(&d)))
            .collect()
    }

    fn keep_in_trash(&self, path: &str) -> Result<(), String> {
        if !self.settings.use_trash || in_trash(path) {
            return Ok(());
        }
        if let Some(data) = self.local.read(path)? {
            let to = self.copy_name(&trash_path(path), "");
            self.local.write(&to, &data, "before sync", None)?;
        }
        Ok(())
    }

    /// "a/b.md" + " (local copy)" → "a/b (local copy).md", then "a/b (local copy 2).md"…
    fn copy_name(&self, path: &str, label: &str) -> String {
        let slash = path.rfind('/').map(|i| i + 1).unwrap_or(0);
        let (stem, ext) = match path.rfind('.') {
            Some(d) if d > slash => (&path[..d], &path[d..]),
            _ => (path, ""),
        };
        let taken = |q: &str| self.local.exists(q) || self.on_github.contains(q);
        let first = format!("{stem}{label}{ext}");
        if !taken(&first) {
            return first;
        }
        let open = label.strip_suffix(')').unwrap_or(label);
        for i in 2.. {
            let name = if label.is_empty() {
                format!("{stem} ({i}){ext}")
            } else {
                format!("{stem}{open} {i}){ext}")
            };
            if !taken(&name) {
                return name;
            }
        }
        unreachable!()
    }
}

/// "a/b.md" → "a/b (2).md", "a/b (3).md"…, as the vault numbers names in the trash.
fn numbered_all(path: &str) -> impl Iterator<Item = String> + '_ {
    let slash = path.rfind('/').map(|i| i + 1).unwrap_or(0);
    let (stem, ext) = match path.rfind('.') {
        Some(d) if d > slash => (&path[..d], &path[d..]),
        _ => (path, ""),
    };
    (2..).map(move |n| format!("{stem} ({n}){ext}"))
}

fn plural(n: usize) -> &'static str {
    if n == 1 {
        ""
    } else {
        "s"
    }
}
