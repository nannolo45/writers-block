//! The index (`wb-index`) inside the app: one SQLite file per vault on this device, built in the background when the
//! vault opens (only what changed since the last time is read), kept in step with every write the app makes and
//! every change the watcher sees. The screen asks it for search, links, names, mentions and #tags.

use crate::{blocking, St};
use serde::Serialize;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use tauri_specta::Event;
use wb_index::{
    Index, IndexStatus, Listed, NameMentions, Names, NoteLinks, NoteTags, SearchQuery, SearchResult,
};
use wb_vault::watch::Change;
use wb_vault::{Entry, Kind, Vault};

pub type Shared = Arc<Mutex<Option<Arc<Index>>>>;

/// How far building the index has got: the event `index-progress`.
#[derive(Serialize, Clone, specta::Type, tauri_specta::Event)]
#[tauri_specta(event_name = "index-progress")]
pub struct IndexProgress {
    pub done: u32,
    pub total: u32,
}

/// The index is built (or brought up to date): the event `index-ready`.
#[derive(Serialize, Clone, specta::Type, tauri_specta::Event)]
#[tauri_specta(event_name = "index-ready")]
pub struct IndexReady(pub IndexStatus);

pub fn file_for(data: &Path, vault: &Path) -> PathBuf {
    data.join("index").join(format!(
        "{}.db",
        crate::sync::hash(&vault.to_string_lossy())
    ))
}

fn listed(e: &Entry) -> Listed {
    Listed {
        path: e.path.clone(),
        size: e.size,
        mtime: e.mtime,
    }
}

/// Opens the vault's index and brings it up to date on its own thread.
pub fn start(app: tauri::AppHandle, file: PathBuf, vault: Arc<Vault>) -> Option<Arc<Index>> {
    let index = match Index::open(&file) {
        Ok(i) => Arc::new(i),
        Err(_) => {
            // A broken file is built again from nothing: it holds nothing that is not in the notes.
            let _ = std::fs::remove_file(&file);
            Arc::new(Index::open(&file).ok()?)
        }
    };
    let idx = index.clone();
    std::thread::spawn(move || build(&app, &idx, &vault));
    Some(index)
}

fn build(app: &tauri::AppHandle, index: &Index, vault: &Vault) {
    let Ok(list) = vault.list("", true) else {
        return;
    };
    let files: Vec<Listed> = list
        .iter()
        .filter(|e| e.kind == Kind::File)
        .map(listed)
        .collect();
    let last = Mutex::new(std::time::Instant::now());
    let status = index.refresh(
        &files,
        |p| vault.read_text(p).ok().flatten(),
        |done, total| {
            let mut l = last.lock().unwrap();
            if l.elapsed().as_millis() > 150 || done == total {
                *l = std::time::Instant::now();
                let _ = IndexProgress {
                    done: done as u32,
                    total: total as u32,
                }
                .emit(app);
            }
        },
    );
    if let Ok(s) = status {
        let _ = IndexReady(s).emit(app);
    }
}

/// One path changed (a file, or a folder and everything in it), or is gone.
pub fn touch(index: &Index, vault: &Vault, path: &str) {
    match vault.stat(path) {
        Ok(Some(e)) if e.kind == Kind::File => {
            let text = if wb_index::indexed_note(path) {
                vault.read_text(path).ok().flatten()
            } else {
                None
            };
            let _ = index.update(&listed(&e), text.as_deref());
        }
        Ok(Some(_)) => {
            for e in vault.list(path, true).unwrap_or_default() {
                if e.kind == Kind::File {
                    touch(index, vault, &e.path);
                }
            }
        }
        _ => {
            let _ = index.remove(path);
        }
    }
}

pub fn on_change(index: &Index, vault: &Vault, c: &Change) {
    match c {
        Change::Created(p) | Change::Modified(p) => touch(index, vault, p),
        Change::Deleted(p) => {
            let _ = index.remove(p);
        }
        Change::Renamed { from, to } => {
            let _ = index.remove(from);
            touch(index, vault, to);
        }
    }
}

/// After a command wrote or moved files: the index follows at once (the watcher may be late, or absent on a phone).
pub fn after(st: &St<'_>, paths: &[&str]) {
    let Some(index) = st.index.lock().unwrap().clone() else {
        return;
    };
    let Ok(vault) = st.vault() else { return };
    let paths: Vec<String> = paths.iter().map(|s| s.to_string()).collect();
    std::thread::spawn(move || {
        for p in paths {
            touch(&index, &vault, &p);
        }
    });
}

fn get(st: &St<'_>) -> Result<Arc<Index>, String> {
    st.index
        .lock()
        .unwrap()
        .clone()
        .ok_or_else(|| "The index is not open.".to_string())
}

fn e(x: wb_index::IndexError) -> String {
    x.0
}

// ── commands ─────────────────────────────────────────────────────────────────────────────────────────────────

#[tauri::command]
#[specta::specta]
pub async fn index_status(st: St<'_>) -> Result<IndexStatus, String> {
    let i = get(&st)?;
    blocking(move || i.status().map_err(e)).await
}

/// Builds the index again from the notes (it is only a copy: nothing is lost).
#[tauri::command]
#[specta::specta]
pub async fn index_rebuild(app: tauri::AppHandle, st: St<'_>) -> Result<(), String> {
    let v = st.vault()?;
    let file = file_for(&st.data_dir, v.root());
    *st.index.lock().unwrap() = None;
    let _ = std::fs::remove_file(&file);
    *st.index.lock().unwrap() = start(app, file, v);
    Ok(())
}

/// Search every note: words in any order, accents and case aside, names first.
#[tauri::command]
#[specta::specta]
pub async fn index_search(st: St<'_>, query: SearchQuery) -> Result<SearchResult, String> {
    let i = get(&st)?;
    blocking(move || i.search(&query).map_err(e)).await
}

/// A note's links both ways, and the notes that name it without linking.
#[tauri::command]
#[specta::specta]
pub async fn index_links(st: St<'_>, path: String) -> Result<NoteLinks, String> {
    let i = get(&st)?;
    blocking(move || i.links(&path).map_err(e)).await
}

/// Every note with its aliases, and every other file links can point to.
#[tauri::command]
#[specta::specta]
pub async fn index_names(st: St<'_>) -> Result<Names, String> {
    let i = get(&st)?;
    blocking(move || i.names().map_err(e)).await
}

#[tauri::command]
#[specta::specta]
pub async fn index_headings(
    st: St<'_>,
    path: String,
) -> Result<Vec<wb_index::parse::Heading>, String> {
    let i = get(&st)?;
    blocking(move || i.headings(&path).map_err(e)).await
}

/// The notes linking to any of these files (renames update them).
#[tauri::command]
#[specta::specta]
pub async fn index_linkers(st: St<'_>, targets: Vec<String>) -> Result<Vec<String>, String> {
    let i = get(&st)?;
    blocking(move || i.linkers(&targets).map_err(e)).await
}

/// Where each name appears as a whole word (the story bible), under `folder` if given.
#[tauri::command]
#[specta::specta]
pub async fn index_mentions(
    st: St<'_>,
    names: Vec<String>,
    folder: Option<String>,
) -> Result<Vec<NameMentions>, String> {
    let i = get(&st)?;
    blocking(move || i.mentions(&names, folder.as_deref()).map_err(e)).await
}

/// Every note's #tags (Tools › Turn #tags into tags).
#[tauri::command]
#[specta::specta]
pub async fn index_hashtags(st: St<'_>) -> Result<Vec<NoteTags>, String> {
    let i = get(&st)?;
    blocking(move || i.hashtags().map_err(e)).await
}
