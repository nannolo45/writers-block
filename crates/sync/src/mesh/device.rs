//! One device's side of device sync: what it knows (`Mesh`), how it notices what changed in its vault (`scan`),
//! how it takes in a peer's manifest (`pull`), and how it meets the storage folder (`sync_store`).
//!
//! Every write goes through `Local` (the vault's safe writes, the old content into the local history first,
//! deletions into `_trash/`). A path is touched only if it is still as the last scan saw it, so typing during a
//! sync is never overwritten: that file waits for the next sync. The state is changed only when a pull finishes;
//! a pull cut off halfway leaves the state as it was, and the next scan picks up whatever the vault holds by then.

use super::manifest::{hash, Entry, Manifest, Version};
use super::resolve::{copy_name, resolve, Me, Resolved};
use super::stamp::{Order, Stamp};
use super::store::{Blobs, PeerError, Store};
use crate::local::Local;
use crate::merge::merge_file;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeMap, BTreeSet};

pub const MANIFESTS: &str = "manifests";
pub const BLOBS: &str = "blobs";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Seen {
    pub size: u64,
    pub mtime: i64,
    pub hash: String,
}

/// What this device knows; kept in the app's data folder, never in the vault.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct Mesh {
    /// This device's id: its key in every stamp. Never changes.
    pub id: String,
    /// Its name, for the markings of a merge and for "Edit on <device>".
    pub name: String,
    pub manifest: Manifest,
    /// What the last scan saw, by path.
    #[serde(default)]
    pub seen: BTreeMap<String, Seen>,
    /// Renames the app made since the last scan (from, to).
    #[serde(default)]
    pub renames: Vec<(String, String)>,
    /// For new ids.
    #[serde(default)]
    pub next: u64,
    /// What a pull was about to write into the vault, saved before it began: if the app is killed halfway, the
    /// next scan recognises the files that pull already wrote instead of taking them for edits made here.
    #[serde(default)]
    pub pending: BTreeMap<String, Entry>,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Scanned {
    pub new: usize,
    pub changed: usize,
    pub renamed: usize,
    pub deleted: usize,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Pulled {
    pub received: Vec<String>,
    /// Notes merged, with how many places kept both texts.
    pub merged: Vec<(String, usize)>,
    pub deleted: Vec<String>,
    pub renamed: Vec<(String, String)>,
    /// Files left for the next sync because they changed during this one.
    pub waiting: Vec<String>,
    /// Contents sent to the storage folder.
    pub sent: usize,
}

pub struct Opts<'a> {
    pub now: i64,
    pub offset_min: i32,
    /// Saves the state; called before a pull writes into the vault.
    pub save: Option<&'a dyn Fn(&Mesh)>,
    /// Tests: the sync stops (as if the app were killed) after this many writes to the vault.
    pub crash_after: Option<usize>,
}

impl Opts<'_> {
    pub fn at(now: i64) -> Opts<'static> {
        Opts {
            now,
            offset_min: 0,
            save: None,
            crash_after: None,
        }
    }
}

fn is_note(path: &str) -> bool {
    path.to_lowercase().ends_with(".md")
}

/// The other side's content, checked against its hash, kept here.
fn take_blob(
    blobs: &dyn Blobs,
    h: &str,
    fetch: &dyn Fn(&str) -> Result<Vec<u8>, PeerError>,
) -> Result<(), PeerError> {
    if blobs.has(h) {
        return Ok(());
    }
    let data = fetch(h)?;
    if hash(&data) != h {
        return Err(PeerError::Bad(format!(
            "A file came back with the wrong content ({h})."
        )));
    }
    blobs.put(&data);
    Ok(())
}

impl Mesh {
    pub fn new(id: &str, name: &str) -> Mesh {
        Mesh {
            id: id.into(),
            name: name.into(),
            manifest: Manifest {
                device: id.into(),
                ..Manifest::default()
            },
            ..Mesh::default()
        }
    }

    /// The app renamed a file or a folder.
    pub fn note_rename(&mut self, from: &str, to: &str) {
        self.renames.push((from.into(), to.into()));
    }

    fn me<'a>(&'a self, o: &Opts) -> Me<'a> {
        Me {
            id: &self.id,
            name: &self.name,
            now: o.now,
            offset_min: o.offset_min,
        }
    }

    fn new_id(&mut self, path: &str, now: i64) -> String {
        self.next += 1;
        hash(format!("{}\n{}\n{path}\n{now}", self.id, self.next).as_bytes())[..16].to_string()
    }

    /// A new version of file `id`, made on this device.
    fn change(&mut self, id: &str, path: String, h: Option<String>, now: i64) {
        let (me, name) = (self.id.clone(), self.name.clone());
        if let Some(e) = self.manifest.files.get_mut(id) {
            let v = Version {
                stamp: e.cur.stamp.bumped(&me),
                path,
                hash: h,
                by: name,
                at: now,
            };
            e.advance(v);
        }
    }

    /// Compares the vault with what this device knows, and records what changed here as new versions.
    pub fn scan(
        &mut self,
        local: &dyn Local,
        blobs: &dyn Blobs,
        now: i64,
    ) -> Result<Scanned, String> {
        let mut out = Scanned::default();
        let mut here: BTreeMap<String, String> = BTreeMap::new();
        let mut seen = BTreeMap::new();
        for f in local.files()? {
            let h = match self.seen.get(&f.path) {
                Some(s) if s.size == f.size && s.mtime == f.mtime && blobs.has(&s.hash) => {
                    s.hash.clone()
                }
                _ => match local.read(&f.path)? {
                    Some(d) => blobs.put(&d),
                    None => continue,
                },
            };
            seen.insert(
                f.path.clone(),
                Seen {
                    size: f.size,
                    mtime: f.mtime,
                    hash: h.clone(),
                },
            );
            here.insert(f.path, h);
        }
        self.seen = seen;

        // Files an unfinished pull already wrote: taken as that pull meant them. Files that share a path in that
        // pull (one moving onto another's old place, two notes folded into one) are taken together or not at all:
        // the next pull decides again for those.
        let pending = std::mem::take(&mut self.pending);
        let paths_of = |id: &str, e: &Entry| -> Vec<String> {
            let mut v = vec![e.cur.path.clone()];
            if let Some(o) = self.manifest.files.get(id).filter(|o| o.cur.live()) {
                v.push(o.cur.path.clone());
            }
            v
        };
        let arrived = |id: &str, e: &Entry| -> bool {
            let old = self.manifest.files.get(id).map(|x| x.cur.clone());
            let came = match &e.cur.hash {
                Some(h) => here.get(&e.cur.path) == Some(h),
                None => old
                    .as_ref()
                    .is_some_and(|o| o.live() && !here.contains_key(&o.path)),
            };
            let left = match &old {
                Some(o) if o.live() && o.path != e.cur.path => here.get(&o.path) != o.hash.as_ref(),
                _ => true,
            };
            came && left
        };
        let ids: Vec<&String> = pending.keys().collect();
        let mut group: Vec<usize> = (0..ids.len()).collect();
        fn root(g: &mut [usize], i: usize) -> usize {
            let mut r = i;
            while g[r] != r {
                r = g[r];
            }
            g[i] = r;
            r
        }
        let mut by_path: BTreeMap<String, usize> = BTreeMap::new();
        for (i, id) in ids.iter().enumerate() {
            for p in paths_of(id, &pending[*id]) {
                match by_path.get(&p) {
                    Some(&j) => {
                        let (a, b) = (root(&mut group, i), root(&mut group, j));
                        group[a] = b;
                    }
                    None => {
                        by_path.insert(p, i);
                    }
                }
            }
        }
        let mut whole: BTreeMap<usize, bool> = BTreeMap::new();
        for (i, id) in ids.iter().enumerate() {
            let r = root(&mut group, i);
            let ok = arrived(id, &pending[*id]);
            *whole.entry(r).or_insert(true) &= ok;
        }
        let take: Vec<String> = ids
            .iter()
            .enumerate()
            .filter(|(i, _)| whole[&root(&mut group, *i)])
            .map(|(_, id)| (*id).clone())
            .collect();
        for id in take {
            if let Some(e) = pending.get(&id) {
                self.manifest.files.insert(id, e.clone());
            }
        }
        let mut live = self.manifest.live_paths();

        // Renames the app made: a file keeps its id under its new name, whatever its content now.
        for (from, to) in std::mem::take(&mut self.renames) {
            let moved: Vec<(String, String)> = live
                .iter()
                .filter(|(p, _)| **p == from || p.starts_with(&format!("{from}/")))
                .map(|(p, id)| (p.clone(), id.clone()))
                .collect();
            for (p, id) in moved {
                let np = format!("{to}{}", &p[from.len()..]);
                if let (Some(h), false) = (here.get(&np), live.contains_key(&np)) {
                    self.change(&id, np.clone(), Some(h.clone()), now);
                    live.remove(&p);
                    live.insert(np, id);
                    out.renamed += 1;
                }
            }
        }

        // Changed, or gone.
        let mut gone: Vec<(String, String)> = vec![];
        for (p, id) in live.clone() {
            let known = self.manifest.files[&id].cur.hash.clone();
            match here.get(&p) {
                Some(h) if known.as_ref() != Some(h) => {
                    self.change(&id, p, Some(h.clone()), now);
                    out.changed += 1;
                }
                Some(_) => {}
                None => gone.push((p, id)),
            }
        }
        let mut fresh: Vec<String> = here
            .keys()
            .filter(|p| !live.contains_key(*p))
            .cloned()
            .collect();

        // Gone: renamed outside the app (the same content, or a note with at least half the same words), else
        // deleted. A copy in the trash is not a rename: an edit on another device must still bring the note back.
        for (p, id) in gone {
            let old = self.manifest.files[&id].cur.hash.clone();
            let cands: Vec<usize> = (0..fresh.len())
                .filter(|&i| !fresh[i].starts_with("_trash/"))
                .collect();
            let mut to = cands
                .iter()
                .copied()
                .find(|&i| here.get(&fresh[i]) == old.as_ref());
            if to.is_none() && is_note(&p) && cands.len() <= 20 {
                to = old
                    .as_ref()
                    .and_then(|h| blobs.get(h))
                    .and_then(|text| most_like(&text, &cands, &fresh, &here, blobs));
            }
            match to {
                Some(i) => {
                    let q = fresh.remove(i);
                    let h = here[&q].clone();
                    self.change(&id, q, Some(h), now);
                    out.renamed += 1;
                }
                None => {
                    self.change(&id, p, None, now);
                    out.deleted += 1;
                }
            }
        }

        for p in fresh {
            let id = self.new_id(&p, now);
            let h = here[&p].clone();
            self.manifest.files.insert(
                id,
                Entry::new(Version {
                    stamp: Stamp::of(&self.id),
                    path: p,
                    hash: Some(h),
                    by: self.name.clone(),
                    at: now,
                }),
            );
            out.new += 1;
        }
        Ok(out)
    }

    /// Takes in a peer's manifest: what the peer has newer is received, what both changed is merged, and the vault
    /// is brought in line. `fetch` gets a content from the peer by its hash. Run `scan` first.
    pub fn pull(
        &mut self,
        local: &dyn Local,
        blobs: &dyn Blobs,
        theirs: &Manifest,
        fetch: &dyn Fn(&str) -> Result<Vec<u8>, PeerError>,
        o: &Opts,
    ) -> Result<Pulled, PeerError> {
        // 1. Decide, file by file, fetching what is needed. Nothing is written yet.
        let mut next: BTreeMap<String, Resolved> = BTreeMap::new();
        for (id, te) in &theirs.files {
            let mine = self.manifest.files.get(id);
            if let Some(m) = mine {
                let ord = m.cur.stamp.order(&te.cur.stamp);
                if ord == Order::Newer || (ord == Order::Same && m.cur.same_state(&te.cur)) {
                    continue;
                }
            }
            if let Some(h) = &te.cur.hash {
                take_blob(blobs, h, fetch)?;
            }
            let r = match mine {
                None => Resolved {
                    entry: te.clone(),
                    extras: vec![],
                    conflicts: 0,
                    how: None,
                },
                Some(m) => match resolve(id, m, te, blobs, &self.me(o)) {
                    Ok(r) => r,
                    Err(missing) => {
                        take_blob(blobs, &missing.0, fetch)?;
                        resolve(id, m, te, blobs, &self.me(o))
                            .map_err(|m| PeerError::Bad(format!("Missing content {}", m.0)))?
                    }
                },
            };
            if mine.is_some_and(|m| m == &r.entry) {
                continue;
            }
            next.insert(id.clone(), r);
        }
        if next.is_empty() {
            return Ok(Pulled::default());
        }

        // 2. The new manifest: decided entries, then the files the merges add.
        let mut files = self.manifest.files.clone();
        let mut out = Pulled::default();
        for (id, r) in &next {
            if r.conflicts > 0 || r.how.is_some() {
                out.merged.push((r.entry.cur.path.clone(), r.conflicts));
            }
            files.insert(id.clone(), r.entry.clone());
        }
        for r in next.values() {
            for x in &r.extras {
                if files.contains_key(&x.id) {
                    continue;
                }
                let h = blobs.put(&x.data);
                files.insert(
                    x.id.clone(),
                    Entry::new(Version {
                        stamp: Stamp::of(&self.id),
                        path: x.path.clone(),
                        hash: Some(h),
                        by: self.name.clone(),
                        at: o.now,
                    }),
                );
            }
        }
        self.fold_same_paths(&mut files, blobs, o);

        // 3. Bring the vault in line.
        let as_seen = |p: &str| -> bool {
            let now = local.read(p).ok().flatten().map(|d| hash(&d));
            now == self.seen.get(p).map(|s| s.hash.clone())
        };
        let mut writes = 0usize;
        let tick = |writes: &mut usize| -> Result<(), PeerError> {
            *writes += 1;
            match o.crash_after {
                Some(n) if *writes > n => Err(PeerError::Offline("the app was closed".into())),
                _ => Ok(()),
            }
        };
        let changed: Vec<String> = files
            .iter()
            .filter(|(id, e)| self.manifest.files.get(*id) != Some(*e))
            .map(|(id, _)| id.clone())
            .collect();
        let old_of = |id: &str| self.manifest.files.get(id).map(|e| e.cur.clone());
        // Paths written in this pass: a file going away from one of them is not removed (it is overwritten, its
        // text kept in the history).
        let targets: BTreeSet<String> = changed
            .iter()
            .filter_map(|id| {
                let n = &files[id].cur;
                (n.live() && old_of(id).as_ref() != Some(n)).then(|| n.path.clone())
            })
            .collect();
        self.pending = changed
            .iter()
            .map(|id| (id.clone(), files[id].clone()))
            .collect();
        if let Some(save) = o.save {
            save(self);
        }
        // A file that changed since the scan waits for the next sync, and so does every file this pull would
        // move onto or off its path (two notes being folded into one wait together).
        let touch = |id: &str| -> Vec<String> {
            let n = &files[id].cur;
            old_of(id)
                .filter(|v| v.live())
                .map(|v| v.path)
                .into_iter()
                .chain(n.live().then(|| n.path.clone()))
                .collect()
        };
        let mut waiting: BTreeSet<String> = BTreeSet::new();
        let mut held: BTreeSet<String> = BTreeSet::new();
        for id in &changed {
            for p in touch(id) {
                if !as_seen(&p) {
                    held.insert(p);
                }
            }
        }
        loop {
            let before = waiting.len();
            for id in &changed {
                let t = touch(id);
                if t.iter().any(|p| held.contains(p)) {
                    waiting.insert(id.clone());
                    held.extend(t);
                }
            }
            if waiting.len() == before {
                break;
            }
        }
        // a. Deletions, into the trash.
        for id in changed.iter().filter(|id| !waiting.contains(*id)) {
            let (Some(old), n) = (old_of(id), &files[id].cur) else {
                continue;
            };
            if old.live() && !n.live() && !targets.contains(&old.path) {
                tick(&mut writes)?;
                local.remove(&old.path, true).map_err(PeerError::Other)?;
                out.deleted.push(old.path.clone());
            }
        }
        // b. New and changed files.
        // A file moving off a path is written at its new place before another file is written over that path,
        // so a sync cut off in between never leaves a text only in the history.
        let mut order: Vec<&String> = vec![];
        let mut left: Vec<&String> = changed.iter().filter(|id| !waiting.contains(*id)).collect();
        while !left.is_empty() {
            let vacating = |x: &String| {
                old_of(x)
                    .filter(|v| v.live() && v.path != files[x].cur.path)
                    .map(|v| v.path)
            };
            let ready: Vec<&String> = left
                .iter()
                .copied()
                .filter(|id| {
                    let p = &files[*id].cur.path;
                    !left
                        .iter()
                        .any(|x| x != id && vacating(x).as_ref() == Some(p))
                })
                .collect();
            let take = if ready.is_empty() {
                vec![left[0]]
            } else {
                ready
            };
            left.retain(|x| !take.contains(x));
            order.extend(take);
        }
        let mut renamed_here: Vec<(String, Version)> = vec![];
        let order: Vec<String> = order.into_iter().cloned().collect();
        for id in &order {
            let n = files[id].cur.clone();
            let Some(h) = &n.hash else { continue };
            let have = local.read(&n.path).ok().flatten().map(|d| hash(&d));
            if have.as_ref() == Some(h) {
                continue;
            }
            // A file put there during this pull (a copy in the trash) is not written over: this one waits.
            if !as_seen(&n.path) {
                waiting.insert(id.clone());
                continue;
            }
            let data = blobs
                .get(h)
                .ok_or_else(|| PeerError::Bad(format!("Missing content {h}")))?;
            tick(&mut writes)?;
            if local.write(&n.path, &data, "before sync", None).is_err() {
                // A name this device can't store (Windows): a look-alike name, sent back as a rename.
                let live: BTreeSet<String> = files
                    .values()
                    .filter(|e| e.cur.live())
                    .map(|e| e.cur.path.clone())
                    .collect();
                let safe = wb_vault::names::free_safe_path(&n.path, |q| {
                    local.exists(q) || live.contains(q)
                });
                local
                    .write(&safe, &data, "before sync", None)
                    .map_err(PeerError::Other)?;
                renamed_here.push((
                    id.clone(),
                    Version {
                        path: safe,
                        ..n.clone()
                    },
                ));
            }
            match old_of(id) {
                Some(old) if old.live() && old.path != n.path => {
                    out.renamed.push((old.path, n.path.clone()))
                }
                Some(old) if old.live() => out.received.push(n.path.clone()),
                _ => out.received.push(n.path.clone()),
            }
        }
        // c. The old names of renamed files.
        for id in changed.iter().filter(|id| !waiting.contains(*id)) {
            let (Some(old), n) = (old_of(id), &files[id].cur) else {
                continue;
            };
            if old.live() && n.live() && old.path != n.path && !targets.contains(&old.path) {
                tick(&mut writes)?;
                local.remove(&old.path, false).map_err(PeerError::Other)?;
            }
        }
        for id in &waiting {
            match self.manifest.files.get(id) {
                Some(e) => files.insert(id.clone(), e.clone()),
                None => files.remove(id),
            };
            out.waiting.push(id.clone());
        }
        for (id, v) in renamed_here {
            if let Some(e) = files.get_mut(&id) {
                e.advance(Version {
                    stamp: e.cur.stamp.bumped(&self.id),
                    by: self.name.clone(),
                    at: o.now,
                    ..v
                });
            }
        }
        self.manifest.files = files;
        self.pending.clear();
        out.received
            .retain(|p| !out.merged.iter().any(|m| &m.0 == p));
        Ok(out)
    }

    /// Two files at one path (both devices made a note with the same name, or a rename landed on a new note):
    /// the note with the smaller id keeps the path and the other's text is merged into it, as if both had edited
    /// an empty note. A file that can't be merged moves aside to a copy name instead.
    fn fold_same_paths(&self, files: &mut BTreeMap<String, Entry>, blobs: &dyn Blobs, o: &Opts) {
        let mut at: BTreeMap<String, Vec<String>> = BTreeMap::new();
        for (id, e) in files.iter() {
            if e.cur.live() {
                at.entry(e.cur.path.clone()).or_default().push(id.clone());
            }
        }
        let taken: BTreeSet<String> = at.keys().cloned().collect();
        for (path, ids) in at.into_iter().filter(|(_, ids)| ids.len() > 1) {
            let keep = ids[0].clone();
            for other in &ids[1..] {
                let (k, x) = (files[&keep].cur.clone(), files[other].cur.clone());
                let (first, second) = if x.later_than(&k) { (&x, &k) } else { (&k, &x) };
                let get = |v: &Version| v.hash.as_ref().and_then(|h| blobs.get(h));
                let merged = match (get(first), get(second)) {
                    (Some(a), Some(b)) if a == b => Some(a),
                    (Some(a), Some(b)) => match crate::merge::mergeable(&path) {
                        // Two notes. Copies of one note (the same vault on two devices when device sync is
                        // turned on, one a little further on): merged against the lines they share, so nothing
                        // is doubled. Two different notes: one after the other, the later first.
                        Some(false) => match (std::str::from_utf8(&a), std::str::from_utf8(&b)) {
                            (Ok(x), Ok(y)) => match shared_lines(x, y) {
                                Some(base) => merge_file(
                                    &path,
                                    base.as_bytes(),
                                    (&a, &first.by),
                                    (&b, &second.by),
                                )
                                .map(|m| m.text.into_bytes()),
                                None => Some(format!("{}\n\n{}", x.trim_end(), y).into_bytes()),
                            },
                            _ => None,
                        },
                        Some(true) => merge_file(&path, b"", (&a, &first.by), (&b, &second.by))
                            .map(|m| m.text.into_bytes()),
                        None => None,
                    },
                    _ => None,
                };
                match merged {
                    Some(text) => {
                        let h = blobs.put(&text);
                        let e = files.get_mut(&keep).unwrap();
                        if e.cur.hash.as_ref() != Some(&h) {
                            e.advance(Version {
                                stamp: e.cur.stamp.bumped(&self.id),
                                hash: Some(h),
                                by: self.name.clone(),
                                at: o.now,
                                ..k.clone()
                            });
                        }
                        let e = files.get_mut(other).unwrap();
                        e.advance(Version {
                            stamp: e.cur.stamp.bumped(&self.id),
                            hash: None,
                            by: self.name.clone(),
                            at: o.now,
                            ..x.clone()
                        });
                    }
                    None => {
                        let mut n = 2;
                        let mut aside = copy_name(&path, &format!(" ({})", x.by));
                        while taken.contains(&aside) {
                            aside = copy_name(&path, &format!(" ({} {n})", x.by));
                            n += 1;
                        }
                        let e = files.get_mut(other).unwrap();
                        e.advance(Version {
                            stamp: e.cur.stamp.bumped(&self.id),
                            path: aside,
                            by: self.name.clone(),
                            at: o.now,
                            ..x.clone()
                        });
                    }
                }
            }
        }
    }

    /// One sync with the storage folder: take in every other device's manifest, then send what storage lacks
    /// and this device's manifest.
    pub fn sync_store(
        &mut self,
        local: &dyn Local,
        blobs: &dyn Blobs,
        store: &dyn Store,
        o: &Opts,
    ) -> Result<Pulled, PeerError> {
        self.scan(local, blobs, o.now).map_err(PeerError::Other)?;
        let mine = format!("{MANIFESTS}/{}", self.id);
        let mut all = Pulled::default();
        let fetch = |h: &str| -> Result<Vec<u8>, PeerError> {
            store
                .get(&format!("{BLOBS}/{h}"))?
                .ok_or_else(|| PeerError::Bad(format!("Storage lacks the content {h}.")))
        };
        for key in store.list(&format!("{MANIFESTS}/"))? {
            if key == mine {
                continue;
            }
            let Some(data) = store.get(&key)? else {
                continue;
            };
            let theirs: Manifest =
                serde_json::from_slice(&data).map_err(|e| PeerError::Bad(format!("{key}: {e}")))?;
            let p = self.pull(local, blobs, &theirs, &fetch, o)?;
            // What this pull wrote is seen as it is now, so the next pull doesn't take it for typing.
            self.scan(local, blobs, o.now).map_err(PeerError::Other)?;
            all.received.extend(p.received);
            all.merged.extend(p.merged);
            all.deleted.extend(p.deleted);
            all.renamed.extend(p.renamed);
            all.waiting.extend(p.waiting);
        }
        all.sent = self.push_store(blobs, store)?;
        Ok(all)
    }

    /// Sends storage the contents it lacks, then this device's manifest (in that order, so a manifest never
    /// names a content storage doesn't have).
    pub fn push_store(&self, blobs: &dyn Blobs, store: &dyn Store) -> Result<usize, PeerError> {
        let there: BTreeSet<String> = store.list(&format!("{BLOBS}/"))?.into_iter().collect();
        let mut sent = 0;
        for e in self.manifest.files.values() {
            let Some(h) = &e.cur.hash else { continue };
            let key = format!("{BLOBS}/{h}");
            if there.contains(&store.name(&key)) {
                continue;
            }
            let data = blobs
                .get(h)
                .ok_or_else(|| PeerError::Other(format!("This device lacks the content {h}.")))?;
            store.put(&key, &data)?;
            sent += 1;
        }
        let m = serde_json::to_vec(&self.manifest).map_err(|e| PeerError::Other(e.to_string()))?;
        store.put(&format!("{MANIFESTS}/{}", self.id), &m)?;
        Ok(sent)
    }
}

/// Of the candidates, the note that reads most like `old` (at least half the same words), if any.
/// The lines two texts share, in order, when they are copies of one note (at least half the words of the
/// shorter one in common); None for two different notes.
fn shared_lines(a: &str, b: &str) -> Option<String> {
    let diff = similar::TextDiff::from_lines(a, b);
    let base: String = diff
        .iter_all_changes()
        .filter(|c| c.tag() == similar::ChangeTag::Equal)
        .map(|c| c.value())
        .collect();
    let words = |s: &str| s.split_whitespace().count();
    let shorter = words(a).min(words(b));
    (shorter > 0 && words(&base) * 2 >= shorter).then_some(base)
}

fn most_like(
    old: &[u8],
    cands: &[usize],
    fresh: &[String],
    here: &BTreeMap<String, String>,
    blobs: &dyn Blobs,
) -> Option<usize> {
    let old = String::from_utf8_lossy(old);
    if old.split_whitespace().count() < 3 {
        return None;
    }
    let mut best: Option<(f32, usize)> = None;
    for &i in cands {
        if !is_note(&fresh[i]) {
            continue;
        }
        let Some(text) = here.get(&fresh[i]).and_then(|h| blobs.get(h)) else {
            continue;
        };
        let text = String::from_utf8_lossy(&text);
        let r = similar::TextDiff::from_words(old.as_ref(), text.as_ref()).ratio();
        if r >= 0.5 && best.is_none_or(|b| r > b.0) {
            best = Some((r, i));
        }
    }
    best.map(|b| b.1)
}
