//! Simple GitHub Sync's own simulation (`test/sim/names.sim.mjs`), case for case, on the Rust engine: a phone
//! that allows any name, a Windows laptop that does not, and GitHub.

use wb_sim::{Clock, Device, FakeGitHub};

const Q: &str = "？";

fn setup() -> (Clock, FakeGitHub, Device, Device) {
    let c = Clock::default();
    let gh = FakeGitHub::new(&c);
    let phone = Device::new("Phone", false, &c);
    let laptop = Device::new("Laptop", true, &c);
    (c, gh, phone, laptop)
}

/// As if the phone had synced the bad name with the plugin's old version: its records know the file.
fn known(d: &Device, gh: &FakeGitHub, path: &str) {
    use wb_sync::remote::{git_blob_sha, Remote};
    let f = d.files.borrow()[path].clone();
    let mut st = d.state.borrow_mut();
    st.key = d.settings.key();
    st.exclude = d.settings.exclude_key();
    st.files.insert(
        path.into(),
        wb_sync::state::FileRecord {
            sha: git_blob_sha(&f.0),
            mtime: f.1,
            size: f.0.len() as i64,
        },
    );
    st.commit = gh.head().unwrap();
    st.verified = true;
}

#[test]
fn note_named_on_the_phone_reaches_the_windows_laptop_under_a_look_alike_name() {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text("Corso/Altro.md", "altro");
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    phone.type_text("Corso/Why do I write?.md", "Because.");
    phone.sync(&gh).unwrap(); // the phone renames it before sending
    assert_eq!(
        gh.paths(),
        [
            "Corso/Altro.md".to_string(),
            format!("Corso/Why do I write{Q}.md")
        ]
    );
    let s = laptop.sync(&gh).unwrap();
    assert!(s.failed.is_empty());
    assert_eq!(laptop.paths(), gh.paths());
    assert_eq!(
        laptop.text(&format!("Corso/Why do I write{Q}.md")).unwrap(),
        "Because."
    );
}

#[test]
fn old_name_already_on_github_the_laptop_renames_it_there_and_receives_it() {
    let (_, gh, phone, laptop) = setup();
    gh.put(&[("Corso/Esercizio 0 - Why do I write?.md", "Text")], &[]);
    phone.type_text("Corso/Esercizio 0 - Why do I write?.md", "Text");
    let s = laptop.sync(&gh).unwrap();
    assert!(s.failed.is_empty(), "nothing fails on the laptop");
    let good = format!("Corso/Esercizio 0 - Why do I write{Q}.md");
    assert_eq!(gh.paths(), [good.clone()]);
    assert_eq!(laptop.paths(), [good.clone()]);
    assert_eq!(s.renamed.len(), 1, "the laptop says what it did");
    // The phone catches up: one note, the new name, nothing in the trash or duplicated.
    phone.sync(&gh).unwrap();
    assert_eq!(phone.paths(), [good.clone()]);
    assert_eq!(gh.paths(), [good.clone()]);
    laptop.sync(&gh).unwrap();
    assert_eq!(laptop.paths(), [good]);
}

#[test]
fn phone_already_synced_the_bad_name_rename_on_the_phone_no_copy_left_behind() {
    let (_, gh, phone, laptop) = setup();
    gh.put(&[("Why?.md", "A")], &[]);
    phone.type_text("Why?.md", "A");
    phone.sync(&gh).unwrap();
    assert_eq!(phone.paths(), [format!("Why{Q}.md")]);
    assert_eq!(gh.paths(), [format!("Why{Q}.md")]);
    assert!(
        phone.text("_trash/Why?.md").is_none(),
        "a rename is not a deletion"
    );
    let s = laptop.sync(&gh).unwrap();
    assert!(s.failed.is_empty());
    assert_eq!(laptop.paths(), [format!("Why{Q}.md")]);
}

#[test]
fn a_folder_with_a_bad_name_moves_with_everything_in_it() {
    let (_, gh, phone, laptop) = setup();
    phone.type_text("Idee: varie/Uno.md", "1");
    phone.type_text("Idee: varie/Due.md", "2");
    phone.sync(&gh).unwrap();
    let c = "꞉";
    let want = [
        format!("Idee{c} varie/Due.md"),
        format!("Idee{c} varie/Uno.md"),
    ];
    assert_eq!(gh.paths(), want);
    let s = laptop.sync(&gh).unwrap();
    assert!(s.failed.is_empty());
    assert_eq!(laptop.paths(), want);
}

#[test]
fn a_taken_look_alike_name_gets_a_number_instead_of_overwriting() {
    let (_, gh, _, laptop) = setup();
    gh.put(&[("A?.md", "bad"), (&format!("A{Q}.md"), "good")], &[]);
    let s = laptop.sync(&gh).unwrap();
    assert!(s.failed.is_empty());
    assert_eq!(gh.paths(), [format!("A{Q} (2).md"), format!("A{Q}.md")]);
    assert_eq!(laptop.text(&format!("A{Q}.md")).unwrap(), "good");
    assert_eq!(laptop.text(&format!("A{Q} (2).md")).unwrap(), "bad");
}

#[test]
fn ordinary_names_are_left_alone() {
    let (_, gh, phone, laptop) = setup();
    phone.type_text("Perché sì.md", "x");
    phone.type_text("V24 Eng 3+.md", "y");
    phone.sync(&gh).unwrap();
    laptop.sync(&gh).unwrap();
    assert_eq!(laptop.paths(), ["Perché sì.md", "V24 Eng 3+.md"]);
    assert_eq!(
        gh.log
            .borrow()
            .iter()
            .filter(|h| h.contains("renamed"))
            .count(),
        0
    );
}

#[test]
fn phone_that_synced_the_bad_name_with_the_old_version_github_ends_with_the_new_name_only() {
    let (_, gh, phone, laptop) = setup();
    gh.put(&[("Why?.md", "A")], &[]);
    phone.type_text("Why?.md", "A");
    known(&phone, &gh, "Why?.md");
    phone.sync(&gh).unwrap();
    assert_eq!(phone.paths(), [format!("Why{Q}.md")]);
    assert_eq!(gh.paths(), [format!("Why{Q}.md")]);
    let s = laptop.sync(&gh).unwrap();
    assert!(s.failed.is_empty());
    assert_eq!(laptop.paths(), [format!("Why{Q}.md")]);
}

#[test]
fn renamed_on_the_phone_and_edited_before_the_laptop_renamed_it_on_github_nothing_lost() {
    let (_, gh, phone, laptop) = setup();
    gh.put(&[("Why?.md", "A")], &[]);
    phone.type_text("Why?.md", "A");
    known(&phone, &gh, "Why?.md");
    laptop.sync(&gh).unwrap(); // GitHub now has Why？ ("A")
    phone.type_text("Why?.md", "A, then more"); // edited on the phone before it heard
    phone.sync(&gh).unwrap();
    let texts: Vec<String> = phone.paths().iter().filter_map(|p| phone.text(p)).collect();
    assert!(
        texts.iter().any(|x| x == "A, then more"),
        "the phone's edit survives"
    );
    assert!(
        gh.paths().iter().all(|p| !p.contains('?')),
        "no bad names left on GitHub"
    );
    phone.sync(&gh).unwrap();
    let s = laptop.sync(&gh).unwrap();
    assert!(s.failed.is_empty());
    let lt: Vec<String> = laptop
        .paths()
        .iter()
        .filter_map(|p| laptop.text(p))
        .collect();
    assert!(
        lt.iter().any(|x| x == "A, then more"),
        "and reaches the laptop: {lt:?}"
    );
}
