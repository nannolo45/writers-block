//! A novel whose chapters are cut into sections (PLAN, section 6, "Chapters cut into blocks"; section 8,
//! points 9–10): two chapter notes with section marks of their own, and the novel's plan, where each section is a
//! block with `parent` set to its chapter. Both devices change chapters and plan before they meet; afterwards
//! both hold the same files, every edit is kept, and the sections are in the order the side that moved them chose.

use serde_json::{json, Value};
use wb_sim::{Clock, Device, FakeGitHub};
use wb_sync::merge::story;

const CH1: &str = "Romanzi/Il faro/01 L'arrivo.md";
const CH2: &str = "Romanzi/Il faro/02 La tempesta.md";
const PLAN: &str = "_planner/Romanzi__Il faro.md";

const S1: &str = "Il guardiano arriva all'isola con la barca del postino.";
const S2: &str = "La casa del faro è fredda e piena di sale.";
const S3: &str = "Il vento gira a nord e il mare si alza.";
const S4A: &str = "La radio gracchia un avviso di burrasca.";
const S4B: &str = "Il cane si nasconde sotto il tavolo.";

fn chapter(sections: &[(&str, &str, &str)]) -> String {
    sections
        .iter()
        .map(|(id, title, body)| format!("{}\n{body}\n", story::mark_line(id, &[], title)))
        .collect::<Vec<_>>()
        .join("\n")
}

fn section(id: &str, title: &str, parent: &str, mx: i64) -> Value {
    json!({"id": id, "title": title, "parent": parent, "mx": mx, "my": 120, "crossed": false})
}

fn base_plan() -> Value {
    json!({
        "folder": "Romanzi/Il faro",
        "kind": "novel",
        "blocks": [
            {"id": "ch1", "title": "L'arrivo", "note": CH1, "mx": 40, "my": 40, "crossed": false},
            section("s1", "La barca", "ch1", 64),
            section("s2", "La casa", "ch1", 64),
            {"id": "ch2", "title": "La tempesta", "note": CH2, "mx": 240, "my": 40, "crossed": false},
            section("s3", "Il vento", "ch2", 264),
            section("s4", "La radio", "ch2", 264),
        ],
        "order": ["ch1", "ch2"],
    })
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

fn read_plan(text: &str) -> Value {
    let a = text.find("```json\n").unwrap() + 8;
    let b = text.rfind("\n```").unwrap();
    serde_json::from_str(&text[a..b]).unwrap()
}

fn block<'a>(p: &'a Value, id: &str) -> &'a Value {
    p["blocks"]
        .as_array()
        .unwrap()
        .iter()
        .find(|b| b["id"] == id)
        .unwrap_or_else(|| panic!("block {id} missing: {p:#}"))
}

fn ids(p: &Value) -> Vec<String> {
    p["blocks"]
        .as_array()
        .unwrap()
        .iter()
        .map(|b| b["id"].as_str().unwrap().to_string())
        .collect()
}

fn setup() -> (FakeGitHub, Device, Device) {
    let c = Clock::default();
    let gh = FakeGitHub::new(&c);
    let phone = Device::new("Phone", false, &c);
    let laptop = Device::new("Laptop", true, &c);
    laptop.type_text(
        CH1,
        &chapter(&[("s1", "La barca", S1), ("s2", "La casa", S2)]),
    );
    laptop.type_text(
        CH2,
        &chapter(&[
            ("s3", "Il vento", S3),
            ("s4", "La radio", &format!("{S4A}\n\n{S4B}")),
        ]),
    );
    laptop.type_text(PLAN, &plan_file(&base_plan()));
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    assert_eq!(phone.all(), gh.files());
    (gh, phone, laptop)
}

fn both_have(gh: &FakeGitHub, a: &Device, b: &Device) {
    a.sync(gh).unwrap();
    b.sync(gh).unwrap();
    a.sync(gh).unwrap();
    assert_eq!(a.all(), gh.files(), "{} matches GitHub", a.name);
    assert_eq!(b.all(), gh.files(), "{} matches GitHub", b.name);
}

/// Every order the two devices can meet GitHub in: `change` edits both devices, `check` looks at GitHub after.
fn both_orders(change: impl Fn(&FakeGitHub, &Device, &Device), check: impl Fn(&FakeGitHub, bool)) {
    for laptop_first in [true, false] {
        let (gh, phone, laptop) = setup();
        change(&gh, &phone, &laptop);
        if laptop_first {
            laptop.sync(&gh).unwrap();
            phone.sync(&gh).unwrap();
        } else {
            phone.sync(&gh).unwrap();
            laptop.sync(&gh).unwrap();
        }
        both_have(&gh, &laptop, &phone);
        check(&gh, laptop_first);
    }
}

#[test]
fn two_chapters_with_sections_changed_on_both_devices() {
    // Laptop: in chapter 1 moves "La casa" before "La barca" (on the board: the chapter's note is rewritten in
    // the new order) and moves its card on the map; in chapter 2 edits the start of "Il vento".
    // Phone: in chapter 1 edits "La barca"; in chapter 2 edits the end of "Il vento" and cuts a new section
    // "Il cane" out of "La radio" with Make block (a new mark in the note, a new block in the plan).
    both_orders(
        |_, phone, laptop| {
            laptop.type_text(
                CH1,
                &chapter(&[("s2", "La casa", S2), ("s1", "La barca", S1)]),
            );
            laptop.type_text(
                CH2,
                &chapter(&[
                    (
                        "s3",
                        "Il vento",
                        &format!("Di notte {}", S3.replacen('I', "i", 1)),
                    ),
                    ("s4", "La radio", &format!("{S4A}\n\n{S4B}")),
                ]),
            );
            let mut p = base_plan();
            let b = p["blocks"].as_array_mut().unwrap();
            b.swap(1, 2);
            b[1]["mx"] = json!(90);
            laptop.type_text(PLAN, &plan_file(&p));

            phone.type_text(
                CH1,
                &chapter(&[
                    (
                        "s1",
                        "La barca",
                        &S1.replace("la barca", "la vecchia barca"),
                    ),
                    ("s2", "La casa", S2),
                ]),
            );
            phone.type_text(
                CH2,
                &chapter(&[
                    (
                        "s3",
                        "Il vento",
                        &S3.replace("si alza", "si alza in fretta"),
                    ),
                    ("s4", "La radio", S4A),
                    ("s5", "Il cane", S4B),
                ]),
            );
            let mut p = base_plan();
            p["blocks"]
                .as_array_mut()
                .unwrap()
                .push(section("s5", "Il cane", "ch2", 264));
            phone.type_text(PLAN, &plan_file(&p));
        },
        |gh, laptop_first| {
            let c1 = story::parse(&gh.text(CH1).unwrap());
            assert_eq!(c1.order, ["s2", "s1"], "laptop first: {laptop_first}");
            assert_eq!(
                c1.body["s1"].trim(),
                "Il guardiano arriva all'isola con la vecchia barca del postino."
            );
            let c2 = story::parse(&gh.text(CH2).unwrap());
            assert_eq!(c2.order, ["s3", "s4", "s5"]);
            assert_eq!(
                c2.body["s3"].trim(),
                "Di notte il vento gira a nord e il mare si alza in fretta."
            );
            assert_eq!(c2.body["s4"].trim(), S4A);
            assert_eq!(c2.body["s5"].trim(), S4B);
            assert_eq!(c2.titles["s5"], "Il cane");
            let p = read_plan(&gh.text(PLAN).unwrap());
            assert_eq!(p["order"], json!(["ch1", "ch2"]));
            assert_eq!(ids(&p), ["ch1", "s2", "s1", "ch2", "s3", "s4", "s5"]);
            assert_eq!(block(&p, "s2")["mx"], 90, "the laptop's move on the map");
            assert_eq!(block(&p, "s5")["parent"], "ch2", "the phone's new section");
            assert_eq!(block(&p, "s1")["parent"], "ch1");
            // Nothing clashed, so no version and no ⟦…⟧ anywhere.
            assert!(!gh.paths().iter().any(|p| p.starts_with("_versions/")));
            assert!(!gh.text(CH2).unwrap().contains('⟦'));
        },
    );
}

#[test]
fn a_section_crossed_out_on_one_device_and_edited_on_the_other() {
    // Laptop crosses out "La casa" and moves chapter 2 before chapter 1; the phone edits "La casa".
    both_orders(
        |_, phone, laptop| {
            let mut m = story::parse(&laptop.text(CH1).unwrap());
            m.crossed.push("s2".into());
            laptop.type_text(CH1, &story::serialize(&m));
            let mut p = base_plan();
            p["order"] = json!(["ch2", "ch1"]);
            p["blocks"][2]["crossed"] = json!(true);
            laptop.type_text(PLAN, &plan_file(&p));

            phone.type_text(
                CH1,
                &chapter(&[
                    ("s1", "La barca", S1),
                    ("s2", "La casa", &S2.replace("fredda e", "fredda, umida e")),
                ]),
            );
        },
        |gh, _| {
            let c1 = story::parse(&gh.text(CH1).unwrap());
            assert_eq!(c1.crossed, ["s2"]);
            assert_eq!(
                c1.body["s2"].trim(),
                "La casa del faro è fredda, umida e piena di sale."
            );
            let p = read_plan(&gh.text(PLAN).unwrap());
            assert_eq!(p["order"], json!(["ch2", "ch1"]));
            assert_eq!(block(&p, "s2")["crossed"], true);
            assert_eq!(block(&p, "s2")["parent"], "ch1");
        },
    );
}

#[test]
fn both_devices_make_a_new_section_in_the_same_chapter() {
    // Each device cuts a different section in two with Make block, so each makes a new block with its own id.
    let s1b = "Sul molo non c'è nessuno.";
    let s2b = "Dalla finestra si vede solo grigio.";
    both_orders(
        move |gh, phone, laptop| {
            // Both had the longer texts before cutting.
            let longer = chapter(&[
                ("s1", "La barca", &format!("{S1}\n\n{s1b}")),
                ("s2", "La casa", &format!("{S2}\n\n{s2b}")),
            ]);
            laptop.type_text(CH1, &longer);
            laptop.sync(gh).unwrap();
            phone.sync(gh).unwrap();

            phone.type_text(
                CH1,
                &chapter(&[
                    ("s1", "La barca", S1),
                    ("p1", "Il molo", s1b),
                    ("s2", "La casa", &format!("{S2}\n\n{s2b}")),
                ]),
            );
            let mut p = base_plan();
            p["blocks"]
                .as_array_mut()
                .unwrap()
                .insert(2, section("p1", "Il molo", "ch1", 64));
            phone.type_text(PLAN, &plan_file(&p));

            laptop.type_text(
                CH1,
                &chapter(&[
                    ("s1", "La barca", &format!("{S1}\n\n{s1b}")),
                    ("s2", "La casa", S2),
                    ("l1", "La finestra", s2b),
                ]),
            );
            let mut p = base_plan();
            p["blocks"]
                .as_array_mut()
                .unwrap()
                .insert(3, section("l1", "La finestra", "ch1", 64));
            laptop.type_text(PLAN, &plan_file(&p));
        },
        move |gh, laptop_first| {
            let c1 = story::parse(&gh.text(CH1).unwrap());
            assert_eq!(
                c1.order,
                ["s1", "p1", "s2", "l1"],
                "laptop first: {laptop_first}"
            );
            assert_eq!(c1.body["s1"].trim(), S1);
            assert_eq!(c1.body["p1"].trim(), s1b);
            assert_eq!(c1.body["s2"].trim(), S2);
            assert_eq!(c1.body["l1"].trim(), s2b);
            let p = read_plan(&gh.text(PLAN).unwrap());
            assert_eq!(block(&p, "p1")["parent"], "ch1");
            assert_eq!(block(&p, "l1")["parent"], "ch1");
            assert_eq!(ids(&p).len(), 8);
        },
    );
}
