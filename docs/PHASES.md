# Writer’s Block: the phases

Nov 10, 2026 · @Tom

The phases of work on the app: what each one builds and its exit test, where each one stands, the risks, and the open questions. The plan as a whole (stack, architecture, every module, platforms, sync, speed, tests, delivery) is in `PLAN.md`. What was built in each finished phase, and how it was tested, is in `progress/phase-<n>.md`. How the app is organised (the Library, works, the screen, commands, the look) is in `APP_DESIGN.md`, which the phases from 4B on follow.

Each phase ends with something he can install and an exit test. The order keeps the editor and data safety first. Each phase is roughly one or two working conversations; Phases 1, 2 and 8 also need time on his devices.

## Where things stand (21 Dec, after 0.47.2)

| Phase | What | State | Releases | Record |
| --- | --- | --- | --- | --- |
| 0 | Decisions, skeleton, spikes | Done | 0.0.1–0.0.3 | `progress/phase-0.md` |
| 1 | Vault and editor on all three | Built | 0.1.0 | `progress/phase-1.md` |
| 2 | Sync | Built; sync tests passed on his devices | 0.2.0, 0.2.1 | `progress/phase-2.md` |
| 3 | Writing tools | Built | 0.3.0, 0.3.1, 0.4.0 | `progress/phase-3.md` |
| 7 | Literature tools | Built; tried on his devices | 0.5.0, 0.6.0, 0.7.0 | `progress/phase-7.md` |
| 4 | The file list | Started; the rest became 4B and 4C | 0.8.0 | `progress/phase-4.md` |
| 4B | The frame | Built, with the consistency fixes | 0.8.1, 0.9.0, 0.9.1 | `progress/phase-4B.md` |
| 4C | The Library and works | Built, with covers and the Archived shelf; to try on his devices | 0.10.0, 0.11.1 | `progress/phase-4C.md`, `progress/phase-5.md` |
| 5 | Links, search and the bible | Built, with its leftovers; to try on his devices | 0.11.0, 0.11.1 | `progress/phase-5.md` |
| 6 | Long works and Publish | Built: comments, versions, Export as…, Import, status and synopses, Compile, Publish mode, tiling and Tiles, the Note Board, the binder's table; to try on his devices | 0.12.0–0.16.0 | `progress/phase-6.md` |
| 6B | Canvas and boards | Built: Canvas (JSON Canvas as Obsidian writes it), boards in the Kanban plugin's format, the story's Board in columns; to try on his devices | 0.17.0 | `progress/phase-6B.md` |
| **8** | **The phone** | **Built: the keyboard toolbar, the Inbox (quick notes, Share, the New note shortcut), the sync dot, battery, the speed and accessibility passes; to try on his phone (the exit test: a day of writing)** | 0.18.0–0.47.2 | `progress/phase-8.md` |
| 9 | The long tail | Planned | | |
| 10 | Device sync (no GitHub) | Steps 1–2 built: the engine on version stamps; sync through an encrypted folder on his NAS (WebDAV), switched to in Settings › Sync; to try on his devices | 0.29.0 | `progress/phase-10.md` |

**The order of work.** Decided 9 Nov: 0, 1, 2, 3, 7, 4, 5, 6, 8, 9 (the literature tools right after the writing tools). Revised 10 Nov (`APP_DESIGN.md`, section 10): after 0.8.0, **4B, 4C, 5, 6, 6B, 8, 9**. The phase numbers stay as they are, so references elsewhere still hold.

## Phases done or started

### Phase 0. Decisions, skeleton, spikes (one or two sessions)

Answer open questions 1–12 (Open questions, below). Create the repository, the Rust workspace, `packages/core` with the `Platform` interface and its in-memory version, the Tauri app with an empty Svelte screen, CI for all three platforms, Playwright and the fixture vault. Four spikes, each a yes or no before building on it:
1. Android storage: open and list a 2,900-file folder from Rust on his phone, timed.
2. Android keyboard: CodeMirror 6 in the app with Gboard in Italian and English, suggestions, dictation, the toolbar above the keyboard, and selecting paragraphs by long-press (what Make block will need).
3. Linux: the empty app and the editor in WebKitGTK on his Linux machine.
4. Export: one note with comments to Word (the carried-over `docx.ts`) and PDF (Typst).

*Decision at the end:* if spike 1 or 2 fails with Tauri on Android, Android moves to Capacitor (PLAN, section 3) before Phase 1.

*Exit:* he installs the empty app on Windows, Linux and Android from one release.

*Status:* **Done, 9 Nov.** All four spikes passed, on his phone and his Fedora machine too; Android stays on Tauri. Record: `progress/phase-0.md`.

### Phase 1. Vault and editor on all three

Rust `vault` (atomic writes, watching, trash, names Windows cannot store) and `history` (local rolling history, recovery journal); the data-file formats carried over into `core/formats`; a plain file tree, the writing view with live preview and a source switch (hidden `%%` comments folded away as in Obsidian), `core/readers` for word counts, autosave, tabs, light, dark and sepia themes, settings with collapsible sections, the shared look in `kit/`.

*Exit:* open a copy of his real vault on all three, edit, close, kill the app while typing, reopen: nothing changed except the edit.

*Status:* **Built, 9 Nov (0.1.0).** Exit test passed on the real Linux app. Record: `progress/phase-1.md`.

### Phase 2. Sync (the main requirement)

Rust: the planner and its tests, the simulator, the word merge with block-by-block merging of story notes and item-by-item merging of story plans (PLAN, section 8, points 9–11), the GitHub transport, trash, backup and restore, ask-rule matching, conflict versions in Note Versions' format. Screen: the rule builder, held review, the status button and the sync panel. Versions' format carried over (for the conflict versions).

*Exit:* the simulator passes; then a week of real use on the laptop and the phone with Simple GitHub Sync off.

*Status:* **Built, 9 Nov (0.2.0, 0.2.1).** He passed all the sync tests in `RELEASE.md` on his devices with 0.3.0; the exit test is a week of real use. Backup and restore, the ask-rules screen and tag rules came later, in 4B. Record: `progress/phase-2.md`.

### Phase 3. Writing tools

First, **the screen strip** (PLAN, section 7, Android, his request of 9 Nov): one `kit/` component that holds a row of screens. On the phone it handles swipes, snapping, the row of names and the back button, and it gives way to the screen's own drags. On the laptop it shows the same screens side by side. Files · Note · Panels is moved onto it, and every later screen plugs into it. It comes first because each new screen built without it would have to be moved later.
Then Rust `spell` (dictionaries, suggestions, personal dictionary). Carried over: grammar, Check my note with its rule builder, Correct my spelling, Correct my grammar. New: smart typography for Italian, English and German, focus and typewriter modes, word counts, goals and session counter, paste cleaning from Word and web pages, find and replace in the note and the vault.

*Exit:* swiping Files ⇄ Note ⇄ Panels works on his phone, typing and selecting in the note are never taken for a swipe, and Android's back gesture still works; his spelling and grammar test cases pass; he writes a chapter in the app.

*Status:* **Built, 9 Nov (0.3.0 the screen strip, 0.3.1 his notes, 0.4.0 the writing tools).** Not yet tried on his devices: spelling on his real notes, typography with Gboard, paste from Word. Record: `progress/phase-3.md`.

### Phase 7. Literature tools

(the largest screen work after Phase 4; two or three sessions). His answers to questions 13–20 are in Open questions, below.

1. *Submissions:* carried over (Pieces, Magazines, waits, the version sent), with word targets per piece and per magazine.
2. *Story Planner 2, logic and Plan:* `core/story` carried over with its 29 tests, and shared fixture files read by both `core/story` and Rust's `story.rs` (PLAN, section 4, rule 7); version files with a unique part in their name (PLAN, section 8, point 11); the shared header (Novel / Short story / Poem, Plan ⇄ Map ⇄ Edit, Versions); Plan's Curve, guide, protagonist, places and Plotlines.
3. *Map:* the free canvas with blocks, the order line, branches, links, pen, crossed-out traces, the story bar.
4. *Edit:* the manuscript in the real editor with block heads and Make block, the board (story bar on top or at the side, the table, passes), the revision steps with their tools and **all three time lines behind a switch**. **Chapters cut into blocks** in novels (question 17): the plan's `parent`, chapter cards that open into their sections, Make block inside a chapter note.
5. *The story's row on the screen strip:* Files · Plan · Map · Manuscript · Board · Revision · Versions · Panels on the phone, one swipe per screen; on the phone it replaces the spec's turns between the manuscript and the board/revision. Swipes on the Map, the board, the Curve and the time lines move blocks, not screens. **Settings › Screens** changes the order of the story's row and the note's row, with a live preview at phone width (dragging with mouse and touch, arrows as well), same words on the laptop. (Replaced in 0.10.0 by one row per mode.)
6. *Versions:* **one Versions place** for a note and its story (question 19), with **both displays behind a switch** (the List drawer and the Strip), viewing a version read-only, restoring with "Before restoring vN". Story versions of a novel store only the changed chapters once he has moved from Obsidian (question 18; a switch in Settings, off while Obsidian still opens the vault).
7. *Poems and collections:* all four poem tools (poem mode, line and stanza counts with line numbers, rhymes highlighted, syllables per line in Italian and English), the poem steps as proposed, and a collection planner on the Board.

*Exit:* the 14 acceptance checks pass at laptop and phone size in Chromium and WebKit, plus swiping through the story's whole row at phone size and reordering it in Settings; on his devices, a short story taken from Plan through a revision step, with a version saved, synced and opened on the other device.

*Status:* **Built, 9 Nov (0.5.0 Submissions and the story logic, 0.6.0 the story screens, 0.7.0 sections, poems, long novels).** He tried it on his devices and reports almost everything tested; two chapters of a novel syncing is covered in the simulator. Record: `progress/phase-7.md`.

### Phase 4. The file list and the interface he arranges

File Organizer's logic carried over in full: own order by drag (mouse and touch), per-folder sorting, recency as what really changed, tags with looks, stars, multi-select and Delete, Untitled naming, views, Recent, Trash and Archive views, toolbars with the live preview editor, undo and redo; the sidebar tabs in his order, large tabs, the same title under every tab; the note header with Shown and Hidden, capped at 4 on the phone and 8 on the laptop. (The order of the screen strip's rows moved to Phase 7.)

*Exit:* his current `_organizer/` data loads and the list looks the same as in Obsidian.

*Status:* **Started, 9 Nov (0.8.0: the file list).** He found 0.8.0 buggy and asked to rethink the layout; the rest of this phase became Phases 4B and 4C. Record: `progress/phase-4.md`.

### Phase 4B. The frame

(10 Nov; replaces the rest of Phase 4; details in `APP_DESIGN.md`, sections 5–7 and 10).

First his 0.8.0 bugs, from his screenshot of 9 Nov (listed in `progress/phase-4B.md`).

Then: one list of commands behind every menu, button and shortcut, with the palette (Ctrl/Cmd+K) and Settings › Shortcuts; the screen's four regions on laptop and phone (left: Work, Files, Search; centre; right: Versions with History as its last section, Comments, Links, Outline; the status line), Search moved left, Sync as a status-line item; the comfier look (Paper, Evening, Night; Fraunces, Nunito Sans and Literata bundled with the app; contrast checks for his tag colours); Files cleaned up (one row of tabs, a View menu; his toolbar kept as he set it); Settings regrouped, with File Organizer's settings pages (tags tree, views, what counts as modified, global sorting) and one Settings › Buttons for the toolbar, the note header (4 on the phone, 8 on the laptop), the keyboard toolbar and the screen rows, kept in `_app/interface.md`; the rule builder; sync's leftovers (backup and restore, the ask-rules screen, tag rules); Empty the trash (a delete command on the Platform); back and forward, full screen; accessibility labels and contrast; the typed boundary generated with `tauri-specta`.

**0.9.1 (added 10 Nov, from his 0.9.0 phone screenshots):** the consistency fixes 1–6 of `APP_DESIGN.md`, section 9.4: the title line in words; a view by tag includes everything inside a folder that carries the tag (his Racconti and Poesie views were empty); no tag pill repeating its folder's name; a view's own rule is not a chip; the row of screens in sentence case; a `.canvas` file with its icon and without its extension.

*Exit:* every 0.8.0 feature reachable in at most two taps or one shortcut on laptop and phone; his `_organizer` data looks as in Obsidian; nothing he set is lost. For 0.9.1: his Racconti, Poesie and Giovanni e Annie views list their folders' notes on his phone.

*Status:* **Built, 10 Nov (0.8.1 his bugs, 0.9.0 the frame, 0.9.1 the consistency fixes).** The empty views were a view made from a tag with no folders chosen, which looked nowhere; it now looks through the vault, as File Organizer does. Not done: backups on a timer. The typed boundary with `tauri-specta` moved to Phase 5 and was built in 0.11.0. Record: `progress/phase-4B.md`.

### Phase 4C. The Library and works

(10 Nov). **Decision 13, his answer: B, genre tags.** His genre tags say what kind of writing something is (Racconti: short stories; Poesie: poems; Romanzo: a novel); every other tag stays a plain tag and never changes the screens.

`_works/<key>.md` and the kinds (Novel, Short story, Poem, Collection, Notes); the Library page (pick up where you left off, shelves by kind, out in the world, this week, everything else); New work and "This is a novel…"; the modes bar, with Story Planner's screens moved into Plan, Write, Edit, Order and Submit and its own header retired; on the phone, the chip under the title and ‹ out of a work (decision 12); a Plan tab beside Submissions, with Plan a story; the binder; the work's home; the phone's rows per mode, at most four names each; goals (the work's goal and date, words per day in `_stats/<device>.md`, streak, heatmap, sprints); Submissions' summary in the Library, its tab kept; templates for new works; the minimal UI for works whose kind isn't set or isn't known; the consistency fixes 7–12.

*Exit:* his planned stories appear as works on the first open and in the Plan tab; a short story and a novel each go from Plan to Edit on both devices, every screen name in sight at phone width; Obsidian's Story Planner still opens the same stories.

*Status:* **Built, 10 Nov (0.10.0, first delivery).** Works from `_works`, plans and genre tags (Settings › Works lists only the genre tags); the Library; a work's home and binder; the modes on the laptop and one row per mode on the phone, with the chip; the Plan tab; New work; words per day per device. The phone now opens on the Library. **0.11.1:** covers, the Archived shelf, a collection's modes for a piece opened from it (record in `progress/phase-5.md`). Not done: Publish (Phase 6), the sync dot on the phone (fix 10), one pill shape per job in full (fix 11). The typed boundary moved to Phase 5 (built in 0.11.0): 4C needed no Rust commands. To try on his devices. Record: `progress/phase-4C.md`.

## Phases to come

### Phase 5. Links, search and the bible

Rust `index`: wikilinks, backlinks, tags, properties, accent-insensitive full-text search. Screen: wikilink autocomplete, renames that update links, the Links panel, the Outline, quick switcher, attachments. **First, the typed boundary generated with `tauri-specta`** (moved here from 4C: the index brings the first new Rust commands since Phase 2). **Added 10 Nov:** the story bible (entries as notes in the work's `Bible` folder with `aliases`, matched by name with Story Planner's characters and places; mentions from the index; the right panel's Bible tab; names marked in the text, off by default). **One kind of tags (his answer, 10 Nov):**

- the index builds no second tag tree; tags are File Organizer's;
- Tools › Turn #tags into tags moves the `#tags` in his notes over once, with a preview.

*Status:* **Built, 10 Nov (0.11.0, first delivery).** The typed boundary (`bindings.ts` generated from Rust, checked in CI); the Rust index (SQLite FTS5, accent-insensitive; 2,900 notes in 0.19 s, a search in 11 ms here); search, the quick switcher, `[[` autocomplete, links that open or make their note, renames that update links, the Links panel, pictures pasted and shown; the bible (the Bible tab, Make its entry, names marked); Turn #tags into tags. One reading of a note shared by TypeScript and Rust through fixtures. **0.11.1:** the binder's Bible section and the Bible on the phone's Plan row (in the place of Panels), Link it, picture sizes and Markdown pictures, Markdown links and web addresses opened on a tap. To try on his devices. Record: `progress/phase-5.md`.

### Phase 6. Long works and Publish

Carried over: versions (panel, pill, diff in the text, automatic versions after a break), comments, Word and Markdown export with comments, Scrivener import. Rebuilt: Notes tiling and Tiles, Note Board, the comments margin. New: PDF and EPUB through Typst, compile of chapters in order, Word import, status labels and synopses. **Added 10 Nov:** Publish mode (the book page beside the text, styles, sizes, front and back matter, compile in the plan's order, PDF, EPUB and Word); Scrivener and Word imports make works; the Note Board shown in the Library.

*Status:* **Built, 10–11 Nov (0.12.0 to 0.16.0).** 0.12.0: comments (Note Comments' store and anchors carried over; the Comments tab, marks in the text, Ctrl/Cmd+Alt+M); versions compared (Note Versions' diff carried over: changes in the panel and in the note), renamed, described, starred, deleted, and kept by themselves after a break; a note's comments and versions follow it when the app renames it; Export as… Word, Markdown and PDF (Typst, from Note Export's model), with comments. **0.13.0:** Import… a Word file (one note or a note per chapter, its comments kept) or a Scrivener project (Scrivener Importer carried over with its tests), either making a work; chapters' status and synopsis in the binder (properties `status`, `synopsis`). **0.14.0:** Compile… a folder work in the binder's order to PDF (a book's layout), EPUB 3 (new), Word or Markdown. **0.15.0:** Publish mode: the real book page (laid out by Typst, drawn as SVG) beside the text, Book settings kept in the work's `_works` file (Classic, Modern and Manuscript styles; five page sizes; chapter numbers in words in three languages; scene breaks; cover, title page, copyright, dedication, epigraph, contents; acknowledgements, about the author), in PDF, EPUB, Word and Markdown. **0.16.0:** notes side by side (tiling: Side by side, Stacked, Grid; linked scrolling; folding; a tile made the main note; saved layouts; Tiles on the phone, stacked), the Note Board in the Library (the plugin's own `_note-board/board.md`), the binder's table (number, status, words, synopsis). Its leftovers: a version tiled beside its note, Publish's two-page spread and right-hand chapters. To try on his devices. Record: `progress/phase-6.md`.

### Phase 6B. Canvas and boards

(new, 10 Nov).

`kit/board`, one drawing engine (pan, zoom, select, drag with mouse and touch, arrows, pen) for Canvas, the Board's table and, if its tests still pass, Story Planner's Map; Canvas on JSON Canvas 1.0 (`.canvas`, read and written exactly as Obsidian does, tested with canvases made in Obsidian; notes shown live, text cards, images, groups, arrows); the Board's Columns layout (by act, beat, chapter, plotline or status; moving a card moves its block); free boards in the Kanban plugin's Markdown format.

*Exit:* one of his Obsidian canvases opens and saves unchanged; a novel's scenes rearranged in columns by act on the phone.

*Status:* **Built, 11 Nov (0.17.0).** `core/canvas` reads and writes Obsidian's layout byte for byte (tested with the JSON Canvas spec's own sample canvas, made in Obsidian); `kit/board` with the Canvas on it (cards, live notes, pictures, links, groups, arrows; made, moved, resized, joined, coloured, undone); free boards in the Kanban plugin's Markdown open as columns; the story's Board has Line | Columns, by beat, act, plotline or chapter. Not done: the Map moved onto `kit/board` (allowed: its own code keeps its tests), Columns by status. To try on his devices. Record: `progress/phase-6B.md`.

### Phase 8. Phone polish

Toolbar above the keyboard, share sheet and quick capture, backgrounding and battery, a large-vault performance pass against the speed targets (PLAN, section 9). **Added 10 Nov:** the keyboard toolbar takes Make block and the formatting buttons from the phone's header (at most 4 header buttons); quick capture goes to the Library's Inbox; the phone's accessibility pass.

*Exit:* a full day of real writing on the phone.

*Status:* **Built, 8 Dec (0.18.0, first published in 0.19.0).** The keyboard toolbar (formatting, Make block, his choice in Settings › Buttons), the Inbox with quick notes, Share from other apps and the New note shortcut, the sync dot on the phone, sync only while the app is in sight; the speed pass (a 2,900-note vault at phone speed, within the targets) and the accessibility pass (contrast, names, landmarks). He tests on the phone from now on. **0.20.0:** looks (Classic, Fiume, Rivista, Studio Pop), each with its own settings, to choose a design direction; **0.21.0** carries them through Files, icons, type and menus; **0.22.0** puts the fonts in one place with previews, one type scale per look, folders and notes told apart, a settings cog and a short ⋮ menu; **0.23.0** fixes the phone's icon and the Library's swipe, makes three fonts changeable in every look, Settings pages, and a clearer file list; **0.24.0** simplifies the menus (five Settings sections with tabs, the phone's views at the bottom). **0.41.0:** a guided first setup and a tour of the app. **0.42.0:** five looks from real writing objects (Taccuino, Rossa, Stilografica, Quadretti, Cristallo) replace all the old looks; **0.42.3** follows his notes on them; **0.43.0** replaces them with round 3's softer looks (Lampada, Pagina, Schedario, Grafite, a reworked Taccuino). Left: his phone's tests and the exit test. Record: `progress/phase-8.md`.

### Phase 9. The long tail

Tidy Archive and Tag Sorter (under Tools), optional MEGA, definitions and thesaurus, read aloud, PDFs shown inside the app, his own templates, a daily note, encryption and an app lock. Tag Sorter and Tidy Archive also change to File Organizer's tags.

**Saved for later, not planned:** a reading link for beta readers; more themes.

**Dropped 10 Nov:** the corkboard and the outliner, covered by the Board and the binder's table (`APP_DESIGN.md`, section 5.5).

*Status:* Planned.

### Phase 10. Device sync, without GitHub

Asked 9 Dec: the vault syncs between his devices directly when they can reach each other (iroh: same Wi-Fi, or through a relay), and through a storage folder (Nextcloud or WebDAV first, then S3-style) when they can't, encrypted. GitHub stays for the app's code only. Five steps (the design document, linked in `progress/phase-10.md`): 1 the engine on version stamps, 2 storage sync and leaving GitHub, 3 direct sync with QR pairing, 4 the phone, 5 extras. The vault stays plain files Obsidian opens.

**Exit test:** a week of writing on his phone and laptop with GitHub sync off (after step 2), then the phone and laptop syncing directly at home and away (step 3).

*Status:* **Steps 1 and 2 built, 9 Dec (0.29.0).** Step 1 passing its gate (5,000 simulator runs with four devices, no word lost; 140,000 here). Step 2: storage is his NAS (a UGREEN NASync) over WebDAV inside Tailscale, encrypted (Argon2id, XChaCha20-Poly1305); Settings › Sync › Your NAS. To try on his devices. Next: step 3, direct sync over iroh with QR pairing. Record: `progress/phase-10.md`.

## Risks

| Risk | Why it matters | Answer |
| --- | --- | --- |
| Android keyboard in the webview editor | The phone is half his writing | Spike in Phase 0; source mode always available as a fallback |
| Tauri on Android | Its Android support is newer than Capacitor's | Spikes in Phase 0; the Capacitor way out (PLAN, section 3) |
| Android storage | Slow or blocked file access makes sync and search slow | Spike in Phase 0; "All files access" with his own APK |
| WebKitGTK on Linux | Slower, GPU problems | WebKit in every screen test; driver workaround; AppImage |
| Porting sync to Rust adds bugs | Sync bugs can lose text | Port the tests first; the simulator; local history and trash under everything |
| Rust and TypeScript disagree on a file format | Sync could misread tags or write a version the app cannot open | One owner per format; shared fixture files tested on both sides |
| TypeScript work freezes the screen | Long notes, many files | Web Workers; speed targets measured in CI; move a piece to Rust only if it still misses |
| A story reordered on one device and edited on the other | A plain merge would duplicate or drop blocks | Block-by-block merge of story notes, item-by-item merge of plans, both in the simulator (PLAN, section 8) |
| Two story versions with the same number | A sync conflict, or one version hiding another | Unique file names in the app; numbers worked out for display |
| Story versions of a long novel grow large | Slow sync from the phone, a heavy repository | Store only changed chapters once he has moved from Obsidian (his choice, 9 Nov) |
| Chapters cut into blocks | A new level in the plan that the plugin cannot read | `parent` is optional; the plugin ignores fields it does not know and keeps the chapter as one block; tested with the plugin's own reader |
| Map and board in WebKitGTK | Slow drags on Linux | Speed targets for 150 blocks, measured in WebKit |
| A swipe between screens taken for a drag, or the other way | A block moved by mistake, or a screen that will not change | The screen's own drags always win; the row of names is always there to swipe or tap; Android's edges are left alone; tested at 390 px with touch |
| Genre tags guessed wrong, or a story folder read the wrong way | A shelf with the wrong works, or a story planned as a folder | Guesses only from a few genre names; Settings › Works shows and changes them; the folder-note rule; nothing written until he changes something |
| Tauri 3 is coming (alpha since autumn 2026) | A major update changes APIs | Pin 2.x; keep Tauri code thin behind `Platform`; move when 3 is stable and only in its own session |
| Builds outside his reach | He is not a programmer | CI builds everything; he only installs releases |
| Losing the Android signing key | No more updates over the installed app | Key in GitHub secrets plus his own copy, stated in HANDOVER |
| Two sync engines on one vault | Duplicate commits, conflicts | Only one sync per device; checked in the app's first run |
| Scope | Sixteen plugins plus an editor | Phases with exit tests; most logic carried over rather than rewritten; he can use the app from Phase 2 while Obsidian stays for the rest |

## Open questions

**Open now:**

| # | Question | Where it stands |
| --- | --- | --- |
| A | Why 0.8.0 showed two rows of small icons instead of his toolbar | Fixed how the toolbar is drawn (0.8.1); if his still looks different from Obsidian's, his `_organizer/_categories.md` will show why |
| B | The app's real Android signing key | His decision (9 Nov): test builds keep the test key until he is happy with the app; then two GitHub secrets he adds, and one copy he keeps |
| C | The two old sync issues of the plugin (`_versions` not pushed from the phone, views not reaching the laptop) | Not reproduced; needs the file lists of his phone, laptop and GitHub |

**Answered on 10 Nov:** ten decisions on how the app is organised (where a work's kind lives, the phone's rows per mode, the scene board, stars and the Note Board, the file list toolbar, bible entries, two kinds of tags, themes, a piece inside a collection, a reading link), and after 0.9.0 three more (the strip's title line; planning's chip and Plan tab; **13: genre tags say the kind, other tags stay plain tags**): `APP_DESIGN.md`, section 11.

**Answered on 9 Nov (Phase 0):**

| # | Question | Decision |
| --- | --- | --- |
| 1 | Name and Android id | Id **`com.writers.block`** (permanent). Name shown: **Writer’s Block** (typographic apostrophe) for now; it can change at any time |
| 2 | Vault on the phone | **A normal folder with "All files access"** (`Documents/Vault` by default), app installed from its own APK |
| 3 | Code and builds | **Private GitHub repository `writers-block`**, and downloads allowed for the assistant (crates.io, npm, Google's Android tools) so it builds and tests in its workspace too |
| 4 | Linux | **Fedora, Arch or other**: tested first as AppImage; `.rpm` and `.deb` are built as well |
| 5 | Sync service | GitHub, the same vault repository (the recommendation; he did not ask for a change) |
| 6 | Reading the vault while Obsidian uses it | Yes (the recommendation) |
| 7 | Compile outputs | **Word, PDF and EPUB** |
| 8 | Poem tools in the first version | **All four**: poem mode, line and stanza counts with line numbers, rhymes highlighted, syllables per line (Italian metric syllables with synalepha, and English) |
| 9 | Submissions and Story Planner 2 | **Right after the writing tools**: the order of work is Phases 0, 1, 2, 3, 7, 4, 5, 6, 8, 9 |
| 10 | Corkboard and outliner | After sync and the writing view (the recommendation; stays in Phase 9) |
| 11 | Languages | **English, Italian, German** |
| 12 | Updates on the laptop | Automatic with a restart prompt (the recommendation) |

Questions 5, 6, 10 and 12 took the recommended answer without asking, because they are cheap to change; he can change them at any time.

**Answered on 9 Nov (Story Planner 2, before Phase 7):**

| # | Question | Decision |
| --- | --- | --- |
| 13 | Time line | **All three** (Line of time, Tracks, Told vs happened), behind a switch |
| 14 | Versions display | **Both** (List and Strip), behind a switch |
| 15 | Poem steps | **As proposed, for now** (Form, Images, Line breaks, Stanzas, Title among the 12) |
| 16 | "The first page" for short stories | **Yes, for now**; "The first 5 pages" stays for novels |
| 17 | Sections inside a chapter | **Yes**: a novel's chapter note can be cut into blocks with marks |
| 18 | Versions of long novels | **Yes**: store only the chapters that changed, once he has moved from Obsidian |
| 19 | One Versions place | **Yes**: a note's versions and its story's versions in one place |
| 20 | The story's row on the phone | **Yes**: Files · Plan · Map · Manuscript · Board · Revision · Versions · Panels, **and the order can be changed in Settings** (his wish; built in Phase 7). **Replaced on 10 Nov** by one row per mode with a mode chip (APP_DESIGN, decision 2), built in 0.10.0; the chip also shows on plain notes and a Plan tab sits beside Submissions (APP_DESIGN, decision 12) |

## Sources

- Tauri crate releases (2.12.5 stable on 21 Oct 2026; 3.0.0-alpha.6 on 6 Nov 2026): https://docs.rs/crate/tauri/latest
- Tauri on Linux renders through WebKitGTK; graphics problems and workarounds: https://v2.tauri.app/develop/debug/linux-graphics/
- Verso (Servo webview for Tauri) has stalled; Tauri's default runtime is still the system webview: https://www.youngju.dev/transcribe/2026-07-17-servo-embedding-crates-io-verso-archived.zh
- Android file access from Tauri (community plugin, pickers and private storage): https://docs.rs/crate/tauri-plugin-android-fs/13.0.0
- Spellbook, a Hunspell-compatible spell checker in Rust (Nuspell rewrite, alpha): https://docs.rs/crate/spellbook/latest
- diffy, diffs and three-way merge in Rust: https://docs.rs/diffy/
- Text input with Android keyboards in Rust-native UI toolkits: https://frontpage-app.vercel.app/news/46350641
- The consistency mockups of 10 Nov: https://claude.ai/artifact/BWjTL4x68WTipXX1fLCH46
