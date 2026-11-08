//! Walking the vault folder. Phase 0 uses it for spike 1 (how fast the phone lists and reads 2,900 files);
//! Phase 1 builds the vault's file list on it.

use std::path::Path;
use std::time::Instant;

/// What a walk of the vault found, and how long it took.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ScanReport {
    pub files: u64,
    pub folders: u64,
    pub markdown: u64,
    pub bytes: u64,
    /// Time to list every folder and file, in milliseconds.
    pub list_ms: u64,
    /// Time to also read every Markdown file, in milliseconds (0 when `read` was false).
    pub read_ms: u64,
    /// Folders or files that could not be opened, with the reason (at most 20 kept).
    pub errors: Vec<String>,
}

/// Lists everything under `root`, and when `read` is true also reads every `.md` file once.
/// Folders starting with `.` (such as `.obsidian` and `.git`) are skipped, as the app will skip them.
pub fn scan(root: &Path, read: bool) -> ScanReport {
    let mut r = ScanReport::default();
    let mut md = Vec::new();
    let start = Instant::now();
    walk(root, &mut r, &mut md);
    r.list_ms = start.elapsed().as_millis() as u64;
    if read {
        let start = Instant::now();
        for p in &md {
            match std::fs::read(p) {
                Ok(b) => r.bytes += b.len() as u64,
                Err(e) => note(&mut r, p, &e),
            }
        }
        r.read_ms = start.elapsed().as_millis() as u64;
    }
    r
}

fn walk(dir: &Path, r: &mut ScanReport, md: &mut Vec<std::path::PathBuf>) {
    let entries = match std::fs::read_dir(dir) {
        Ok(e) => e,
        Err(e) => return note(r, dir, &e),
    };
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name();
        let name = name.to_string_lossy();
        let Ok(kind) = entry.file_type() else {
            continue;
        };
        if kind.is_dir() {
            if name.starts_with('.') {
                continue;
            }
            r.folders += 1;
            walk(&path, r, md);
        } else if kind.is_file() {
            r.files += 1;
            if name.ends_with(".md") {
                r.markdown += 1;
                md.push(path);
            }
        }
    }
}

fn note(r: &mut ScanReport, p: &Path, e: &std::io::Error) {
    if r.errors.len() < 20 {
        r.errors.push(format!("{}: {e}", p.display()));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn counts_files_folders_and_skips_dot_folders() {
        let dir = std::env::temp_dir().join(format!("wb-scan-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("Racconti/Il faro")).unwrap();
        std::fs::create_dir_all(dir.join(".obsidian")).unwrap();
        std::fs::write(
            dir.join("Racconti/Il faro/La luce.md"),
            "Alle sei il guardiano sale",
        )
        .unwrap();
        std::fs::write(dir.join("Racconti/nota.md"), "ciao").unwrap();
        std::fs::write(dir.join("Racconti/foto.png"), [0u8; 3]).unwrap();
        std::fs::write(dir.join(".obsidian/app.json"), "{}").unwrap();

        let r = scan(&dir, true);
        assert_eq!((r.files, r.folders, r.markdown), (3, 2, 2));
        assert_eq!(r.bytes, 26 + 4);
        assert!(r.errors.is_empty());
        std::fs::remove_dir_all(&dir).unwrap();
    }

    #[test]
    fn a_missing_folder_is_reported_not_fatal() {
        let r = scan(Path::new("/no/such/vault"), true);
        assert_eq!(r.files, 0);
        assert_eq!(r.errors.len(), 1);
    }
}
