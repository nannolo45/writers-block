//! Device sync (Phase 10): scenarios with a phone, a Windows laptop and a Linux machine meeting directly or
//! through the storage folder.

use wb_sim::mesh::{meet, FlakyStore, MeshDevice};
use wb_sim::Clock;

fn three() -> (MeshDevice, MeshDevice, MeshDevice, FlakyStore) {
    let c = Clock::default();
    (
        MeshDevice::new("Phone", false, &c),
        MeshDevice::new("Laptop", true, &c),
        MeshDevice::new("Fedora", false, &c),
        FlakyStore::default(),
    )
}

fn store_all(devs: &[&MeshDevice], s: &FlakyStore) {
    for _ in 0..2 {
        for d in devs {
            d.sync_store(s, None).expect("sync");
        }
    }
}

fn same(devs: &[&MeshDevice]) {
    for d in &devs[1..] {
        assert_eq!(
            devs[0].dev.all(),
            d.dev.all(),
            "{} and {}",
            devs[0].dev.name,
            d.dev.name
        );
    }
}

#[test]
fn a_note_reaches_the_others_through_storage() {
    let (p, l, f, s) = three();
    p.dev.type_text("Uno.md", "Il faro.\n");
    store_all(&[&p, &l, &f], &s);
    assert_eq!(l.dev.text("Uno.md").as_deref(), Some("Il faro.\n"));
    same(&[&p, &l, &f]);
    // Nothing in storage but contents by hash and one manifest per device.
    for k in s.inner.files.borrow().keys() {
        assert!(
            k.starts_with("blobs/") || k.starts_with("manifests/id-"),
            "{k}"
        );
    }
}

#[test]
fn edits_in_different_paragraphs_are_joined_directly() {
    let (p, l, _, _) = three();
    p.dev.type_text("Uno.md", "Primo.\n\nSecondo.\n");
    meet(&p, &l, None, None).unwrap();
    p.dev
        .type_text("Uno.md", "Primo, al telefono.\n\nSecondo.\n");
    l.dev
        .type_text("Uno.md", "Primo.\n\nSecondo, al portatile.\n");
    meet(&p, &l, None, None).unwrap();
    let want = "Primo, al telefono.\n\nSecondo, al portatile.\n";
    assert_eq!(p.dev.text("Uno.md").as_deref(), Some(want));
    same(&[&p, &l]);
}

#[test]
fn the_same_words_keep_both_and_a_version() {
    let (p, l, _, s) = three();
    p.dev.type_text("Uno.md", "La notte era fredda.\n");
    store_all(&[&p, &l], &s);
    p.dev.type_text("Uno.md", "La notte era gelida.\n");
    l.dev.type_text("Uno.md", "La notte era tiepida.\n");
    store_all(&[&p, &l], &s);
    let t = p.dev.text("Uno.md").unwrap();
    assert!(
        t.contains("gelida") && t.contains("tiepida") && t.contains('⟦'),
        "{t}"
    );
    let versions: Vec<String> = p
        .dev
        .paths()
        .into_iter()
        .filter(|x| x.starts_with("_versions/Uno.md/"))
        .collect();
    assert_eq!(versions.len(), 1, "{versions:?}");
    same(&[&p, &l]);
}

#[test]
fn renamed_on_one_and_edited_on_the_other_keeps_both() {
    let (p, l, _, s) = three();
    p.dev
        .type_text("Uno.md", "Il guardiano sale le scale ogni sera.\n");
    store_all(&[&p, &l], &s);
    assert!(l.rename_note("Uno.md", "Il faro.md"));
    p.dev
        .type_text("Uno.md", "Il guardiano sale le scale ogni sera, piano.\n");
    store_all(&[&p, &l], &s);
    for d in [&p, &l] {
        assert_eq!(d.dev.paths(), vec!["Il faro.md".to_string()]);
        assert!(d.dev.text("Il faro.md").unwrap().contains("piano"));
    }
    same(&[&p, &l]);
}

#[test]
fn renamed_outside_the_app_is_still_a_rename() {
    let (p, l, _, s) = three();
    p.dev
        .type_text("Uno.md", "Il guardiano sale le scale ogni sera.\n");
    store_all(&[&p, &l], &s);
    // A file manager: the old name goes, a new one with a small change appears.
    p.dev.delete_quietly("Uno.md");
    p.dev
        .type_text("Faro.md", "Il guardiano sale le scale ogni sera, stanco.\n");
    l.dev
        .type_text("Uno.md", "Il vecchio guardiano sale le scale ogni sera.\n");
    store_all(&[&p, &l], &s);
    let t = l.dev.text("Faro.md").unwrap();
    assert!(t.contains("vecchio") && t.contains("stanco"), "{t}");
    assert!(l.dev.text("Uno.md").is_none());
    same(&[&p, &l]);
}

#[test]
fn an_edit_beats_a_deletion() {
    let (p, l, _, s) = three();
    p.dev.type_text("Uno.md", "Uno.\n");
    store_all(&[&p, &l], &s);
    p.dev.delete("Uno.md");
    l.dev.type_text("Uno.md", "Uno, rivisto.\n");
    store_all(&[&p, &l], &s);
    assert_eq!(p.dev.text("Uno.md").as_deref(), Some("Uno, rivisto.\n"));
    same(&[&p, &l]);
}

#[test]
fn a_deletion_reaches_the_others_as_a_copy_in_the_trash() {
    let (p, l, _, s) = three();
    p.dev.type_text("Uno.md", "Uno.\n");
    store_all(&[&p, &l], &s);
    p.dev.delete("Uno.md");
    store_all(&[&p, &l], &s);
    assert!(l.dev.text("Uno.md").is_none());
    assert_eq!(l.dev.text("_trash/Uno.md").as_deref(), Some("Uno.\n"));
    same(&[&p, &l]);
}

#[test]
fn two_new_notes_with_one_name_become_one() {
    let (p, l, _, s) = three();
    p.dev.type_text("Idea.md", "Un faro.\n");
    l.dev.type_text("Idea.md", "Una tempesta.\n");
    store_all(&[&p, &l], &s);
    let t = p.dev.text("Idea.md").unwrap();
    assert!(t.contains("faro") && t.contains("tempesta"), "{t}");
    same(&[&p, &l]);
}

#[test]
fn the_same_vault_on_two_devices_is_not_doubled() {
    // Device sync turned on where GitHub already kept both alike, the phone one paragraph further on.
    let (p, l, _, s) = three();
    let text = "Primo paragrafo, uguale.\n\nSecondo paragrafo, uguale.\n";
    l.dev.type_text("Romanzo/Uno.md", text);
    l.dev.type_text("Poesie/Mare.md", "Onda.\n");
    p.dev.type_text(
        "Romanzo/Uno.md",
        &format!("{text}\nTerzo, scritto sul telefono.\n"),
    );
    p.dev.type_text("Poesie/Mare.md", "Onda.\n");
    store_all(&[&l, &p], &s);
    let t = p.dev.text("Romanzo/Uno.md").unwrap();
    assert_eq!(t.matches("Primo paragrafo").count(), 1, "{t}");
    assert!(t.contains("Terzo, scritto sul telefono."), "{t}");
    assert_eq!(p.dev.text("Poesie/Mare.md").unwrap(), "Onda.\n");
    same(&[&p, &l]);
}

#[test]
fn names_windows_cannot_store_get_look_alikes_everywhere() {
    let (p, l, f, s) = three();
    p.dev.type_text("Why do I write?.md", "Perché.\n");
    store_all(&[&p, &l, &f], &s);
    store_all(&[&p, &l, &f], &s);
    for d in [&p, &l, &f] {
        assert_eq!(d.dev.paths(), vec!["Why do I write？.md".to_string()]);
    }
    same(&[&p, &l, &f]);
}

#[test]
fn direct_and_storage_mix() {
    let (p, l, f, s) = three();
    p.dev.type_text("Uno.md", "Uno.\n");
    meet(&p, &l, None, None).unwrap();
    // The laptop sends it to storage; the Linux machine, never near the phone, gets it there.
    l.sync_store(&s, None).unwrap();
    f.sync_store(&s, None).unwrap();
    assert_eq!(f.dev.text("Uno.md").as_deref(), Some("Uno.\n"));
    f.dev.type_text("Uno.md", "Uno, da Fedora.\n");
    f.sync_store(&s, None).unwrap();
    p.sync_store(&s, None).unwrap();
    meet(&p, &l, None, None).unwrap();
    assert_eq!(l.dev.text("Uno.md").as_deref(), Some("Uno, da Fedora.\n"));
    same(&[&p, &l, &f]);
}

#[test]
fn a_sync_cut_off_halfway_finishes_next_time() {
    let (p, l, _, s) = three();
    for i in 0..6 {
        p.dev
            .type_text(&format!("N{i}.md"), &format!("Nota {i}.\n"));
    }
    store_all(&[&p, &l], &s);
    for i in 0..6 {
        p.dev
            .type_text(&format!("N{i}.md"), &format!("Nota {i}, al telefono.\n"));
        l.dev.type_text(
            &format!("N{i}.md"),
            &format!("Nota {i}.\n\nE al portatile.\n"),
        );
    }
    p.sync_store(&s, None).unwrap();
    assert!(l.sync_store(&s, Some(3)).is_err());
    s.fail_after.set(Some(4));
    assert!(l.sync_store(&s, None).is_err());
    store_all(&[&p, &l], &s);
    for i in 0..6 {
        let t = l.dev.text(&format!("N{i}.md")).unwrap();
        assert_eq!(t, format!("Nota {i}, al telefono.\n\nE al portatile.\n"));
    }
    same(&[&p, &l]);
}
