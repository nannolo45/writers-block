# What was built in Phase 10: device sync

Dec 9, 2026 · @Tom

The record of Phase 10, sync without GitHub: devices sync with each other directly when they can reach each other, and through a storage folder (his NAS over WebDAV, chosen 9 Dec) when they can't. The design, with its five steps and his open choices, is the document "Writer's Block: sync without GitHub (design)" (https://claude.ai/artifact/DHxjB6ZfnHQzXG6aMTDhvc). What the phase is for is in `PHASES.md`.

## Step 1: the engine on version stamps (9 Dec, in 0.29.0)

### Built

- **`wb_sync::mesh`** (`crates/sync/src/mesh`), beside the GitHub sync, which is untouched:
  - `stamp`: version stamps (for each device, how many versions of a file it made). They say whether one version came after another or both devices changed the file; no rule uses a clock.
  - `manifest`: every file by an id that stays the same through renames, with its current version (path, SHA-256 of the content or "deleted", stamp, device, time) and up to 24 earlier ones.
  - `resolve`: two entries for one file brought together. One newer: taken whole. Both changed: the path and the content are each decided three ways against the last version both had, so a rename on one device and an edit on the other both stay; an edit beats a deletion; two edits of a note go through the existing word, story and data merges (`crate::merge`, unchanged); where both changed the same words, the other text is also kept as a Note Versions version; a file that can't be merged keeps the later edit and the other as a copy "(Edit on <device>, <day>)". The result depends only on the two entries, so two devices that make the same merge get the same text and the same version file.
  - `device`: one device. `scan` compares the vault with what the device knows (renames the app reports, renames outside the app found by the same content or at least half the same words, edits, deletions, new files). `pull` takes in a peer's manifest and brings the vault in line: deletions into `_trash`, then new and changed files (a file moving off a path first), then old names; a file that changed during the sync waits for the next one; two notes that end at one path (both devices made "Idea.md") become one note with both texts; a name Windows refuses gets its look-alike and is sent back as a rename. What a pull is about to write is saved first, so a pull cut off halfway (Android killing the app) is recognised by the next scan instead of being taken for edits. `sync_store` meets the storage folder: other devices' manifests in, then the contents storage lacks and this device's manifest out.
  - `store`: this device's contents by hash (`MemBlobs`, `DirBlobs` in the app's data folder) and the storage folder (`Store`: `MemStore`, `DirStore` for a folder on disk). In storage, `blobs/<hash>` never changes once written and `manifests/<device>` is written only by its device, so two devices never write the same file there.
- **The simulator** (`crates/sim/src/mesh.rs`): devices that meet in any pair (`meet`), a storage folder whose connection can drop (`FlakyStore`), syncs cut off after any number of writes.
  - `tests/mesh.rs`, 11 scenarios: a note through storage; edits in different paragraphs joined; the same words kept both with one version; renamed on one device and edited on the other; renamed in a file manager and edited elsewhere; an edit beating a deletion; a deletion arriving as a copy in the trash; two new notes with one name; names Windows can't store; direct and storage mixed; a sync cut off twice.
  - `tests/mesh_random.rs`, the property test and this step's gate: four devices (Phone, a Windows laptop, Fedora, Tablet) and storage through random edits, new notes, deletions, renames in the app and outside it, meetings in random pairs, syncs with storage, dropped connections and syncs cut off halfway; then everyone syncs until nothing changes, and all devices must hold the same files with every word ever typed still in the vault. 400 runs on every `cargo test`, 5,000 in CI; 140,000 passed here. A planted bug (a deletion beating an edit) is caught within 2,000 runs.
- Bugs the property test found in the first draft, all fixed: a pull cut off halfway made the next scan take its own writes for edits (merges of merges, marked twice), fixed with the saved pending writes; a fold of two notes half taken after a cut-off lost one side; an incoming file written over a copy the same pull had just put in the trash; a file written over a path another file was about to leave.

### Not done or not tested

- Steps 2–5: see below.
- Step 3: direct sync over iroh, pairing by QR code. Step 4: the phone's background jobs. Step 5: the extras.
- Ask rules and excluded folders are not applied by `mesh` yet; the contents store is never cleaned (old contents are kept); deleted entries are kept forever (`forget_deleted` exists, not called).
- Folders renamed while a file inside was being edited elsewhere: covered by the app's rename report, not yet by the property test. Story notes and plan files: merged by the same code as with GitHub, not yet in this property test.

## Step 2: the storage folder on his NAS, and leaving GitHub (9 Dec, 0.29.0)

His storage is his own NAS (a UGREEN NASync, likely the DH4300 Plus) and he has Tailscale, so the folder is reached over WebDAV inside the tailnet (http, port 5005; no port forwarding). OpenDAL was not needed: one small WebDAV client on `ureq` does it.

### Built

- **`mesh::crypt`**: `storage.json` in the folder holds a random salt and a password check. Argon2id (64 MiB, 3 passes) turns the sync password into a key; every file is sealed with XChaCha20-Poly1305 (its name bound in), and contents are stored under a keyed hash of their hash, so the NAS sees neither text nor names nor which notes are alike. `Encrypted<S>` wraps any `Store`.
- **`mesh::webdav`** (feature `webdav`): GET, PUT to `.partial` then MOVE (a cut-off upload never leaves half a file), PROPFIND, DELETE, MKCOL; folders made as needed; errors in plain words (wrong NAS password, folder missing, NAS off or Tailscale off).
- **The app** (`app/src-tauri/src/sync.rs`): `device` settings in the sync file (address, NAS user, NAS password, sync password, on/off) kept in the app's config folder only, never in the vault and never sent back to the screen; commands `device_set` and `device_check`; Sync now and auto sync go to the NAS when device sync is on. The device's manifest is `<vault hash>.mesh.json` and its contents `<vault hash>.blobs/` in the app's data folder. Renames made in the app are passed on.
- **Settings › Sync**: "GitHub" and "Your NAS" side by side (the one in use marked); the NAS form with Check, Switch to device sync and Go back to GitHub. Screen test: `tests/ui/sync.spec.ts`, "device sync…" (phone and laptop).
- **The switch-over**: two devices that already hold the same vault meet with different ids for the same files. Identical files fold into one; copies of one note that differ a little (one device a paragraph further on) are merged against the lines they share, so nothing is doubled (`mesh.rs`, "the same vault on two devices is not doubled"). Truly different notes at one name are still joined one after the other.
- Tests: the property test now runs through the encrypted store; `crates/sim/tests/mesh_webdav.rs` syncs three devices through a real WebDAV server when `WB_WEBDAV_URL`, `WB_WEBDAV_USER` and `WB_WEBDAV_PASSWORD` are set (passed against wsgidav here).

### Not done or not tested

- Not tried against his NAS (UGOS's WebDAV) or on his devices. HTTPS on 5006 with the NAS's own certificate is not accepted (self-signed); inside Tailscale http is already encrypted by the tailnet.
- The first sync uploads the whole vault one file at a time: slow on a big vault. Each device keeps a copy of the contents it has seen in its data folder (about the vault's size again); nothing is cleaned yet, on the device or the NAS.
- Ask rules and excluded folders (the GitHub sync's) are not applied; files whose names start with `.` are never synced.
- No status of the NAS sync in the sync dot beyond done or failed; the phone's background sync (step 4) not wired to it.
