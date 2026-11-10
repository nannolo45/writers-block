//! Property tests (PLAN, section 8, point 7): three devices (a phone, a Windows laptop, a Linux machine) and
//! GitHub, put through random sequences of edits, new notes, deletions, renames, story reorders and crossings,
//! syncs, and syncs that crash halfway. Afterwards every device syncs a few times without trouble; then all of
//! them must hold exactly what GitHub holds, and every word ever typed must still be somewhere on GitHub: in its
//! note, in a merged note (marked, if both devices changed the same words), in a version, or in the trash.

use proptest::prelude::*;
use serde_json::{json, Value};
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
    /// In a novel's chapter cut into sections: reorder its sections (0), cross one out or restore it (1), or cut a
    /// new section out of one with Make block (2). The novel's plan changes with it, as the app writes it.
    Chapter {
        dev: usize,
        seed: u64,
        what: u8,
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

/// The same, with sections of a novel's chapters moved, crossed out and cut on every device.
fn op_novel() -> impl Strategy<Value = Op> {
    prop_oneof![
        5 => op(),
        2 => (0usize..3, any::<u64>(), 0u8..3).prop_map(|(dev, seed, what)| Op::Chapter { dev, seed, what }),
    ]
}

const CHAPTERS: [&str; 2] = [
    "Romanzi/Il faro/01 L'arrivo.md",
    "Romanzi/Il faro/02 La tempesta.md",
];
const PLAN: &str = "_planner/Romanzi__Il faro.md";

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

    /// Also a novel of two chapters, each cut into sections, and its plan (blocks with `parent`).
    fn with_novel() -> World {
        let w = World::new();
        let d = &w.devs[1];
        d.type_text(
            CHAPTERS[0],
            "%% sp:s1 · La barca %%\nIl guardiano arriva.\n\nSul molo non c'è nessuno.\n\n%% sp:s2 · La casa %%\nLa casa è fredda.\n",
        );
        d.type_text(
            CHAPTERS[1],
            "%% sp:s3 · Il vento %%\nIl vento gira.\n\nIl mare si alza.\n\n%% sp:s4 · La radio %%\nLa radio gracchia.\n\nIl cane si nasconde.\n",
        );
        let sec =
            |id: &str, ch: &str| json!({"id": id, "title": id, "parent": ch, "crossed": false});
        let plan = json!({
            "folder": "Romanzi/Il faro",
            "kind": "novel",
            "blocks": [
                {"id": "ch1", "title": "L'arrivo", "note": CHAPTERS[0], "crossed": false},
                sec("s1", "ch1"), sec("s2", "ch1"),
                {"id": "ch2", "title": "La tempesta", "note": CHAPTERS[1], "crossed": false},
                sec("s3", "ch2"), sec("s4", "ch2"),
            ],
            "order": ["ch1", "ch2"],
        });
        d.type_text(PLAN, &plan_file(&plan));
        for d in [&w.devs[1], &w.devs[0], &w.devs[2], &w.devs[1]] {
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
            Op::Chapter { dev, seed, what } => {
                let d = &self.devs[dev];
                let ch = CHAPTERS[(seed % 2) as usize];
                let Some(text) = d.text(ch) else { return };
                let mut m = story::parse(&text);
                let n = m.order.len();
                if n == 0 {
                    return;
                }
                let parent = if seed % 2 == 0 { "ch1" } else { "ch2" };
                let mut plan = d.text(PLAN).and_then(|t| read_plan(&t));
                match what {
                    0 => {
                        m.order.rotate_left((seed as usize / 2) % n);
                        if let Some(p) = plan.as_mut() {
                            // The plan lists a chapter's sections in the note's order.
                            if let Some(bs) = p["blocks"].as_array_mut() {
                                let mut mine: Vec<Value> = m
                                    .order
                                    .iter()
                                    .filter_map(|id| {
                                        bs.iter().find(|b| b["id"] == id.as_str()).cloned()
                                    })
                                    .collect();
                                let at = bs.iter().position(|b| b["parent"] == parent);
                                bs.retain(|b| !mine.iter().any(|x| x["id"] == b["id"]));
                                let at = at.unwrap_or(bs.len()).min(bs.len());
                                for (k, b) in mine.drain(..).enumerate() {
                                    bs.insert(at + k, b);
                                }
                            }
                        }
                    }
                    1 => {
                        let id = m.order[(seed as usize / 2) % n].clone();
                        let crossed = if let Some(i) = m.crossed.iter().position(|x| *x == id) {
                            m.crossed.remove(i);
                            false
                        } else {
                            m.crossed.push(id.clone());
                            true
                        };
                        if let Some(b) = plan.as_mut().and_then(|p| block_mut(p, &id)) {
                            b["crossed"] = json!(crossed);
                        }
                    }
                    _ => {
                        // Make block on the paragraphs after the first of a section that has more than one.
                        let id = m.order[(seed as usize / 2) % n].clone();
                        if m.crossed.contains(&id) {
                            return;
                        }
                        let body = m.body.get(&id).cloned().unwrap_or_default();
                        let Some((keep, cut)) = body.trim().split_once("\n\n") else {
                            return;
                        };
                        self.n.set(self.n.get() + 1);
                        let new = format!("n{}", self.n.get());
                        m.body.insert(id.clone(), keep.to_string());
                        m.body.insert(new.clone(), cut.to_string());
                        m.titles.insert(new.clone(), new.clone());
                        let k = m.order.iter().position(|x| *x == id).unwrap();
                        m.order.insert(k + 1, new.clone());
                        if let Some(p) = plan.as_mut() {
                            if let Some(bs) = p["blocks"].as_array_mut() {
                                let at = bs
                                    .iter()
                                    .position(|b| b["id"] == id.as_str())
                                    .map_or(bs.len(), |i| i + 1);
                                bs.insert(at, json!({"id": new, "title": new, "parent": parent, "crossed": false}));
                            }
                        }
                    }
                }
                d.type_text(ch, &story::serialize(&m));
                if let Some(p) = plan {
                    d.type_text(PLAN, &plan_file(&p));
                }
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
        // A novel's chapters still read as sections, and its plan still reads, with every section under a chapter.
        for ch in CHAPTERS {
            if let Some(t) = self.gh.text(ch) {
                let m = story::parse(&t);
                assert!(
                    !m.order.is_empty() || !m.extra.is_empty(),
                    "{ch} lost its sections: {t}\nops: {ops:?}"
                );
            }
        }
        if let Some(t) = self.gh.text(PLAN) {
            let p = read_plan(&t)
                .unwrap_or_else(|| panic!("the plan no longer reads: {t}\nops: {ops:?}"));
            for b in p["blocks"].as_array().unwrap() {
                assert!(
                    b["parent"].is_null() || b["parent"] == "ch1" || b["parent"] == "ch2",
                    "{b}\nops: {ops:?}"
                );
            }
            let ids: Vec<String> = p["blocks"]
                .as_array()
                .unwrap()
                .iter()
                .map(|b| b["id"].to_string())
                .collect();
            let unique: std::collections::BTreeSet<&String> = ids.iter().collect();
            assert_eq!(
                ids.len(),
                unique.len(),
                "a block twice in the plan: {t}\nops: {ops:?}"
            );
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

    /// The same with a novel whose two chapters are cut into sections (PLAN, section 6, question 17).
    #[test]
    fn a_novel_cut_into_sections_ends_identical_and_no_word_is_lost(ops in proptest::collection::vec(op_novel(), 1..60)) {
        let mut w = World::with_novel();
        for o in &ops {
            w.apply(o);
        }
        w.settle();
        w.check(&ops);
    }
}

/// The plan's file as Story Planner writes it: one line, then the JSON with an indent of one space.
fn plan_file(p: &Value) -> String {
    let mut out = Vec::new();
    let fmt = serde_json::ser::PrettyFormatter::with_indent(b" ");
    let mut ser = serde_json::Serializer::with_formatter(&mut out, fmt);
    serde::Serialize::serialize(p, &mut ser).unwrap();
    format!(
        "The plan of “Il faro”. Kept by the Story Planner plugin: change it there.\n\n```json\n{}\n```\n",
        String::from_utf8(out).unwrap()
    )
}

fn read_plan(text: &str) -> Option<Value> {
    let a = text.find("```json\n")? + 8;
    let b = text.rfind("\n```")?;
    serde_json::from_str(text.get(a..b)?).ok()
}

fn block_mut<'a>(p: &'a mut Value, id: &str) -> Option<&'a mut Value> {
    p["blocks"]
        .as_array_mut()?
        .iter_mut()
        .find(|b| b["id"] == id)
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

/// Found by CI on 10 Nov (0.14.0's run): a story crossed out twice on one device while the other two edit, delete,
/// rename and crash; a word typed on the third device was lost from GitHub (it stayed in that device's History).
#[test]
fn found_story_crossed_twice_while_others_edit() {
    let ops = vec![
        Op::Story {
            dev: 2,
            seed: 6055544520755727150,
            cross: true,
        },
        Op::Edit {
            dev: 2,
            note: 0,
            para: 0,
            new_para: true,
        },
        Op::New { dev: 0, name: 4 },
        Op::Delete { dev: 1, note: 0 },
        Op::Sync { dev: 2 },
        Op::New { dev: 1, name: 0 },
        Op::Rename {
            dev: 0,
            note: 1992865905502258727,
            name: 5,
        },
        Op::Story {
            dev: 2,
            seed: 16017847056113124719,
            cross: true,
        },
        Op::Crash { dev: 0, after: 7 },
        Op::Sync { dev: 2 },
        Op::CrashSending { dev: 1 },
        Op::Edit {
            dev: 1,
            note: 7561934415028678779,
            para: 6566589244290225487,
            new_para: false,
        },
        Op::Edit {
            dev: 0,
            note: 4430457528500143404,
            para: 399323198035808258,
            new_para: false,
        },
        Op::Sync { dev: 1 },
        Op::Edit {
            dev: 2,
            note: 2037732716106993428,
            para: 0,
            new_para: true,
        },
        Op::Sync { dev: 0 },
        Op::Sync { dev: 2 },
        Op::Edit {
            dev: 0,
            note: 4800276201344173443,
            para: 14561144830791865052,
            new_para: false,
        },
    ];
    let mut w = World::new();
    for o in &ops {
        w.apply(o);
    }
    w.settle();
    w.check(&ops);
}
