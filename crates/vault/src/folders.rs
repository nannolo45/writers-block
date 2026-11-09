//! Browsing the device's folders to choose the vault: the places to start from (the phone's storage, SD cards,
//! home, drives) and the folders inside one folder. Used by the folder chooser, the same on every platform.

use std::path::{Path, PathBuf};

/// One folder in the chooser.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Folder {
    pub name: String,
    pub path: String,
    /// Holds an Obsidian vault (a `.obsidian` folder inside), shown with a "vault" badge.
    pub is_vault: bool,
}

/// What is inside one folder.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Listing {
    pub path: String,
    /// The folder above, if there is one the app may go to.
    pub parent: Option<String>,
    pub folders: Vec<Folder>,
    /// Notes (`.md` files) directly inside this folder.
    pub notes: u64,
    pub is_vault: bool,
}

fn text(p: &Path) -> String {
    p.to_string_lossy().into_owned()
}

fn is_vault(p: &Path) -> bool {
    p.join(".obsidian").is_dir()
}

/// Why a folder cannot be read, in words for the screen. Android never lets apps read the folders above the
/// phone's storage, whatever is allowed; inside it, a refusal means All files access is still off.
fn refused(path: &Path) -> String {
    let above_storage = ["/", "/storage", "/storage/emulated"]
        .iter()
        .any(|p| path == Path::new(p));
    if cfg!(target_os = "android") && above_storage {
        "Android does not let apps read this folder. Start from Phone or an SD card above."
            .to_string()
    } else if cfg!(target_os = "android") {
        "Not allowed to read this folder yet. Turn on All files access for Writer’s Block in Android's settings, then come back."
            .to_string()
    } else {
        "Not allowed to read this folder.".to_string()
    }
}

/// The folders inside `path` (hidden ones, starting with `.`, left out), sorted by name.
/// Errors are plain sentences the screen can show as they are.
pub fn list(path: &Path) -> Result<Listing, String> {
    let entries = std::fs::read_dir(path).map_err(|e| match e.kind() {
        std::io::ErrorKind::PermissionDenied => refused(path),
        std::io::ErrorKind::NotFound => "This folder does not exist.".to_string(),
        _ => format!("This folder cannot be read: {e}"),
    })?;
    let mut folders = Vec::new();
    let mut notes = 0;
    for entry in entries.flatten() {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.starts_with('.') {
            continue;
        }
        // Follow links, so a linked folder shows as a folder.
        let p = entry.path();
        if p.is_dir() {
            folders.push(Folder {
                is_vault: is_vault(&p),
                path: text(&p),
                name,
            });
        } else if name.ends_with(".md") {
            notes += 1;
        }
    }
    // Inside a vault, its data folders (`_versions`, `_organizer`…) are hidden, as everywhere in the app.
    if is_vault(path) {
        folders.retain(|f| !f.name.starts_with('_'));
    }
    folders.sort_by(|a, b| natural(&a.name, &b.name));
    Ok(Listing {
        path: text(path),
        parent: path.parent().map(text),
        folders,
        notes,
        is_vault: is_vault(path),
    })
}

/// Name order as people expect: case ignored, numbers by value ("Cartella 2" before "Cartella 10").
pub fn natural(a: &str, b: &str) -> std::cmp::Ordering {
    use std::cmp::Ordering;
    fn chunks(s: &str) -> Vec<(bool, String)> {
        let mut out: Vec<(bool, String)> = Vec::new();
        for c in s.to_lowercase().chars() {
            let digit = c.is_ascii_digit();
            match out.last_mut() {
                Some((d, t)) if *d == digit => t.push(c),
                _ => out.push((digit, c.to_string())),
            }
        }
        out
    }
    let (ca, cb) = (chunks(a), chunks(b));
    for (x, y) in ca.iter().zip(cb.iter()) {
        let o = match (x.0, y.0) {
            (true, true) => {
                let (tx, ty) = (x.1.trim_start_matches('0'), y.1.trim_start_matches('0'));
                tx.len()
                    .cmp(&ty.len())
                    .then_with(|| tx.cmp(ty))
                    .then_with(|| x.1.len().cmp(&y.1.len()))
            }
            _ => x.1.cmp(&y.1),
        };
        if o != Ordering::Equal {
            return o;
        }
    }
    ca.len().cmp(&cb.len()).then_with(|| a.cmp(b))
}

/// The places to start from on this device, in the order shown.
pub fn roots() -> Vec<Folder> {
    let mut out = Vec::new();
    let mut add = |name: &str, p: PathBuf| {
        if p.is_dir() && !out.iter().any(|f: &Folder| f.path == text(&p)) {
            out.push(Folder {
                name: name.to_string(),
                is_vault: is_vault(&p),
                path: text(&p),
            });
        }
    };
    if cfg!(target_os = "android") {
        add("Phone", PathBuf::from("/storage/emulated/0"));
        // SD cards and USB drives appear as /storage/XXXX-XXXX.
        if let Ok(entries) = std::fs::read_dir("/storage") {
            let mut cards: Vec<_> = entries
                .flatten()
                .map(|e| e.file_name().to_string_lossy().into_owned())
                .filter(|n| n != "emulated" && n != "self" && !n.starts_with('.'))
                .collect();
            cards.sort();
            for c in cards {
                add(&format!("SD card {c}"), PathBuf::from("/storage").join(&c));
            }
        }
    } else {
        let home =
            std::env::var_os(if cfg!(windows) { "USERPROFILE" } else { "HOME" }).map(PathBuf::from);
        if let Some(h) = &home {
            add("Home", h.clone());
            add("Documents", h.join("Documents"));
        }
        if cfg!(windows) {
            for letter in b'A'..=b'Z' {
                let drive = format!("{}:\\", letter as char);
                add(&format!("{}:", letter as char), PathBuf::from(drive));
            }
        } else {
            // Drives Fedora, Arch and Ubuntu mount for the user.
            if let Some(user) = std::env::var_os("USER") {
                for base in ["/run/media", "/media"] {
                    if let Ok(entries) = std::fs::read_dir(Path::new(base).join(&user)) {
                        for e in entries.flatten() {
                            let n = e.file_name().to_string_lossy().into_owned();
                            add(&n, e.path());
                        }
                    }
                }
            }
            add("Computer", PathBuf::from("/"));
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp(name: &str) -> PathBuf {
        let d = std::env::temp_dir().join(format!("wb-folders-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        d
    }

    #[test]
    fn lists_folders_sorted_skips_hidden_counts_notes_and_marks_vaults() {
        let d = temp("list");
        for f in ["zeta", "Alfa", "Vault/.obsidian", ".hidden", "Racconti"] {
            std::fs::create_dir_all(d.join(f)).unwrap();
        }
        std::fs::write(d.join("nota.md"), "x").unwrap();
        std::fs::write(d.join("foto.png"), "x").unwrap();

        let l = list(&d).unwrap();
        let names: Vec<_> = l.folders.iter().map(|f| f.name.as_str()).collect();
        assert_eq!(names, ["Alfa", "Racconti", "Vault", "zeta"]);
        assert!(
            l.folders
                .iter()
                .find(|f| f.name == "Vault")
                .unwrap()
                .is_vault
        );
        assert!(
            !l.folders
                .iter()
                .find(|f| f.name == "Alfa")
                .unwrap()
                .is_vault
        );
        assert_eq!(l.notes, 1);
        assert_eq!(l.parent.as_deref(), d.parent().map(|p| p.to_str().unwrap()));
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn numbers_sort_by_value_and_case_is_ignored() {
        let mut v = vec![
            "Cartella 10",
            "cartella 2",
            "Cartella 1",
            "Appunti",
            "Cartella 02b",
            "zeta",
        ];
        v.sort_by(|a, b| natural(a, b));
        assert_eq!(
            v,
            [
                "Appunti",
                "Cartella 1",
                "cartella 2",
                "Cartella 02b",
                "Cartella 10",
                "zeta"
            ]
        );
    }

    #[test]
    fn a_vaults_data_folders_are_hidden_but_not_elsewhere() {
        let d = temp("data");
        for f in [
            "Vault/.obsidian",
            "Vault/_versions",
            "Vault/Racconti",
            "_mine",
        ] {
            std::fs::create_dir_all(d.join(f)).unwrap();
        }
        let inside: Vec<_> = list(&d.join("Vault"))
            .unwrap()
            .folders
            .into_iter()
            .map(|f| f.name)
            .collect();
        assert_eq!(inside, ["Racconti"]);
        let outside: Vec<_> = list(&d)
            .unwrap()
            .folders
            .into_iter()
            .map(|f| f.name)
            .collect();
        assert_eq!(outside, ["_mine", "Vault"]);
        std::fs::remove_dir_all(&d).unwrap();
    }

    #[test]
    fn a_missing_folder_says_so_in_plain_words() {
        let err = list(Path::new("/no/such/folder")).unwrap_err();
        assert_eq!(err, "This folder does not exist.");
    }

    #[test]
    fn roots_exist_and_are_folders() {
        let r = roots();
        assert!(!r.is_empty());
        assert!(r.iter().all(|f| Path::new(&f.path).is_dir()));
    }
}
