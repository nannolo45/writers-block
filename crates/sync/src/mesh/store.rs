//! Where contents are kept.
//!
//! - `Blobs`: this device's own store of file contents by hash, in the app's data folder (never in the vault). It
//!   holds the versions a merge may need as its base.
//! - `Store`: the storage folder (Nextcloud, WebDAV, S3-style, a folder on disk), a peer that runs no code. Its
//!   layout lets no two devices ever write the same file: `blobs/<hash>` never changes once written, and
//!   `manifests/<device>` is written only by that device.

use super::manifest::hash;
use std::cell::RefCell;
use std::collections::BTreeMap;
use std::fmt;
use std::path::PathBuf;

pub trait Blobs {
    fn get(&self, hash: &str) -> Option<Vec<u8>>;
    /// Keeps `data`; returns its hash.
    fn put(&self, data: &[u8]) -> String;
    fn has(&self, hash: &str) -> bool {
        self.get(hash).is_some()
    }
}

/// Contents kept in memory (tests and the simulator).
#[derive(Default)]
pub struct MemBlobs(pub RefCell<BTreeMap<String, Vec<u8>>>);

impl Blobs for MemBlobs {
    fn get(&self, h: &str) -> Option<Vec<u8>> {
        self.0.borrow().get(h).cloned()
    }
    fn put(&self, data: &[u8]) -> String {
        let h = hash(data);
        self.0
            .borrow_mut()
            .entry(h.clone())
            .or_insert_with(|| data.to_vec());
        h
    }
    fn has(&self, h: &str) -> bool {
        self.0.borrow().contains_key(h)
    }
}

/// Contents kept as files in a folder, `<hash[..2]>/<hash>`.
pub struct DirBlobs(pub PathBuf);

impl DirBlobs {
    fn at(&self, h: &str) -> Option<PathBuf> {
        (h.len() > 2 && h.chars().all(|c| c.is_ascii_hexdigit()))
            .then(|| self.0.join(&h[..2]).join(h))
    }
}

impl Blobs for DirBlobs {
    fn get(&self, h: &str) -> Option<Vec<u8>> {
        std::fs::read(self.at(h)?).ok()
    }
    fn put(&self, data: &[u8]) -> String {
        let h = hash(data);
        if let Some(p) = self.at(&h) {
            if !p.exists() {
                if let Some(dir) = p.parent() {
                    let _ = std::fs::create_dir_all(dir);
                }
                let tmp = p.with_extension("tmp");
                if std::fs::write(&tmp, data).is_ok() {
                    let _ = std::fs::rename(&tmp, &p);
                }
            }
        }
        h
    }
    fn has(&self, h: &str) -> bool {
        self.at(h).is_some_and(|p| p.exists())
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum PeerError {
    /// No connection, or the peer stopped answering: try again later.
    Offline(String),
    /// The password or the login was refused.
    Denied(String),
    /// What came back is not what was asked for (a content whose hash does not match, a manifest that does not
    /// read): nothing of it is used.
    Bad(String),
    Other(String),
}

impl fmt::Display for PeerError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            PeerError::Offline(s) => write!(f, "Can't reach it ({s})."),
            PeerError::Denied(s) | PeerError::Bad(s) | PeerError::Other(s) => f.write_str(s),
        }
    }
}

impl std::error::Error for PeerError {}

/// A storage folder: whole files by key ("blobs/…", "manifests/…").
pub trait Store {
    fn get(&self, key: &str) -> Result<Option<Vec<u8>>, PeerError>;
    fn put(&self, key: &str, data: &[u8]) -> Result<(), PeerError>;
    /// The keys under `prefix`.
    fn list(&self, prefix: &str) -> Result<Vec<String>, PeerError>;
    fn delete(&self, key: &str) -> Result<(), PeerError>;
    /// The name `key` is stored under, as `list` gives it (an encrypted folder hides contents' hashes).
    fn name(&self, key: &str) -> String {
        key.to_string()
    }
}

/// A storage folder in memory (the simulator).
#[derive(Default)]
pub struct MemStore {
    pub files: RefCell<BTreeMap<String, Vec<u8>>>,
}

impl Store for MemStore {
    fn get(&self, key: &str) -> Result<Option<Vec<u8>>, PeerError> {
        Ok(self.files.borrow().get(key).cloned())
    }
    fn put(&self, key: &str, data: &[u8]) -> Result<(), PeerError> {
        self.files.borrow_mut().insert(key.into(), data.to_vec());
        Ok(())
    }
    fn list(&self, prefix: &str) -> Result<Vec<String>, PeerError> {
        Ok(self
            .files
            .borrow()
            .keys()
            .filter(|k| k.starts_with(prefix))
            .cloned()
            .collect())
    }
    fn delete(&self, key: &str) -> Result<(), PeerError> {
        self.files.borrow_mut().remove(key);
        Ok(())
    }
}

/// A storage folder on disk (a USB stick, a folder another program syncs, and tests).
pub struct DirStore(pub PathBuf);

impl DirStore {
    fn at(&self, key: &str) -> Result<PathBuf, PeerError> {
        if key
            .split('/')
            .any(|s| s.is_empty() || s == "." || s == "..")
        {
            return Err(PeerError::Bad(format!("Not a storage key: {key}")));
        }
        Ok(self.0.join(key))
    }
}

fn io(e: std::io::Error) -> PeerError {
    PeerError::Other(e.to_string())
}

impl Store for DirStore {
    fn get(&self, key: &str) -> Result<Option<Vec<u8>>, PeerError> {
        match std::fs::read(self.at(key)?) {
            Ok(d) => Ok(Some(d)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) => Err(io(e)),
        }
    }
    fn put(&self, key: &str, data: &[u8]) -> Result<(), PeerError> {
        let p = self.at(key)?;
        if let Some(dir) = p.parent() {
            std::fs::create_dir_all(dir).map_err(io)?;
        }
        let tmp = p.with_extension("partial");
        std::fs::write(&tmp, data).map_err(io)?;
        std::fs::rename(&tmp, &p).map_err(io)
    }
    fn list(&self, prefix: &str) -> Result<Vec<String>, PeerError> {
        let dir = prefix.trim_end_matches('/');
        let rd = match std::fs::read_dir(self.0.join(dir)) {
            Ok(rd) => rd,
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Ok(vec![]),
            Err(e) => return Err(io(e)),
        };
        let mut out = vec![];
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if e.path().is_file() && !name.ends_with(".partial") {
                out.push(format!("{dir}/{name}"));
            }
        }
        out.sort();
        Ok(out)
    }
    fn delete(&self, key: &str) -> Result<(), PeerError> {
        match std::fs::remove_file(self.at(key)?) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => Err(io(e)),
            _ => Ok(()),
        }
    }
}
