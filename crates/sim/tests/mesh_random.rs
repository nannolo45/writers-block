//! Property tests for device sync (Phase 10, the gate of its first step): four devices (a phone, a Windows
//! laptop, a Linux machine, a tablet) and an encrypted storage folder, put through random edits, new notes, deletions,
//! renames in the app and outside it, devices meeting in random pairs, syncs with storage, connections that drop
//! and syncs cut off halfway. Afterwards every device syncs a few times; then all of them must hold exactly the
//! same files, and every word ever typed must still be somewhere in the vault: in its note, in a merged note
//! (marked, if two devices changed the same words), in a version, or in the trash.

use proptest::prelude::*;
use std::cell::Cell;
use wb_sim::mesh::{meet, FlakyStore, MeshDevice};
use wb_sim::Clock;
use wb_sync::mesh::crypt::Encrypted;

const NAMES: &[&str] = &[
    "Uno.md",
    "Due.md",
    "Racconti/Tre.md",
    "Why do I write?.md",
    "Corso/Cinque.md",
    "Idee/Sei.md",
];
const N: usize = 4;

#[derive(Debug, Clone)]
enum Op {
    /// Append a new word to a paragraph (or a new paragraph) of a note.
    Edit {
        dev: usize,
        note: usize,
        para: usize,
        new_para: bool,
    },
    New {
        dev: usize,
        name: usize,
    },
    Delete {
        dev: usize,
        note: usize,
    },
    Rename {
        dev: usize,
        note: usize,
        name: usize,
    },
    /// Renamed in a file manager: the old file goes, a new one appears.
    RenameOutside {
        dev: usize,
        note: usize,
        name: usize,
    },
    Meet {
        a: usize,
        b: usize,
    },
    /// The connection drops after this many contents.
    MeetDrop {
        a: usize,
        b: usize,
        after: u32,
    },
    /// The app is killed after this many writes.
    MeetCrash {
        a: usize,
        b: usize,
        after: usize,
    },
    Store {
        dev: usize,
    },
    StoreDrop {
        dev: usize,
        after: u32,
    },
    StoreCrash {
        dev: usize,
        after: usize,
    },
}

fn op() -> impl Strategy<Value = Op> {
    let d = 0usize..N;
    prop_oneof![
        8 => (d.clone(), any::<usize>(), any::<usize>(), any::<bool>()).prop_map(|(dev, note, para, new_para)| Op::Edit { dev, note, para, new_para }),
        2 => (d.clone(), 0..NAMES.len()).prop_map(|(dev, name)| Op::New { dev, name }),
        1 => (d.clone(), any::<usize>()).prop_map(|(dev, note)| Op::Delete { dev, note }),
        1 => (d.clone(), any::<usize>(), 0..NAMES.len()).prop_map(|(dev, note, name)| Op::Rename { dev, note, name }),
        1 => (d.clone(), any::<usize>(), 0..NAMES.len()).prop_map(|(dev, note, name)| Op::RenameOutside { dev, note, name }),
        3 => (d.clone(), d.clone()).prop_map(|(a, b)| Op::Meet { a, b }),
        1 => (d.clone(), d.clone(), 0u32..6).prop_map(|(a, b, after)| Op::MeetDrop { a, b, after }),
        1 => (d.clone(), d.clone(), 0usize..6).prop_map(|(a, b, after)| Op::MeetCrash { a, b, after }),
        3 => d.clone().prop_map(|dev| Op::Store { dev }),
        1 => (d.clone(), 0u32..12).prop_map(|(dev, after)| Op::StoreDrop { dev, after }),
        1 => (d, 0usize..6).prop_map(|(dev, after)| Op::StoreCrash { dev, after }),
    ]
}

struct World {
    devs: Vec<MeshDevice>,
    /// Encrypted, as on his NAS.
    store: Encrypted<FlakyStore>,
    words: Vec<String>,
    n: Cell<u32>,
}

impl World {
    fn new() -> World {
        let c = Clock::default();
        World {
            devs: vec![
                MeshDevice::new("Phone", false, &c),
                MeshDevice::new("Laptop", true, &c),
                MeshDevice::new("Fedora", false, &c),
                MeshDevice::new("Tablet", false, &c),
            ],
            store: Encrypted::open_with_cost(FlakyStore::default(), "il faro", (64, 1, 1)).unwrap(),
            words: vec![],
            n: Cell::new(0),
        }
    }

    fn word(&mut self) -> String {
        self.n.set(self.n.get() + 1);
        let w = format!("w{}x", self.n.get());
        self.words.push(w.clone());
        w
    }

    /// The notes the author can open: not the trash, the versions or other data folders.
    fn notes(&self, dev: usize) -> Vec<String> {
        self.devs[dev]
            .dev
            .paths()
            .into_iter()
            .filter(|p| !p.split('/').any(|s| s.starts_with('_')))
            .collect()
    }

    fn apply(&mut self, op: &Op) {
        match *op {
            Op::Edit {
                dev,
                note,
                para,
                new_para,
            } => {
                let notes = self.notes(dev);
                if notes.is_empty() {
                    return;
                }
                let path = notes[note % notes.len()].clone();
                let text = self.devs[dev].dev.text(&path).unwrap_or_default();
                let mut paras: Vec<String> = text
                    .split("\n\n")
                    .map(|s| s.trim_end().to_string())
                    .collect();
                let w = self.word();
                if new_para || paras.is_empty() {
                    paras.push(w);
                } else {
                    let i = para % paras.len();
                    paras[i] = format!("{} {w}", paras[i]).trim().to_string();
                }
                let out = format!("{}\n", paras.join("\n\n"));
                self.devs[dev].dev.type_text(&path, &out);
            }
            Op::New { dev, name } => {
                let path = NAMES[name];
                if self.devs[dev].dev.text(path).is_some() {
                    return;
                }
                if self.devs[dev].dev.windows && path.contains('?') {
                    return; // Windows won't let him type that name
                }
                let w = self.word();
                self.devs[dev].dev.type_text(path, &format!("{w}\n"));
            }
            Op::Delete { dev, note } => {
                let notes = self.notes(dev);
                if !notes.is_empty() {
                    self.devs[dev].dev.delete(&notes[note % notes.len()]);
                }
            }
            Op::Rename { dev, note, name } => {
                let notes = self.notes(dev);
                if !notes.is_empty() {
                    self.devs[dev].rename_note(&notes[note % notes.len()], NAMES[name]);
                }
            }
            Op::RenameOutside { dev, note, name } => {
                let notes = self.notes(dev);
                let to = NAMES[name];
                let d = &self.devs[dev].dev;
                if notes.is_empty() || d.text(to).is_some() || (d.windows && to.contains('?')) {
                    return;
                }
                let from = notes[note % notes.len()].clone();
                let text = d.text(&from).unwrap_or_default();
                d.delete_quietly(&from);
                d.type_text(to, &text);
            }
            Op::Meet { a, b } if a != b => {
                meet(&self.devs[a], &self.devs[b], None, None).expect("meet");
            }
            Op::MeetDrop { a, b, after } if a != b => {
                let _ = meet(&self.devs[a], &self.devs[b], Some(after), None);
            }
            Op::MeetCrash { a, b, after } if a != b => {
                let _ = meet(&self.devs[a], &self.devs[b], None, Some(after));
            }
            Op::Store { dev } => {
                self.devs[dev].sync_store(&self.store, None).expect("store");
            }
            Op::StoreDrop { dev, after } => {
                self.store.inner.fail_after.set(Some(after));
                let _ = self.devs[dev].sync_store(&self.store, None);
                self.store.inner.fail_after.set(None);
            }
            Op::StoreCrash { dev, after } => {
                let _ = self.devs[dev].sync_store(&self.store, Some(after));
            }
            _ => {}
        }
    }

    /// Everyone syncs until nothing changes: with storage, then in every pair.
    fn settle(&self) -> bool {
        for _ in 0..8 {
            for d in &self.devs {
                d.sync_store(&self.store, None).expect("settle: store");
            }
            for a in 0..N {
                for b in a + 1..N {
                    meet(&self.devs[a], &self.devs[b], None, None).expect("settle: meet");
                }
            }
            let first = self.devs[0].dev.all();
            if self.devs[1..].iter().all(|d| d.dev.all() == first) {
                return true;
            }
        }
        false
    }
}

fn check(ops: &[Op]) -> Result<(), TestCaseError> {
    let mut w = World::new();
    for o in ops {
        w.apply(o);
    }
    let settled = w.settle();
    let first = w.devs[0].dev.all();
    for d in &w.devs[1..] {
        let other = d.dev.all();
        prop_assert!(
            settled && other == first,
            "{} and {} differ:\n{:#?}\n{:#?}",
            w.devs[0].dev.name,
            d.dev.name,
            first.keys().collect::<Vec<_>>(),
            other.keys().collect::<Vec<_>>()
        );
    }
    let all: String = first
        .values()
        .map(|v| String::from_utf8_lossy(v).into_owned())
        .collect::<Vec<_>>()
        .join("\n");
    for word in &w.words {
        let whole = all
            .match_indices(word.as_str())
            .any(|(i, _)| !all[i + word.len()..].starts_with(|c: char| c.is_ascii_digit()));
        prop_assert!(
            whole,
            "lost {word}; vault: {:#?}",
            first.keys().collect::<Vec<_>>()
        );
    }
    Ok(())
}

proptest! {
    #![proptest_config(ProptestConfig { cases: std::env::var("PROPTEST_CASES").ok().and_then(|v| v.parse().ok()).unwrap_or(400), max_shrink_iters: 2000, .. ProptestConfig::default() })]

    #[test]
    fn devices_end_identical_and_no_word_is_lost(ops in proptest::collection::vec(op(), 1..60)) {
        check(&ops)?;
    }
}
