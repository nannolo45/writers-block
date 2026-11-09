//! Two devices change the same note before they meet: what each ends with.

use wb_sim::{Clock, Device, FakeGitHub};
use wb_sync::merge::How;

fn setup() -> (Clock, FakeGitHub, Device, Device) {
    let c = Clock::default();
    let gh = FakeGitHub::new(&c);
    let phone = Device::new("Phone", false, &c);
    let laptop = Device::new("Laptop", true, &c);
    (c, gh, phone, laptop)
}

fn both_have(gh: &FakeGitHub, a: &Device, b: &Device) {
    a.sync(gh).unwrap();
    b.sync(gh).unwrap();
    a.sync(gh).unwrap();
    assert_eq!(a.all(), gh.files(), "{} matches GitHub", a.name);
    assert_eq!(b.all(), gh.files(), "{} matches GitHub", b.name);
}

const STORY: &str = "Il guardiano sale la scala.\n\nLa radio gracchia.\n\nIl cane abbaia.\n";

#[test]
fn edits_in_different_paragraphs_are_joined_on_both_devices() {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text("Il faro.md", STORY);
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    laptop.type_text(
        "Il faro.md",
        &STORY.replace("sale la scala", "sale la scala stretta"),
    );
    phone.type_text(
        "Il faro.md",
        &STORY.replace("Il cane abbaia.", "Il cane abbaia due volte."),
    );
    laptop.sync(&gh).unwrap();
    let s = phone.sync(&gh).unwrap();
    assert_eq!(s.merged.len(), 1);
    assert_eq!(
        (
            s.merged[0].how,
            s.merged[0].conflicts,
            s.merged[0].with.as_str()
        ),
        (How::Words, 0, "Laptop")
    );
    assert!(
        s.merged[0].version.is_none(),
        "no version when nothing clashed"
    );
    both_have(&gh, &laptop, &phone);
    assert_eq!(
        laptop.text("Il faro.md").unwrap(),
        "Il guardiano sale la scala stretta.\n\nLa radio gracchia.\n\nIl cane abbaia due volte.\n"
    );
    // The phone's text before the merge, and the laptop's, are in the phone's history.
    assert!(phone
        .history
        .borrow()
        .iter()
        .any(|h| h.2.contains("before merging")));
}

#[test]
fn the_same_paragraph_in_different_places_is_joined() {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text(
        "n.md",
        "Alle sei il guardiano sale la scala e accende la luce.\n",
    );
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    laptop.type_text(
        "n.md",
        "Alle sei in punto il guardiano sale la scala e accende la luce.\n",
    );
    phone.type_text(
        "n.md",
        "Alle sei il guardiano sale la scala e accende la grande luce.\n",
    );
    phone.sync(&gh).unwrap();
    laptop.sync(&gh).unwrap();
    both_have(&gh, &laptop, &phone);
    assert_eq!(
        laptop.text("n.md").unwrap(),
        "Alle sei in punto il guardiano sale la scala e accende la grande luce.\n"
    );
}

#[test]
fn the_same_words_keep_both_marked_and_the_other_text_becomes_a_version() {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text("n.md", "La notte era fredda.\n");
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    phone.type_text("n.md", "La notte era tiepida.\n");
    phone.sync(&gh).unwrap();
    laptop.type_text("n.md", "La notte era gelida.\n"); // later
    let s = laptop.sync(&gh).unwrap();
    let m = &s.merged[0];
    assert_eq!((m.conflicts, m.with.as_str()), (1, "Phone"));
    assert_eq!(m.version.as_deref(), Some("Edit on Phone, 1 Jan"));
    assert_eq!(
        laptop.text("n.md").unwrap(),
        "La notte era ⟦Laptop: gelida ‖ Phone: tiepida⟧.\n"
    );
    both_have(&gh, &laptop, &phone);
    let versions: Vec<String> = gh
        .paths()
        .into_iter()
        .filter(|p| p.starts_with("_versions/n.md/"))
        .collect();
    assert_eq!(versions.len(), 1);
    let v = gh.text(&versions[0]).unwrap();
    assert!(
        v.starts_with("# Edit on Phone, 1 Jan\n")
            && v.contains("\"content\": \"La notte era tiepida.\\n\""),
        "{v}"
    );
}

#[test]
fn a_story_reordered_on_one_device_and_edited_on_the_other() {
    let (_, gh, phone, laptop) = setup();
    let base = "%% sp:a · A %%\nPrimo.\n\n%% sp:b · B %%\nSecondo.\n\n%% sp:c · C %%\nTerzo.\n";
    laptop.type_text("Racconti/Il faro.md", base);
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    laptop.type_text(
        "Racconti/Il faro.md",
        "%% sp:c · C %%\nTerzo.\n\n%% sp:a · A %%\nPrimo.\n\n%% sp:b · B %%\nSecondo.\n",
    );
    phone.type_text(
        "Racconti/Il faro.md",
        "%% sp:a · A %%\nPrimo.\n\n%% sp:b · B %%\nSecondo, più lungo.\n\n%% sp:c · C %%\nTerzo.\n",
    );
    laptop.sync(&gh).unwrap();
    let s = phone.sync(&gh).unwrap();
    assert_eq!((s.merged[0].how, s.merged[0].conflicts), (How::Blocks, 0));
    both_have(&gh, &laptop, &phone);
    assert_eq!(
        phone.text("Racconti/Il faro.md").unwrap(),
        "%% sp:c · C %%\nTerzo.\n\n%% sp:a · A %%\nPrimo.\n\n%% sp:b · B %%\nSecondo, più lungo.\n"
    );
}

#[test]
fn a_story_plan_merged_by_its_items() {
    let (_, gh, phone, laptop) = setup();
    let plan = |order: &str, premise: &str| {
        format!("Story plan. Managed by Story Planner.\n\n```json\n{{\n \"premise\": \"{premise}\",\n \"order\": [{order}]\n}}\n```\n")
    };
    laptop.type_text(
        "_planner/Il faro.md · note.md",
        &plan("\"a\", \"b\"", "Un faro."),
    );
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    laptop.type_text(
        "_planner/Il faro.md · note.md",
        &plan("\"b\", \"a\"", "Un faro."),
    );
    phone.type_text(
        "_planner/Il faro.md · note.md",
        &plan("\"a\", \"b\", \"c\"", "Un faro nella nebbia."),
    );
    laptop.sync(&gh).unwrap();
    let s = phone.sync(&gh).unwrap();
    assert_eq!(s.merged[0].how, How::Fields);
    both_have(&gh, &laptop, &phone);
    assert_eq!(
        phone.text("_planner/Il faro.md · note.md").unwrap(),
        plan("\"b\", \"c\", \"a\"", "Un faro nella nebbia.").replace(
            "[\"b\", \"c\", \"a\"]",
            "[\n  \"b\",\n  \"c\",\n  \"a\"\n ]"
        )
    );
}

#[test]
fn a_crash_after_merging_does_not_merge_twice() {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text("n.md", "Uno due tre.\n");
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    laptop.type_text("n.md", "Uno DUE tre.\n");
    phone.type_text("n.md", "Uno 2 tre.\n");
    laptop.sync(&gh).unwrap();
    // The phone merges, then the connection drops before it can send.
    gh.fail_commit.set(true);
    assert!(phone.sync(&gh).is_err());
    let once = phone.text("n.md").unwrap();
    assert_eq!(once.matches('⟦').count(), 1, "{once}");
    phone.sync(&gh).unwrap();
    both_have(&gh, &laptop, &phone);
    assert_eq!(phone.text("n.md").unwrap().matches('⟦').count(), 1);
}

#[test]
fn deleted_on_one_device_edited_on_the_other_the_edit_is_in_the_trash() {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text("n.md", "Testo.\n");
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    phone.type_text("n.md", "Testo, cambiato.\n");
    phone.sync(&gh).unwrap();
    laptop.delete("n.md");
    laptop.sync(&gh).unwrap();
    both_have(&gh, &laptop, &phone);
    let trash: Vec<String> = gh
        .files()
        .into_iter()
        .filter(|(p, _)| p.starts_with("_trash/"))
        .map(|(_, d)| String::from_utf8(d).unwrap())
        .collect();
    assert!(trash.iter().any(|t| t == "Testo, cambiato.\n"), "{trash:?}");
}

#[test]
fn renamed_on_one_device_edited_on_the_other_nothing_lost() {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text("old.md", "Testo.\n");
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    phone.type_text("old.md", "Testo, cambiato.\n");
    phone.sync(&gh).unwrap();
    assert!(laptop.rename_note("old.md", "new.md"));
    laptop.sync(&gh).unwrap();
    both_have(&gh, &laptop, &phone);
    let all: Vec<String> = gh
        .files()
        .into_values()
        .map(|d| String::from_utf8(d).unwrap())
        .collect();
    assert!(all.iter().any(|t| t == "Testo, cambiato.\n"), "{all:?}");
}

const NOTE: &str =
    "Il guardiano sale la scala.\n\nLa radio gracchia nella notte.\n\nIl cane abbaia al mare.\n";

/// Laptop: renamed and edited. Phone: edited the old name. Returns (gh, phone, laptop) after the given order.
fn renamed_and_edited(laptop_first: bool, tell_sync: bool) -> (FakeGitHub, Device, Device) {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text("Il faro.md", NOTE);
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    if tell_sync {
        assert!(laptop.rename_note("Il faro.md", "Racconti/Il faro.md"));
    } else {
        // Renamed outside the app (Obsidian, a file manager): the sync is not told.
        use wb_sync::local::Local;
        Local::rename(&laptop, "Il faro.md", "Racconti/Il faro.md").unwrap();
    }
    laptop.type_text(
        "Racconti/Il faro.md",
        &NOTE.replace("sale la scala", "sale la scala stretta"),
    );
    phone.type_text(
        "Il faro.md",
        &NOTE.replace("al mare.", "al mare, due volte."),
    );
    if laptop_first {
        laptop.sync(&gh).unwrap();
        phone.sync(&gh).unwrap();
    } else {
        phone.sync(&gh).unwrap();
        laptop.sync(&gh).unwrap();
    }
    both_have(&gh, &laptop, &phone);
    (gh, phone, laptop)
}

const BOTH: &str = "Il guardiano sale la scala stretta.\n\nLa radio gracchia nella notte.\n\nIl cane abbaia al mare, due volte.\n";

#[test]
fn renamed_and_edited_on_the_laptop_edited_on_the_phone_laptop_first_one_note() {
    let (gh, phone, _) = renamed_and_edited(true, true);
    assert_eq!(gh.paths(), ["Racconti/Il faro.md"]);
    assert_eq!(phone.text("Racconti/Il faro.md").unwrap(), BOTH);
    // The laptop's commit said where the note went.
    assert!(gh.log.borrow().len() >= 2);
}

#[test]
fn renamed_and_edited_on_the_laptop_edited_on_the_phone_phone_first_one_note() {
    let (gh, _, laptop) = renamed_and_edited(false, true);
    assert_eq!(gh.paths(), ["Racconti/Il faro.md"]);
    assert_eq!(laptop.text("Racconti/Il faro.md").unwrap(), BOTH);
}

#[test]
fn renamed_outside_the_app_found_by_its_text_both_orders() {
    for laptop_first in [true, false] {
        let (gh, phone, _) = renamed_and_edited(laptop_first, false);
        assert_eq!(
            gh.paths(),
            ["Racconti/Il faro.md"],
            "laptop first: {laptop_first}"
        );
        assert_eq!(phone.text("Racconti/Il faro.md").unwrap(), BOTH);
    }
}

#[test]
fn a_different_note_is_not_taken_for_a_rename() {
    let (_, gh, phone, laptop) = setup();
    laptop.type_text("Il faro.md", NOTE);
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    laptop.delete("Il faro.md");
    laptop.type_text("Spesa.md", "Pane, latte, uova, caffè e due limoni.\n");
    phone.type_text(
        "Il faro.md",
        &NOTE.replace("al mare.", "al mare, due volte."),
    );
    laptop.sync(&gh).unwrap();
    phone.sync(&gh).unwrap();
    both_have(&gh, &laptop, &phone);
    // The phone's edit brings the note back (as before); the shopping list is untouched.
    assert_eq!(
        phone.text("Spesa.md").unwrap(),
        "Pane, latte, uova, caffè e due limoni.\n"
    );
    assert!(phone.text("Il faro.md").unwrap().contains("due volte"));
}
