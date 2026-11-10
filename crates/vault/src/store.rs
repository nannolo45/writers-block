//! The vault on disk: every read and write of the app goes through here (PLAN, section 4, rule 2).
//!
//! The same promises as the TypeScript `Platform` (packages/core/src/platform.ts) and its `MemoryPlatform`:
//! - a write is never partial: the new text goes to a temporary file next to the note, is flushed to the disk,
//!   then renamed over the old one, so a crash leaves either the old note or the new one, never half of each;
//! - before a note is overwritten, its old content is handed to the `Keeper` (the local history);
//! - a rename never overwrites anything;
//! - deleting moves to `_trash/` under the same path, never destroys;
//! - names Windows cannot store get look-alike characters when the app creates or renames on Windows.
//!
//! Paths are vault-relative, with `/`: "Racconti/Il faro.md". Anything starting with `.` (`.obsidian`, `.git`,
//! the app's own temporary files) is left out of listings.

use crate::names;
use std::fmt;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Arc;
use std::time::UNIX_EPOCH;

pub const TRASH: &str = "_trash";

/// An error in words the screen can show as it is.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct VaultError(pub String);

impl fmt::Display for VaultError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.0)
    }
}
impl std::error::Error for VaultError {}

pub type Result<T> = std::result::Result<T, VaultError>;

fn err(s: impl Into<String>) -> VaultError {
    VaultError(s.into())
}

fn io(path: &str, e: std::io::Error) -> VaultError {
    match e.kind() {
        std::io::ErrorKind::PermissionDenied => err(format!("Not allowed to change {path}.")),
        std::io::ErrorKind::NotFound => err(format!("{path} is not there any more.")),
        _ => err(format!("{path}: {e}")),
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kind {
    File,
    Folder,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    pub path: String,
    pub kind: Kind,
    /// Bytes (0 for folders).
    pub size: u64,
    /// Last change on this device, ms since 1970.
    pub mtime: i64,
    /// When the file was made, ms since 1970, where the file system knows it (otherwise its last change).
    pub ctime: i64,
}

/// Receives a note's old content just before it is overwritten or replaced (the local history).
pub trait Keeper: Send + Sync {
    fn keep(&self, vault: &Path, path: &str, old: &[u8], reason: &str);
}

/// What a write did.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Written {
    /// A new file.
    Created,
    /// The file had other content; the old content went to the keeper.
    Changed,
    /// The file already held exactly this; nothing was written.
    Same,
}

pub struct Vault {
    root: PathBuf,
    keeper: Option<Arc<dyn Keeper>>,
    /// True on Windows: new names are made storable there. A flag so tests can try both on any machine.
    windows_names: bool,
}

/// Checks a vault path: not empty, no leading or trailing `/`, no `\`, no empty, `.` or `..` parts.
pub fn check(path: &str) -> Result<&str> {
    let bad = path.is_empty()
        || path.starts_with('/')
        || path.ends_with('/')
        || path.contains('\\')
        || path
            .split('/')
            .any(|p| p.is_empty() || p == "." || p == "..");
    if bad {
        Err(err(format!("Not a vault path: {path:?}")))
    } else {
        Ok(path)
    }
}

fn parent_of(path: &str) -> &str {
    path.rfind('/').map(|i| &path[..i]).unwrap_or("")
}

fn hidden_name(name: &str) -> bool {
    name.starts_with('.')
}

/// When the file was made (birth time), or its last change where the file system does not keep one.
fn created(m: &std::fs::Metadata) -> i64 {
    m.created()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or_else(|| millis(m))
}

fn millis(m: &std::fs::Metadata) -> i64 {
    m.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// "a/b.md" with n → "a/b (n).md"; "a/folder" → "a/folder (n)".
fn numbered(path: &str, n: u32) -> String {
    let slash = path.rfind('/').map(|i| i + 1).unwrap_or(0);
    match path.rfind('.') {
        Some(dot) if dot > slash => format!("{} ({n}){}", &path[..dot], &path[dot..]),
        _ => format!("{path} ({n})"),
    }
}

impl Vault {
    /// Opens the vault at `root`, which must be an existing folder.
    pub fn open(root: impl Into<PathBuf>) -> Result<Vault> {
        let root = root.into();
        if !root.is_dir() {
            return Err(err(format!(
                "{} is not a folder, or the app may not read it yet.",
                root.display()
            )));
        }
        Ok(Vault {
            root,
            keeper: None,
            windows_names: cfg!(windows),
        })
    }

    pub fn with_keeper(mut self, keeper: Arc<dyn Keeper>) -> Vault {
        self.keeper = Some(keeper);
        self
    }

    /// For tests: behave as on Windows (or not) whatever this machine is.
    pub fn with_windows_names(mut self, on: bool) -> Vault {
        self.windows_names = on;
        self
    }

    pub fn root(&self) -> &Path {
        &self.root
    }

    /// The absolute path of a vault path.
    pub fn abs(&self, path: &str) -> Result<PathBuf> {
        check(path)?;
        Ok(path.split('/').fold(self.root.clone(), |p, s| p.join(s)))
    }

    fn exists(&self, path: &str) -> bool {
        self.abs(path)
            .map(|p| p.symlink_metadata().is_ok())
            .unwrap_or(false)
    }

    /// True when the folder holds an entry with exactly this name, capitals included.
    fn exact_name_exists(&self, path: &str) -> bool {
        let Ok(abs) = self.abs(path) else {
            return false;
        };
        let (Some(dir), Some(name)) = (abs.parent(), abs.file_name()) else {
            return false;
        };
        std::fs::read_dir(dir)
            .map(|es| es.flatten().any(|e| e.file_name() == name))
            .unwrap_or(false)
    }

    /// A name this device can store: unchanged except on Windows.
    fn storable(&self, path: &str) -> String {
        if self.windows_names {
            names::safe_path(path)
        } else {
            path.to_string()
        }
    }

    pub fn read(&self, path: &str) -> Result<Option<Vec<u8>>> {
        let p = self.abs(path)?;
        match std::fs::read(&p) {
            Ok(b) => Ok(Some(b)),
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
            Err(e) if p.is_dir() => Err(err(format!("{path} is a folder: {e}"))),
            Err(e) => Err(io(path, e)),
        }
    }

    pub fn read_text(&self, path: &str) -> Result<Option<String>> {
        Ok(self
            .read(path)?
            .map(|b| String::from_utf8_lossy(&b).into_owned()))
    }

    pub fn stat(&self, path: &str) -> Result<Option<Entry>> {
        let p = self.abs(path)?;
        Ok(std::fs::metadata(&p).ok().map(|m| Entry {
            path: path.to_string(),
            kind: if m.is_dir() { Kind::Folder } else { Kind::File },
            size: if m.is_dir() { 0 } else { m.len() },
            mtime: millis(&m),
            ctime: created(&m),
        }))
    }

    /// Writes the whole file safely (see the module's notes). Folders are made as needed.
    pub fn write(&self, path: &str, bytes: &[u8]) -> Result<Written> {
        self.write_because(path, bytes, "before saving")
    }

    /// As `write`, with the reason the old content is kept ("before saving", "before recovery"…).
    pub fn write_because(&self, path: &str, bytes: &[u8], reason: &str) -> Result<Written> {
        let target = self.abs(path)?;
        if target.is_dir() {
            return Err(err(format!("A folder is already there: {path}")));
        }
        let old = self.read(path)?;
        if old.as_deref() == Some(bytes) {
            return Ok(Written::Same);
        }
        if let (Some(old), Some(k)) = (&old, &self.keeper) {
            k.keep(&self.root, path, old, reason);
        }
        let dir = target.parent().unwrap_or(&self.root).to_path_buf();
        std::fs::create_dir_all(&dir).map_err(|e| io(parent_of(path), e))?;
        let name = target
            .file_name()
            .map(|n| n.to_string_lossy().into_owned())
            .unwrap_or_default();
        let tmp = dir.join(format!(".{name}.wb-{}.tmp", std::process::id()));
        let result = (|| -> std::io::Result<()> {
            let mut f = std::fs::File::create(&tmp)?;
            f.write_all(bytes)?;
            f.sync_all()?;
            drop(f);
            // On Windows this replaces the old file too (MoveFileEx with REPLACE_EXISTING).
            std::fs::rename(&tmp, &target)?;
            #[cfg(unix)]
            if let Ok(d) = std::fs::File::open(&dir) {
                let _ = d.sync_all();
            }
            Ok(())
        })();
        if let Err(e) = result {
            let _ = std::fs::remove_file(&tmp);
            return Err(io(path, e));
        }
        Ok(if old.is_some() {
            Written::Changed
        } else {
            Written::Created
        })
    }

    /// Makes a new file without touching any other: when the name is taken (or not storable on Windows),
    /// a free one is used ("Untitled (2).md"). Returns the path written.
    pub fn create(&self, path: &str, bytes: &[u8]) -> Result<String> {
        check(path)?;
        let want = self.storable(path);
        let mut p = want.clone();
        let mut n = 2;
        while self.exists(&p) {
            p = numbered(&want, n);
            n += 1;
        }
        self.write(&p, bytes)?;
        Ok(p)
    }

    /// Makes a folder (and the ones above it). Returns its path, which on Windows may be storable look-alikes.
    pub fn mkdir(&self, path: &str) -> Result<String> {
        check(path)?;
        let p = self.storable(path);
        if self.abs(&p)?.is_file() {
            return Err(err(format!("A note is already there: {p}")));
        }
        std::fs::create_dir_all(self.abs(&p)?).map_err(|e| io(&p, e))?;
        Ok(p)
    }

    /// Renames or moves a file or folder. Never overwrites: fails if the new name is taken. Returns the new path
    /// (on Windows, with look-alike characters where needed).
    pub fn rename(&self, from: &str, to: &str) -> Result<String> {
        check(from)?;
        check(to)?;
        let to = self.storable(to);
        if from == to {
            return Ok(to);
        }
        let a = self.abs(from)?;
        let b = self.abs(&to)?;
        if a.symlink_metadata().is_err() {
            return Err(err(format!("No such file or folder: {from}")));
        }
        // A rename that only changes capitals is allowed: on Windows the new name "exists" because it is the same
        // file. On Linux a file with exactly that name may really be there, and then it is refused.
        let only_capitals =
            from.to_lowercase() == to.to_lowercase() && !self.exact_name_exists(&to);
        if self.exists(&to) && !only_capitals {
            return Err(err(format!("Already exists: {to}")));
        }
        if a.is_dir() && to.starts_with(&format!("{from}/")) {
            return Err(err(format!(
                "Cannot move a folder into itself: {from} → {to}"
            )));
        }
        if let Some(dir) = b.parent() {
            std::fs::create_dir_all(dir).map_err(|e| io(parent_of(&to), e))?;
        }
        std::fs::rename(&a, &b).map_err(|e| io(from, e))?;
        Ok(to)
    }

    /// Moves a file or folder to `_trash/`, under its own path; a number is added when that place is taken.
    /// Returns where it went.
    pub fn trash(&self, path: &str) -> Result<String> {
        check(path)?;
        if path == TRASH || path.starts_with(&format!("{TRASH}/")) {
            return Err(err(format!("Already in the trash: {path}")));
        }
        if !self.exists(path) {
            return Err(err(format!("No such file or folder: {path}")));
        }
        let want = format!("{TRASH}/{path}");
        let mut to = want.clone();
        let mut n = 2;
        while self.exists(&to) {
            to = numbered(&want, n);
            n += 1;
        }
        // The trash keeps the name as it is: no look-alikes needed, it was storable where it was.
        let b = self.abs(&to)?;
        if let Some(dir) = b.parent() {
            std::fs::create_dir_all(dir).map_err(|e| io(TRASH, e))?;
        }
        std::fs::rename(self.abs(path)?, &b).map_err(|e| io(path, e))?;
        Ok(to)
    }

    /// Destroys something that is already in the trash ("Empty the trash"); `_trash` itself empties it and keeps
    /// the folder. Nothing outside the trash can ever be destroyed this way.
    pub fn erase(&self, path: &str) -> Result<()> {
        check(path)?;
        if path == TRASH {
            for e in std::fs::read_dir(self.abs(TRASH)?)
                .map_err(|e| io(TRASH, e))?
                .flatten()
            {
                let p = e.path();
                let r = if p.is_dir() {
                    std::fs::remove_dir_all(&p)
                } else {
                    std::fs::remove_file(&p)
                };
                r.map_err(|e| io(TRASH, e))?;
            }
            return Ok(());
        }
        if !path.starts_with(&format!("{TRASH}/")) {
            return Err(err(format!(
                "Only what is in the trash can be emptied: {path}"
            )));
        }
        let a = self.abs(path)?;
        if a.is_dir() {
            std::fs::remove_dir_all(&a).map_err(|e| io(path, e))
        } else if a.exists() {
            std::fs::remove_file(&a).map_err(|e| io(path, e))
        } else {
            Ok(())
        }
    }

    /// Everything inside `folder` ("" for the whole vault), at any depth unless `deep` is false.
    /// Names starting with `.` are left out. Sorted by path.
    pub fn list(&self, folder: &str, deep: bool) -> Result<Vec<Entry>> {
        let start = if folder.is_empty() {
            self.root.clone()
        } else {
            self.abs(folder)?
        };
        let mut out = Vec::new();
        self.walk(&start, folder, deep, &mut out);
        out.sort_by(|a, b| a.path.cmp(&b.path));
        Ok(out)
    }

    fn walk(&self, dir: &Path, rel: &str, deep: bool, out: &mut Vec<Entry>) {
        let Ok(entries) = std::fs::read_dir(dir) else {
            return;
        };
        for e in entries.flatten() {
            let name = e.file_name().to_string_lossy().into_owned();
            if hidden_name(&name) {
                continue;
            }
            let path = if rel.is_empty() {
                name.clone()
            } else {
                format!("{rel}/{name}")
            };
            let Ok(m) = e.metadata() else { continue };
            if m.is_dir() {
                out.push(Entry {
                    path: path.clone(),
                    kind: Kind::Folder,
                    size: 0,
                    mtime: millis(&m),
                    ctime: created(&m),
                });
                if deep {
                    self.walk(&e.path(), &path, deep, out);
                }
            } else if m.is_file() {
                out.push(Entry {
                    path,
                    kind: Kind::File,
                    size: m.len(),
                    mtime: millis(&m),
                    ctime: created(&m),
                });
            }
        }
    }

    /// The vault path of an absolute path inside the vault, or None (outside, or under a `.` name).
    pub fn rel(&self, abs: &Path) -> Option<String> {
        let r = abs.strip_prefix(&self.root).ok()?;
        let parts: Vec<String> = r
            .components()
            .map(|c| c.as_os_str().to_string_lossy().into_owned())
            .collect();
        if parts.is_empty() || parts.iter().any(|p| hidden_name(p)) {
            return None;
        }
        Some(parts.join("/"))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::Mutex;

    struct Tmp(PathBuf);
    impl Tmp {
        fn new(tag: &str) -> Tmp {
            let p = std::env::temp_dir().join(format!(
                "wb-store-{tag}-{}-{:?}",
                std::process::id(),
                std::thread::current().id()
            ));
            let _ = std::fs::remove_dir_all(&p);
            std::fs::create_dir_all(&p).unwrap();
            Tmp(p)
        }
    }
    impl Drop for Tmp {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    #[derive(Default)]
    struct Kept(Mutex<Vec<(String, String, String)>>);
    impl Keeper for Kept {
        fn keep(&self, _v: &Path, path: &str, old: &[u8], reason: &str) {
            self.0.lock().unwrap().push((
                path.into(),
                String::from_utf8_lossy(old).into(),
                reason.into(),
            ));
        }
    }

    fn paths(v: &Vault) -> Vec<String> {
        v.list("", true)
            .unwrap()
            .into_iter()
            .map(|e| match e.kind {
                Kind::File => e.path,
                Kind::Folder => format!("{}/", e.path),
            })
            .collect()
    }

    #[test]
    fn only_vault_paths() {
        for bad in [
            "", "/abs.md", "a//b.md", "../up.md", "a/./b.md", "a\\b.md", "folder/",
        ] {
            assert!(check(bad).is_err(), "{bad}");
        }
        assert!(check("Perché sì/È qui？.md").is_ok());
    }

    #[test]
    fn write_read_and_the_old_text_is_kept_first() {
        let t = Tmp::new("write");
        let kept = Arc::new(Kept::default());
        let v = Vault::open(&t.0).unwrap().with_keeper(kept.clone());
        assert_eq!(
            v.write("Racconti/Il faro.md", "uno".as_bytes()).unwrap(),
            Written::Created
        );
        assert_eq!(
            v.write("Racconti/Il faro.md", "due".as_bytes()).unwrap(),
            Written::Changed
        );
        assert_eq!(
            v.write("Racconti/Il faro.md", "due".as_bytes()).unwrap(),
            Written::Same
        );
        assert_eq!(
            v.read_text("Racconti/Il faro.md").unwrap().as_deref(),
            Some("due")
        );
        assert_eq!(
            *kept.0.lock().unwrap(),
            vec![(
                "Racconti/Il faro.md".into(),
                "uno".into(),
                "before saving".into()
            )]
        );
        // No temporary file is left behind, and none would be listed.
        let names: Vec<_> = std::fs::read_dir(t.0.join("Racconti"))
            .unwrap()
            .map(|e| e.unwrap().file_name().to_string_lossy().into_owned())
            .collect();
        assert_eq!(names, vec!["Il faro.md"]);
    }

    #[test]
    fn a_folder_is_never_written_over() {
        let t = Tmp::new("folder");
        let v = Vault::open(&t.0).unwrap();
        v.mkdir("Racconti").unwrap();
        assert!(v.write("Racconti", b"x").is_err());
        assert!(v.read("nothing.md").unwrap().is_none());
    }

    #[test]
    fn create_never_overwrites_and_numbers() {
        let t = Tmp::new("create");
        let v = Vault::open(&t.0).unwrap();
        assert_eq!(v.create("Untitled.md", b"a").unwrap(), "Untitled.md");
        assert_eq!(v.create("Untitled.md", b"b").unwrap(), "Untitled (2).md");
        assert_eq!(v.create("Untitled.md", b"c").unwrap(), "Untitled (3).md");
        assert_eq!(v.read_text("Untitled.md").unwrap().as_deref(), Some("a"));
    }

    #[test]
    fn names_windows_cannot_store_get_look_alikes_on_windows() {
        let t = Tmp::new("win");
        let v = Vault::open(&t.0).unwrap().with_windows_names(true);
        assert_eq!(
            v.create("Corso/Why do I write?.md", b"x").unwrap(),
            "Corso/Why do I write？.md"
        );
        assert_eq!(
            v.rename("Corso/Why do I write？.md", "Corso/Who: me?.md")
                .unwrap(),
            "Corso/Who꞉ me？.md"
        );
        let other = Vault::open(&t.0).unwrap().with_windows_names(false);
        assert_eq!(other.mkdir("Plain/And?").unwrap(), "Plain/And?");
    }

    #[test]
    fn a_rename_never_overwrites() {
        let t = Tmp::new("rename");
        let v = Vault::open(&t.0).unwrap();
        v.write("a.md", b"A").unwrap();
        v.write("b.md", b"B").unwrap();
        assert!(v.rename("a.md", "b.md").is_err());
        assert_eq!(v.read_text("b.md").unwrap().as_deref(), Some("B"));
        assert_eq!(v.rename("a.md", "Nuova/c.md").unwrap(), "Nuova/c.md");
        assert_eq!(v.read_text("Nuova/c.md").unwrap().as_deref(), Some("A"));
        assert!(v.read("a.md").unwrap().is_none());
        // Only capitals: allowed.
        assert_eq!(v.rename("b.md", "B.md").unwrap(), "B.md");
        assert_eq!(v.read_text("B.md").unwrap().as_deref(), Some("B"));
        // But not over a different file whose name differs only in capitals (possible on Linux).
        if v.write("d.md", b"d").is_ok()
            && v.write("D.md", b"D2").is_ok()
            && v.list("", false).unwrap().len() >= 4
        {
            if v.read_text("d.md").unwrap().as_deref() == Some("d") {
                assert!(v.rename("d.md", "D.md").is_err());
                assert_eq!(v.read_text("D.md").unwrap().as_deref(), Some("D2"));
            }
        }
        assert!(v.rename("missing.md", "x.md").is_err());
    }

    #[test]
    fn renaming_a_folder_moves_everything_and_not_into_itself() {
        let t = Tmp::new("renfolder");
        let v = Vault::open(&t.0).unwrap();
        v.write("Romanzo/Cap 1.md", b"1").unwrap();
        v.write("Romanzo/Parte 2/Cap 2.md", b"2").unwrap();
        v.rename("Romanzo", "Il romanzo").unwrap();
        assert_eq!(
            paths(&v),
            vec![
                "Il romanzo/",
                "Il romanzo/Cap 1.md",
                "Il romanzo/Parte 2/",
                "Il romanzo/Parte 2/Cap 2.md"
            ]
        );
        assert!(v.rename("Il romanzo", "Il romanzo/dentro").is_err());
    }

    #[test]
    fn deleting_goes_to_the_trash_and_never_over_another() {
        let t = Tmp::new("trash");
        let v = Vault::open(&t.0).unwrap();
        v.write("Racconti/x.md", b"first").unwrap();
        assert_eq!(v.trash("Racconti/x.md").unwrap(), "_trash/Racconti/x.md");
        v.write("Racconti/x.md", b"second").unwrap();
        assert_eq!(
            v.trash("Racconti/x.md").unwrap(),
            "_trash/Racconti/x (2).md"
        );
        assert_eq!(
            v.read_text("_trash/Racconti/x.md").unwrap().as_deref(),
            Some("first")
        );
        v.trash("Racconti").unwrap();
        assert!(v.trash("_trash/Racconti/x.md").is_err());
        assert!(v.trash("nothing.md").is_err());
        assert!(v.read("Racconti/x.md").unwrap().is_none());
    }

    #[test]
    fn emptying_the_trash_destroys_only_what_is_in_it() {
        let t = Tmp::new("erase");
        let v = Vault::open(&t.0).unwrap();
        v.write("Racconti/x.md", b"first").unwrap();
        v.write("Racconti/y.md", b"second").unwrap();
        v.write("keep.md", b"kept").unwrap();
        v.trash("Racconti/x.md").unwrap();
        v.trash("Racconti/y.md").unwrap();
        assert!(v.erase("keep.md").is_err(), "never outside the trash");
        assert!(v.erase("Racconti").is_err());
        v.erase("_trash/Racconti/x.md").unwrap();
        assert!(v.read("_trash/Racconti/x.md").unwrap().is_none());
        assert!(v.read("_trash/Racconti/y.md").unwrap().is_some());
        v.erase("_trash").unwrap();
        assert!(v.read("_trash/Racconti/y.md").unwrap().is_none());
        assert!(t.0.join("_trash").is_dir(), "the folder stays");
        assert_eq!(v.read_text("keep.md").unwrap().as_deref(), Some("kept"));
    }

    #[test]
    fn listing_leaves_out_dot_names_and_can_be_shallow() {
        let t = Tmp::new("list");
        let v = Vault::open(&t.0).unwrap();
        v.write("Racconti/Il faro/La luce.md", b"x").unwrap();
        v.write("_versions/a.md", b"x").unwrap();
        std::fs::create_dir_all(t.0.join(".obsidian")).unwrap();
        std::fs::write(t.0.join(".obsidian/app.json"), "{}").unwrap();
        std::fs::write(t.0.join("Racconti/.hidden.md"), "x").unwrap();
        assert_eq!(
            paths(&v),
            vec![
                "Racconti/",
                "Racconti/Il faro/",
                "Racconti/Il faro/La luce.md",
                "_versions/",
                "_versions/a.md"
            ]
        );
        let shallow: Vec<_> = v
            .list("Racconti", false)
            .unwrap()
            .into_iter()
            .map(|e| e.path)
            .collect();
        assert_eq!(shallow, vec!["Racconti/Il faro"]);
        assert_eq!(
            v.rel(&t.0.join("Racconti").join("Il faro")).as_deref(),
            Some("Racconti/Il faro")
        );
        assert_eq!(v.rel(&t.0.join(".obsidian").join("app.json")), None);
        let s = v.stat("Racconti/Il faro/La luce.md").unwrap().unwrap();
        assert_eq!((s.kind, s.size), (Kind::File, 1));
        assert!(s.mtime > 0);
    }

    #[test]
    fn opening_a_missing_folder_says_so() {
        let e = Vault::open("/no/such/vault").err().unwrap();
        assert!(e.0.contains("not a folder"));
    }
}
