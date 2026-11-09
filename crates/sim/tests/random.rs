//! Property tests (PLAN, section 8, point 7): three devices (a phone, a Windows laptop, a Linux machine) and
//! GitHub, put through random sequences of edits, new notes, deletions, renames, story reorders and crossings,
//! syncs, and syncs that crash halfway. Afterwards every device syncs a few times without trouble; then all of
//! them must hold exactly what GitHub holds, and every word ever typed must still be somewhere on GitHub: in its
//! note, in a merged note (marked, if both devices changed the same words), in a version, or in the trash.

use proptest::prelude::*;
use std::cell::Cell;
use wb_sim::{Clock, Device, FakeGitHub};
use wb_sync::merge::story;

const NAMES: &[&str] = &[
    "Uno.md",
    "Due.md",
    "Racconti/Tre.md",
    "Why do I write?.md",
    "Idee: varie/Quattro.md",
    "Corso/Cinque.md",
];
const STORY: &str = "Racconti/Il faro.md";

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
    /// Reorder the story's blocks, maybe crossing one out or restoring it.
    Story {
        dev: usize,
        seed: u64,
        cross: bool,
    },
    Sync {
        dev: usize,
    },
    /// The connection drops after this many calls to GitHub.
    Crash {
        dev: usize,
        after: u32,
    },
    /// The connection drops right when sending.
    CrashSending {
        dev: usize,
    },
}

fn op() -> impl Strategy<Value = Op> {
    let d = 0usize..3;
    prop_oneof![
        6 => (d.clone(), any::<usize>(), any::<usize>(), any::<bool>()).prop_map(|(dev, note, para, new_para)| Op::Edit { dev, note, para, new_para }),
        2 => (d.clone(), 0..NAMES.len()).prop_map(|(dev, name)| Op::New { dev, name }),
        1 => (d.clone(), any::<usize>()).prop_map(|(dev, note)| Op::Delete { dev, note }),
        1 => (d.clone(), any::<usize>(), 0..NAMES.len()).prop_map(|(dev, note, name)| Op::Rename { dev, note, name }),
        2 => (d.clone(), any::<u64>(), any::<bool>()).prop_map(|(dev, seed, cross)| Op::Story { dev, seed, cross }),
        5 => d.clone().prop_map(|dev| Op::Sync { dev }),
        1 => (d.clone(), 0u32..14).prop_map(|(dev, after)| Op::Crash { dev, after }),
        1 => d.prop_map(|dev| Op::CrashSending { dev }),
    ]
}

struct World {
    gh: FakeGitHub,
    devs: Vec<Device>,
    words: Vec<String>,
    n: Cell<u32>,
}

impl World {
    fn new() -> World {
        let c = Clock::default();
        let gh = FakeGitHub::new(&c);
        let devs = vec![
            Device::new("Phone", false, &c),
            Device::new("Laptop", true, &c),
            Device::new("Fedora", false, &c),
        ];
        let w = World {
            gh,
            devs,
            words: vec![],
            n: Cell::new(0),
        };
        // A story everybody has from the start.
        w.devs[0].type_text(
            STORY,
            "Una riga prima.\n\n%% sp:a · La luce %%\nIl guardiano sale.\n\n%% sp:b · La radio %%\nLa radio gracchia.\n\n%% sp:c · Il cane %%\nIl cane abbaia.\n",
        );
        for d in &w.devs {
            d.sync(&w.gh).unwrap();
        }
        w
    }

    fn word(&mut self) -> String {
        self.n.set(self.n.get() + 1);
        let w = format!("w{}x", self.n.get());
        self.words.push(w.clone());
        w
    }

    fn notes(d: &Device) -> Vec<String> {
        d.paths()
            .into_iter()
            .filter(|p| p.ends_with(".md") && !p.starts_with('_'))
            .collect()
    }

    /// A name the device can store: the app on Windows makes names storable when it creates them.
    fn name_for(d: &Device, name: &str) -> String {
        if d.windows {
            wb_vault::names::safe_path(name)
        } else {
            name.to_string()
        }
    }

    fn apply(&mut self, op: &Op) {
        match *op {
            Op::Edit {
                dev,
                note,
                para,
                new_para,
            } => {
                let notes = Self::notes(&self.devs[dev]);
                if notes.is_empty() {
                    return;
                }
                let path = notes[note % notes.len()].clone();
                let w = self.word();
                let d = &self.devs[dev];
                let text = d.text(&path).unwrap_or_default();
                let mut ps: Vec<String> = text
                    .trim_end()
                    .split("\n\n")
                    .map(|s| s.to_string())
                    .collect();
                if new_para || ps.is_empty() {
                    ps.push(w);
                } else {
                    let k = para % ps.len();
                    let last_is_mark = ps[k]
                        .lines()
                        .last()
                        .is_some_and(|l| story::parse_mark(l).is_some());
                    ps[k] = if last_is_mark {
                        format!("{}\n{w}", ps[k])
                    } else {
                        format!("{} {w}", ps[k])
                    };
                }
                d.type_text(&path, &format!("{}\n", ps.join("\n\n")));
            }
            Op::New { dev, name } => {
                let w = self.word();
                let d = &self.devs[dev];
                let p = Self::name_for(d, NAMES[name]);
                if d.text(&p).is_none() {
                    d.type_text(&p, &format!("{w}\n"));
                } else {
                    self.words.pop();
                }
            }
            Op::Delete { dev, note } => {
                let d = &self.devs[dev];
                let notes = Self::notes(d);
                if !notes.is_empty() {
                    d.delete(&notes[note % notes.len()]);
                }
            }
            Op::Rename { dev, note, name } => {
                let d = &self.devs[dev];
                let notes = Self::notes(d);
                if !notes.is_empty() {
                    let to = Self::name_for(d, NAMES[name]);
                    d.rename_note(&notes[note % notes.len()], &to);
                }
            }
            Op::Story { dev, seed, cross } => {
                let d = &self.devs[dev];
                let Some(text) = d.text(STORY) else { return };
                let mut m = story::parse(&text);
                if m.order.is_empty() {
                    return;
                }
                let n = m.order.len();
                m.order.rotate_left((seed as usize) % n);
                if (seed / 7) % 2 == 0 {
                    m.order.swap(0, n - 1);
                }
                if cross {
                    let id = m.order[(seed as usize / 3) % n].clone();
                    if let Some(i) = m.crossed.iter().position(|x| *x == id) {
                        m.crossed.remove(i);
                    } else {
                        m.crossed.push(id);
                    }
                }
                d.type_text(STORY, &story::serialize(&m));
            }
            Op::Sync { dev } => {
                self.devs[dev]
                    .sync(&self.gh)
                    .expect("a sync with GitHub there works");
            }
            Op::Crash { dev, after } => {
                self.gh.fail_after.set(Some(after));
                let _ = self.devs[dev].sync(&self.gh);
                self.gh.fail_after.set(None);
            }
            Op::CrashSending { dev } => {
                self.gh.fail_commit.set(true);
                let _ = self.devs[dev].sync(&self.gh);
                self.gh.fail_commit.set(false);
            }
        }
    }

    fn settle(&self) {
        for _ in 0..4 {
            for d in &self.devs {
                d.sync(&self.gh).expect("settling");
            }
        }
    }

    fn check(&self, ops: &[Op]) {
        let gh = self.gh.files();
        for d in &self.devs {
            if d.all() != gh {
                let a: Vec<_> = d.all().into_keys().collect();
                panic!(
                    "{} differs from GitHub.\n{}: {a:?}\nGitHub: {:?}\nops: {ops:?}",
                    d.name,
                    d.name,
                    gh.keys().collect::<Vec<_>>()
                );
            }
        }
        let all: String = gh
            .values()
            .map(|v| String::from_utf8_lossy(v).into_owned())
            .collect::<Vec<_>>()
            .join("\n");
        for w in &self.words {
            if !all.contains(w.as_str()) {
                let in_history = self.devs.iter().any(|d| {
                    d.history
                        .borrow()
                        .iter()
                        .any(|h| String::from_utf8_lossy(&h.1).contains(w.as_str()))
                });
                panic!("{w} is lost (in a device's history: {in_history}).\nGitHub: {:#?}\nops: {ops:?}", gh.iter().map(|(k, v)| (k.clone(), String::from_utf8_lossy(v).into_owned())).collect::<Vec<_>>());
            }
        }
        // Story marks still read as a story everywhere it is.
        if let Some(t) = self.gh.text(STORY) {
            let m = story::parse(&t);
            assert!(
                !m.order.is_empty() || !m.extra.is_empty(),
                "the story lost its blocks: {t}"
            );
        }
    }
}

proptest! {
    #![proptest_config(ProptestConfig { cases: std::env::var("PROPTEST_CASES").ok().and_then(|v| v.parse().ok()).unwrap_or(400), max_shrink_iters: 2000, .. ProptestConfig::default() })]

    #[test]
    fn devices_end_identical_and_no_word_is_lost(ops in proptest::collection::vec(op(), 1..60)) {
        let mut w = World::new();
        for o in &ops {
            w.apply(o);
        }
        w.settle();
        w.check(&ops);
    }
}

/// Cases the property test found, kept as plain tests.
#[test]
fn found_rename_to_the_same_name_on_three_devices() {
    let ops = vec![
        Op::Edit {
            dev: 0,
            note: 0,
            para: 0,
            new_para: false,
        },
        Op::Edit {
            dev: 0,
            note: 0,
            para: 0,
            new_para: false,
        },
        Op::Rename {
            dev: 0,
            note: 0,
            name: 0,
        },
        Op::New { dev: 2, name: 4 },
        Op::New { dev: 0, name: 4 },
        Op::Edit {
            dev: 1,
            note: 0,
            para: 0,
            new_para: false,
        },
        Op::Rename {
            dev: 1,
            note: 0,
            name: 4,
        },
        Op::Rename {
            dev: 2,
            note: 4510559182560406687,
            name: 0,
        },
    ];
    let mut w = World::new();
    for o in &ops {
        w.apply(o);
    }
    let show = |w: &World, label: &str| {
        if std::env::var("SIMSHOW").is_ok() {
            eprintln!("--- {label}");
            for d in &w.devs {
                eprintln!(
                    "{}: {:?}",
                    d.name,
                    d.all()
                        .into_iter()
                        .map(|(k, v)| (k, String::from_utf8_lossy(&v).replace('\n', "|")))
                        .collect::<Vec<_>>()
                );
            }
        }
    };
    show(&w, "before");
    for round in 0..4 {
        for d in &w.devs {
            let s = d.sync(&w.gh).unwrap();
            if std::env::var("SIMSHOW").is_ok() {
                eprintln!(
                    "{} round {round}: pulled {:?} pushed {:?} deleted {:?} merged {:?} copies {}",
                    d.name,
                    s.files.pulled,
                    s.files.pushed,
                    s.files.deleted,
                    s.merged
                        .iter()
                        .map(|m| (&m.path, m.conflicts))
                        .collect::<Vec<_>>(),
                    s.copies
                );
                eprintln!(
                    "   GitHub: {:?}",
                    w.gh.files()
                        .into_iter()
                        .map(|(k, v)| (k, String::from_utf8_lossy(&v).replace('\n', "|")))
                        .collect::<Vec<_>>()
                );
            }
        }
    }
    w.check(&ops);
}

#[test]
fn found_two_renames_after_a_crash() {
    let ops = vec![
        Op::New { dev: 0, name: 0 },
        Op::New { dev: 2, name: 0 },
        Op::New { dev: 1, name: 5 },
        Op::Story {
            dev: 0,
            seed: 0,
            cross: false,
        },
        Op::Crash { dev: 0, after: 3 },
        Op::New { dev: 0, name: 1 },
        Op::Crash { dev: 1, after: 6 },
        Op::Sync { dev: 2 },
        Op::Delete {
            dev: 0,
            note: 1228597436516331951,
        },
        Op::Sync { dev: 0 },
        Op::Rename {
            dev: 0,
            note: 3890143926784351316,
            name: 3,
        },
        Op::Rename {
            dev: 0,
            note: 17029802654750845077,
            name: 5,
        },
    ];
    let mut w = World::new();
    for o in &ops {
        w.apply(o);
    }
    let dump = |w: &World, label: &str| {
        if std::env::var("SIMSHOW").is_ok() {
            eprintln!("--- {label}");
            for d in &w.devs {
                eprintln!(
                    "{}: {:?}",
                    d.name,
                    d.all()
                        .into_iter()
                        .map(|(k, v)| (
                            k,
                            String::from_utf8_lossy(&v)
                                .chars()
                                .take(40)
                                .collect::<String>()
                                .replace('\n', "|")
                        ))
                        .collect::<Vec<_>>()
                );
            }
            eprintln!(
                "GitHub: {:?}",
                w.gh.files()
                    .into_iter()
                    .map(|(k, v)| (
                        k,
                        String::from_utf8_lossy(&v)
                            .chars()
                            .take(40)
                            .collect::<String>()
                            .replace('\n', "|")
                    ))
                    .collect::<Vec<_>>()
            );
        }
    };
    dump(&w, "before");
    for round in 0..4 {
        for d in &w.devs {
            let s = d.sync(&w.gh).unwrap();
            if std::env::var("SIMSHOW").is_ok() {
                eprintln!("{} round {round}: pulled {:?} pushed {:?} deleted {:?} merged {:?} renamed {:?}", d.name, s.files.pulled, s.files.pushed, s.files.deleted, s.merged.iter().map(|m| (&m.path, m.conflicts)).collect::<Vec<_>>(), s.renamed);
            }
        }
        dump(&w, &format!("after round {round}"));
    }
    w.check(&ops);
}
