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
