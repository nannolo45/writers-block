//! Backup and restore (Simple GitHub Sync 1.13.0, `src/backup.ts`): a copy of everything that is synced, kept in
//! one folder on GitHub (`_sync-backup/`) that the normal sync never touches. Each backup replaces the one before
//! (only what changed is sent). Restoring brings back what the backup holds: files missing here, and files that
//! differ (this device's text goes to the trash first). Nothing else is touched.

use crate::engine::{excluded, BACKUP_DIR, MAX_FILE_BYTES};
use crate::local::Local;
use crate::remote::{git_blob_sha, Addition, Remote, RemoteError};
use crate::state::Settings;
use crate::time::stamp;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

const CHUNK_FILES: usize = 40;
const CHUNK_BYTES: usize = 8 * 1024 * 1024;

fn marker() -> String {
    format!("{BACKUP_DIR}/_backup.json")
}

/// When the last backup was made, by which device, how many files (read from the backup itself, so it holds for
/// every device).
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct BackupInfo {
    pub at: i64,
    pub device: String,
    pub files: u64,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, Serialize)]
pub struct BackupDone {
    pub files: usize,
    pub updated: usize,
    pub removed: usize,
    pub at: i64,
    /// Not made: an automatic backup that would have removed most of the backup (something is wrong here).
    pub skipped: Option<String>,
}

/// One file the backup would put back: "new" (missing here) or "changed" (different here).
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct RestoreItem {
    pub path: String,
    pub kind: String,
}

fn err(e: RemoteError) -> String {
    e.to_string()
}

/// What the backup holds now: path (without the folder) → blob hash.
fn backup_map(remote: &dyn Remote, head: &str) -> Result<BTreeMap<String, String>, String> {
    let prefix = format!("{BACKUP_DIR}/");
    let m = marker();
    Ok(remote
        .tree(head)
        .map_err(err)?
        .into_iter()
        .filter(|e| e.path.starts_with(&prefix) && e.path != m)
        .map(|e| (e.path[prefix.len()..].to_string(), e.sha))
        .collect())
}

/// What is synced on this device: every file not left out, with its hash.
fn local_map(local: &dyn Local, settings: &Settings) -> Result<BTreeMap<String, String>, String> {
    let mut out = BTreeMap::new();
    for f in local.files()? {
        if excluded(settings, &f.path) || f.size > MAX_FILE_BYTES {
            continue;
        }
        if let Some(d) = local.read(&f.path)? {
            out.insert(f.path, git_blob_sha(&d));
        }
    }
    Ok(out)
}

pub fn info(remote: &dyn Remote) -> Result<Option<BackupInfo>, String> {
    let head = remote.head().map_err(err)?;
    let m = marker();
    let Some(e) = remote
        .tree(&head)
        .map_err(err)?
        .into_iter()
        .find(|e| e.path == m)
    else {
        return Ok(None);
    };
    let data = remote.blob(&e.sha).map_err(err)?;
    Ok(serde_json::from_slice::<BackupInfo>(&data).ok())
}

/// Makes a backup now. `manual`: asked for by hand (an automatic one never wipes most of an existing backup).
pub fn backup_now(
    local: &dyn Local,
    remote: &dyn Remote,
    settings: &Settings,
    now: i64,
    offset_min: i32,
    manual: bool,
) -> Result<BackupDone, String> {
    let device = if settings.device.trim().is_empty() {
        "this device".to_string()
    } else {
        settings.device.clone()
    };
    for attempt in 0..4 {
        let mut head = remote.head().map_err(err)?;
        let have = backup_map(remote, &head)?;
        let here = local_map(local, settings)?;
        if here.is_empty() {
            return Err("No files found on this device, so nothing was backed up.".into());
        }
        let adds: Vec<&String> = here
            .iter()
            .filter(|(p, sha)| have.get(*p) != Some(*sha))
            .map(|(p, _)| p)
            .collect();
        let dels: Vec<&String> = have.keys().filter(|p| !here.contains_key(*p)).collect();
        if !manual && have.len() > 10 && dels.len() * 2 > have.len() {
            return Ok(BackupDone {
                skipped: Some(format!(
                    "This device is missing {} of the {} files in the backup, so the automatic backup did not run. Check the vault, or make one by hand.",
                    dels.len(),
                    have.len()
                )),
                ..Default::default()
            });
        }
        // Commits of bounded size, like a normal sync.
        let mut chunks: Vec<(Vec<Addition>, Vec<String>)> = vec![(vec![], vec![])];
        let mut bytes = 0usize;
        for p in &adds {
            let Some(data) = local.read(p)? else { continue };
            let cur = chunks.last_mut().unwrap();
            let n = cur.0.len() + cur.1.len();
            if n > 0 && (bytes + data.len() > CHUNK_BYTES || n >= CHUNK_FILES) {
                chunks.push((vec![], vec![]));
                bytes = 0;
            }
            bytes += data.len();
            chunks.last_mut().unwrap().0.push(Addition {
                path: format!("{BACKUP_DIR}/{p}"),
                data,
            });
        }
        for p in &dels {
            let cur = chunks.last_mut().unwrap();
            if cur.0.len() + cur.1.len() >= CHUNK_FILES {
                chunks.push((vec![], vec![]));
            }
            chunks
                .last_mut()
                .unwrap()
                .1
                .push(format!("{BACKUP_DIR}/{p}"));
        }
        let info = BackupInfo {
            at: now,
            device: device.clone(),
            files: here.len() as u64,
        };
        chunks.last_mut().unwrap().0.push(Addition {
            path: marker(),
            data: serde_json::to_vec_pretty(&info).unwrap_or_default(),
        });
        let total = chunks.len();
        let mut stale = false;
        for (i, (a, d)) in chunks.iter().enumerate() {
            let part = if total > 1 {
                format!(" [part {}/{}]", i + 1, total)
            } else {
                String::new()
            };
            let headline = format!(
                "Backup from {device} on {} ({} updated, {} removed){part}",
                stamp(now, offset_min),
                adds.len(),
                dels.len()
            );
            let body = format!("Device: {device}\nFiles in backup: {}", here.len());
            match remote.commit(&head, &headline, &body, a, d) {
                Ok(h) => head = h,
                Err(RemoteError::Stale(_)) if attempt < 3 => {
                    stale = true; // the branch moved: look again
                    break;
                }
                Err(e) => return Err(err(e)),
            }
        }
        if stale {
            continue;
        }
        return Ok(BackupDone {
            files: here.len(),
            updated: adds.len(),
            removed: dels.len(),
            at: now,
            skipped: None,
        });
    }
    Err("GitHub kept changing while the backup was sent. Try again in a moment.".into())
}

/// What restoring the last backup would put back.
pub fn restore_plan(
    local: &dyn Local,
    remote: &dyn Remote,
    settings: &Settings,
) -> Result<Vec<RestoreItem>, String> {
    let head = remote.head().map_err(err)?;
    let have = backup_map(remote, &head)?;
    if have.is_empty() {
        return Err("There is no backup on GitHub yet.".into());
    }
    let here = local_map(local, settings)?;
    Ok(have
        .iter()
        .filter(|(p, _)| !excluded(settings, p))
        .filter_map(|(p, sha)| match here.get(p) {
            None => Some(RestoreItem {
                path: p.clone(),
                kind: "new".into(),
            }),
            Some(s) if s != sha => Some(RestoreItem {
                path: p.clone(),
                kind: "changed".into(),
            }),
            _ => None,
        })
        .collect())
}

/// Puts these files back from the last backup (this device's text of a changed one goes to the trash first).
/// Returns how many were restored, and the ones that could not be.
pub fn restore(
    local: &dyn Local,
    remote: &dyn Remote,
    settings: &Settings,
    paths: &[String],
) -> Result<(usize, Vec<(String, String)>), String> {
    let head = remote.head().map_err(err)?;
    let have = backup_map(remote, &head)?;
    let mut ok = 0;
    let mut failed = Vec::new();
    for p in paths {
        let Some(sha) = have.get(p) else { continue };
        let r = (|| -> Result<(), String> {
            let data = remote.blob(sha).map_err(err)?;
            if settings.use_trash {
                if let Some(old) = local.read(p)? {
                    if old != data && !crate::local::in_trash_already(local, p, &old) {
                        let to = crate::local::trash_names(p)
                            .find(|q| !local.exists(q))
                            .unwrap_or_else(|| format!("{}/{p}", wb_vault::TRASH));
                        local.write(&to, &old, "before restoring from the backup", None)?;
                    }
                }
            }
            local.write(p, &data, "before restoring from the backup", None)
        })();
        match r {
            Ok(()) => ok += 1,
            Err(e) => failed.push((p.clone(), e)),
        }
    }
    Ok((ok, failed))
}
