Phase 2 test build: **sync with GitHub**, with a real merge. Everything from 0.1.0 is still there.

- **Phone:** the `.apk` (installs over 0.1.0). **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**Only one sync per device.** Where the app syncs, turn Simple GitHub Sync off in Obsidian on that device.

Try it first with a **new private test repository** and a copy of the vault, on two devices, before your real one:

1. Settings › Sync: the repository, a token with “Contents: read and write” on it, this device's name (“Laptop”, “Phone”). Check, then Save. On your real vault later, “Use the settings from Obsidian” takes everything from Simple GitHub Sync, including what it last synced.
2. The ⟳ button opens the sync panel: Sync now, and what each run did.
3. Change the same note on both devices in **different** paragraphs, then sync both: both edits are in it.
4. Change the **same words** on both: both are kept, marked `⟦Laptop: … ‖ Phone: …⟧`, and the other text is a version “Edit on …”. A message says so.
5. On a story with Story Planner marks: move a block on one device, write inside another on the other: both stay.
6. Delete a note on one device: it goes to `_trash`, here and on GitHub.
7. Repair › “Make this device match GitHub”: a list first; Cancel changes nothing.

A screenshot with a red circle on anything odd is perfect.
