//! The other side of a sync: GitHub (`crate::github`), or the simulator's GitHub in tests.

use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct TreeEntry {
    pub path: String,
    /// Git blob hash.
    pub sha: String,
    pub size: u64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum RemoteError {
    /// The branch moved between reading it and committing: run the pass again.
    Stale(String),
    /// Our record of the repository was wrong (a deletion of a file that is not there): read it again and retry.
    StaleRecord(String),
    /// The token was refused, or it may not do this. Retrying does not help.
    Denied(String),
    /// No connection, or GitHub did not answer in time.
    Offline(String),
    Other(String),
}

impl fmt::Display for RemoteError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            RemoteError::Stale(s)
            | RemoteError::StaleRecord(s)
            | RemoteError::Denied(s)
            | RemoteError::Other(s) => f.write_str(s),
            RemoteError::Offline(_) => f.write_str("Can't reach GitHub (offline?)."),
        }
    }
}

impl std::error::Error for RemoteError {}

pub type RResult<T> = Result<T, RemoteError>;

/// One added or changed file in a commit.
#[derive(Debug, Clone)]
pub struct Addition {
    pub path: String,
    pub data: Vec<u8>,
}

/// What a sync needs from GitHub. Every call may fail; the engine decides what a failure means.
pub trait Remote {
    /// The commit at the tip of the branch.
    fn head(&self) -> RResult<String>;
    /// Every file (blob) of a commit.
    fn tree(&self, commit: &str) -> RResult<Vec<TreeEntry>>;
    fn blob(&self, sha: &str) -> RResult<Vec<u8>>;
    /// One commit with all these changes on top of `expected`; `Stale` when the branch is no longer there.
    fn commit(
        &self,
        expected: &str,
        headline: &str,
        body: &str,
        adds: &[Addition],
        dels: &[String],
    ) -> RResult<String>;
    /// The latest commit that touched a file: when (ms) and which device made it (from the commit's
    /// "Device:" line).
    fn last_edit(&self, path: &str) -> RResult<Option<(i64, String)>>;
    /// When a commit was made, ms.
    fn commit_time(&self, commit: &str) -> RResult<i64>;
    /// The messages of the commits after `from` up to `to`, newest first (for the renames they record).
    fn messages_between(&self, from: &str, to: &str) -> RResult<Vec<String>>;
}

/// How a sync records a rename in its commit message: "Renamed: old → new", one per line.
pub fn rename_line(from: &str, to: &str) -> String {
    format!("Renamed: {from} → {to}")
}

/// The renames recorded in commit messages, oldest first, chained ("a → b" then "b → c" gives "a → c").
pub fn renames_in(messages: &[String]) -> Vec<(String, String)> {
    let mut out: Vec<(String, String)> = Vec::new();
    for m in messages.iter().rev() {
        for l in m.lines() {
            if let Some((a, b)) = l
                .strip_prefix("Renamed: ")
                .and_then(|r| r.split_once(" → "))
            {
                let (a, b) = (a.trim().to_string(), b.trim().to_string());
                let mut chained = false;
                for x in out.iter_mut() {
                    if x.1 == a {
                        x.1 = b.clone();
                        chained = true;
                    }
                }
                if !chained && !out.iter().any(|x| x.0 == a) {
                    out.push((a, b));
                }
            }
        }
    }
    out.retain(|x| x.0 != x.1);
    out
}

/// Git's hash of a file's bytes, the same GitHub reports.
pub fn git_blob_sha(data: &[u8]) -> String {
    use sha1::{Digest, Sha1};
    let mut h = Sha1::new();
    h.update(format!("blob {}\0", data.len()).as_bytes());
    h.update(data);
    h.finalize().iter().map(|b| format!("{b:02x}")).collect()
}

#[cfg(test)]
mod tests {
    #[test]
    fn renames_from_messages() {
        let msgs = vec![
            "Sync\nDevice: Laptop\nRenamed: b.md → c.md".to_string(),
            "Sync\nDevice: Laptop\nRenamed: a.md → b.md\nRenamed: x.md → y.md".to_string(),
        ];
        assert_eq!(
            super::renames_in(&msgs),
            vec![
                ("a.md".to_string(), "c.md".to_string()),
                ("x.md".to_string(), "y.md".to_string())
            ]
        );
    }
    #[test]
    fn blob_sha_matches_git() {
        // `printf 'hello\n' | git hash-object --stdin`
        assert_eq!(
            super::git_blob_sha(b"hello\n"),
            "ce013625030ba8dba906f756967f9e9ca394464a"
        );
        assert_eq!(
            super::git_blob_sha(b""),
            "e69de29bb2d1d6434b8b29ae775ad8c2e48c5391"
        );
    }
}
