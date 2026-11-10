//! Links, backlinks, tags, properties and full-text search (Phase 5).
//!
//! One SQLite file per vault on this device (not synced; it can always be built again from the notes):
//! - `files`: every file the links can point to (notes, pictures, PDFs…), with its size and time, so opening the
//!   vault reads again only what changed;
//! - `notes`: each note's masked text (hidden text and code turned into spaces, offsets unchanged: PLAN, section 4,
//!   rule 8), its title, aliases, headings, #tags and properties;
//! - `links`: each link as written, under the key of the name it gives, resolved when asked (so a note created
//!   later turns old links into real ones without reading anything again);
//! - `fts`: SQLite's full-text index on titles and texts, accent- and case-insensitive (`remove_diacritics 2`).
//!
//! Notes in folders starting with `_` (the apps' data) or `.` are not indexed, as Find leaves them out; their
//! files still count for links. The screen gets UTF-16 offsets it can use as they are.

pub mod fold;
pub mod parse;
pub mod resolve;

use fold::{fold16, is_word16};
use parse::{parse_u16, utf16, Heading, TagUse};
use resolve::{is_note, link_key, link_name, Resolver};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, HashMap, HashSet};
use std::path::Path;
use std::sync::{Mutex, RwLock};

#[derive(Debug)]
pub struct IndexError(pub String);

impl From<rusqlite::Error> for IndexError {
    fn from(e: rusqlite::Error) -> Self {
        IndexError(e.to_string())
    }
}

type R<T> = Result<T, IndexError>;

// ── what the screen gets (the same shapes as packages/core/src/links/memoryIndex.ts) ───────────────────────────

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[serde(default)]
pub struct SearchQuery {
    /// Words (each found at the start of a word, in any order) and "quoted phrases".
    pub text: String,
    /// At most this many notes (default 100).
    pub limit: Option<u32>,
    /// Only notes under this folder.
    pub folder: Option<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct LineHit {
    /// Line number, from 0.
    pub line: usize,
    /// UTF-16 offsets in the line.
    pub from: usize,
    pub to: usize,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SearchFile {
    pub path: String,
    /// The note's name holds every word.
    pub title: bool,
    pub hits: Vec<LineHit>,
    /// (line, the line cut to about 160 characters around its first hit, where the cut starts).
    pub lines: Vec<(usize, String, usize)>,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct SearchResult {
    pub files: Vec<SearchFile>,
    pub total: usize,
    pub more: bool,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct OutLink {
    /// As written.
    pub target: String,
    /// The file it finds, or none (a note not written yet).
    pub path: Option<String>,
    pub count: usize,
    pub embed: bool,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct LinkedFrom {
    pub path: String,
    pub count: usize,
    /// (line, the line cut around the link, where the cut starts).
    pub lines: Vec<(usize, String, usize)>,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NoteLinks {
    pub outgoing: Vec<OutLink>,
    pub backlinks: Vec<LinkedFrom>,
    /// Notes naming this one (its name or an alias, as a whole word) without linking to it.
    pub unlinked: Vec<LinkedFrom>,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NoteName {
    pub path: String,
    pub aliases: Vec<String>,
    pub mtime: i64,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Names {
    /// Every note indexed, with its aliases.
    pub notes: Vec<NoteName>,
    /// Every other file a link can point to (pictures, PDFs, canvases).
    pub files: Vec<String>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Mention {
    pub path: String,
    pub line: usize,
    /// UTF-16 offsets in the note.
    pub from: usize,
    pub to: usize,
    /// The line cut around the name, and where the cut starts.
    pub text: String,
    pub at: usize,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NameMentions {
    pub name: String,
    pub mentions: Vec<Mention>,
}

#[derive(Debug, Clone, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct NoteTags {
    pub path: String,
    pub tags: Vec<TagUse>,
}

#[derive(Debug, Clone, Default, Serialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct IndexStatus {
    pub ready: bool,
    pub notes: usize,
    pub files: usize,
    /// Notes read again by the last refresh.
    pub read: usize,
    pub ms: u64,
}

/// One file of the vault as listed (path, size, time in ms).
pub struct Listed {
    pub path: String,
    pub size: u64,
    pub mtime: i64,
}

pub struct Index {
    db: Mutex<Connection>,
    resolver: RwLock<Resolver>,
    ready: std::sync::atomic::AtomicBool,
}

/// Notes the index reads: Markdown, not in a data folder (`_…`) or a hidden one (`.…`).
pub fn indexed_note(path: &str) -> bool {
    is_note(path)
        && !path
            .split('/')
            .any(|s| s.starts_with('_') || s.starts_with('.'))
}

/// Files links can point to: anything not hidden and not in the trash.
pub fn linkable(path: &str) -> bool {
    !path.split('/').any(|s| s.starts_with('.')) && !path.starts_with("_trash/") && path != "_trash"
}

const SCHEMA: &str = "
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT);
CREATE TABLE IF NOT EXISTS files (path TEXT PRIMARY KEY, size INTEGER, mtime INTEGER);
CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, path TEXT UNIQUE, masked TEXT, aliases TEXT,
  headings TEXT, tags TEXT, props TEXT);
CREATE TABLE IF NOT EXISTS links (src TEXT, key TEXT, target TEXT, frm INTEGER, too INTEGER, line INTEGER,
  embed INTEGER);
CREATE INDEX IF NOT EXISTS links_key ON links(key);
CREATE INDEX IF NOT EXISTS links_src ON links(src);
CREATE VIRTUAL TABLE IF NOT EXISTS fts USING fts5(title, body, content='', contentless_delete=1,
  tokenize = 'unicode61 remove_diacritics 2');
";

/// Changes when the way notes are read changes: the index is then built again from nothing.
const VERSION: &str = "1";

impl Index {
    pub fn open(file: &Path) -> R<Index> {
        if let Some(d) = file.parent() {
            std::fs::create_dir_all(d).map_err(|e| IndexError(e.to_string()))?;
        }
        let conn = Connection::open(file)?;
        let v: Option<String> = conn
            .query_row("SELECT v FROM meta WHERE k = 'version'", [], |r| r.get(0))
            .optional()
            .unwrap_or(None);
        if v.as_deref() != Some(VERSION) {
            conn.execute_batch(
                "DROP TABLE IF EXISTS files; DROP TABLE IF EXISTS notes; DROP TABLE IF EXISTS links;
                 DROP TABLE IF EXISTS fts; DROP TABLE IF EXISTS meta;",
            )?;
        }
        conn.execute_batch(SCHEMA)?;
        conn.execute(
            "INSERT OR REPLACE INTO meta (k, v) VALUES ('version', ?1)",
            [VERSION],
        )?;
        let paths: Vec<String> = conn
            .prepare("SELECT path FROM files")?
            .query_map([], |r| r.get(0))?
            .collect::<Result<_, _>>()?;
        let resolver = Resolver::new(paths.iter().map(|s| s.as_str()));
        Ok(Index {
            db: Mutex::new(conn),
            resolver: RwLock::new(resolver),
            ready: false.into(),
        })
    }

    pub fn in_memory() -> R<Index> {
        let conn = Connection::open_in_memory()?;
        conn.execute_batch(SCHEMA)?;
        Ok(Index {
            db: Mutex::new(conn),
            resolver: RwLock::new(Resolver::default()),
            ready: false.into(),
        })
    }

    pub fn is_ready(&self) -> bool {
        self.ready.load(std::sync::atomic::Ordering::Relaxed)
    }

    /// Brings the index in step with the vault's list: files gone are dropped, new or changed notes are read
    /// (`read` gives a note's text). Opening a vault already indexed reads only what changed since.
    pub fn refresh(
        &self,
        listed: &[Listed],
        read: impl Fn(&str) -> Option<String>,
        progress: impl Fn(usize, usize),
    ) -> R<IndexStatus> {
        let t0 = std::time::Instant::now();
        let listed: Vec<&Listed> = listed.iter().filter(|l| linkable(&l.path)).collect();
        let known: HashMap<String, (u64, i64)> = {
            let db = self.db.lock().unwrap();
            let mut st = db.prepare("SELECT path, size, mtime FROM files")?;
            let rows =
                st.query_map([], |r| Ok((r.get::<_, String>(0)?, (r.get(1)?, r.get(2)?))))?;
            rows.collect::<Result<_, _>>()?
        };
        let here: HashSet<&str> = listed.iter().map(|l| l.path.as_str()).collect();
        let gone: Vec<String> = known
            .keys()
            .filter(|p| !here.contains(p.as_str()))
            .cloned()
            .collect();
        let changed: Vec<&&Listed> = listed
            .iter()
            .filter(|l| known.get(&l.path) != Some(&(l.size, l.mtime)))
            .collect();
        let total = changed.iter().filter(|l| indexed_note(&l.path)).count();
        let mut read_n = 0;
        // Read the notes outside the lock, a few hundred at a time, each batch in one transaction.
        for chunk in changed.chunks(200) {
            let texts: Vec<(&Listed, Option<String>)> = chunk
                .iter()
                .map(|l| {
                    let t = if indexed_note(&l.path) {
                        read(&l.path)
                    } else {
                        None
                    };
                    (**l, t)
                })
                .collect();
            let mut db = self.db.lock().unwrap();
            let tx = db.transaction()?;
            for (l, text) in &texts {
                put_file(&tx, l)?;
                if indexed_note(&l.path) {
                    remove_note(&tx, &l.path)?;
                    if let Some(t) = text {
                        put_note(&tx, &l.path, t)?;
                        read_n += 1;
                    }
                }
            }
            tx.commit()?;
            drop(db);
            progress(read_n, total);
        }
        {
            let mut db = self.db.lock().unwrap();
            let tx = db.transaction()?;
            for p in &gone {
                tx.execute("DELETE FROM files WHERE path = ?1", [p])?;
                remove_note(&tx, p)?;
            }
            tx.commit()?;
        }
        {
            let mut r = self.resolver.write().unwrap();
            for p in &gone {
                r.remove(p);
            }
            for l in &listed {
                r.add(&l.path);
            }
        }
        self.ready.store(true, std::sync::atomic::Ordering::Relaxed);
        let mut s = self.status()?;
        s.read = read_n;
        s.ms = t0.elapsed().as_millis() as u64;
        Ok(s)
    }

    pub fn status(&self) -> R<IndexStatus> {
        let db = self.db.lock().unwrap();
        let notes: i64 = db.query_row("SELECT count(*) FROM notes", [], |r| r.get(0))?;
        let files: i64 = db.query_row("SELECT count(*) FROM files", [], |r| r.get(0))?;
        Ok(IndexStatus {
            ready: self.is_ready(),
            notes: notes as usize,
            files: files as usize,
            read: 0,
            ms: 0,
        })
    }

    /// One file written, created or changed outside: `text` for a note (None reads nothing).
    pub fn update(&self, l: &Listed, text: Option<&str>) -> R<()> {
        if !linkable(&l.path) {
            return Ok(());
        }
        {
            let mut db = self.db.lock().unwrap();
            let tx = db.transaction()?;
            put_file(&tx, l)?;
            if indexed_note(&l.path) {
                remove_note(&tx, &l.path)?;
                if let Some(t) = text {
                    put_note(&tx, &l.path, t)?;
                }
            }
            tx.commit()?;
        }
        self.resolver.write().unwrap().add(&l.path);
        Ok(())
    }

    /// A file (or a folder and everything in it) is gone.
    pub fn remove(&self, path: &str) -> R<()> {
        let under = format!("{path}/");
        let paths: Vec<String> = {
            let db = self.db.lock().unwrap();
            let mut st =
                db.prepare("SELECT path FROM files WHERE path = ?1 OR substr(path, 1, ?2) = ?3")?;
            let rows = st.query_map(params![path, under.len() as i64, under], |r| r.get(0))?;
            rows.collect::<Result<_, _>>()?
        };
        let mut db = self.db.lock().unwrap();
        let tx = db.transaction()?;
        for p in &paths {
            tx.execute("DELETE FROM files WHERE path = ?1", [p])?;
            remove_note(&tx, p)?;
        }
        tx.commit()?;
        let mut r = self.resolver.write().unwrap();
        for p in &paths {
            r.remove(p);
        }
        Ok(())
    }

    /// Notes whose links point to any of these files (for renames that update links).
    pub fn linkers(&self, targets: &[String]) -> R<Vec<String>> {
        let r = self.resolver.read().unwrap();
        let want: HashSet<String> = targets.iter().map(|t| t.to_lowercase()).collect();
        let mut keys: HashSet<String> = HashSet::new();
        for t in targets {
            keys.extend(Resolver::keys_for(t));
        }
        let db = self.db.lock().unwrap();
        let mut st = db.prepare("SELECT src, target FROM links WHERE key = ?1")?;
        let mut out: Vec<String> = vec![];
        for k in keys {
            let rows = st.query_map([k], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            })?;
            for row in rows {
                let (src, target) = row?;
                if r.resolve(&target, &src)
                    .is_some_and(|p| want.contains(&p.to_lowercase()))
                    && !out.contains(&src)
                {
                    out.push(src);
                }
            }
        }
        out.sort();
        Ok(out)
    }

    pub fn names(&self) -> R<Names> {
        let db = self.db.lock().unwrap();
        let mut st = db.prepare(
            "SELECT n.path, n.aliases, f.mtime FROM notes n LEFT JOIN files f ON f.path = n.path",
        )?;
        let notes: Vec<NoteName> = st
            .query_map([], |r| {
                let al: String = r.get(1)?;
                Ok(NoteName {
                    path: r.get(0)?,
                    aliases: serde_json::from_str(&al).unwrap_or_default(),
                    mtime: r.get::<_, Option<i64>>(2)?.unwrap_or(0),
                })
            })?
            .collect::<Result<_, _>>()?;
        let indexed: HashSet<&str> = notes.iter().map(|n| n.path.as_str()).collect();
        let mut files: Vec<String> = db
            .prepare("SELECT path FROM files")?
            .query_map([], |r| r.get::<_, String>(0))?
            .filter_map(|r| r.ok())
            .filter(|p| !indexed.contains(p.as_str()) && !is_note(p))
            .collect();
        files.sort();
        Ok(Names { notes, files })
    }

    pub fn headings(&self, path: &str) -> R<Vec<Heading>> {
        let db = self.db.lock().unwrap();
        let h: Option<String> = db
            .query_row("SELECT headings FROM notes WHERE path = ?1", [path], |r| {
                r.get(0)
            })
            .optional()?;
        Ok(h.and_then(|h| serde_json::from_str(&h).ok())
            .unwrap_or_default())
    }

    /// Every note's #tags (Tools › Turn #tags into tags).
    pub fn hashtags(&self) -> R<Vec<NoteTags>> {
        let db = self.db.lock().unwrap();
        let mut st = db.prepare("SELECT path, tags FROM notes WHERE tags != '[]' ORDER BY path")?;
        let rows = st.query_map([], |r| {
            let t: String = r.get(1)?;
            Ok(NoteTags {
                path: r.get(0)?,
                tags: serde_json::from_str(&t).unwrap_or_default(),
            })
        })?;
        Ok(rows.collect::<Result<_, _>>()?)
    }

    /// One note's links both ways, and the notes that name it without a link.
    pub fn links(&self, path: &str) -> R<NoteLinks> {
        let r = self.resolver.read().unwrap();
        let db = self.db.lock().unwrap();
        // Outgoing, grouped by the file found (or the name, for a note not written yet).
        let mut st = db.prepare("SELECT target, embed FROM links WHERE src = ?1 ORDER BY frm")?;
        let mut outgoing: Vec<OutLink> = vec![];
        for row in st.query_map([path], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, bool>(1)?))
        })? {
            let (target, embed) = row?;
            if target.trim().is_empty() {
                continue;
            }
            let found = r.resolve(&target, path);
            if found.as_deref() == Some(path) {
                continue;
            }
            let same = outgoing.iter_mut().find(|o| match (&o.path, &found) {
                (Some(a), Some(b)) => a == b,
                (None, None) => o.target.to_lowercase() == target.to_lowercase(),
                _ => false,
            });
            match same {
                Some(o) => o.count += 1,
                None => outgoing.push(OutLink {
                    target,
                    path: found,
                    count: 1,
                    embed,
                }),
            }
        }
        // Backlinks.
        let mut by_src: BTreeMap<String, Vec<(usize, usize, usize)>> = BTreeMap::new();
        let mut st = db.prepare("SELECT src, target, frm, too, line FROM links WHERE key = ?1")?;
        for key in Resolver::keys_for(path) {
            for row in st.query_map([key], |r| {
                Ok((
                    r.get::<_, String>(0)?,
                    r.get::<_, String>(1)?,
                    r.get::<_, i64>(2)? as usize,
                    r.get::<_, i64>(3)? as usize,
                    r.get::<_, i64>(4)? as usize,
                ))
            })? {
                let (src, target, frm, too, line) = row?;
                if src == path || r.resolve(&target, &src).as_deref() != Some(path) {
                    continue;
                }
                by_src.entry(src).or_default().push((frm, too, line));
            }
        }
        let mut backlinks = vec![];
        for (src, list) in &by_src {
            let masked = masked_of(&db, src)?;
            backlinks.push(LinkedFrom {
                path: src.clone(),
                count: list.len(),
                lines: snippets(&masked, list.iter().map(|&(f, t, l)| (l, f, t))),
            });
        }
        // Unlinked mentions: the name and aliases as whole words, outside links, in notes not linking here.
        let aliases: Vec<String> = db
            .query_row("SELECT aliases FROM notes WHERE path = ?1", [path], |r| {
                r.get::<_, String>(0)
            })
            .optional()?
            .and_then(|a| serde_json::from_str(&a).ok())
            .unwrap_or_default();
        let mut names = vec![link_name(path)];
        names.extend(aliases);
        let found = mentions_in(&db, &names, None)?;
        let mut unl: BTreeMap<String, Vec<(usize, usize, usize)>> = BTreeMap::new();
        for nm in found {
            for m in nm.mentions {
                if m.path == path || by_src.contains_key(&m.path) {
                    continue;
                }
                if inside_link(&db, &m.path, m.from)? {
                    continue;
                }
                unl.entry(m.path.clone())
                    .or_default()
                    .push((m.line, m.from, m.to));
            }
        }
        let mut unlinked = vec![];
        for (src, list) in unl {
            let masked = masked_of(&db, &src)?;
            let mut list = list;
            list.sort();
            list.dedup();
            unlinked.push(LinkedFrom {
                path: src,
                count: list.len(),
                lines: snippets(&masked, list.into_iter()),
            });
        }
        Ok(NoteLinks {
            outgoing,
            backlinks,
            unlinked,
        })
    }

    /// Where each name appears as a whole word (accents and case aside), in notes under `folder` if given.
    /// For the story bible: a character's name and aliases, in the chapters.
    pub fn mentions(&self, names: &[String], folder: Option<&str>) -> R<Vec<NameMentions>> {
        let db = self.db.lock().unwrap();
        mentions_in(&db, names, folder)
    }

    pub fn search(&self, q: &SearchQuery) -> R<SearchResult> {
        let terms = terms_of(&q.text);
        if terms.is_empty() {
            return Ok(SearchResult {
                files: vec![],
                total: 0,
                more: false,
            });
        }
        let limit = q.limit.unwrap_or(100).clamp(1, 1000) as usize;
        let expr = terms
            .iter()
            .map(|t| format!("\"{}\"*", t.replace('"', "\"\"")))
            .collect::<Vec<_>>()
            .join(" AND ");
        let db = self.db.lock().unwrap();
        let mut st = db.prepare(
            "SELECT n.path, n.masked, n.aliases FROM fts JOIN notes n ON n.id = fts.rowid WHERE fts MATCH ?1
             ORDER BY bm25(fts, 8.0, 1.0) LIMIT ?2",
        )?;
        let folded: Vec<Vec<u16>> = terms.iter().map(|t| fold16(&utf16(t))).collect();
        let prefix = q
            .folder
            .as_ref()
            .filter(|f| !f.is_empty())
            .map(|f| format!("{f}/"));
        let mut files = vec![];
        let mut total = 0;
        let mut more = false;
        let rows = st.query_map(params![expr, (limit * 4 + 50) as i64], |r| {
            Ok((
                r.get::<_, String>(0)?,
                r.get::<_, String>(1)?,
                r.get::<_, String>(2)?,
            ))
        })?;
        for row in rows {
            let (path, masked, aliases) = row?;
            if let Some(p) = &prefix {
                if !path.starts_with(p.as_str()) {
                    continue;
                }
            }
            let title = {
                let name = fold16(&utf16(&link_name(&path)));
                folded.iter().all(|t| !word_hits(&name, t).is_empty())
            };
            let aliases: Vec<String> = serde_json::from_str(&aliases).unwrap_or_default();
            let named = fold16(&utf16(
                &std::iter::once(link_name(&path))
                    .chain(aliases)
                    .collect::<Vec<_>>()
                    .join(" · "),
            ));
            let m16 = utf16(&masked);
            let f16 = fold16(&m16);
            // The note matches when every word is in its names or its text.
            let mut spots: Vec<(usize, usize)> = vec![];
            let mut all_in = true;
            for t in &folded {
                let h = word_hits(&f16, t);
                if h.is_empty() && word_hits(&named, t).is_empty() {
                    all_in = false;
                }
                spots.extend(h.into_iter().map(|a| (a, a + t.len())));
            }
            if !all_in {
                continue;
            }
            if files.len() >= limit {
                more = true;
                break;
            }
            spots.sort();
            spots.dedup();
            let starts = line_starts16(&m16);
            let hits: Vec<(usize, usize, usize)> = spots
                .iter()
                .map(|&(a, b)| (line_of16(&starts, a), a, b))
                .collect();
            total += hits.len().max(1);
            let lines = snippets(&m16, hits.iter().copied());
            files.push(SearchFile {
                path,
                title,
                hits: hits
                    .iter()
                    .map(|&(l, a, b)| LineHit {
                        line: l,
                        from: a - starts[l],
                        to: b - starts[l],
                    })
                    .collect(),
                lines,
            });
        }
        // Names first when they hold every word (what he most likely meant), then the notes with most hits.
        files.sort_by(|a, b| {
            b.title
                .cmp(&a.title)
                .then(b.hits.len().cmp(&a.hits.len()))
                .then(a.path.cmp(&b.path))
        });
        Ok(SearchResult { files, total, more })
    }
}

fn put_file(tx: &rusqlite::Transaction, l: &Listed) -> R<()> {
    tx.execute(
        "INSERT OR REPLACE INTO files (path, size, mtime) VALUES (?1, ?2, ?3)",
        params![l.path, l.size as i64, l.mtime],
    )?;
    Ok(())
}

fn remove_note(tx: &rusqlite::Transaction, path: &str) -> R<()> {
    let id: Option<i64> = tx
        .query_row("SELECT id FROM notes WHERE path = ?1", [path], |r| r.get(0))
        .optional()?;
    if let Some(id) = id {
        tx.execute("DELETE FROM fts WHERE rowid = ?1", [id])?;
        tx.execute("DELETE FROM notes WHERE id = ?1", [id])?;
    }
    tx.execute("DELETE FROM links WHERE src = ?1", [path])?;
    Ok(())
}

fn put_note(tx: &rusqlite::Transaction, path: &str, text: &str) -> R<()> {
    let t = utf16(text);
    let p = parse_u16(&t);
    let masked = String::from_utf16_lossy(&parse::masked(&t));
    let props: serde_json::Map<String, serde_json::Value> = p
        .properties
        .iter()
        .map(|(k, v)| (k.clone(), serde_json::to_value(v).unwrap_or_default()))
        .collect();
    tx.execute(
        "INSERT INTO notes (path, masked, aliases, headings, tags, props) VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            path,
            masked,
            serde_json::to_string(&p.aliases).unwrap(),
            serde_json::to_string(&p.headings).unwrap(),
            serde_json::to_string(&p.tags).unwrap(),
            serde_json::to_string(&props).unwrap(),
        ],
    )?;
    let id = tx.last_insert_rowid();
    // The title is searched with the aliases, so "Annie" finds "Anna.md" when it is one of its names.
    let title = std::iter::once(link_name(path))
        .chain(p.aliases.iter().cloned())
        .collect::<Vec<_>>()
        .join(" · ");
    tx.execute(
        "INSERT INTO fts (rowid, title, body) VALUES (?1, ?2, ?3)",
        params![id, title, masked],
    )?;
    let mut st = tx.prepare_cached(
        "INSERT INTO links (src, key, target, frm, too, line, embed) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
    )?;
    for l in &p.links {
        st.execute(params![
            path,
            link_key(&l.target),
            l.target,
            l.from as i64,
            l.to as i64,
            l.line as i64,
            l.embed
        ])?;
    }
    Ok(())
}

fn masked_of(db: &Connection, path: &str) -> R<Vec<u16>> {
    let m: Option<String> = db
        .query_row("SELECT masked FROM notes WHERE path = ?1", [path], |r| {
            r.get(0)
        })
        .optional()?;
    Ok(utf16(&m.unwrap_or_default()))
}

fn inside_link(db: &Connection, path: &str, at: usize) -> R<bool> {
    let n: i64 = db.query_row(
        "SELECT count(*) FROM links WHERE src = ?1 AND frm <= ?2 AND too > ?2",
        params![path, at as i64],
        |r| r.get(0),
    )?;
    Ok(n > 0)
}

fn mentions_in(db: &Connection, names: &[String], folder: Option<&str>) -> R<Vec<NameMentions>> {
    let prefix = folder.filter(|f| !f.is_empty()).map(|f| format!("{f}/"));
    let mut st = db.prepare(
        "SELECT n.path, n.masked FROM fts JOIN notes n ON n.id = fts.rowid WHERE fts MATCH ?1 ORDER BY n.path",
    )?;
    let mut out = vec![];
    for name in names {
        let name = name.trim();
        if name.is_empty() {
            continue;
        }
        let expr = format!("body : \"{}\"", name.replace('"', "\"\""));
        let needle = fold16(&utf16(name));
        let mut mentions = vec![];
        let rows = st.query_map([expr], |r| {
            Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
        })?;
        for row in rows {
            let (path, masked) = row?;
            if let Some(p) = &prefix {
                if !path.starts_with(p.as_str()) {
                    continue;
                }
            }
            let m16 = utf16(&masked);
            let f16 = fold16(&m16);
            let starts = line_starts16(&m16);
            for a in word_hits(&f16, &needle) {
                let b = a + needle.len();
                if is_word16(&f16, b) {
                    continue; // a whole word only: "Anna" is not in "Annalisa"
                }
                let line = line_of16(&starts, a);
                let (text, at) = cut(&m16, &starts, line, a);
                mentions.push(Mention {
                    path: path.clone(),
                    line,
                    from: a,
                    to: b,
                    text,
                    at,
                });
            }
        }
        out.push(NameMentions {
            name: name.to_string(),
            mentions,
        });
    }
    Ok(out)
}

/// The words and "phrases" of a search, folded.
pub fn terms_of(q: &str) -> Vec<String> {
    let mut out = vec![];
    let mut rest = q.trim();
    while !rest.is_empty() {
        if let Some(r) = rest.strip_prefix('"') {
            let end = r.find('"').unwrap_or(r.len());
            let p = r[..end].trim();
            if !p.is_empty() {
                out.push(p.to_string());
            }
            rest = r.get(end + 1..).unwrap_or("").trim_start();
        } else {
            let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
            let w = rest[..end].trim_matches(|c: char| !c.is_alphanumeric() && c != '\'');
            if w.chars().any(|c| c.is_alphanumeric()) {
                out.push(w.to_string());
            }
            rest = rest[end..].trim_start();
        }
    }
    out
}

/// Where `needle` starts a word in `hay` (both folded).
pub fn word_hits(hay: &[u16], needle: &[u16]) -> Vec<usize> {
    let mut out = vec![];
    if needle.is_empty() || hay.len() < needle.len() {
        return out;
    }
    let mut i = 0;
    while i + needle.len() <= hay.len() {
        if &hay[i..i + needle.len()] == needle && (i == 0 || !is_word16(hay, i - 1)) {
            out.push(i);
            i += needle.len();
        } else {
            i += 1;
        }
    }
    out
}

fn line_starts16(t: &[u16]) -> Vec<usize> {
    let mut out = vec![0];
    for (i, &c) in t.iter().enumerate() {
        if c == 10 {
            out.push(i + 1);
        }
    }
    out
}

fn line_of16(starts: &[usize], at: usize) -> usize {
    starts.partition_point(|&s| s <= at).saturating_sub(1)
}

/// A line cut to about 160 units, starting up to 60 before `at` (as Find's snippets).
fn cut(t: &[u16], starts: &[usize], line: usize, at: usize) -> (String, usize) {
    let ls = starts[line];
    let le = starts.get(line + 1).map(|x| x - 1).unwrap_or(t.len());
    let col = at - ls;
    let mut a = col.saturating_sub(60);
    // never cut a pair in two
    if a > 0 && (0xdc00..0xe000).contains(&t[ls + a]) {
        a -= 1;
    }
    let mut b = (col + 100).min(le - ls);
    if b < le - ls && b > 0 && (0xd800..0xdc00).contains(&t[ls + b - 1]) {
        b += 1;
    }
    (
        String::from_utf16_lossy(&t[ls + a..ls + b])
            .trim_end()
            .to_string(),
        a,
    )
}

/// One snippet per line holding hits `(line, from, to)` (offsets in the note).
fn snippets(
    t: &[u16],
    hits: impl Iterator<Item = (usize, usize, usize)>,
) -> Vec<(usize, String, usize)> {
    let starts = line_starts16(t);
    let mut out: Vec<(usize, String, usize)> = vec![];
    for (line, from, _) in hits {
        if line >= starts.len() || out.iter().any(|(l, _, _)| *l == line) {
            continue;
        }
        let (s, a) = cut(t, &starts, line, from.max(starts[line]));
        out.push((line, s, a));
    }
    out.sort_by_key(|x| x.0);
    out
}

#[cfg(test)]
mod tests;
