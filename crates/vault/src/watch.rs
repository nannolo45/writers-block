//! Watching the vault for changes made outside the app (Obsidian, a sync, a file manager).
//!
//! Changes are gathered for a moment (`QUIET`) and sent once, so a program saving in several steps, or a sync
//! writing many files, is one change per file, not dozens. The app's own writes are reported too; the screen
//! ignores a change whose content it already has. On Android the watcher may miss changes on shared storage,
//! so the app also checks the vault again when it comes back to the front (PLAN, Phase 1).

use crate::store::Vault;
use notify::event::{ModifyKind, RenameMode};
use notify::{EventKind, RecursiveMode, Watcher as _};
use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::sync::mpsc;
use std::time::{Duration, Instant};

const QUIET: Duration = Duration::from_millis(200);

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Change {
    Created(String),
    Modified(String),
    Deleted(String),
    Renamed { from: String, to: String },
}

/// Stops watching when dropped.
pub struct Watcher {
    _inner: notify::RecommendedWatcher,
}

/// Starts watching `root`; `send` is called from a background thread.
pub fn watch(root: &Path, send: impl Fn(Change) + Send + 'static) -> Result<Watcher, String> {
    let vault = Vault::open(root).map_err(|e| e.0)?;
    let (tx, rx) = mpsc::channel::<notify::Event>();
    let mut inner = notify::recommended_watcher(move |r: notify::Result<notify::Event>| {
        if let Ok(e) = r {
            let _ = tx.send(e);
        }
    })
    .map_err(|e| e.to_string())?;
    inner
        .watch(root, RecursiveMode::Recursive)
        .map_err(|e| e.to_string())?;

    std::thread::spawn(move || {
        // path → what happened, in the order first seen; renames are kept as they come.
        let mut pending: BTreeMap<String, Change> = BTreeMap::new();
        let mut renames: Vec<Change> = Vec::new();
        let mut last = Instant::now();
        let mut rename_from: Option<PathBuf> = None;
        loop {
            match rx.recv_timeout(QUIET) {
                Ok(ev) => {
                    last = Instant::now();
                    gather(&vault, ev, &mut pending, &mut renames, &mut rename_from);
                }
                Err(mpsc::RecvTimeoutError::Timeout) => {}
                Err(mpsc::RecvTimeoutError::Disconnected) => return,
            }
            if (!pending.is_empty() || !renames.is_empty()) && last.elapsed() >= QUIET {
                for c in renames.drain(..) {
                    send(c);
                }
                for (_, c) in std::mem::take(&mut pending) {
                    send(c);
                }
            }
        }
    });
    Ok(Watcher { _inner: inner })
}

fn gather(
    vault: &Vault,
    ev: notify::Event,
    pending: &mut BTreeMap<String, Change>,
    renames: &mut Vec<Change>,
    rename_from: &mut Option<PathBuf>,
) {
    let rel = |p: &Path| vault.rel(p);
    let mut put = |path: String, c: Change| {
        // A file created then changed within the moment is still "created"; anything then deleted is "deleted".
        let merged = match (pending.get(&path), &c) {
            (Some(Change::Created(_)), Change::Modified(_)) => Change::Created(path.clone()),
            _ => c,
        };
        pending.insert(path, merged);
    };
    match ev.kind {
        EventKind::Create(_) => {
            for p in &ev.paths {
                if let Some(r) = rel(p) {
                    put(r.clone(), Change::Created(r));
                }
            }
        }
        EventKind::Remove(_) => {
            for p in &ev.paths {
                if let Some(r) = rel(p) {
                    put(r.clone(), Change::Deleted(r));
                }
            }
        }
        EventKind::Modify(ModifyKind::Name(mode)) => match mode {
            RenameMode::Both if ev.paths.len() == 2 => {
                match (rel(&ev.paths[0]), rel(&ev.paths[1])) {
                    (Some(from), Some(to)) => renames.push(Change::Renamed { from, to }),
                    // Moved in from a hidden name (a program's temporary file saved over a note): a change.
                    (None, Some(to)) => put(to.clone(), Change::Modified(to)),
                    (Some(from), None) => put(from.clone(), Change::Deleted(from)),
                    (None, None) => {}
                }
            }
            RenameMode::From => {
                *rename_from = ev.paths.first().cloned();
            }
            RenameMode::To => {
                let to = ev.paths.first().and_then(|p| rel(p));
                let from = rename_from.take().and_then(|p| rel(&p));
                match (from, to) {
                    (Some(from), Some(to)) => renames.push(Change::Renamed { from, to }),
                    (None, Some(to)) => put(to.clone(), Change::Modified(to)),
                    (Some(from), None) => put(from.clone(), Change::Deleted(from)),
                    (None, None) => {}
                }
            }
            _ => {
                for p in &ev.paths {
                    if let Some(r) = rel(p) {
                        let c = if p.exists() {
                            Change::Modified(r.clone())
                        } else {
                            Change::Deleted(r.clone())
                        };
                        put(r, c);
                    }
                }
            }
        },
        EventKind::Modify(ModifyKind::Metadata(_)) | EventKind::Access(_) => {}
        EventKind::Modify(_) | EventKind::Any | EventKind::Other => {
            for p in &ev.paths {
                if p.is_dir() {
                    continue;
                }
                if let Some(r) = rel(p) {
                    put(r.clone(), Change::Modified(r));
                }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::{Arc, Mutex};

    fn wait_for(seen: &Arc<Mutex<Vec<Change>>>, pred: impl Fn(&[Change]) -> bool) -> bool {
        for _ in 0..50 {
            if pred(&seen.lock().unwrap()) {
                return true;
            }
            std::thread::sleep(Duration::from_millis(100));
        }
        false
    }

    #[test]
    fn changes_from_outside_are_reported_once_and_dot_names_ignored() {
        let dir = std::env::temp_dir().join(format!("wb-watch-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("Racconti")).unwrap();
        std::fs::create_dir_all(dir.join(".obsidian")).unwrap();
        let seen = Arc::new(Mutex::new(Vec::new()));
        let s2 = seen.clone();
        let _w = watch(&dir, move |c| s2.lock().unwrap().push(c)).unwrap();
        std::thread::sleep(Duration::from_millis(100));

        std::fs::write(dir.join("Racconti/nota.md"), "uno").unwrap();
        std::fs::write(dir.join("Racconti/nota.md"), "uno due").unwrap();
        std::fs::write(dir.join(".obsidian/workspace.json"), "{}").unwrap();
        assert!(wait_for(&seen, |s| s
            .iter()
            .any(|c| *c == Change::Created("Racconti/nota.md".into()))));
        std::thread::sleep(Duration::from_millis(400));
        {
            let s = seen.lock().unwrap();
            assert_eq!(
                s.iter()
                    .filter(|c| matches!(c, Change::Created(p) | Change::Modified(p) if p == "Racconti/nota.md"))
                    .count(),
                1,
                "{s:?}"
            );
            assert!(!s.iter().any(|c| format!("{c:?}").contains(".obsidian")));
        }

        std::fs::rename(dir.join("Racconti/nota.md"), dir.join("Racconti/altra.md")).unwrap();
        assert!(wait_for(&seen, |s| s.iter().any(|c| matches!(c,
            Change::Renamed { to, .. } if to == "Racconti/altra.md")
            || *c == Change::Created("Racconti/altra.md".into()))));

        std::fs::remove_file(dir.join("Racconti/altra.md")).unwrap();
        assert!(wait_for(&seen, |s| s
            .iter()
            .any(|c| *c == Change::Deleted("Racconti/altra.md".into()))));
        std::fs::remove_dir_all(&dir).unwrap();
    }
}
