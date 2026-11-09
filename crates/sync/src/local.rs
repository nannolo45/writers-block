//! This device's side of a sync: the vault (`VaultLocal`), or a simulated device in tests.
//!
//! Every write goes through `wb_vault` (PLAN, section 4, rule 2): safe writes, the old content handed to the local
//! history first, deletions into `_trash/`.

use std::path::Path;
use std::sync::Arc;
use wb_vault::{Keeper, Kind, Vault};

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct LocalFile {
    pub path: String,
    pub size: u64,
    pub mtime: i64,
}

pub trait Local {
    /// Every file of the vault (names starting with `.` are never listed).
    fn files(&self) -> Result<Vec<LocalFile>, String>;
    fn read(&self, path: &str) -> Result<Option<Vec<u8>>, String>;
    /// Writes the whole file safely, making folders as needed; the old content goes to the history with `reason`.
    /// `mtime`: the time to give the file (when it was written on the other device), if known.
    fn write(
        &self,
        path: &str,
        data: &[u8],
        reason: &str,
        mtime: Option<i64>,
    ) -> Result<(), String>;
    fn stat(&self, path: &str) -> Option<(u64, i64)>;
    fn exists(&self, path: &str) -> bool;
    /// Removes a file. `to_trash`: moved into `_trash/` (when the same text is already there, it is not copied
    /// twice); otherwise it goes for good, after its content went to the history (a rename: the text lives on).
    fn remove(&self, path: &str, to_trash: bool) -> Result<(), String>;
    /// Renames a file or a folder; never overwrites. Returns the new path.
    fn rename(&self, from: &str, to: &str) -> Result<String, String>;
    /// Keeps a text in this device's history without writing it anywhere (the other device's text before a merge).
    fn keep(&self, path: &str, data: &[u8], reason: &str);
}

/// "_trash/a/b.md", then "_trash/a/b (2).md"… : the places a copy of `path` may sit in the trash.
pub fn trash_names(path: &str) -> impl Iterator<Item = String> {
    let first = format!("{}/{path}", wb_vault::TRASH);
    let slash = first.rfind('/').map(|i| i + 1).unwrap_or(0);
    let (stem, ext) = match first.rfind('.') {
        Some(d) if d > slash => (first[..d].to_string(), first[d..].to_string()),
        _ => (first.clone(), String::new()),
    };
    std::iter::once(first).chain((2..=20).map(move |n| format!("{stem} ({n}){ext}")))
}

/// Is this very text already in the trash under the file's name (or a numbered one)?
pub fn in_trash_already(local: &dyn Local, path: &str, data: &[u8]) -> bool {
    trash_names(path)
        .take_while(|q| local.exists(q))
        .any(|q| local.read(&q).ok().flatten().as_deref() == Some(data))
}

/// The real vault.
pub struct VaultLocal<'a> {
    pub vault: &'a Vault,
    pub keeper: Option<Arc<dyn Keeper>>,
}

fn set_mtime(path: &Path, ms: i64) {
    if ms <= 0 {
        return;
    }
    let t = std::time::UNIX_EPOCH + std::time::Duration::from_millis(ms as u64);
    if let Ok(f) = std::fs::OpenOptions::new().write(true).open(path) {
        let _ = f.set_modified(t);
    }
}

impl Local for VaultLocal<'_> {
    fn files(&self) -> Result<Vec<LocalFile>, String> {
        Ok(self
            .vault
            .list("", true)
            .map_err(|e| e.0)?
            .into_iter()
            .filter(|e| e.kind == Kind::File)
            .map(|e| LocalFile {
                path: e.path,
                size: e.size,
                mtime: e.mtime,
            })
            .collect())
    }
    fn read(&self, path: &str) -> Result<Option<Vec<u8>>, String> {
        self.vault.read(path).map_err(|e| e.0)
    }
    fn write(
        &self,
        path: &str,
        data: &[u8],
        reason: &str,
        mtime: Option<i64>,
    ) -> Result<(), String> {
        self.vault
            .write_because(path, data, reason)
            .map_err(|e| e.0)?;
        if let (Some(ms), Ok(abs)) = (mtime, self.vault.abs(path)) {
            set_mtime(&abs, ms);
        }
        Ok(())
    }
    fn stat(&self, path: &str) -> Option<(u64, i64)> {
        self.vault
            .stat(path)
            .ok()
            .flatten()
            .filter(|e| e.kind == Kind::File)
            .map(|e| (e.size, e.mtime))
    }
    fn exists(&self, path: &str) -> bool {
        self.vault.stat(path).ok().flatten().is_some()
    }
    fn remove(&self, path: &str, to_trash: bool) -> Result<(), String> {
        let Some(old) = self.read(path)? else {
            return Ok(());
        };
        let kept = to_trash && in_trash_already(self, path, &old);
        if to_trash && !kept {
            return self.vault.trash(path).map(|_| ()).map_err(|e| e.0);
        }
        self.keep(
            path,
            &old,
            if kept {
                "before sync deleted it (a copy is in the trash)"
            } else {
                "before sync moved it"
            },
        );
        let abs = self.vault.abs(path).map_err(|e| e.0)?;
        std::fs::remove_file(abs).map_err(|e| format!("{path}: {e}"))
    }
    fn rename(&self, from: &str, to: &str) -> Result<String, String> {
        self.vault.rename(from, to).map_err(|e| e.0)
    }
    fn keep(&self, path: &str, data: &[u8], reason: &str) {
        if let Some(k) = &self.keeper {
            k.keep(self.vault.root(), path, data, reason);
        }
    }
}
