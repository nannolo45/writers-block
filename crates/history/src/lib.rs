//! The local rolling history, the recovery journal and the saved file list (PLAN, Phase 1).
//!
//! One SQLite file in the app's own data folder, never synced, so it can never conflict; if it is lost, nothing in
//! the vault is lost with it. It holds, for every vault opened on this device:
//!
//! - **kept**: a note's old text, saved just before it is overwritten (`wb_vault::Keeper`). Thinned as it ages:
//!   everything from the last hour, one per 10 minutes for a day, one per day after that, nothing older than
//!   `keep_days` (30 by default).
//! - **journal**: the text of a note being typed, sent by the editor every few hundred milliseconds, so a killed app
//!   loses at most a moment. On the next start, `recover` puts it back into the note, or, if the note was changed
//!   by something else meanwhile, keeps it here so nothing is overwritten.
//! - **listing**: the vault's file list as last seen, so the app opens at once from it and checks for changes in
//!   the background (walking 3,000 files on Android's shared storage takes about 2 s).

use rusqlite::{params, Connection, OptionalExtension};
use std::collections::HashMap;
use std::path::Path;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use wb_vault::{Entry, Keeper, Kind, Vault};

const MINUTE: i64 = 60_000;
const HOUR: i64 = 60 * MINUTE;
const DAY: i64 = 24 * HOUR;

pub fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

/// FNV-1a, 64 bits: stable across Rust versions and machines (the standard hasher is not), stored as i64.
pub fn hash(bytes: &[u8]) -> i64 {
    let mut h: u64 = 0xcbf2_9ce4_8422_2325;
    for b in bytes {
        h ^= *b as u64;
        h = h.wrapping_mul(0x0000_0100_0000_01b3);
    }
    h as i64
}

fn key(vault: &Path) -> String {
    vault.to_string_lossy().into_owned()
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct KeptInfo {
    pub id: i64,
    pub path: String,
    /// When it was kept, ms since 1970.
    pub at: i64,
    /// Why: "before saving", "before recovery", "unsaved text, recovered", "before restoring".
    pub reason: String,
    pub size: i64,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Recovery {
    /// The unsaved text was put back into the note (the note had not changed since).
    Restored,
    /// The note had changed meanwhile: the unsaved text is in the history, the note was left as it is.
    KeptInHistory,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Recovered {
    pub path: String,
    pub how: Recovery,
}

pub struct History {
    db: Mutex<Connection>,
    keep_days: AtomicU32,
    /// For each note, the number of the last edit saved in this run: journal messages up to it are late and ignored.
    saved: Mutex<HashMap<(String, String), i64>>,
}

fn sql(e: rusqlite::Error) -> String {
    format!("History: {e}")
}

fn pack(b: &[u8]) -> Vec<u8> {
    miniz_oxide::deflate::compress_to_vec(b, 6)
}

fn unpack(b: &[u8]) -> Vec<u8> {
    miniz_oxide::inflate::decompress_to_vec(b).unwrap_or_default()
}

impl History {
    /// Opens (or makes) the history file.
    pub fn open(file: &Path) -> Result<History, String> {
        if let Some(dir) = file.parent() {
            std::fs::create_dir_all(dir).map_err(|e| format!("History: {e}"))?;
        }
        Self::setup(Connection::open(file).map_err(sql)?)
    }

    /// A history held in memory, for tests.
    pub fn in_memory() -> History {
        Self::setup(Connection::open_in_memory().expect("memory database")).expect("schema")
    }

    fn setup(c: Connection) -> Result<History, String> {
        c.execute_batch(
            "PRAGMA journal_mode = WAL;
             PRAGMA synchronous = NORMAL;
             CREATE TABLE IF NOT EXISTS kept (
               id INTEGER PRIMARY KEY, vault TEXT NOT NULL, path TEXT NOT NULL, at INTEGER NOT NULL,
               reason TEXT NOT NULL, size INTEGER NOT NULL, hash INTEGER NOT NULL, body BLOB NOT NULL);
             CREATE INDEX IF NOT EXISTS kept_path ON kept (vault, path, at);
             CREATE TABLE IF NOT EXISTS journal (
               vault TEXT NOT NULL, path TEXT NOT NULL, text TEXT NOT NULL, base INTEGER NOT NULL,
               seq INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (vault, path));
             CREATE TABLE IF NOT EXISTS listing (
               vault TEXT NOT NULL, path TEXT NOT NULL, folder INTEGER NOT NULL, size INTEGER NOT NULL,
               mtime INTEGER NOT NULL, PRIMARY KEY (vault, path));",
        )
        .map_err(sql)?;
        Ok(History {
            db: Mutex::new(c),
            keep_days: AtomicU32::new(30),
            saved: Mutex::new(HashMap::new()),
        })
    }

    pub fn set_keep_days(&self, days: u32) {
        self.keep_days.store(days.max(1), Ordering::Relaxed);
    }

    // ── kept texts ────────────────────────────────────────────────────────────────────────────────────────────

    /// Keeps a note's text. Nothing is added when it is the same as the newest one kept for that note.
    pub fn keep_at(&self, vault: &Path, path: &str, text: &[u8], reason: &str, at: i64) {
        let h = hash(text);
        let db = self.db.lock().unwrap();
        let newest: Option<i64> = db
            .query_row(
                "SELECT hash FROM kept WHERE vault = ?1 AND path = ?2 ORDER BY at DESC, id DESC LIMIT 1",
                params![key(vault), path],
                |r| r.get(0),
            )
            .optional()
            .ok()
            .flatten();
        if newest == Some(h) {
            return;
        }
        let _ = db.execute(
            "INSERT INTO kept (vault, path, at, reason, size, hash, body) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![key(vault), path, at, reason, text.len() as i64, h, pack(text)],
        );
    }

    /// What is kept for one note, newest first.
    pub fn list(&self, vault: &Path, path: &str) -> Vec<KeptInfo> {
        let db = self.db.lock().unwrap();
        let mut q = db
            .prepare(
                "SELECT id, path, at, reason, size FROM kept WHERE vault = ?1 AND path = ?2 ORDER BY at DESC, id DESC",
            )
            .expect("query");
        q.query_map(params![key(vault), path], |r| {
            Ok(KeptInfo {
                id: r.get(0)?,
                path: r.get(1)?,
                at: r.get(2)?,
                reason: r.get(3)?,
                size: r.get(4)?,
            })
        })
        .map(|rows| rows.flatten().collect())
        .unwrap_or_default()
    }

    pub fn get(&self, id: i64) -> Option<Vec<u8>> {
        let db = self.db.lock().unwrap();
        db.query_row("SELECT body FROM kept WHERE id = ?1", params![id], |r| {
            r.get::<_, Vec<u8>>(0)
        })
        .optional()
        .ok()
        .flatten()
        .map(|b| unpack(&b))
    }

    /// When a note is renamed, its history follows it.
    pub fn renamed(&self, vault: &Path, from: &str, to: &str) {
        let db = self.db.lock().unwrap();
        let v = key(vault);
        for (table, col) in [("kept", "path"), ("journal", "path")] {
            let _ = db.execute(
                &format!("UPDATE OR IGNORE {table} SET {col} = ?3 || substr({col}, length(?2) + 1) WHERE vault = ?1 AND ({col} = ?2 OR substr({col}, 1, length(?2) + 1) = ?2 || '/')"),
                params![v, from, to],
            );
        }
    }

    /// Thins the history: all of the last hour, one per 10 minutes for a day, one per day up to `keep_days`.
    /// Returns how many were removed.
    pub fn prune(&self, now: i64) -> usize {
        let limit = self.keep_days.load(Ordering::Relaxed) as i64 * DAY;
        let db = self.db.lock().unwrap();
        let rows: Vec<(i64, String, String, i64)> = {
            let mut q = db
                .prepare(
                    "SELECT id, vault, path, at FROM kept ORDER BY vault, path, at DESC, id DESC",
                )
                .expect("query");
            q.query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
                .map(|rows| rows.flatten().collect())
                .unwrap_or_default()
        };
        let mut gone = Vec::new();
        let mut seen = std::collections::HashSet::new();
        for (id, vault, path, at) in rows {
            let age = now - at;
            let bucket = if age < HOUR {
                continue;
            } else if age > limit {
                gone.push(id);
                continue;
            } else if age < DAY {
                at.div_euclid(10 * MINUTE)
            } else {
                // Buckets of whole days, kept apart from the 10-minute ones.
                -1 - at.div_euclid(DAY)
            };
            // Rows come newest first, so the first one in each bucket is the one kept.
            if !seen.insert((vault, path, bucket)) {
                gone.push(id);
            }
        }
        let tx = db.unchecked_transaction().expect("transaction");
        for id in &gone {
            let _ = tx.execute("DELETE FROM kept WHERE id = ?1", params![id]);
        }
        let _ = tx.commit();
        gone.len()
    }

    // ── recovery journal ──────────────────────────────────────────────────────────────────────────────────────

    /// The editor's latest text for a note not saved yet, as edit number `seq` (numbers only grow). A message
    /// older than one already received, or than the last save, is ignored. The first time, it remembers what the
    /// note held on disk, so `recover` can tell whether anything else changed the note since.
    pub fn journal_put(&self, vault: &Vault, path: &str, text: &str, seq: i64, now: i64) {
        let v = key(vault.root());
        let saved = self
            .saved
            .lock()
            .unwrap()
            .get(&(v.clone(), path.to_string()))
            .copied()
            .unwrap_or(i64::MIN);
        if seq <= saved {
            return;
        }
        let db = self.db.lock().unwrap();
        let there: Option<i64> = db
            .query_row(
                "SELECT seq FROM journal WHERE vault = ?1 AND path = ?2",
                params![v, path],
                |r| r.get(0),
            )
            .optional()
            .ok()
            .flatten();
        match there {
            Some(s) if s > seq => {}
            Some(_) => {
                let _ = db.execute(
                    "UPDATE journal SET text = ?3, seq = ?4, at = ?5 WHERE vault = ?1 AND path = ?2",
                    params![v, path, text, seq, now],
                );
            }
            None => {
                let disk = vault.read(path).ok().flatten().unwrap_or_default();
                let _ = db.execute(
                    "INSERT INTO journal (vault, path, text, base, seq, at) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![v, path, text, hash(&disk), seq, now],
                );
            }
        }
    }

    /// The note is saved up to edit `seq`. Older journal text is dropped; newer text (typed during the save) now
    /// counts from what is on disk.
    pub fn journal_saved(&self, vault: &Vault, path: &str, seq: i64) {
        let v = key(vault.root());
        {
            let mut m = self.saved.lock().unwrap();
            let e = m.entry((v.clone(), path.to_string())).or_insert(i64::MIN);
            *e = (*e).max(seq);
        }
        let disk = vault.read(path).ok().flatten().unwrap_or_default();
        let db = self.db.lock().unwrap();
        let _ = db.execute(
            "DELETE FROM journal WHERE vault = ?1 AND path = ?2 AND seq <= ?3",
            params![v, path, seq],
        );
        let _ = db.execute(
            "UPDATE journal SET base = ?3 WHERE vault = ?1 AND path = ?2",
            params![v, path, hash(&disk)],
        );
    }

    /// Forgets the unsaved text of a note (the editor dropped it on purpose).
    pub fn journal_clear(&self, vault: &Path, path: &str) {
        let db = self.db.lock().unwrap();
        let _ = db.execute(
            "DELETE FROM journal WHERE vault = ?1 AND path = ?2",
            params![key(vault), path],
        );
    }

    /// Puts back text typed but not saved when the app was closed or killed. Run once when a vault opens.
    pub fn recover(&self, vault: &Vault, now: i64) -> Vec<Recovered> {
        let v = key(vault.root());
        let rows: Vec<(String, String, i64)> = {
            let db = self.db.lock().unwrap();
            let mut q = db
                .prepare("SELECT path, text, base FROM journal WHERE vault = ?1 ORDER BY path")
                .expect("query");
            q.query_map(params![v], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
                .map(|rows| rows.flatten().collect())
                .unwrap_or_default()
        };
        let mut out = Vec::new();
        for (path, text, base) in rows {
            let disk = vault.read(&path).ok().flatten();
            let disk_bytes = disk.clone().unwrap_or_default();
            if disk.as_deref() == Some(text.as_bytes()) {
                // Saved after all: nothing to do.
            } else if hash(&disk_bytes) == base
                && vault
                    .write_because(&path, text.as_bytes(), "before recovery")
                    .is_ok()
            {
                out.push(Recovered {
                    path: path.clone(),
                    how: Recovery::Restored,
                });
            } else {
                self.keep_at(
                    vault.root(),
                    &path,
                    text.as_bytes(),
                    "unsaved text, recovered",
                    now,
                );
                out.push(Recovered {
                    path: path.clone(),
                    how: Recovery::KeptInHistory,
                });
            }
            self.journal_clear(vault.root(), &path);
        }
        out
    }

    // ── saved file list ───────────────────────────────────────────────────────────────────────────────────────

    pub fn save_listing(&self, vault: &Path, entries: &[Entry]) {
        let v = key(vault);
        let db = self.db.lock().unwrap();
        let Ok(tx) = db.unchecked_transaction() else {
            return;
        };
        let _ = tx.execute("DELETE FROM listing WHERE vault = ?1", params![v]);
        {
            let Ok(mut q) = tx.prepare(
                "INSERT OR REPLACE INTO listing (vault, path, folder, size, mtime) VALUES (?1, ?2, ?3, ?4, ?5)",
            ) else {
                return;
            };
            for e in entries {
                let _ = q.execute(params![
                    v,
                    e.path,
                    (e.kind == Kind::Folder) as i64,
                    e.size as i64,
                    e.mtime
                ]);
            }
        }
        let _ = tx.commit();
    }

    pub fn load_listing(&self, vault: &Path) -> Vec<Entry> {
        let db = self.db.lock().unwrap();
        let mut q = db
            .prepare("SELECT path, folder, size, mtime FROM listing WHERE vault = ?1 ORDER BY path")
            .expect("query");
        q.query_map(params![key(vault)], |r| {
            Ok(Entry {
                path: r.get(0)?,
                kind: if r.get::<_, i64>(1)? == 1 {
                    Kind::Folder
                } else {
                    Kind::File
                },
                size: r.get::<_, i64>(2)? as u64,
                mtime: r.get(3)?,
                // not kept in the saved list: the walk in the background brings the real one a moment later
                ctime: r.get(3)?,
            })
        })
        .map(|rows| rows.flatten().collect())
        .unwrap_or_default()
    }
}

impl Keeper for History {
    fn keep(&self, vault: &Path, path: &str, old: &[u8], reason: &str) {
        self.keep_at(vault, path, old, reason, now_ms());
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::PathBuf;
    use std::sync::Arc;

    struct Tmp(PathBuf);
    impl Tmp {
        fn new(tag: &str) -> Tmp {
            let p = std::env::temp_dir().join(format!("wb-history-{tag}-{}", std::process::id()));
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

    fn text(h: &History, id: i64) -> String {
        String::from_utf8(h.get(id).unwrap()).unwrap()
    }

    #[test]
    fn every_save_keeps_the_old_text_once() {
        let t = Tmp::new("keep");
        let h = Arc::new(History::in_memory());
        let v = Vault::open(&t.0).unwrap().with_keeper(h.clone());
        v.write("Il faro.md", b"uno").unwrap();
        v.write("Il faro.md", b"due").unwrap();
        v.write("Il faro.md", b"tre").unwrap();
        v.write("Il faro.md", b"tre").unwrap();
        let l = h.list(&t.0, "Il faro.md");
        assert_eq!(l.len(), 2);
        assert_eq!(text(&h, l[0].id), "due");
        assert_eq!(text(&h, l[1].id), "uno");
        assert_eq!(l[0].reason, "before saving");
        // The same text twice in a row is kept once.
        h.keep_at(&t.0, "Il faro.md", b"due", "before saving", now_ms());
        assert_eq!(h.list(&t.0, "Il faro.md").len(), 2);
    }

    #[test]
    fn long_texts_are_kept_whole() {
        let h = History::in_memory();
        let long = "Alle sei il guardiano sale le scale. ".repeat(5000);
        h.keep_at(Path::new("/v"), "a.md", long.as_bytes(), "before saving", 1);
        let l = h.list(Path::new("/v"), "a.md");
        assert_eq!(l[0].size as usize, long.len());
        assert_eq!(text(&h, l[0].id), long);
    }

    #[test]
    fn thinning_keeps_the_last_hour_then_one_per_ten_minutes_then_one_per_day() {
        let h = History::in_memory();
        let v = Path::new("/v");
        let now = 400 * DAY;
        // One every minute for the last 3 days.
        for m in 0..(3 * 24 * 60) {
            let at = now - m * MINUTE;
            h.keep_at(v, "a.md", format!("t{m}").as_bytes(), "before saving", at);
        }
        // And one 40 days ago.
        h.keep_at(v, "a.md", b"old", "before saving", now - 40 * DAY);
        h.prune(now);
        let l = h.list(v, "a.md");
        let last_hour = l.iter().filter(|k| now - k.at < HOUR).count();
        let day = l
            .iter()
            .filter(|k| (HOUR..DAY).contains(&(now - k.at)))
            .count();
        let older = l.iter().filter(|k| now - k.at >= DAY).count();
        assert_eq!(last_hour, 60);
        assert!((138..=140).contains(&day), "{day}");
        assert!((2..=4).contains(&older), "{older}");
        assert!(!l.iter().any(|k| text(&h, k.id) == "old"));
        // The newest in each bucket is the one kept.
        assert!(l.iter().any(|k| now - k.at == 60 * MINUTE));
    }

    #[test]
    fn history_follows_a_rename() {
        let h = History::in_memory();
        let v = Path::new("/v");
        h.keep_at(v, "Racconti/a.md", b"x", "before saving", 1);
        h.keep_at(v, "Racconti/ab.md", b"y", "before saving", 1);
        h.renamed(v, "Racconti", "Storie");
        assert_eq!(h.list(v, "Storie/a.md").len(), 1);
        assert_eq!(h.list(v, "Storie/ab.md").len(), 1);
        h.renamed(v, "Storie/a.md", "Storie/b.md");
        assert_eq!(h.list(v, "Storie/b.md").len(), 1);
        assert_eq!(h.list(v, "Storie/ab.md").len(), 1);
    }

    #[test]
    fn text_typed_before_a_kill_is_put_back() {
        let t = Tmp::new("recover");
        let h = Arc::new(History::in_memory());
        let v = Vault::open(&t.0).unwrap().with_keeper(h.clone());
        v.write("Il faro.md", b"Alle sei").unwrap();
        h.journal_put(&v, "Il faro.md", "Alle sei il", 1, 10);
        h.journal_put(&v, "Il faro.md", "Alle sei il guardiano", 2, 20);
        // The app is killed here. Next start:
        let r = h.recover(&v, 30);
        assert_eq!(
            r,
            vec![Recovered {
                path: "Il faro.md".into(),
                how: Recovery::Restored
            }]
        );
        assert_eq!(
            v.read_text("Il faro.md").unwrap().as_deref(),
            Some("Alle sei il guardiano")
        );
        assert_eq!(h.list(&t.0, "Il faro.md")[0].reason, "before recovery");
        assert!(h.recover(&v, 40).is_empty());
    }

    #[test]
    fn a_new_note_typed_and_killed_is_put_back() {
        let t = Tmp::new("recover-new");
        let h = Arc::new(History::in_memory());
        let v = Vault::open(&t.0).unwrap().with_keeper(h.clone());
        h.journal_put(&v, "Nuova.md", "Prima riga", 1, 10);
        assert_eq!(h.recover(&v, 20)[0].how, Recovery::Restored);
        assert_eq!(
            v.read_text("Nuova.md").unwrap().as_deref(),
            Some("Prima riga")
        );
    }

    #[test]
    fn if_something_else_changed_the_note_the_unsaved_text_goes_to_history() {
        let t = Tmp::new("recover-conflict");
        let h = Arc::new(History::in_memory());
        let v = Vault::open(&t.0).unwrap().with_keeper(h.clone());
        v.write("Il faro.md", b"Alle sei").unwrap();
        h.journal_put(&v, "Il faro.md", "Alle sei, typed here", 1, 10);
        // Meanwhile Obsidian or the sync changed the note.
        std::fs::write(t.0.join("Il faro.md"), "Alle sette, from the phone").unwrap();
        let r = h.recover(&v, 20);
        assert_eq!(r[0].how, Recovery::KeptInHistory);
        assert_eq!(
            v.read_text("Il faro.md").unwrap().as_deref(),
            Some("Alle sette, from the phone")
        );
        let l = h.list(&t.0, "Il faro.md");
        assert_eq!(l[0].reason, "unsaved text, recovered");
        assert_eq!(text(&h, l[0].id), "Alle sei, typed here");
    }

    #[test]
    fn a_save_ends_the_journal_but_text_typed_during_the_save_survives() {
        let t = Tmp::new("saved");
        let h = Arc::new(History::in_memory());
        let v = Vault::open(&t.0).unwrap().with_keeper(h.clone());
        v.write("a.md", b"one").unwrap();
        h.journal_put(&v, "a.md", "one two", 1, 1);
        v.write("a.md", b"one two").unwrap();
        h.journal_saved(&v, "a.md", 1);
        assert!(h.recover(&v, 2).is_empty());

        h.journal_put(&v, "a.md", "one two three", 3, 3);
        h.journal_put(&v, "a.md", "one two three four", 4, 4);
        // The save of edit 3 finishes after edit 4 was typed.
        v.write("a.md", b"one two three").unwrap();
        h.journal_saved(&v, "a.md", 3);
        // Killed now: "four" is not lost, and it is put back because the note is as saved.
        assert_eq!(h.recover(&v, 5)[0].how, Recovery::Restored);
        assert_eq!(
            v.read_text("a.md").unwrap().as_deref(),
            Some("one two three four")
        );
    }

    #[test]
    fn late_journal_messages_never_bring_back_older_text() {
        let t = Tmp::new("late");
        let h = Arc::new(History::in_memory());
        let v = Vault::open(&t.0).unwrap().with_keeper(h.clone());
        v.write("a.md", b"one").unwrap();
        h.journal_put(&v, "a.md", "one two", 2, 1);
        h.journal_put(&v, "a.md", "one", 1, 1); // older, arrives late
        v.write("a.md", b"one two three").unwrap();
        h.journal_saved(&v, "a.md", 3);
        h.journal_put(&v, "a.md", "one two", 2, 2); // arrives after the save
        assert!(h.recover(&v, 3).is_empty());
        assert_eq!(
            v.read_text("a.md").unwrap().as_deref(),
            Some("one two three")
        );
    }

    #[test]
    fn the_file_list_is_saved_per_vault() {
        let h = History::in_memory();
        let e = |p: &str, k| Entry {
            path: p.into(),
            kind: k,
            size: 3,
            mtime: 7,
            ctime: 7,
        };
        h.save_listing(
            Path::new("/a"),
            &[e("Racconti", Kind::Folder), e("Racconti/x.md", Kind::File)],
        );
        h.save_listing(Path::new("/b"), &[e("y.md", Kind::File)]);
        assert_eq!(h.load_listing(Path::new("/a")).len(), 2);
        assert_eq!(h.load_listing(Path::new("/a"))[0].kind, Kind::Folder);
        h.save_listing(Path::new("/a"), &[e("z.md", Kind::File)]);
        assert_eq!(h.load_listing(Path::new("/a")), vec![e("z.md", Kind::File)]);
        assert_eq!(h.load_listing(Path::new("/b")).len(), 1);
    }

    #[test]
    fn survives_reopening_the_file() {
        let t = Tmp::new("file");
        let f = t.0.join("data/history.db");
        {
            let h = History::open(&f).unwrap();
            h.keep_at(Path::new("/v"), "a.md", b"x", "before saving", 1);
        }
        let h = History::open(&f).unwrap();
        assert_eq!(h.list(Path::new("/v"), "a.md").len(), 1);
    }
}
