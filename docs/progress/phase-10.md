# What was built in Phase 10: device sync

Dec 9, 2026 · @Tom

The record of Phase 10, sync without GitHub: devices sync with each other directly when they can reach each other, and through a storage folder (Nextcloud or WebDAV first, S3-style next) when they can't. The design, with its five steps and his open choices, is the document "Writer's Block: sync without GitHub (design)" (https://claude.ai/artifact/DHxjB6ZfnHQzXG6aMTDhvc). What the phase is for is in `PHASES.md`.

## Step 1: the engine on version stamps (9 Dec, branch `device-sync`, not in a release)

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

- Not connected to the app: no screen, no settings, no commands; the app still syncs with GitHub. Nothing changes for him yet.
- Step 2: WebDAV and S3-style storage through OpenDAL, encryption (Argon2id, XChaCha20-Poly1305), and Switch to device sync from GitHub.
- Step 3: direct sync over iroh, pairing by QR code. Step 4: the phone's background jobs. Step 5: the extras.
- Ask rules and excluded folders are not applied by `mesh` yet; the contents store is never cleaned (old contents are kept); deleted entries are kept forever (`forget_deleted` exists, not called).
- Folders renamed while a file inside was being edited elsewhere: covered by the app's rename report, not yet by the property test. Story notes and plan files: merged by the same code as with GitHub, not yet in this property test.
