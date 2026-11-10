//! Backup and restore (Simple GitHub Sync's `backup.ts`): a copy of what is synced in `_sync-backup/` on GitHub,
//! which the normal sync never touches; restoring puts back missing and changed files, this device's text of a
//! changed one going to the trash first.

use wb_sim::{Clock, Device, FakeGitHub};
use wb_sync::backup;

#[test]
fn a_backup_holds_what_is_synced_and_restore_puts_it_back() {
    let c = Clock::default();
    let gh = FakeGitHub::new(&c);
    let laptop = Device::new("Laptop", true, &c);
    laptop.type_text("Racconti/Il faro.md", "Il guardiano sale la scala.");
    laptop.type_text("Idee.md", "Un'idea al giorno.");
    laptop.type_text(".obsidian/app.json", "{}");
    laptop.sync(&gh).unwrap();

    let done = backup::backup_now(&laptop, &gh, &laptop.settings, c.tick(), 60, true).unwrap();
    assert_eq!(
        done.files, 2,
        "the hidden .obsidian file is not synced, so not backed up"
    );
    assert!(gh.text("_sync-backup/Racconti/Il faro.md").is_some());
    let info = backup::info(&gh).unwrap().unwrap();
    assert_eq!((info.device.as_str(), info.files), ("Laptop", 2));

    // The normal sync never brings the backup to a device.
    let phone = Device::new("Phone", false, &c);
    phone.sync(&gh).unwrap();
    assert!(phone.paths().iter().all(|p| !p.starts_with("_sync-backup")));

    // A second backup sends only what changed, and removes what is gone.
    laptop.type_text("Idee.md", "Due idee al giorno.");
    laptop.delete("Racconti/Il faro.md");
    let again = backup::backup_now(&laptop, &gh, &laptop.settings, c.tick(), 60, true).unwrap();
    assert_eq!(
        (again.updated, again.removed),
        (2, 1),
        "Idee changed, and the deleted note's copy in the trash is new"
    );
    assert!(gh.text("_sync-backup/Racconti/Il faro.md").is_none());

    // An automatic backup never wipes most of a large backup.
    let many = Device::new("Tablet", false, &c);
    for i in 0..12 {
        many.type_text(&format!("n{i}.md"), "x");
    }
    backup::backup_now(&many, &gh, &many.settings, c.tick(), 60, true).unwrap();
    let empty_ish = Device::new("Broken", false, &c);
    empty_ish.type_text("only.md", "y");
    let skipped =
        backup::backup_now(&empty_ish, &gh, &empty_ish.settings, c.tick(), 60, false).unwrap();
    assert!(skipped.skipped.is_some());
    assert!(gh.text("_sync-backup/n0.md").is_some());

    // Restore: missing files come back, a changed one is put back and this device's text kept in the trash.
    let r = Device::new("Restorer", false, &c);
    r.type_text("n1.md", "changed here");
    let plan = backup::restore_plan(&r, &gh, &r.settings).unwrap();
    assert_eq!(plan.len(), 12);
    assert!(plan
        .iter()
        .any(|i| i.path == "n1.md" && i.kind == "changed"));
    let paths: Vec<String> = plan.iter().map(|i| i.path.clone()).collect();
    let (ok, failed) = backup::restore(&r, &gh, &r.settings, &paths).unwrap();
    assert_eq!((ok, failed.len()), (12, 0));
    assert_eq!(r.text("n1.md").as_deref(), Some("x"));
    assert_eq!(r.text("_trash/n1.md").as_deref(), Some("changed here"));
}
