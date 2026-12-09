//! What a device knows about every file of the vault: its manifest. A file is known by an id that stays the same
//! when it is renamed, so a rename on one device and an edit on another meet in the same entry and both are kept.

use super::stamp::Stamp;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap};

/// How many earlier versions an entry remembers, to find the version two devices last had in common.
pub const PAST: usize = 24;

/// One version of a file.
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Version {
    pub stamp: Stamp,
    pub path: String,
    /// The content's hash (`hash`); `None`: the file was deleted.
    pub hash: Option<String>,
    /// The name of the device that made this version, and when (ms). Used for the markings of a merge and to put
    /// the later edit first; never to decide which version wins.
    pub by: String,
    pub at: i64,
}

impl Version {
    /// The same path and the same content.
    pub fn same_state(&self, other: &Version) -> bool {
        self.path == other.path && self.hash == other.hash
    }
    pub fn live(&self) -> bool {
        self.hash.is_some()
    }
    /// For putting the later edit first, the same way on every device.
    pub fn later_than(&self, other: &Version) -> bool {
        (self.at, &self.by, self.stamp.key()) > (other.at, &other.by, other.stamp.key())
    }
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Entry {
    pub cur: Version,
    /// Earlier versions, newest first, at most `PAST`.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub past: Vec<Version>,
}

impl Entry {
    pub fn new(cur: Version) -> Entry {
        Entry { cur, past: vec![] }
    }

    /// This version and the earlier ones.
    pub fn lineage(&self) -> impl Iterator<Item = &Version> {
        std::iter::once(&self.cur).chain(self.past.iter())
    }

    /// A new version made on this device: the current one becomes the newest earlier version.
    pub fn advance(&mut self, next: Version) {
        let old = std::mem::replace(&mut self.cur, next);
        self.past.insert(0, old);
        self.past.truncate(PAST);
    }
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Manifest {
    /// The device whose manifest this is (its id).
    pub device: String,
    /// Every file this device knows of, deleted ones included, by id.
    pub files: BTreeMap<String, Entry>,
}

impl Manifest {
    /// The id of each file that exists, by path.
    pub fn live_paths(&self) -> HashMap<String, String> {
        self.files
            .iter()
            .filter(|(_, e)| e.cur.live())
            .map(|(id, e)| (e.cur.path.clone(), id.clone()))
            .collect()
    }

    /// Forgets files deleted before `before` (ms): a device that comes back after longer than that sends them
    /// again as new files, which is safe (nothing is lost, the deletion is undone).
    pub fn forget_deleted(&mut self, before: i64) {
        self.files.retain(|_, e| e.cur.live() || e.cur.at >= before);
    }
}

/// The hash a file's content is known by: SHA-256, in hex.
pub fn hash(data: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(data)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn hashes_and_lineage() {
        assert_eq!(
            hash(b"hello\n"),
            "5891b5b522d5df086d0ff0b110fbd9d21bb4fc7163af34d08286a2e846f6be03"
        );
        let v = |n: u64| Version {
            stamp: Stamp(BTreeMap::from([("L".to_string(), n)])),
            path: "a.md".into(),
            hash: Some(n.to_string()),
            by: "Laptop".into(),
            at: n as i64,
        };
        let mut e = Entry::new(v(1));
        for n in 2..40 {
            e.advance(v(n));
        }
        assert_eq!(e.past.len(), PAST);
        assert_eq!(e.lineage().next().unwrap().stamp.get("L"), 39);
        assert!(v(3).later_than(&v(2)));
    }
}
