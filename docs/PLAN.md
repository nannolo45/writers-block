# The writing app: development plan (Rust + Tauri)

Nov 9, 2026 · @Tom

The plan for building the author's own writing app with **a Tauri shell, a thin Rust layer and a TypeScript core carried over from his plugins, no Electron**, on **Windows, Linux and Android** from one code base. It sits on top of `APP_BRIEF.md` (what the app is, every module, the data to keep) and `DESIGN.md` (features, UI rules, data formats, sync design). Where this plan and `DESIGN.md` disagree about platform, stack or phases, this plan wins: `DESIGN.md` still recommends Electron + Capacitor, which the author has now ruled out.

**Revised 8 Nov (same day):** the first draft moved almost all logic to Rust. At the author's request it now keeps Rust to what really benefits from it (files, sync, search, spelling, PDF) and carries the plugins' tested TypeScript over as it is. Less work, less risk, more of his tested code kept, and a way out on Android if Tauri disappoints there (section 3).

**Phase 0 done, 9 Nov:** decisions in section 14; the repository is on GitHub with CI passing on all three platforms; all four spikes passed, on his phone and Fedora machine too; Android stays on Tauri ("Phase 0 status", section 12).

**Phase 1 built, 9 Nov (release 0.1.0):** the vault, the history and recovery, the file list and the writing view on all three; exit test passed on the real Linux app; waiting for him to try it ("Phase 1 status", section 12).

**Phase 2 built, 9 Nov (release 0.2.0):** sync in Rust (planner with the plugin's 26 tests, merge by words, story notes by blocks, data files by fields, conflict versions, GitHub transport), the simulator with property tests, the sync panel and Settings › Sync; taking over Simple GitHub Sync's settings and records from Obsidian. Not yet on his devices ("Phase 2 status", section 12). **Test builds stay signed with the test key until he is happy with the app** (his decision, 9 Nov).

**Revised 9 Nov:** Story Planner 2.0.0 (Plan ⇄ Map ⇄ Edit, blocks cut from the manuscript, revision steps, versions of the whole story; spec in `specs/STORY_PLANNER_2.md`) is now the module "Story planning and editing". It adds hidden marks inside notes, a second kind of version, and plan files both devices edit, so the editor, the sync and the phases change: see "Story planning and editing in the app" (end of section 6), section 8 points 9–11, and Phase 7.

**Revised 9 Nov (his request):** on the phone you swipe left or right to move between screens, as in Obsidian (Files ← note → panels). Some flows have more than three screens: a story has Plan, Map, Manuscript, Board, Revision and Versions in one row. This is the "screen strip" (section 7, Android). It is built at the start of Phase 3, before more screens are added, and Story Planner's row comes in Phase 7.

**Revised 9 Nov (evening): Story Planner questions 13–20 answered** (section 14). All three time lines and both version displays stay, behind switches; the poem steps and "The first page" stay as proposed for now; a novel's chapter can hold blocks of its own; long novels' versions store only the chapters that changed once he has moved; a note's versions and its story's versions show in one Versions place; the story's row on the phone is as proposed, and **its order can be changed in Settings from Phase 7** (not Phase 4). Phase 7 changes accordingly.

**Phase 7 started, 9 Nov (release 0.5.0):** Submissions in the app, and Story Planner 2's logic carried over into `core/story` with its tests ("Phase 7 status", section 12).

**Phase 7 built, 9 Nov (releases 0.6.0 and 0.7.0):** the story screens (Plan, Map, Edit with the real editor as the manuscript, Board, Revision with the three time lines), one Versions place, the story's row on the phone and Settings › Screens (0.6.0); chapters cut into sections, the poem tools and a novel's versions keeping only changed chapters (0.7.0). **He has tried it on his devices (9 Nov) and reports almost everything tested**; the one thing he has not tried, two chapters of a novel syncing, now has simulator cases ("Phase 7 status", section 12).

**Revised 10 Nov: how the app is organised (`APP_DESIGN.md`).** After three rounds of mockups he chose one Library of works with kinds (Novel, Short story, Poem, Collection, Notes), modes per kind (Plan · Write · Edit · Publish, Submit, Order), a story bible, a work's home, goals, Canvas and boards in columns, a comfier look, and his Obsidian layout cleaned up. `APP_DESIGN.md` places every feature, joins the overlaps and lists the gaps. The rest of Phase 4 becomes **Phase 4B (the frame)** and **Phase 4C (the Library and works)**; Phase 6 gains Publish; **Phase 6B (Canvas and boards)** is new. **Order of work from here: 4B, 4C, 5, 6, 6B, 8, 9** (section 12). **His answers (10 Nov), in its section 11:**

- the kind lives in `_works`, and kinds the app doesn't know stay unknown with a minimal UI;
- one row per mode on the phone, with a mode chip;
- the Board gets a Columns layout, and free boards use the Kanban plugin's format;
- stars and the Note Board both stay;
- the slim toolbar is the default, and his three rows are kept;
- bible entries are notes;
- **one kind of tags only, File Organizer's**;
- the Paper, Evening and Night themes (more later);
- a collection's piece follows where it was opened from;
- the beta readers' reading link is saved for later.

**Phase 4B built, 10 Nov (releases 0.8.1 and 0.9.0):** his 0.8.0 bugs fixed (0.8.1); then the frame: one list of commands with the palette and Settings › Shortcuts, back and forward, the four regions (Search and Submissions on the left, Versions with History, Outline and Check on the right, Sync in the status line), the Paper, Evening and Night look with bundled fonts and contrast checks for his tag colours, Files with a slim toolbar and View menu when he has no toolbar of his own, Settings regrouped with File Organizer's pages and Settings › Buttons (toolbar editor with preview, note header in `_app/interface.md`), backup and restore, the ask-rules screen and tag rules, Empty the trash ("Phase 4B status", section 12). **Next: Phase 4C**, starting with the typed boundary (`tauri-specta`).

**Phase 4 started, 9 Nov (release 0.8.0):** File Organizer's logic in `core/organizer` (order, sorting, tags and looks, filters, views, Recent, undo) on the plugin's own files, and the file list rebuilt on it: dragging with mouse and touch, each folder's sorting, Appearance, stars, the toolbar as he arranged it, filters and saved views, Recent, Trash and Archive ("Phase 4 status", section 12).

## 1. Decisions in one page

| Question | Decision | Why |
| --- | --- | --- |
| Shell | **Tauri 2** on all three platforms (pin the 2.x line; 3.0 is in alpha) | One shell for laptop and phone, small downloads, fast start, little memory; the author asked for it |
| Electron | **Not used** | The author's requirement |
| Rust (thin layer) | **Files and safety** (atomic writes, trash, names Windows cannot store, local history, recovery), **sync** (planner, word merge, GitHub), **index and search**, **spelling engine**, **PDF and EPUB** (Typst) | Sync must keep running on Android after the screen is gone; it is where a mistake costs writing, and Rust's compiler catches more errors; search, spelling and PDF are measurably faster in Rust |
| TypeScript core | **Everything else**, carried over from the plugins with their tests: data files, order and sorting, tags and looks, views and rules, versions, comments, tiling, board, Submissions, Story Planner 2 (plan, manuscript marks, revision, story versions), grammar, typography, Word and Markdown export, Scrivener import, housekeeping | The code exists, is tested and was shaped by his corrections; at 2,900 files it is fast enough; one less rewrite |
| What readers see | **One rule, used everywhere**: Story Planner's marks (`%% sp:… %%`), hidden `%%` bodies and `<!-- -->` bodies are never shown to readers, counted, exported or spell-checked | Today each plugin strips hidden text its own way (spelling skips only one-line `%%` comments), so crossed-out text could leak into counts or checks |
| Screen | **The system webview** (WebView2 on Windows, WebKitGTK on Linux, Android System WebView): TypeScript, Svelte 5, CodeMirror 6 | CodeMirror 6 is the editor Obsidian uses, with live preview, IME and Android keyboards already solved |
| If Tauri fails on Android | **Capacitor for the Android shell only**, with the same TypeScript and the same Rust as a native library | Capacitor is not Electron; the way out costs a small plugin, not a rewrite |
| Data | **The vault exactly as it is**: Markdown notes and the `_organizer`, `_versions`, `_comments`, `_submissions`, `_planner`… files | He moves gradually; Obsidian must still open the same vault |
| Sync | **GitHub**, rebuilt in Rust from Simple GitHub Sync's planner, with a real three-way merge **by words**, not by lines | Prose paragraphs are one long line each: a line merge would conflict whenever both devices touched the same paragraph |
| Device-only data | SQLite in the app's own data folder: search index, local history, recovery journal | Never synced, so no conflicts; rebuilt from the vault if lost |
| Builds | **GitHub Actions** (`.github/workflows/build.yml`) tests and builds Windows, Linux and Android on every push to `main` and publishes the installers as a GitHub release | Windows builds belong on Windows, Android needs its SDK, and the assistant's workspace may not push tags or make releases |
| Deliveries | Installers instead of `main.js`/`styles.css`/`manifest.json`: `.exe` (Windows), `.AppImage`, `.rpm` and `.deb` (Linux), `.apk` (Android), published on the repository's Releases page by every push to `main` | One app, one version number |

## 2. Requirements added on 8 Nov

These are now part of the brief (`APP_BRIEF.md`, "Platforms and stack").

- **No Electron.** The app is built with Rust and Tauri.
- **Fast.** Starts quickly, never stutters while typing, opens a 2,900-file vault without waiting (targets in section 9).
- **Cross-platform: Windows, Linux and Android**, from one code base, with one installer per platform. Windows and Android are used daily; Linux is new. macOS and iOS are not required (Tauri could add them later).
- **Same app everywhere.** Desktop, Linux and phone get the same change with the same wording, as for the plugins.

## 3. Why this stack, and what was ruled out

What makes the app feel fast is how quickly it starts, how little memory it uses, and how quickly a letter appears after a key. The shell (Tauri instead of Electron) gives the first two; the editor (CodeMirror) gives the third. Whether the file-list sorting runs in Rust or TypeScript makes no difference he could notice at 2,900 files. So Rust goes where it changes something: work that must run without the screen, work where an error loses text, and work over the whole vault.

| Option | Verdict |
| --- | --- |
| **Tauri 2 + thin Rust layer + TypeScript core + CodeMirror 6** | **Chosen.** Rust for files, sync, search, spelling and PDF; the plugins' tested TypeScript for the rest; the proven web editor |
| Tauri 2 with almost all logic in Rust (this plan's first draft) | Rejected: rewrites thousands of tested lines for speed he would not feel, adds new bugs to finished code, and ties Android to Tauri |
| Electron + Capacitor (DESIGN's earlier recommendation) | Ruled out by the author |
| Pure Rust native UI (Slint, iced, egui) | Fast, but text editing is their weak point, and on Android keyboard input (IME, suggestions, dictation) needs extra work in each toolkit. Live preview, comments in the margin and diffs inside the text would be written from scratch |
| Dioxus | Also a webview on desktop and mobile; Tauri is more mature for the platform glue (Android plugins, updater, file access) |
| Flutter | The editor would again be written from scratch, and none of the TypeScript carries over |
| Tauri with a bundled engine (CEF, Servo/Verso) | Would remove WebKitGTK's quirks on Linux, but Verso has stalled and CEF adds about 100 MB; keep the system webview and test against WebKit (section 10) |

**The way out on Android.** Tauri's Android support is newer than the Capacitor setup Obsidian uses. The TypeScript core and the screens talk to the device only through one `Platform` interface (section 4), and the Rust layer is plain crates. If the Phase 0 spikes on his phone fail with Tauri, Android gets a Capacitor shell: the same screens, the same TypeScript, and the Rust crates built as an Android library with generated Kotlin bindings (`uniffi`) behind a small Capacitor plugin. Windows and Linux stay on Tauri. This is a few sessions of work, not a rewrite, and it only happens if the spikes say so.

**Known costs of the choice**

- **Three webviews.** WebView2 and Android's WebView are Chromium; Linux's WebKitGTK is WebKit and is slower, with known graphics problems on some GPUs (NVIDIA). Every screen is tested in both Chromium and WebKit.
- **Android file access is strict.** See section 7.
- **Two languages.** Rust for the thin layer, TypeScript for the rest. The boundary is small, typed and generated (section 4). Where both sides touch the same file format, shared fixture files test that they agree.

## 4. Architecture

```
┌──────────────────────────── Screen (webview: Svelte + CodeMirror 6) ───────────────────────────┐
│ Editor: live preview, typography, spelling marks, comment anchors, version diffs               │
│ File list · sidebar tabs · note header · tiling · board · versions · comments · links          │
│ Submissions · Story Planner · settings · rule builder · sync panel                             │
├──────────────────────────── TypeScript core (no DOM, no Tauri) ────────────────────────────────┤
│ formats   the JSON-block data files: _organizer, _versions, _comments, _note-board,            │
│           _submissions, _planner, dictionary                                                   │
│ organizer order, sorting, recency, tags and looks, views, filters, Recent, archive, toolbars   │
│ rules     last-notes and modified rules, which checks to run (matching)                        │
│ versions  store, names, diff, automatic versions after a break                                 │
│ comments  store, anchors, categories                                                           │
│ writing   grammar rules, typography, word counts and goals, paste cleaning                     │
│ story     Story Planner 2: plan, frameworks, manuscript marks, reconcile, revision, versions   │
│ readers   what readers see: marks and hidden text removed (counts, export, spelling, search)   │
│ export    Markdown → model → Word and Markdown (PDF and EPUB handed to Rust)                   │
│ import    Scrivener, Word                                                                      │
│ tools     Submissions, Tidy Archive, Tag Sorter, Note Board, tiling layouts                    │
│           heavy work runs in a Web Worker, never on the screen's thread                        │
├──────────────────────────── Platform interface (one typed boundary) ───────────────────────────┤
│ read, write, rename, delete, list, watch · search · spell · sync status and commands · export  │
└──────────────▲──────────────────────────────────────────────────────────────────▲──────────────┘
               │ commands (typed, async)                         events (file changed,│
               │                                                 sync status, index)  │
┌──────────────┴──────────────────────────── Rust (thin layer) ───────────────────┴──────────────┐
│ app       Tauri commands and events · Android Kotlin plugin (storage, lifecycle, share sheet)  │
│ vault     files, atomic writes, watching, names Windows cannot store, trash                    │
│ history   local rolling history, recovery journal (SQLite)                                     │
│ sync      three-way planner, word merge, GitHub transport, ask rules, backup, simulator        │
│ index     links, backlinks, tags, properties, word counts, full-text search (SQLite FTS5)      │
│ spell     Hunspell dictionaries, suggestions, personal dictionary                              │
│ typeset   PDF and EPUB with Typst (real fonts, hyphenation), compile                           │
└────────────────────────────────────────────────────────────────────────────────────────────────┘
```

**Rules for the code**

1. **Typing never crosses to Rust.** The editor owns the text of the open note. It saves after a short pause (about 1 s), when the note closes, and when the app goes to the background; every few hundred milliseconds it also sends the text to the recovery journal, so a killed app loses at most a moment.
2. **Every write goes through Rust's `vault`**: write to a temporary file, flush, rename over the old one. The old content goes to the local history first. The TypeScript core never writes a file any other way, so events, the index and sync stay correct.
3. **The TypeScript core has no DOM and no Tauri.** It talks to the device only through the `Platform` interface: the Tauri implementation in the app, an in-memory one in tests, and a Capacitor one if the Android way out is ever needed. Its tests run in plain Node.
4. **The Rust crates have no Tauri** except `app`, and are tested with `cargo test` on any machine.
5. **Nothing freezes the screen.** Heavy TypeScript work (a vault-wide tidy preview, grammar on a long chapter, a Scrivener import) runs in a Web Worker and reports progress; heavy Rust work runs on its own threads.
6. **One typed boundary.** The `Platform` commands and events are declared once in Rust; TypeScript types are generated from them (`tauri-specta`), so a renamed field fails the build instead of failing silently, the problem the plugins had with `app.plugins.plugins[...]`.
7. **One owner per file format.** TypeScript owns every data file. Rust touches them only where sync must: it reads each file's tags (for tag rules), writes conflict versions in Note Versions' format, and, to merge stories, splits notes by their `sp:` marks and merges plan files by their items (section 8, points 9–10). Shared fixture files in `tests/fixtures/formats/` are read and written by both sides in CI, so the two can never drift.
8. **What readers see is one function.** `core/readers` turns a note into the text a reader sees (no `sp:` marks, no hidden `%%` or `<!-- -->` bodies). Word counts, goals, export, spelling, grammar, Submissions' word counts and the Links panel all use it; Rust's search index applies the same rule, checked against the same fixture files. Hidden text is still searchable on request ("include crossed-out text"), never by default.
9. **No private APIs, no matching by labels.** The app owns its whole interface, so header buttons, sidebar tabs and menus are data, not DOM found by English labels.
10. **Never name things like the host.** Lesson from Story Planner's `open()`: in Svelte components, the core and Tauri commands, use specific names.

## 5. Repository structure

A new private GitHub repository for the app's code, separate from the vault's repository.

```
writers-block/
├─ Cargo.toml                 Rust workspace
├─ crates/
│  ├─ vault/  history/  sync/  index/  spell/  typeset/
│  └─ sim/                    sync simulator (virtual devices and a virtual GitHub)
├─ packages/
│  └─ core/                   TypeScript core: formats, organizer, rules, versions, comments, story,
│                             readers, writing, export, import, tools; the Platform interface and
│                             its in-memory version
├─ app/
│  ├─ src-tauri/              Tauri app: commands, events, capabilities, icons
│  │  └─ android-plugin/      small Kotlin plugin: storage, share sheet, lifecycle, keyboard height
│  └─ ui/                     Svelte 5 + CodeMirror 6
│     ├─ editor/              live preview, typography, decorations
│     ├─ views/               files, sidebar, header, tiling, board, versions, comments, links,
│     │                       submissions, story (plan, map, edit, revision, time line,
│     │                       story versions), sync, settings
│     └─ kit/                 the shared look: section, chevron, pill, button, rule builder, picker tree
├─ tests/
│  ├─ fixtures/vault/         a small vault with the same structure and data files as his
│  ├─ fixtures/formats/       data files both Rust and TypeScript must read and write the same way
│  ├─ ui/                     Playwright: Chromium and WebKit, 390 px phone and laptop widths
│  └─ e2e/                    WebDriver tests of the real app (tauri-driver) on Windows and Linux
├─ .github/workflows/         build.yml: tests, installers for all three, the release
└─ docs/                      HANDOVER, APP_BRIEF, DESIGN, PLAN
```

## 6. Every module: from plugin to app

**Carry over** means move the plugin's TypeScript into `packages/core` with its tests, replacing Obsidian calls with the `Platform` interface; behaviour and tests stay as they are. **Port** means rewrite in Rust, with the plugin's test cases ported first, so the Rust code passes the same cases before it replaces anything. **Rebuild** means a new Svelte screen following the behaviour already described. **New** has no plugin behind it.

| Module | Plugin source (version) | Where | How | Libraries | Phase |
| --- | --- | --- | --- | --- | --- |
| Vault, trash, names Windows cannot store | simple-github-sync `names.ts` (8 tests); file-organizer `trash.ts` | Rust `vault` | Port | `notify` (file watching on desktop) | 1 |
| Local history, recovery | DESIGN, "Safety" | Rust `history` | New; restore screen rebuilt | `rusqlite` | 1 |
| Data-file formats | each plugin's `format.ts`/`store.ts` | TS `core/formats` | Carry over | – | 1 |
| Editor | Obsidian + decorations from spell-dict, note-comments, note-versions `editor.ts` | Screen `editor/` | Rebuild on CodeMirror 6; decorations carry over; `%%` comments hidden as in Obsidian; Story Planner's marks drawn as block heads (Phase 7) | CodeMirror 6 | 1, 3, 7 |
| What readers see | note-export `parse.ts`, `md.ts`; spell-dict `words.ts`; story-planner `manuscript.ts` | TS `core/readers`; the same rule in Rust `index` | New, from the three existing strippers | – | 1 |
| Sync | simple-github-sync 1.13.0: `plan.ts` (26 tests), `tracker.ts`, `ask.ts`, `backup.ts`, `github.ts`; `test/sim/` (8) | Rust `sync`, `sim` | Port; sync panel and header button rebuilt | `reqwest` (rustls), `sha1`/`sha2`, a diff crate (`imara-diff` or `diffy`), `proptest` | 2 |
| Rule builder | file-organizer `modifiedRules.ts`; simple-github-sync `ask.ts` | One screen component; matching in TS `core/rules`, sync's in Rust | Carry over (TS), port (sync's) | – | 2, 4 |
| Spelling | spell-dict 1.1.0: `hunspell.ts`, `dicts.ts`, its tests | Rust `spell` | `spellbook` (decided in Phase 3: it passed the plugin's test words in all three languages); EN, IT and DE built into the app | `spellbook` | 3 |
| Grammar, typography, Check my note | spell-dict `grammar.ts`, `checker.ts` | TS `core/writing` | Carry over | – | 3 |
| File list, tags and looks, views, Recent, Archive, toolbars, multi-select | file-organizer 2.30.1: `store.ts`, `format.ts`, `explorerOrder.ts`, `tagTree.ts`, `filter.ts`, `folderView.ts`, `recent.ts`, `modifiedRules.ts`, `archive.ts`, `toolbar*.ts`, `select.ts`, `dnd.ts` | TS `core/organizer`; screen `views/files`, `kit/` | Carry over the logic; list rebuilt | – | 4 |
| Sidebar tabs, note header | file-organizer `sidebar.ts`, `viewsEditor.ts`, `headerActions.ts`, `headerEditor.ts` | TS `core/organizer` (layout); screen | Rules carry over; screens rebuilt (no more DOM matching) | – | 4 |
| Index, links, search, quick switcher | note-links `links.ts` | Rust `index`; Links panel on screen | Port the link parsing; FTS new | `rusqlite` with FTS5 (accent-insensitive) | 5 |
| Versions | note-versions 1.8.0: `store.ts`, `format.ts`, `diff.ts` (43 tests) | TS `core/versions` | Carry over; panel, pill and diff in the text rebuilt | – | 2 (format), 6 |
| Comments | note-comments 1.2.0: `anchor.ts`, `format.ts`, `store.ts`, `export.ts` (28 tests) | TS `core/comments` | Carry over; margin view rebuilt | – | 6 |
| Notes tiling, Note Board, Tiles | split-notes 1.20.4, note-board 1.3.11 | TS `core/tools` (layouts, board); screen | Rebuild, keep the behaviour | – | 6 |
| Export and compile | note-export 1.1.0: `parse.ts`, `model.ts`, `docx.ts`, `md.ts`, `comments.ts` | TS `core/export` for the model, Word and Markdown; Rust `typeset` for PDF and EPUB | Carry over (Word, Markdown); new (PDF, EPUB, compile) | `docx` (JS, loaded only when exporting); Typst | 6 |
| Import | scrivener-importer 1.0.0: `scrivener.ts`, `rtf.ts`, `xml.ts`, `zip.ts` (27 tests) | TS `core/import` | Carry over; dialog rebuilt | `jszip` | 6 |
| Submissions | submissions 1.2.0: `logic.ts`, `store.ts` (19 tests) | TS `core/tools` | Carry over; tabs rebuilt (mockups in `mockups/`) | – | 7 |
| Story planning and editing | story-planner 2.0.0: `frameworks.ts`, `plan.ts`, `manuscript.ts`, `story.ts`, `revision.ts`, `versions.ts`, `store.ts` (29 tests: 14 logic, 5 store, 10 story); spec in `specs/STORY_PLANNER_2.md` | TS `core/story` | Carry over the logic; Plan, Map, Edit, Revision, time lines, versions drawer and strip rebuilt (about 2,000 lines of view code in the plugin) | – | 7 |
| Poem tools (all four, his choice) | APP_BRIEF proposals | TS `core/writing` | New | – | 7 |
| Housekeeping | tidy-archive 1.5.0, tag-sorter 1.0.0 `sort.ts` | TS `core/tools` | Carry over; previews rebuilt | – | 9 |
| MEGA sync (optional) | mega-sync 0.1.0 `plan.ts` (13 tests) | Rust `sync` (second transport) | Port | a MEGA client, if one is good enough | 9 |

### Story planning and editing in the app

Story Planner 2 is the largest single module after sync and the file list: one story in three views of the same blocks (Plan ⇄ Map ⇄ Edit), the manuscript with blocks cut from it, the board, his revision steps with three time lines, and versions of the whole story. Its logic is pure and tested, so it is carried over as it is. What changes in the app:

- **The manuscript is the real editor.** In the plugin it is a separate reading pane and editing happens in Obsidian's editor; in the app the Edit view's manuscript is CodeMirror itself (the spec's open question 5). The `%% sp:id · Title %%` marks are drawn as block heads coloured by plotline, crossed-out bodies as struck or folded text, blocks not written yet as dashed placeholders with "Write it". The marks stay plain text in the file, so Obsidian can still open it.
- **Make block belongs to the app.** Ctrl/Cmd+Shift+B is the app's own shortcut, so the clash feared in Obsidian disappears; on the phone it is a button in the toolbar above the keyboard, working on a long-press selection.
- **One block panel, one look.** The panel (floating on the laptop, a bottom sheet on the phone), the header with Novel / Short story / Poem and Plan ⇄ Map ⇄ Edit, and the 38 px phone buttons are rebuilt from the spec and the screenshots in `mockups/story-planner-2-screens/`.
- **The Map and the board are drawn in SVG** with pointer events (mouse and touch, `touch-action: none`, pointer capture), so drags, links, branches and pen strokes work the same on all three platforms. They are checked for speed in WebKit as well as Chromium (section 9).
- **Two kinds of version, kept apart on disk, shown in one place.** Note Versions owns `_versions/` (one note); story versions live in `_planner/versions/` (text, map, plan and revision together). The app reads and writes both formats as they are. **He chose one Versions place** (question 19): a note that belongs to a story shows its own versions and the story's versions together, newest first, each labelled (note or story), with the List / Strip switch and the filter chips; restoring a story version restores the whole story, restoring a note version only the note.
- **Chapters cut into blocks (question 17, yes).** In a novel (a folder story), a chapter note can hold `sp:` marks of its own. Its sections then show as blocks inside the chapter's block: on the Map and the board as a chapter card that opens into its sections, in the manuscript as block heads within the chapter. Order between chapters stays the plan's `order`; order inside a chapter is the note's, as for a short story. The plan gains a `parent` on blocks (the chapter's block id); a plan without it reads as today. Sync's story merge already works per note, so a chapter note with marks merges block by block.
- **Long novels (question 18, yes).** Today every story version copies every chapter. While Obsidian still opens the vault, the app keeps writing that format. Once he has moved, the app stores only the chapters that changed, pointing to the previous version for the rest; readers of old versions keep working.
- **What readers see.** Exports, word counts, goals, spelling and Submissions' word counts all go through `core/readers`, so marks and crossed-out text never reach a reader or a count (section 4, rule 8).
- **Both variants stay, behind switches** (questions 13–14, his answer): the three time lines (Line of time, Tracks, Told vs happened) and the two version displays (List, Strip). Each switch remembers his choice per device.
- **The poem steps and "The first page"** stay as proposed, for now (questions 15–16); he can give his own lists later.

## 7. Platform details

### Windows (the laptop)

- WebView2 (Chromium) is built into Windows 10 and 11; the installer adds it only if missing.
- Installer: NSIS `.exe`, per-user, no admin rights needed. Updates through Tauri's updater from GitHub releases, signed with the app's own key, so he gets "A new version is ready, restart" instead of downloading by hand.
- Settings can be a second window, as in Obsidian: drag code uses the element's own document (lesson already paid for).
- Names Windows cannot store: `vault` renames with look-alike characters, exactly as Simple GitHub Sync 1.13.0 does.

### Linux (new)

- WebKitGTK renders the screen. It is slower than Chromium and some GPU drivers (NVIDIA above all) show blank or broken windows; the app sets the known workaround (`WEBKIT_DISABLE_DMABUF_RENDERER=1`) when it detects one.
- Packages: `.AppImage` (runs on most distributions; his machine is Fedora, Arch or similar, so this is the one tested first), `.rpm` and `.deb`; Flatpak later if wanted.
- Every screen is tested in Playwright's WebKit as well as Chromium, which catches most WebKit differences before he sees them.

### Android (the phone)

- **Where the vault lives is the biggest Android decision** (open question 2). Recommended: the app is installed from its own APK (not the Play Store), asks once for "All files access", and keeps the vault in a normal folder such as `Documents/Vault`. Rust then reads it with plain file calls, which is fast for 2,900 files, and Obsidian on the phone can open the same folder during the move. The alternatives are slower or more limited: a folder picked through Android's picker (every file goes through Android's content system, slow for thousands of files) or the app's private folder (fast, but other apps, including Obsidian, cannot see it).
- **The keyboard.** The editor is CodeMirror 6 in Android's System WebView, the same combination Obsidian uses. A spike in Phase 0 checks Gboard with Italian and English, suggestions, voice dictation and the toolbar above the keyboard before anything else is built on it.
- **Swiping between screens (the screen strip, his request 9 Nov).** The phone shows one screen at a time. The screens of a flow sit in a row, and a swipe left or right moves one screen. The screen follows the finger and snaps into place.
  - **The rows.** For a note, the row is **Files · Note · Panels**, as in Obsidian. Panels holds History, Sync, and later Versions, Comments and Links, as tabs. For a story (a note or folder with a plan), the row is **Files · Plan · Map · Manuscript · Board · Revision · Versions · Panels** (his answer to question 20). Each flow remembers the screen you were on. **The order is his to change in Settings › Screens**, with a live preview at phone width: the story's row from Phase 7 (his wish, 9 Nov), the note's row with it.
  - **Where you are.** Under the header, the screens' names sit in a thin row, with the current one marked. Tap a name to jump there, or swipe along the row.
  - **Swipes that belong to the screen win.** A swipe does nothing on the Map, the board, the Curve, the time lines or a pen stroke, and nothing while dragging a selection or scrolling something wide (a table, a toolbar). Those already use `touch-action: none` and pointer capture. There, he swipes on the row of names instead.
  - **The edges stay Android's.** Android's back gesture uses the screen edges, so the strip never depends on a swipe from an edge. Back goes back along the screens visited, as now.
  - **The laptop gets the same rows.** Screens sit side by side where there is room (Files, the note and a panel), and Ctrl/Cmd+Alt+← / → move between them, opening one that is hidden. The row of names is not needed there, since all three show at once. The words are the same everywhere.
- **Safe areas.** The header keeps the status bar and camera cut-out (`env(safe-area-inset-*)`), a rule from Note Board.
- **Backgrounding.** Android may kill the app at any time once it is in the background. When the app is paused, the editor saves at once, and a short background job (Android WorkManager, through the Kotlin plugin) runs the Rust sync to finish sending the last changes. This is why sync is in Rust: it runs without the screen. No permanent background service and no notification icon: sync runs when the app opens, after a pause in typing, on leaving the app, on a timer while it is open, and on demand.
- **Share sheet and quick capture.** "Share to the app" from other apps and a home-screen shortcut for a new note, through the Kotlin plugin (Phase 8).
- **Signing.** The APK is signed with a key that must never be lost: Android only installs an update signed with the same key. The key lives as a GitHub secret plus one copy he keeps. Losing it means uninstalling and reinstalling the app; the vault folder is not affected.
- **The way out.** If spikes 1 or 2 fail with Tauri, Android moves to a Capacitor shell as described in section 3; the decision is taken at the end of Phase 0, before Phase 1 builds on the shell.

## 8. Sync, rebuilt in Rust

The design is `DESIGN.md`, "Sync design"; what this plan adds is how it is built. Sync is the one large piece ported to Rust, because it must run without the screen on Android and because it is where a mistake loses text.

1. **Port the planner first, with its tests.** `plan.ts` and its 26 tests (one per past bug), `names.ts` and its 8, and the simulation of phone, Windows laptop and GitHub (8) become Rust tests before any network code exists.
2. **Three-way comparison** for every file: here now, GitHub now, both at the last sync (content hash and GitHub's id). No rule depends on a file's age.
3. **Merge by words.** When a note changed on both devices, the text is split into paragraphs, then words and spaces, and merged against the last synced text. Edits in different places are joined; edits to the same words keep both, marked in the text, the author is told, and the other device's whole text is also saved as a version "Edit on \<device>, \<date>" so nothing is lost even if the marking is wrong. Data files (the JSON blocks) are merged by their fields, or kept as one file per device or per item as now.
4. **Safety before every overwrite**: the old content goes to the local history (kept for weeks), and deleted files go to `_trash`, here and on GitHub.
5. **Transport:** GitHub's REST API with commits made in chunks (about 40 files or 8 MB), as now; no Git on the phone.
6. **Ask rules:** "Never ask" stays the default and means never; the rules are built in the shared rule builder on screen and matched in Rust. Tag rules read each file's tags from `_organizer` (read-only, tested against the shared format fixtures).
7. **The simulator** runs two or three virtual devices through thousands of random edits, renames, deletions, offline periods and crashes in the middle of a sync, then checks that all devices end identical and no word was lost. It runs on every change to the sync code (property tests with `proptest`).
8. **The two open sync bugs** (`_versions` not pushed from the phone, views not reaching the laptop) are reproduced in the simulator from his file lists before the new sync is declared ready.
9. **Story notes are merged block by block.** Reordering on the board rewrites the whole note in the new order. A plain word merge would see that as everything deleted and written again, and an edit made on the other device inside a moved block would clash. So a note with `sp:` marks is split into its blocks by their ids: the order comes from the side that changed it, and each block's text is merged on its own by words. A block crossed out on one side and edited on the other keeps the edit, still crossed out. The simulator gets story notes with random reorders, crossings and edits on two devices.
10. **Story plans are merged by their items.** A plan file (`_planner/…`) is one file per story that both devices write, which breaks the lesson "two devices never write the same small data file". Instead of splitting it, sync merges it field by field: blocks, characters, links, stickies and strokes by their ids, `order` by the same rule as the note, single values (premise, framework, revision step) by the side that changed them. The merge rules are shared with point 9 and tested with the plugin's own plan fixtures.
11. **Version files never share a name by accident.** Story Planner numbers versions on each device (`<story> · v<n> · <name>.md`), so two devices saving before a sync can both make "v4". The app keeps reading those names, but new version files get a unique part (time and device) in their name, and the number shown ("v4") is worked out from the dates when the list is drawn. Note Versions' files are checked for the same problem in Phase 2.

**During the move from Obsidian:** only one sync may run on a device. When the new app syncs a vault, Simple GitHub Sync is switched off on that device; Obsidian can still open and edit the same files, and the new app picks up its changes through file watching and its comparison.

## 9. Speed targets

Measured in CI on every release (desktop) and reported by him once per phase (phone).

| What | Laptop | Phone |
| --- | --- | --- |
| From tapping the icon to the last note, ready to type | under 1 s | under 2 s |
| Opening the vault (2,900 files) with the index already built | under 0.5 s | under 1.5 s |
| Building the index from nothing | under 5 s, in the background | under 15 s, in the background |
| Delay between a key and the letter on screen | not noticeable (under 16 ms) | not noticeable |
| Full-text search across the vault | under 100 ms | under 300 ms |
| Sorting or filtering the file list (TypeScript) | under 50 ms | under 150 ms |
| Dragging a block on the Map or a card on the board, with 150 blocks | smooth (60 frames a second) | smooth, also in WebKitGTK on Linux |
| Opening a story's Edit view (a novel of 60 chapter notes) | under 1 s | under 2 s |
| Memory while writing | under 200 MB | under 250 MB |
| Installer size (with the PDF fonts and the English dictionary) | under 30 MB | under 40 MB |

If a TypeScript piece misses its target, it moves to a Web Worker first, and to Rust only if that is not enough, one piece at a time and with its tests.

## 10. Testing

What is tested, and by whom. Every delivery says which of these ran.

| Layer | How | Where |
| --- | --- | --- |
| TypeScript core | the plugins' existing tests carried over (Note Versions, Note Comments, Scrivener Importer, Submissions, Story Planner 2's 29, Tag Sorter, spelling's grammar and checker), plus new ones for File Organizer's order, sorting and rules, run in plain Node against the in-memory `Platform` | CI on every push, and in the assistant's workspace |
| Rust layer | `cargo test` in every crate; the sync tests ported first; property tests for the planner and the word merge | CI on every push, and in the assistant's workspace once crates can be downloaded |
| Shared formats | the fixture files in `tests/fixtures/formats/`, read and written by both TypeScript and Rust | CI on every push |
| Sync | the simulator (section 8) | CI on every push |
| Screens | Playwright on the screens with the in-memory `Platform`: Chromium and WebKit, at 390 px with touch and at laptop width, with screenshots; the `tooling/headless/pretend/` idea grown into the real test harness. Story Planner 2's 14 headless checks (`sp3_test.py`: map drag, story bar reorder with the note rewritten, branch, link, Make block, set aside, panel inside the screen, cross out, Done saving v1, a step in progress saving v2, viewing v1, restoring, time line drag, the strip) become the acceptance tests of its rebuilt views. Swipes on the screen strip at 390 px with touch: a swipe moves one screen, a drag on the Map or board or a text selection never does, a swipe from an edge is left to Android | CI and the assistant's workspace |
| The real app | WebDriver tests through `tauri-driver` on Windows and Linux: open the fixture vault, type, close, reopen, nothing changed except the edit | CI (Windows and Linux runners) |
| Android | builds in CI; a smoke test in an Android emulator (opens, types, saves); real keyboard, storage and battery behaviour only on his phone | CI, then him |
| His devices | he installs the release, uses it, reports with screenshots | him |

As with the plugins: the assistant never says "works". It says "tested in CI on Windows and Linux", "tested in a simulated phone", or "built, not run".

## 11. Build and delivery

- **Code lives in the private GitHub repository `nannolo45/writers-block`.** The assistant changes the code and pushes to `main`; `.github/workflows/build.yml` tests, builds and publishes the release of the version in `app/src-tauri/tauri.conf.json` (Windows `.exe`, Linux `.AppImage`, `.rpm`, `.deb`, Android `.apk`). Each delivery bumps that version.
- **The assistant's workspace** can download libraries since 9 Nov (crates.io, npm, Ubuntu packages, Google's Android tools), builds the Linux app and runs it in WebKitGTK on a virtual screen. It can push branches to GitHub and read CI results (`gh`), but cannot push tags, create or edit releases, or download CI's files: the release is made by CI itself.
- **One version for the whole app** (0.1.0 at Phase 1, 1.0.0 when he moves fully). Every delivery: the version, the release link or the installers sent as files, one line per platform of what was tested.
- **The working rules from the plugins stay**: his exact names, short final messages, phone and laptop changed together, ask first only for big or irreversible changes.

## 12. Phases

**Order of work (decided 9 Nov): 0, 1, 2, 3, 7, 4, 5, 6, 8, 9.** Literature tools (Phase 7) come right after the writing tools; the phase numbers stay as they are so references elsewhere still hold. **Revised 10 Nov (`APP_DESIGN.md`, section 10): after 0.8.0 the order is 4B, 4C, 5, 6, 6B, 8, 9.**

Each phase ends with something he can install and an exit test. The order keeps the editor and data safety first. Each phase is roughly one or two working conversations; Phases 1, 2 and 8 also need time on his devices.

**Phase 0. Decisions, skeleton, spikes (one or two sessions).**
Answer open questions 1–12 (section 14). Create the repository, the Rust workspace, `packages/core` with the `Platform` interface and its in-memory version, the Tauri app with an empty Svelte screen, CI for all three platforms, Playwright and the fixture vault. Four spikes, each a yes or no before building on it:
1. Android storage: open and list a 2,900-file folder from Rust on his phone, timed.
2. Android keyboard: CodeMirror 6 in the app with Gboard in Italian and English, suggestions, dictation, the toolbar above the keyboard, and selecting paragraphs by long-press (what Make block will need).
3. Linux: the empty app and the editor in WebKitGTK on his Linux machine.
4. Export: one note with comments to Word (the carried-over `docx.ts`) and PDF (Typst).
*Decision at the end:* if spike 1 or 2 fails with Tauri on Android, Android moves to Capacitor (section 3) before Phase 1.
*Exit:* he installs the empty app on Windows, Linux and Android from one release.

*Phase 0 status (9 Nov).*

Done:
- **Repository and CI.** The code is on GitHub (`nannolo45/writers-block`, private). CI passes on all three platforms: tests, Windows installer, Linux AppImage, `.rpm` and `.deb`, Android APK. Every push to `main` publishes the installers as the release of the app's current version on the repository's Releases page (GitHub creates the tag; this workspace may push branches but not tags, create releases, or download CI files).
- **The name.** "Writer’s Block" is written with the typographic apostrophe (U+2019) everywhere: the Windows installer tool breaks on the ASCII `'`.
- **`wb-vault`.** Names Windows cannot store, ported from Simple GitHub Sync with its 8 tests, and identical to the plugin on 3,000 shared cases; the folder walk for spike 1.
- **`packages/core`.** The `Platform` interface and `MemoryPlatform`, 9 tests, type-checked; Note Export's Word and Markdown exporter carried over.
- **The Linux app, run here.** Built in this workspace and run in WebKitGTK on a virtual screen. Spike 1 on a made-up vault of 2,888 notes: listed in 2 ms, all read in 17 ms, no problems (this cloud machine, not his devices). Spike 2: accented Italian (é, è, ì, « ») typed correctly and Make block inserted its mark line. The editor's font was monospace; found there and fixed (CodeMirror sets its font on `.cm-scroller`).
- **Spike 4, both halves.** Word: comments on the right words, the reply inside, the closed comment left out (checked in LibreOffice). PDF: Typst 0.15.1 inside `wb-typeset`, the story in 11 ms with Libertinus Serif embedded and the comments numbered in the text and listed at the end. Hyphenation is on but no word in the sample needed it, so it is not proven yet.
- **APK size.** 0.0.1's APK was 445 MB (four processor types and debug data). 0.0.2 builds for 64-bit ARM only, without debug data. The 445 MB file stays on release 0.0.1, because this session may not delete release files; he can delete that release.

- **On his Fedora machine (9 Nov, release 0.0.2).** Spike 3 passed: the app opens in WebKitGTK, follows his dark theme, and Make block works on a selection. Spike 1 on his real vault: 2,901 files, 486 folders, 2,894 notes, 44.4 MB; listed in 5 ms, every note read in 301 ms.

- **0.0.3 (9 Nov): the folder chooser.** His first phone try could not read the folder (perhaps a wrong address, or All files access still off). Tapping the folder address now opens a list of folders, the same on phone and laptop (`kit/FolderPicker.svelte`, `wb-vault::folders`): places (Phone and SD cards; Home, Documents, drives), Up, a vault badge, numbers in number order, a vault's `_` folders hidden; the choice is remembered and read at once. On Android the app opens the All files access page by itself when access is off. Tested at 390 px and laptop size in Chromium with a pretend phone, and end to end in the real Linux build; the Android part compiles in CI but is untested on a phone.

- **On his phone (9 Nov, release 0.0.3).** Spike 1 passed: with All files access on, his vault copy (3,362 files, 493 folders, 3,039 notes, 45.1 MB) listed in 1,927 ms and every note read in 2,879 ms, no problems. Android's shared storage is slow to walk, so **the app must never walk the whole vault before showing the screen**: it opens from its saved index and checks for changes in the background (Phase 1, `history`/`index` design). Spike 2 passed: typing reaches the editor (13 keys, 9 inputs, 0 compositions: his keyboard, IT·DE, sends plain keys), native selection handles, Make block, toolbar right above the keyboard. Bug for Phase 1: when the page scrolls, text passes under the transparent status bar; needs a solid band behind it. Not yet tried: voice dictation, accepting a suggestion.
- **Decision (end of Phase 0): Android stays on Tauri.** The Capacitor way out is not needed.

Not done: the Word file opened in Word; dictation on the phone. Phase 1 starts when he says go. The Phase 0 APK is a debug build with a throwaway key; the app's real signing key comes in Phase 1.

**Phase 1. Vault and editor on all three.**
Rust `vault` (atomic writes, watching, trash, names Windows cannot store) and `history` (local rolling history, recovery journal); the data-file formats carried over into `core/formats`; a plain file tree, the writing view with live preview and a source switch (hidden `%%` comments folded away as in Obsidian), `core/readers` for word counts, autosave, tabs, light, dark and sepia themes, settings with collapsible sections, the shared look in `kit/`.
*Exit:* open a copy of his real vault on all three, edit, close, kill the app while typing, reopen: nothing changed except the edit.

*Phase 1 status (9 Nov, release 0.1.0).*

Built:
- **`wb-vault`** (`crates/vault/src/store.rs`, `watch.rs`): every write goes to a temporary file, is flushed, then renamed over the note; the old text is handed to the history first; writing the same text again writes nothing. `create` never overwrites ("Untitled (2).md"); a rename never overwrites (on Linux not even a name differing only in capitals); the trash keeps the path and numbers clashes; names Windows cannot store get look-alikes on Windows when the app makes or renames. Changes from outside are gathered for 200 ms and reported once per file; `.` names are ignored. 26 tests (and the 3,000 shared name cases).
- **`wb-history`** (SQLite in the app's own data folder, never synced): the text before every save, thinned as it ages (all of the last hour, one per 10 minutes for a day, one per day up to 30 days by default, setting 7 / 30 / 90 / 365); it follows renames. The **recovery journal** gets the editor's text every 300 ms while typing; each edit has a number that only grows, so a late message never brings back older text. On the next start, unsaved text is put back if the note did not change meanwhile, otherwise kept in the note's history. The **saved file list**: the app opens from it at once and walks the vault in the background (the 2 s walk found on his phone). 11 tests.
- **`core/readers`**: one rule for what readers see (properties, `%%` and `<!-- -->` comments read left to right as Obsidian does, an unclosed `%%` hiding the rest, nothing inside code, everything below `sp:extra`), used for word counts and the editor's folding. It fixes the old rules' differences (Note Export cut a `<!--` body holding `%%` in two; spelling knew only one-line comments). 9 tests.
- **`core/formats/datafile`**: the plugins' shared data-file shape (intro, one JSON block, backticks and, inside `%%`, `%` escaped), read and written; tested against files shaped exactly as each plugin writes them (`tests/fixtures/formats/data/`). Each module's own fields are carried over with the module (versions in Phase 2, organizer in Phase 4, story in Phase 7).
- **`core/session`**: one open note: save 1 s after typing stops (and at least every 10 s of continuous typing, at once when leaving the note or the app), the journal, a failed save kept and retried, changes from outside (shown if nothing is unsaved; if both changed, the typing wins and the other text is in the history: Phase 2 merges words instead), renames and deletions from outside. 13 tests.
- **The screens**: the file list (folders first, numbers by value, `_` and `.` hidden; New note, New folder, Rename, Move to the trash with Undo, by right-click or long-press); the writing view on CodeMirror 6 with live preview (marks shown only inside the element being edited, as in Obsidian; headings, quotes, bullets, `[[links]]` that open their note) and a Source switch (Ctrl/Cmd+E); hidden text folded into small chips using `core/readers` (Story Planner marks show their block's title; crossed-out text is labelled); the title renames the note; tabs on the laptop, a list of open notes on the phone; word and character counts as a reader counts; History of a note (read an old text, put it back; the current one is kept first); Settings (vault folder, theme Same as the device / Light / Dark / Sepia, text size, line width, typeface, Live preview or Source, how long history is kept). The frame never scrolls as a page and a solid band sits under the phone's status bar (the bug found in Phase 0). Android's back button goes back. Closing the window saves first (3 s at most).
- **Tests run here**: core 38 (Node), Rust 40, screen tests 26 at laptop and phone size in Chromium (`tests/ui/app.spec.ts`; WebKit could not be downloaded here, CI runs it), and the **exit test on the real Linux app** in WebKitGTK through WebDriver (`tests/e2e/exit-test.mjs`): edit and wait, saved; kill 650 ms after typing, the note lacks the words; reopen, the words are back and the app says so; type and close the window at once, saved; nothing else in the vault changed. 8 of 8. CI runs the same on every push (Linux).
- **Android test builds** are now signed with a fixed test key kept in the repository (`app/android/`), so later test builds install over 0.1.0 and keep the history and settings. 0.0.x must be uninstalled once before 0.1.0 (it was signed with a throwaway key); the vault folder is not touched.

Not done or not tested:
- **Not tested on his devices**: nothing of Phase 1 has run on Windows, Android or his Fedora machine yet (CI builds all three; the real-app test runs on Linux only).
- **The typed boundary** is written by hand on both sides (`app/src-tauri/src/lib.rs`, `app/ui/src/host.ts`), not generated with `tauri-specta` (rule 6): the next session that adds commands should generate it.
- **Speed** on his real vault: the targets of section 9 are not measured yet (the open uses the saved list, so it should not wait for the walk).
- **Watching on Android**: may miss changes on shared storage; the app checks again whenever it comes back to the front.
- **Not in this phase**: the real signing key (needs him: two GitHub secrets), attachments and pictures (shown in the list, not opened), find and replace, typography (Phase 3).

**Phase 2. Sync (the main requirement).**
Rust: the planner and its tests, the simulator, the word merge with block-by-block merging of story notes and item-by-item merging of story plans (section 8, points 9–11), the GitHub transport, trash, backup and restore, ask-rule matching, conflict versions in Note Versions' format. Screen: the rule builder, held review, the status button and the sync panel. Versions' format carried over (for the conflict versions).
*Exit:* the simulator passes; then a week of real use on the laptop and the phone with Simple GitHub Sync off.

*Phase 2 status (9 Nov, release 0.2.0).*

Built:
- **`wb-sync`** (`crates/sync`):
  - `plan`: Simple GitHub Sync's planner with its 26 test cases, case for case, plus one new (below).
  - `merge`: a note changed on both devices is merged three ways, first by lines (paragraphs), then, inside paragraphs both changed, by words (`text.rs`). Only where both changed the very same words are both kept, marked in the text: `⟦Laptop: gelida ‖ Phone: tiepida⟧`, the later edit first. Story notes are split by their `sp:` marks and merged block by block: order from the side that reordered, each block's text by words, crossed out on one side and edited on the other stays crossed out with the edit (`story.rs`, a line-for-line port of Story Planner's `parse`/`serialize`). Data files (`_` folders) are merged by their JSON fields: objects by key, lists with `id` item by item, plain lists as ordered lists, an item deleted on one side but changed on the other is kept (`data.rs`; written back with the plugins' indent and escapes).
  - `engine`: one sync pass, ported from the plugin's `syncOnce` with its lessons (three-way, trust only verified records, look-alike names here and on GitHub, `_trash` here and on GitHub, quiet renames, chunked commits with "Device:", the check that everything reached GitHub). When both devices changed the same words, the other device's whole text is also saved as a Note Versions version "Edit on <device>, <day>" (`versions.rs`, Note Versions' exact format) and sent in the same pass; a file that cannot be merged keeps the later edit and the other as a version (notes), a copy (other files) or in the local history (data files). After a merge the records take GitHub's text as the base, so a crash before sending never merges the same edit twice. Names starting with `.` are never synced (the app never lists them, so it must never delete them on GitHub).
  - `ask`: the ask rules, ported; "Never ask" stays the default. Tag rules match nothing yet (File Organizer's tags come with Phase 4).
  - `state`: the records and settings, kept in the app's config folder (one file per vault, with the token), never in the vault; `from_obsidian` reads Simple GitHub Sync's `data.json`.
  - `github`: the transport over HTTPS (`ureq`, rustls): head through GraphQL, tree, blobs, `createCommitOnBranch`, last edit and its device, plain-word errors, retries on slow answers.
- **`wb-sim`** (`crates/sim`): a virtual GitHub and virtual devices (a phone, a Windows laptop that refuses `?:*…` names, a Linux machine) running the real engine. The plugin's 8 simulations, ported case for case; 8 merge scenarios (different paragraphs, same paragraph, same words with a version, story reorder against an edit, a plan file, a crash after merging, delete against edit, rename against edit); and a **property test**: random sequences of edits, new notes, deletions, renames, story reorders and crossings, syncs and syncs that crash halfway (the connection dropping after any number of calls, or while sending), on three devices; afterwards every device must hold exactly what GitHub holds and every word ever typed must still be on GitHub. 400 runs on every `cargo test`, 5,000 in CI; 10,000 passed here.
- **Two old bugs found by the simulator and fixed**: (1) a file renamed on one device while edited on the other lost the edit (the old name was deleted quietly as a rename); now it is a deletion with a copy in the trash. The plugin has the same bug. (2) A deleted file whose name was already in the trash with another text got no trash copy; now it gets a numbered name. And one in the new code: a dropped connection during a merge was taken as "cannot merge".
- **0.2.1, renamed on one device and edited on the other** (found by him): the note now ends as one note under the new name with both edits merged, in either order of syncing. Each sync writes the renames it sends into its commit message ("Renamed: old → new"); a device that edited the old name reads them and merges its edit into the new name. Renames made outside the app (Obsidian, a file manager) are recognised by their text instead (at least half the same words). A device whose old name is unchanged removes it quietly, without a copy in the trash. Two inherited bugs fixed on the way, found by the simulator: following renames one step too far (a note that later took a renamed note's old name was taken for it), and a note renamed onto a name another note had just left was not read again when both had the same size and time (two notes received in one sync share a time). A note renamed outside the app onto such a name still relies on size and time.
- **The app**: commands `sync_get`, `sync_set`, `sync_check`, `sync_from_obsidian`, `sync_run` (its own thread, progress as events); renames made in the app are told to the sync. Screen: a ⟳ button (laptop: tab bar and status line; phone: the file list's bar), the sync panel (Sync now, Receiving and Sending bars, what this session's runs did, what waits for an OK with tick boxes, Repair: "Make this device match GitHub" / "Make GitHub match this device", each shown as a list first), Settings › Sync (repository, branch, token, this device's name, Save, Check, "Use the settings from Obsidian", Auto sync On/Off). Auto sync: when the vault opens, 10 s after a save, when the app goes to the background, every 5 minutes. The open notes are saved before every sync. History names the sync's reasons in words.
- **Tests run here**: Rust 126 (sync 68, simulator 18, vault and history 40), core 38, screens 3 new at laptop and phone size in Chromium (with the pretend GitHub in `host.ts`), the Linux app built. CI adds 5,000 simulator runs and a **live test of the transport** against this repository's throwaway branch `sync-test` (commit, read back, a stale commit refused, cleaned up).

Not done or not tested:
- **Nothing of Phase 2 has run on his devices or against his vault's repository.** The transport is tested against GitHub only by CI's live test.
- **The editor merges by typing-wins** when a note open with unsaved typing changes on disk (Phase 1's rule); the sync saves the open notes first, so this only happens if he types during the second a sync writes. A word merge there too is for Phase 8.
- **Backup and restore** (`_sync-backup`, the plugin's `backup.ts`) and the **rule builder** screen: not yet. The rules he has in Obsidian are taken over and matched (except tag rules).
- **Android background sync** (WorkManager, after the app is closed): not yet; the app syncs when it goes to the background while it is still running (Phase 8).
- **The two open sync bugs of the plugin** (`_versions` not pushed from the phone, views not reaching the laptop) were not reproduced: no file lists from his devices yet.
- Version files of Story Planner (section 8, point 11) are written by the app only from Phase 7; Note Versions' files were checked: each has its own id, so two devices never write the same one.
- **The typed boundary** is still written by hand (the five `sync_*` commands too), not generated with `tauri-specta` (rule 6).
- The Rust story parser is a port, checked against the plugin's format by its own tests, not yet against shared fixture files read by both sides (rule 7): that comes when `core/story` is carried over (Phase 7).

**Phase 3. Writing tools.**
First, **the screen strip** (section 7, Android, his request of 9 Nov): one `kit/` component that holds a row of screens. On the phone it handles swipes, snapping, the row of names and the back button, and it gives way to the screen's own drags. On the laptop it shows the same screens side by side. Files · Note · Panels is moved onto it, and every later screen plugs into it. It comes first because each new screen built without it would have to be moved later.
Then Rust `spell` (dictionaries, suggestions, personal dictionary). Carried over: grammar, Check my note with its rule builder, Correct my spelling, Correct my grammar. New: smart typography for Italian, English and German, focus and typewriter modes, word counts, goals and session counter, paste cleaning from Word and web pages, find and replace in the note and the vault.
*Exit:* swiping Files ⇄ Note ⇄ Panels works on his phone, typing and selecting in the note are never taken for a swipe, and Android's back gesture still works; his spelling and grammar test cases pass; he writes a chapter in the app.

*Phase 3 status (9 Nov, release 0.3.0: the screen strip).*

Built:
- **`kit/ScreenStrip.svelte`**: a row of screens, all kept built (the note keeps its text, cursor and scroll while hidden). A sideways move of more than 10 px, more across than down, within 350 ms of touching, becomes a swipe: the screen follows the finger, a quarter of the width or a flick moves one screen, the ends stretch and come back. Not a swipe: a start within 28 px of either edge (Android's back gesture), anything with `touch-action: none` or `data-no-swipe` (the Map and the board in Phase 7), text fields, something that scrolls sideways, selected text, a long press. The row of names on top (small uppercase, the current one filled) always swipes, and a tap jumps. At rest no screen has a transform, so menus and the toolbar above the keyboard stay where they belong.
- **The phone**: Files · Note · Panels. Panels has History and Sync as tabs. Settings opens over the row. Back walks back along the screens visited; swiping back to a screen already visited goes back to it, so Back never repeats one.
- **The laptop**: History and Sync open in a panel beside the note (they used to replace it); the ⟳ button opens and closes it at Sync; Ctrl/Cmd+Alt+← / → move between the file list, the note and the panel.
- **Tests run here** (Chromium, laptop and phone): 38 screen tests, 6 of them new (`tests/ui/strip.spec.ts`), with real touches sent through Chromium's own gesture handling: swiping each way and at the ends, Back after swiping, tapping names, the note's text and cursor kept, and what is not a swipe (up and down, the edge, a long press, selected text, the title, a `touch-action: none` area, which the row of names still swipes past); the laptop's columns and shortcuts. WebKit could not be downloaded here; CI ran all four (Chromium and WebKit, laptop and phone): 76 passed, WebKit's swipes sent as pointer events instead of real touches.

Not done or not tested:
- **Not on his phone yet**: how the swipe feels, and whether Android's WebView ever takes a sideways move for itself (it should not: the screens allow only up and down to the browser).
- The order of the rows in Settings and the story's row: both in Phase 7 (his answers of 9 Nov).

*0.3.1 (9 Nov): his notes on 0.3.0.* He tried 0.3.0 on the laptop and passed all the sync tests in `RELEASE.md` on his devices (both edits kept, the same words marked with a version, a story block moved against an edit, deletion to `_trash`, Repair). His notes, all done: a click opens a note in the same tab (Ctrl/Cmd+click, a middle click or "Open in a new tab" for a new tab; new notes get their own tab); tabs shrink, then scroll with the wheel, the open one always in sight, ⌄ lists them all (the × had slipped to the middle of each tab); the keyboard works in the file list (↑ ↓ → ← Enter F2) and on the panel's tabs (← →); **focus mode** (Ctrl/Cmd+Shift+Enter, Esc or Back to leave: only the text, the paragraph or sentence being written bright) and **typewriter mode** (`editor/tools.ts`); and the places sync could not merge are drawn with each device's name in its own colour (Laptop blue, Phone orange; never two alike in one place) and **Keep** on each side, "n to choose" jumping to the next. The file still holds the plain `⟦…⟧`, so Obsidian shows it as before.

*0.4.0 (9 Nov): the writing tools.*

Built:
- **`wb-spell`**: `spellbook` (Hunspell-compatible, in Rust) with English, Italian and German built into the app (wooorm's dictionaries; GPL for IT and DE, licences beside them in `crates/spell/dict/`), read on first use (45 ms for all three here), 3,200 words checked in 1.5 ms. Suggestions from several languages are ranked so an accent slip comes first ("perchè" → "perché") and a word split in two last. The plugin's test words pass in all three languages. Commands `spell_warm`, `spell_check` (a batch), `spell_suggest`.
- **`core/writing`**: Spelling and Dictionary's `grammar.ts` and `words.ts` carried over as they are; `check.ts` (Check my note on plain text, asking the speller in batches, what readers never see blanked first; fixes as one change list), `typography.ts`, `goals.ts`. The plugin's test lines are now assertions (`packages/core/test/writing.test.ts`, 6 tests).
- **In the editor**: wavy lines on words not in the note's languages (visible lines only, the word being typed left alone), right-click suggestions on the laptop, a row of suggestions above the keyboard on the phone; the webview's own spelling switched off so words are not underlined twice. The personal dictionary is `_dictionary/personal.md`, the plugin's own file, and the plugin's languages and checks are taken over the first time. A note's `language:` property wins.
- **Check my note**: a Check tab in Panels, findings grouped, a tap selects the place, "Correct my spelling" (one clear answer only) and "Correct my grammar", one undo step each.
- **Typography while typing** (`editor/typing.ts`): Italian « » (or “ ”), English “ ”, German „ “, ’, —, …, « »; Backspace straight after undoes it; never inside code or properties.
- **Find**: Ctrl/Cmd+F in the note (CodeMirror's search bar in the app's look and words); Ctrl/Cmd+Shift+F in all notes (`wb-vault` `find.rs`, in parallel, data folders left out, positions as JavaScript counts them), with Match case, Whole word and Replace all (each note's old text in its History first).
- **Word goals**: the note's `goal` property (Obsidian sees it), a gauge in the status line; a daily goal for all notes; words written today counted per device.
- **Paste cleaning**: Word and web pages become Markdown (paragraphs, headings, lists, bold, italic, links); no-break and zero-width spaces gone; Ctrl/Cmd+Shift+V pastes plain.
- **Settings › Writing**: spelling, languages, typography, Italian quotes, what focus mode keeps bright, typewriter mode, daily goal.
- **Tests run here**: Rust 138 (spell 4, find 2 new), core 45 (6 new), screens 51 at laptop and phone size in Chromium (15 in `tests/ui/writing.spec.ts`).

Not done or not tested:
- **Not on his devices**: above all the spelling with his real notes (false alarms on names and Italian forms), typography with Gboard on the phone (it may send quotes in ways the editor does not see as typing), and paste from his Word.
- **Spelling runs on the screen's side** asking Rust for the visible lines only; "Check my note" on a long novel chapter has not been timed (section 9 says to move it to a Web Worker if it is slow).
- **Find in all notes** is a plain scan; the index of Phase 5 makes it instant and accent-insensitive.
- **Phase 3's exit test** is his: his spelling and grammar cases pass, and he writes a chapter in the app.

**Phase 4. The file list and the interface he arranges.**
File Organizer's logic carried over in full: own order by drag (mouse and touch), per-folder sorting, recency as what really changed, tags with looks, stars, multi-select and Delete, Untitled naming, views, Recent, Trash and Archive views, toolbars with the live preview editor, undo and redo; the sidebar tabs in his order, large tabs, the same title under every tab; the note header with Shown and Hidden, capped at 4 on the phone and 8 on the laptop. (The order of the screen strip's rows moved to Phase 7.)
*Exit:* his current `_organizer/` data loads and the list looks the same as in Obsidian.

*Phase 4 status (9 Nov, release 0.8.0: the file list).*

Built:
- **`core/organizer`**, File Organizer 2.30.1 carried over: `types.ts`, `format.ts`, `filter.ts`, `toolbar.ts` as they are; `style.ts` and `sort.ts` (the plugin's `sortOptions.ts`) without their DOM helpers; `rules.ts` (`modifiedRules.ts` without its settings screen); `store.ts`, `history.ts` and `recent.ts` on the Platform. Obsidian's `TFolder`/`TFile` became `tree.ts` (the vault as a tree, built from the file list); `fileManager.renameFile` became the app's own move (open notes follow); the plugin's Notice became `say`. Behaviour and wording are the plugin's. The Recent log writes `_organizer/recent/<device>.md` named by the app's device name, and reads the plugin's files too.
- **A creation time for every file** (`Entry.ctime`: Rust's `wb-vault` from the file system's birth time, or the last change where there is none), so "Created" sorts as in Obsidian. The saved file list has none; the walk in the background brings it a moment after opening.
- **Tests (the plugin had none)**: `packages/core/test/organizer.test.ts`, 11 tests: his data files read as written (old versions too: one category, one colour for name and bar, "no bar"); his order then what is not placed (folders first, numbers by value); sorting by name, created, modified (a folder counts as its newest note; "Last modified" follows the Recent log) and by tag with levels; a sorted folder turning Custom keeps the order shown; moves within and between folders, the name clash and "a folder can't go inside itself" refusals; several items moved in the order shown; looks following renames and a renamed folder's records; tags in a hierarchy, membership through folders and parents, filters any / all / no tag, a folder passing its tag down only when set to; written to the plugin's files and read by another device, tags from both devices kept; undo and redo of a look and of a move (the file goes back); the Recent log's rules and every device's file; the toolbar keeping his arrangement.
- **The file list** (`views/Files.svelte`, `Appearance.svelte`, `MoveTo.svelte`, `state/organizer.svelte.ts`): rows in his order with their looks (tag colours, bar, background, icon, bold, italic, the sort badge); starred items pinned on top; **dragging**: the mouse grabs a row, a finger holds it a quarter of a second (it buzzes; held on without moving, the menu opens at the same 480 ms as before), a line or an outline and a label beside the pointer ("Put before “X” in “Folder”", "DROP INSIDE", "Put first in “X”"), closed folders open on hover, the list scrolls near its edges, Esc cancels, the screen strip never takes the drag for a swipe and the list never scrolls under a lifted row; **the row's menu**: Appearance…, Star, Sort this folder… (Default, Custom, Name, Modified, Created, each way, Group by tag, Forget my order here), Move to…, Take out of Recent, Rename, Archive, Move to the trash; **the toolbar** as he arranged it (rows and sizes from `_categories.md`): New note and New folder (in the open note's folder), Select (then Actions: Tags and appearance…, Star, Move to…, Archive, Trash), open or close all, Sort (levels, each way, up, remove), Filter by tags (has any / has all, No tag, select all, clear all), Filter by name, Save (as how Files opens, as a new view, Update this view, Back to the saved filter), Undo, Redo, More, Settings; **the tabs above the list**: Files and his views in his order, and Recent, Trash and Archive (shown even when his data has no such view; nothing is written for them); Archive keeps the path and Restore puts items back (with a number if the name is taken), as the plugin does.
- **Tests run here**: core 96 (11 new), Rust (vault, history, sync, simulator) all passing, screen tests 96 in Chromium at laptop and phone size (15 new in `tests/ui/files.spec.ts`, with real touches for the phone's drag), and the exit test on the real Linux app in WebKitGTK, 8 of 8. WebKit's screen tests run in CI. The exit test found one clash, fixed: a `.title` class in the list's head hid the note's title from the editor's own code. Its "nothing else changed" check now allows this device's Recent log (`_organizer/recent/<device>.md`), which the app writes as File Organizer does.

Not done or not tested:
- **Not on his devices**, above all his real `_organizer/` data, the drag with a finger on his phone, and a drag in WebKitGTK.
- **Not built yet in Phase 4**: the plugin's settings pages (the tags tree editor, the views editor, the toolbar editor with its live preview, "What counts as modified", the global sorting switch), the left sidebar's tabs and the note header (Shown and Hidden, 4 on the phone, 8 on the laptop), "Empty the trash" (needs a delete command the Platform does not have yet: the trash only ever moved files), a category's "box" border drawn around everything open inside a folder, and showing the notes taken out of Recent.
- Filters keep the plugin's rule that a filter is temporary until saved; while filtering, every folder that holds a match is open.
- Undo waits for a move still being recorded (a small change from the plugin, where pressing Undo within 0.2 s of a move took back the step before).

**Phase 4B. The frame** (10 Nov; replaces the rest of Phase 4; details in `APP_DESIGN.md`, sections 5–7 and 10).
First his 0.8.0 bugs, from his screenshot of 9 Nov:

- the toolbar shows two rows of small icons instead of his three rows of big buttons (the rows and sizes in `_categories.md` aren't followed);
- the names under the tabs are cut off, the open tab has no outline, and there is no title line under the tabs (the vault's name shows in capitals instead);
- there are no folder and note icons;
- there are no tag chips;
- long names are cut off instead of wrapping;
- the sort badges are missing;
- a thick system scrollbar shows.

Then: one list of commands behind every menu, button and shortcut, with the palette (Ctrl/Cmd+K) and Settings › Shortcuts; the screen's four regions on laptop and phone (left: Work, Files, Search; centre; right: Versions with History as its last section, Comments, Links, Outline; the status line), Search moved left, Sync as a status-line item; the comfier look (Paper, Evening, Night; Fraunces, Nunito Sans and Literata bundled with the app; contrast checks for his tag colours); Files cleaned up (one row of tabs, a View menu; his toolbar kept as he set it); Settings regrouped, with File Organizer's settings pages (tags tree, views, what counts as modified, global sorting) and one Settings › Buttons for the toolbar, the note header (4 on the phone, 8 on the laptop), the keyboard toolbar and the screen rows, kept in `_app/interface.md`; the rule builder; sync's leftovers (backup and restore, the ask-rules screen, tag rules); Empty the trash (a delete command on the Platform); back and forward, full screen; accessibility labels and contrast; the typed boundary generated with `tauri-specta`.
*Exit:* every 0.8.0 feature reachable in at most two taps or one shortcut on laptop and phone; his `_organizer` data looks as in Obsidian; nothing he set is lost.

*Phase 4B status (10 Nov, releases 0.8.1 and 0.9.0).*

0.8.1, his 0.8.0 bugs:

- **The toolbar** is drawn as File Organizer draws it: each row he made stays one row across the whole width, the buttons sharing it (flex 1, 1.6 and 2.2 for small, medium and big), big icons 30 px (34 on the phone), medium 24 (27). His three rows: seven buttons, Filter by name alone across the width, then Undo, Redo, More, Settings.
- **The tabs above the list:** names show whole or not at all (when one would be cut, the names hide and the title line names the tab); the open tab outlined all round; under the tabs the open tab's title line (icon and name, 2 px line), instead of the vault's name in capitals.
- **Rows:** folder and note icons in the tag's colour; tag pills; long names wrap (File Organizer's `rowInfo.wrap`, on by default); sort labels for folders that sort themselves; indent per level; a ⋯ on the row under the mouse (laptop).
- **Thin scrollbars** without arrows (`kit/look.css`).
- **File Organizer's own settings** (its `data.json` in Obsidian: what a row shows, wrap, indent, sort labels, tab names, what counts as modified, the open folders) are taken over once per vault (`settings.fo`).
- **Fixed:** after a long press opened a row's menu on the phone, the next tap on a row was swallowed.
- Why the toolbar showed two rows of small icons is not certain: his `_categories.md` is read exactly as the plugin reads it (same code), and an app with no saved toolbar draws the default (two rows of small icons). If it still differs, his `_organizer/_categories.md` will tell.

0.9.0, the frame:

- **One list of commands** (`state/commands.svelte.ts`): id, his name, group (Note, View, Work, Tools, Files, Go, App), when it applies, default shortcut, icon. The ⋯ menu (grouped, a line between groups, the shortcut beside each item, ticks for modes that are on), the palette (**Ctrl/Cmd+K**, or Ctrl/Cmd+P; `kit/Palette.svelte`), the note header buttons and **Settings › Shortcuts** (press the keys; a shortcut another command has moves and the screen says from which; Usual; Back to the usual shortcuts) come from it. Shortcuts are kept per device (`settings.shortcuts`).
- **The four regions.** Top bar (laptop): the file list switch, **Back and Forward** (the notes opened, Ctrl/Cmd+[ and ], Alt+← →), the note tabs, his header buttons, the panel switch, ⋯. Left: Files with his views, **Search** and **Submissions** as tabs in his sidebar order (File Organizer's `layout.order`, `type:search`, `type:submissions-view`), then Recent, Trash, Archive. Right: **Versions** (the note's named versions, Note Versions' own files: save, read, put back with the text before kept as a version; a way to the story's versions; "Every save on this device", today's History, folded at the end), **Outline** (only when the note has headings), **Check**. Status line: words, goals, Live/Source, and **Sync** as a dot and a word that opens the sync sheet. The phone: the same panels on Panels; Search and Submissions as tabs on Files; ⋮ holds every command and "Search commands…".
- **The comfier look:** Paper, Evening, Night (and Same as the device: Paper or Evening), the tokens of APP_DESIGN section 7; Fraunces (titles), Nunito Sans (interface), Literata (text) bundled with the app (`@fontsource-variable/*`, SIL OFL); rounder shapes; section titles in sentence case. Old Light and Sepia become Paper, Dark becomes Night. **Tag colours are checked for contrast** on each theme's page (`kit/contrast.ts`: 4.5 for names and pills, 3 for icons) and only darkened or lightened as much as needed.
- **Files cleaned up:** his toolbar exactly as he set it; with no toolbar saved (new setups, or "Back to the usual toolbar") one slim row: New note, New folder, the filter box, **View** (sort, filter by tags or name, clear, save as a view, select several, open or close all, sort the top, undo, redo, toolbar and buttons, tags and views). More in his toolbar opens the same menu.
- **Settings regrouped:** General, Look, Writing, Works, Files and tags, Buttons, Shortcuts, Sync and backup, History; the sections he opens stay open; ⋯ › Shortcuts… opens at its section.
- **Settings › Files and tags** (File Organizer's settings pages, on the plugin's own files): what a row shows, sort labels, tab names, indent; the order folders follow (his own, or A to Z as Obsidian); **what counts as modified** with the rule builder (`kit/RuleBuilder.svelte`); the **tags tree** (name, colour, up, down, inside the tag above, one level out, no colour, delete; bar, coloured name, background, what folders pass on); the **tabs** (order, Show or Hide for Search and Submissions, each view's name, icon, colour and folders, New view, Delete).
- **Settings › Buttons:** the toolbar editor (size, shown, new row, order) with a **live preview** at the laptop sidebar's, a tablet's and a phone's width; the **note header** for the laptop (at most 8) and the phone (at most 4), kept in **`_app/interface.md`** so it follows him to every device (`state/interface.svelte.ts`); the screens' rows (Settings › Screens before).
- **Sync's leftovers:** **backup and restore** in Rust (`crates/sync/src/backup.rs`, Simple GitHub Sync's `backup.ts`: `_sync-backup/` on GitHub, chunked commits, the marker with when and which device, an automatic backup never wipes most of the backup; restore lists what it would put back first, this device's text of a changed file to the trash); the **ask-rules screen** (Never, When rules say so, Always; any or all; deleting, new files sent or received, more than … files, a folder, a tag, edited lately); **tag rules** now match (the screen sends File Organizer's tags of every file to the sync when a tag rule is on).
- **Empty the trash:** `Platform.erase` (Rust `Vault::erase`, which refuses anything outside `_trash`), Empty the trash… with a count and a confirmation, and "Delete for good" on an item in the trash.
- **Full screen** (F11; Tauri's window, permissions `allow-set-fullscreen`, `allow-is-fullscreen`).
- **Tests run here:** core 96, Rust (workspace) all passing, among them `crates/sim/tests/backup.rs` (a backup holds what is synced, the sync never brings it to a device, a second backup sends only changes, an automatic one never wipes most of a backup, restore puts back missing and changed files with the old text in the trash) and `wb-vault` `emptying_the_trash_destroys_only_what_is_in_it`; the Tauri app compiles (`cargo check`); screen tests 112 in Chromium at laptop and phone size, 8 of them new (`tests/ui/frame.spec.ts`: the grouped menu and the palette, Settings › Shortcuts, back and forward, Versions and Outline, Settings › Buttons with the header file and the slim toolbar, Settings › Files and tags, Empty the trash, backup and restore and a tag rule) and one more for the 0.8.0 bugs (`files.spec.ts`). WebKit runs in CI.

Not done or not tested in 4B:

- **Not on his devices**: above all his toolbar and rows against Obsidian's, the new look on Windows and Android, full screen on Android, and backup and restore against his real repository.
- **The typed boundary** is still written by hand (`host.ts`, `lib.rs`), not generated with `tauri-specta`: moved to the start of Phase 4C, before its new commands.
- **Comments and Links** in the right panel come with their phases (6 and 5); **Bible** with Phase 5; the **Work** tab of the left side with 4C.
- **The keyboard toolbar** (Settings › Buttons) is Phase 8; **automatic backups on a timer** (the plugin's `backupEverySec`) are not built: backups are made by hand.
- **Screen-reader labels** were added to the new controls; a full accessibility pass (contrast of every theme, labels everywhere) waits for the phone pass in Phase 8.
- The screens' rows stay this device's setting (`settings.noteRow`, `storyRow`), not yet in `_app/interface.md`.

**Phase 4C. The Library and works** (10 Nov).
`_works/<key>.md` and the kinds (Novel, Short story, Poem, Collection, Notes); the Library page (pick up where you left off, shelves by kind, out in the world, this week, everything else); New work and "This is a novel…"; the modes bar, with Story Planner's screens moved into Plan, Write, Edit, Order and Submit and its own header retired; the binder (left › Work); the work's home; the phone's rows per mode; goals (the work's goal and date, words per day in `_stats/<device>.md`, streak, heatmap, sprints); Submissions' home moved to the Library; templates for new works; the minimal UI for works whose kind isn't set or isn't known (kept as written, never changed).
*Exit:* his planned stories appear as works on the first open; a short story and a novel each go from Plan to Edit on both devices; Obsidian's Story Planner still opens the same stories.

**Phase 5. Links, search and the bible.**
Rust `index`: wikilinks, backlinks, tags, properties, accent-insensitive full-text search. Screen: wikilink autocomplete, renames that update links, the Links panel, the Outline, quick switcher, attachments. **Added 10 Nov:** the story bible (entries as notes in the work's `Bible` folder with `aliases`, matched by name with Story Planner's characters and places; mentions from the index; the right panel's Bible tab; names marked in the text, off by default). **One kind of tags (his answer, 10 Nov):**

- the index builds no second tag tree; tags are File Organizer's;
- Tools › Turn #tags into tags moves the `#tags` in his notes over once, with a preview.

**Phase 6. Long works and Publish.**
Carried over: versions (panel, pill, diff in the text, automatic versions after a break), comments, Word and Markdown export with comments, Scrivener import. Rebuilt: Notes tiling and Tiles, Note Board, the comments margin. New: PDF and EPUB through Typst, compile of chapters in order, Word import, status labels and synopses. **Added 10 Nov:** Publish mode (the book page beside the text, styles, sizes, front and back matter, compile in the plan's order, PDF, EPUB and Word); Scrivener and Word imports make works; the Note Board shown in the Library.

**Phase 6B. Canvas and boards** (new, 10 Nov).
`kit/board`, one drawing engine (pan, zoom, select, drag with mouse and touch, arrows, pen) for Canvas, the Board's table and, if its tests still pass, Story Planner's Map; Canvas on JSON Canvas 1.0 (`.canvas`, read and written exactly as Obsidian does, tested with canvases made in Obsidian; notes shown live, text cards, images, groups, arrows); the Board's Columns layout (by act, beat, chapter, plotline or status; moving a card moves its block); free boards in the Kanban plugin's Markdown format.
*Exit:* one of his Obsidian canvases opens and saves unchanged; a novel's scenes rearranged in columns by act on the phone.

**Phase 7. Literature tools** (the largest screen work after Phase 4; two or three sessions). His answers to questions 13–20 are in (section 14).
1. *Submissions:* carried over (Pieces, Magazines, waits, the version sent), with word targets per piece and per magazine.
2. *Story Planner 2, logic and Plan:* `core/story` carried over with its 29 tests, and shared fixture files read by both `core/story` and Rust's `story.rs` (rule 7); version files with a unique part in their name (section 8, point 11); the shared header (Novel / Short story / Poem, Plan ⇄ Map ⇄ Edit, Versions); Plan's Curve, guide, protagonist, places and Plotlines.
3. *Map:* the free canvas with blocks, the order line, branches, links, pen, crossed-out traces, the story bar.
4. *Edit:* the manuscript in the real editor with block heads and Make block, the board (story bar on top or at the side, the table, passes), the revision steps with their tools and **all three time lines behind a switch**. **Chapters cut into blocks** in novels (question 17): the plan's `parent`, chapter cards that open into their sections, Make block inside a chapter note.
5. *The story's row on the screen strip:* Files · Plan · Map · Manuscript · Board · Revision · Versions · Panels on the phone, one swipe per screen; on the phone it replaces the spec's turns between the manuscript and the board/revision. Swipes on the Map, the board, the Curve and the time lines move blocks, not screens. **Settings › Screens** changes the order of the story's row and the note's row, with a live preview at phone width (dragging with mouse and touch, arrows as well), same words on the laptop.
6. *Versions:* **one Versions place** for a note and its story (question 19), with **both displays behind a switch** (the List drawer and the Strip), viewing a version read-only, restoring with "Before restoring vN". Story versions of a novel store only the changed chapters once he has moved from Obsidian (question 18; a switch in Settings, off while Obsidian still opens the vault).
7. *Poems and collections:* all four poem tools (poem mode, line and stanza counts with line numbers, rhymes highlighted, syllables per line in Italian and English), the poem steps as proposed, and a collection planner on the Board.
*Exit:* the 14 acceptance checks pass at laptop and phone size in Chromium and WebKit, plus swiping through the story's whole row at phone size and reordering it in Settings; on his devices, a short story taken from Plan through a revision step, with a version saved, synced and opened on the other device.

*Phase 7 status (9 Nov, release 0.5.0: Submissions; the story logic).*

Built:
- **Submissions** (`core/tools/submissions`, `views/Submissions.svelte`): the plugin's `logic.ts` carried over as it is and its `store.ts` on the Platform (one file per submission in `_submissions/`, `_magazines.md`, files from a sync or Obsidian read again, files that are not submissions never overwritten, renamed notes followed). Its 19 tests, case for case (10 logic, the 9 store steps on `MemoryPlatform`). The screen as in the plugin: New submission, the tabs Submissions / Pieces / Magazines, status filters with counts, rows that open in place (Sent, Answer, Waited, Usual wait, Text sent, What they said, Notes; Record answer, Withdraw, Open note, Open the version sent, Edit…, Delete), the accepted-elsewhere banner (Withdraw it there / Not now), the days waited checked every minute. Its dialogs in one shared `kit/Dialog.svelte` (the middle of the window on the laptop, a sheet from the bottom on the phone). Where: a **Submissions** tab in Panels (beside the note on the laptop; ⋯ › Submissions), **Submit to a magazine…** in the note's ⋯ menu and the file list's menu.
- **New: word limits.** A magazine can have a word limit (`words` in `_magazines.md`; the plugin ignores it and drops it if it rewrites that file). Magazines shows it; New submission and the open row show the piece's words as a reader counts them, its own goal (the note's `goal`), and the limit, in red when over.
- **The text as sent** is kept as a Note Versions version "Sent to <magazine>, <date>" (`core/versions`: Note Versions' `format.ts` carried over as it is, and `addVersion` writing exactly what its `store.add` writes), after saving what is typed in the open note.
- **`core/story`**: Story Planner 2.0.0's `frameworks.ts`, `plan.ts`, `manuscript.ts`, `revision.ts` as they are; `versions.ts`, `store.ts` and `story.ts` on the Platform (the plugin's Notice became a `say` the screen gives). Its 29 tests (14 logic, the 5 store steps, the 10 story steps), case for case.
- **Story versions never share a file** (section 8, point 11): the app names a version file `<story> · <date and time> <device> · <name>.md`; the number shown (v1, v2…) is its place by date, worked out when the list is read. The plugin's own `v<n>` files are read and numbered with the rest; the plugin reads the app's.
- **Shared story fixtures** (rule 7): `tests/fixtures/formats/story/` holds story notes with how `core/story` reads them (written by `make-story.ts`); `core/story` and Rust's story merge (`crates/sync/tests/shared_story.rs`) both read them the same way and write them back unchanged.
- **Tests run here**: core 76 (Node; 31 new), Rust `shared_story` 1, screens 4 new at laptop and phone size in Chromium (`tests/ui/submissions.spec.ts`), and all 61 screen tests in Chromium again. WebKit runs in CI.

Not done or not tested:
- **Not on his devices.** Submissions reads the plugin's files as they are, but has not seen his real `_submissions/`.
- Submissions lives in Panels until Phase 4 brings the left sidebar's tabs (in the plugin it was a sidebar tab).

*0.6.0 (9 Nov): the story screens (steps 2–6).*

- **How the screens were carried over.** The plugin's drawing code (`ui-plan.ts`, `ui-map.ts`, `ui-edit.ts`, `ui-revision.ts`, `ui.ts`, and `view.ts` as `story/controller.svelte.ts`) is in `app/ui/src/story/` almost line for line, so its behaviour and his corrections stay. It draws with Obsidian's helpers (`createDiv`, `setIcon`…); `story/dom.ts` gives the app the same few helpers (and Lucide icons, the set Obsidian uses), and `story/ask.ts` puts its modals, menus and notices into the app's own dialog, menu and messages. The plugin's stylesheet is `story/story.css`, its colour names mapped to the app's tokens. One controller draws into several places at once (`StoryPane.svelte`): on the laptop a head over the body, on the phone one screen each.
- **Where a story opens.** ⋯ › **Plan this story** (or **Open its story** when the note is part of one), and the same in the file list's menu on a note or a folder. Laptop: a "Story · <name>" tab left of the notes, × closes it. Phone: when the open note is part of the open story, the row is **Files · Plan · Map · Manuscript · Board · Revision · Versions · Panels**; otherwise the note's row. The row of names slides so the current one is in the middle (eight names do not fit at 390 px).
- **The manuscript is the real editor** (section 6). Laptop: Edit with the manuscript on puts the editor on the left (the note story's note, or the chapter), the board or the revision on the right; tapping a card scrolls the editor to its block. Phone: the Manuscript screen is the editor, with ✂ Make block in its bar. Each block's mark is drawn as its head (number, title, plotline colour; crossed out struck through), from the open story (`editor/live.ts`, `setHeadInfo`). **Make block** works on the editor's selection (Ctrl/Cmd+Shift+B, the button, ⋯ › Make block), as the plugin's editor command did; the plugin's separate reading pane is not used.
- **One Versions place** (question 19): the story's versions and the versions of its note (Note Versions' files) in one list, newest first, each labelled Story or Note, filter chips All / Story / Note / Text / Map / Plan / Revision, List or Strip. A note version opens read only with Restore (the text before is kept as a version first, and in the History). "Save the note only" saves a Note Versions version. Version numbers come from the dates (section 8, point 11).
- **Settings › Screens** (question 20): the note's row and the story's row, reordered by dragging a name (mouse and touch) or with its arrows, with a preview at phone width; "Back to the usual order".
- **Tests run here**: 14 screen tests (`tests/ui/story.spec.ts`, laptop and phone in Chromium) carrying over the plugin's 14 headless checks on its own test story (`tests/ui/story-fixture.ts`): map move, story bar reorder with the note rewritten, branch, link, Make block from the editor's selection, set aside, the panel inside the screen, cross out, Done saving a version, a step left saving another, viewing v1 read only (a drag changes nothing), restoring, the time line drag, the strip; plus the story's row, Settings › Screens and the one Versions place.

*0.7.0 (9 Nov): sections, poems, long novels (steps 4 and 6–7).*

- **Chapters cut into sections** (question 17). In a novel, Make block in a chapter's note puts marks around the selection, as in a short story; each marked block is a **section** of that chapter (`parent` in the plan, `core/story` `reconcileSections`). The chapters stay the story's order; a section's order is its note's. On the board and the map, **§ n** on a chapter opens its sections after it (smaller, dashed); a section is dragged only inside its chapter (the note is rewritten in the new order, `Story.moveSection`); crossing a section out (or back) rewrites its chapter's note, the text kept hidden. Sections are numbered "3.2" on the board, the map and the editor's block heads. A mark deleted by hand sends its section back to the table, set aside. The plugin does not know `parent`: it keeps the chapter as one block, and the app finds the sections again from the marks. 1 core test.
- **Long novels' versions** (question 18). Settings › Stories › "Only changed chapters": a novel's new version keeps only the chapters whose text changed since the version before and points to it (`base`); reading the versions fills the rest from the chain (`resolveBases`). Off by default, and to stay off while Obsidian still opens the vault (the plugin cannot read such versions). A short story is always kept whole. 1 core test.
- **Poem tools** (step 7, all four): `core/writing/poem.ts` and `editor/poem.ts`. Poem mode shows the poem's own line numbers in the margin (blank lines and hidden text not counted), each line's syllables and rhyme letter at its end, the rhyming words in one colour per rhyme, and "14 lines · 4 stanzas" in the status line. Italian: metric syllables with synalepha, silent h, the i of ci/gi/sci, qu/gu, a stressed monosyllable like "via" or "mio" as two, one more for a line ending on an accented vowel; rhyme from the stressed vowel. English (and roughly German): vowel groups with silent e, -es and -ed. On for every note of a poem story; ⋯ › Poem mode for any other note (Settings › Stories: only in poems, or in every note). What it cannot know: stress not marked by an accent (a "sdrucciola" ending counts one too many), a diaeresis or dialefe the poet meant. 7 core tests with Dante and Frost.
- **A collection of poems**: a folder story of kind Poem; its board orders the poems ("The collection, in order"), with the poem steps in Revision.
- **Tests run here**: core 85 (Node; 9 new), screen tests 81 in Chromium at laptop and phone size (15 story, 2 poem new). WebKit runs in CI.

Not done or not tested:
- **Nothing of the story screens has run on his devices.** Above all: Make block with a long-press selection on Android (the phone's own handles), the map and board drags with a finger on his phone, and WebKitGTK's speed with many blocks (section 9 targets not measured).
- **Sync of sections**: tested in the simulator since 9 Nov (after 0.7.0, no app change). `crates/sim/tests/novel.rs`: a novel of two chapters cut into sections, changed on both devices before they meet, in both orders of syncing: sections reordered in one chapter against an edit inside one of them, edits to different words of the same section, a new section made with Make block on the other device (note and plan), a section crossed out on one side and edited on the other (stays crossed out with the edit), the chapters reordered in the plan, and both devices making a new section in the same chapter. In `random.rs`, a second property test runs the novel through random section moves, crossings and Make block on three devices, with edits, renames, deletions and crashes; afterwards every device matches GitHub, no word is lost, both chapters still read as sections, and the plan still reads with no block twice. 10,000 runs passed here; CI runs 5,000. Not yet tried by him on two devices.
- The time line's pins can overlap at phone width (as in the plugin).
- The poem counts are heuristics (above); his own poems will show where they miss.

**Phase 8. Phone polish.**
Toolbar above the keyboard, share sheet and quick capture, backgrounding and battery, a large-vault performance pass against section 9. **Added 10 Nov:** the keyboard toolbar takes Make block and the formatting buttons from the phone's header (at most 4 header buttons); quick capture goes to the Library's Inbox; the phone's accessibility pass.
*Exit:* a full day of real writing on the phone.

**Phase 9. The long tail.**
Tidy Archive and Tag Sorter (under Tools), optional MEGA, definitions and thesaurus, read aloud, PDFs shown inside the app, his own templates, a daily note, encryption and an app lock. Tag Sorter and Tidy Archive also change to File Organizer's tags.

**Saved for later, not planned:** a reading link for beta readers; more themes.

**Dropped 10 Nov:** the corkboard and the outliner, covered by the Board and the binder's table (`APP_DESIGN.md`, section 5.5).

## 13. Risks

| Risk | Why it matters | Answer |
| --- | --- | --- |
| Android keyboard in the webview editor | The phone is half his writing | Spike in Phase 0; source mode always available as a fallback |
| Tauri on Android | Its Android support is newer than Capacitor's | Spikes in Phase 0; the Capacitor way out (section 3) |
| Android storage | Slow or blocked file access makes sync and search slow | Spike in Phase 0; "All files access" with his own APK |
| WebKitGTK on Linux | Slower, GPU problems | WebKit in every screen test; driver workaround; AppImage |
| Porting sync to Rust adds bugs | Sync bugs can lose text | Port the tests first; the simulator; local history and trash under everything |
| Rust and TypeScript disagree on a file format | Sync could misread tags or write a version the app cannot open | One owner per format; shared fixture files tested on both sides |
| TypeScript work freezes the screen | Long notes, many files | Web Workers; speed targets measured in CI; move a piece to Rust only if it still misses |
| A story reordered on one device and edited on the other | A plain merge would duplicate or drop blocks | Block-by-block merge of story notes, item-by-item merge of plans, both in the simulator (section 8) |
| Two story versions with the same number | A sync conflict, or one version hiding another | Unique file names in the app; numbers worked out for display |
| Story versions of a long novel grow large | Slow sync from the phone, a heavy repository | Store only changed chapters once he has moved from Obsidian (his choice, 9 Nov) |
| Chapters cut into blocks | A new level in the plan that the plugin cannot read | `parent` is optional; the plugin ignores fields it does not know and keeps the chapter as one block; tested with the plugin's own reader |
| Map and board in WebKitGTK | Slow drags on Linux | Speed targets for 150 blocks, measured in WebKit |
| A swipe between screens taken for a drag, or the other way | A block moved by mistake, or a screen that will not change | The screen's own drags always win; the row of names is always there to swipe or tap; Android's edges are left alone; tested at 390 px with touch |
| Tauri 3 is coming (alpha since autumn 2026) | A major update changes APIs | Pin 2.x; keep Tauri code thin behind `Platform`; move when 3 is stable and only in its own session |
| Builds outside his reach | He is not a programmer | CI builds everything; he only installs releases |
| Losing the Android signing key | No more updates over the installed app | Key in GitHub secrets plus his own copy, stated in HANDOVER |
| Two sync engines on one vault | Duplicate commits, conflicts | Only one sync per device; checked in the app's first run |
| Scope | Sixteen plugins plus an editor | Phases with exit tests; most logic carried over rather than rewritten; he can use the app from Phase 2 while Obsidian stays for the rest |

## 14. Open questions

**Asked and answered on 10 Nov:** ten decisions on how the app is organised (where a work's kind lives, the phone's rows per mode, the scene board, stars and the Note Board, the file list toolbar, bible entries, two kinds of tags, themes, a piece inside a collection, a reading link), in `APP_DESIGN.md`, section 11. **Answered 10 Nov**; his answers are there and at the top of this plan.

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
| 20 | The story's row on the phone | **Yes**: Files · Plan · Map · Manuscript · Board · Revision · Versions · Panels, **and the order can be changed in Settings** (his wish; built in Phase 7) |

The original list, for reference:

1. **Name of the app** and its Android id (for example `com.tommasobreschi.<name>`). The id can never change once installed.
2. **Where the vault lives on the phone:** a normal folder with "All files access" (recommended), the app's private folder, or a folder chosen with Android's picker.
3. **Where the code lives and builds:** a new private GitHub repository with CI (recommended), and whether to turn on the network setting so the assistant can also build and test in its workspace.
4. **Linux:** which machine and distribution, so the right package is tested first.
5. **Sync service:** GitHub as now, with the same vault repository (recommended), or a small server of his own later.
6. **Reading the vault while Obsidian still uses it** (recommended: yes).
7. **Compile outputs:** Word, PDF, EPUB, or all three.
8. **Poem tools in the first version:** which of poem mode, line and stanza counts, line numbers, rhymes, syllables.
9. **Submissions and Story Planner:** in the first version, or with long works (Phase 7).
10. **Corkboard and outliner:** early, or after sync and the writing view are solid.
11. **Languages for typography and dictionaries:** English, Italian and German only?
12. **Updates on the laptop:** automatic with a restart prompt (recommended), or by hand.

**For Story Planner 2** (from `specs/STORY_PLANNER_2.md`). He can answer these by using the plugin now; they are needed before Phase 7, not in Phase 0.

13. **Time line:** keep all three (Line of time, Tracks, Told vs happened) behind a switch, or one of them.
14. **Versions display:** the List, the Strip, or both.
15. **Poem steps:** Form, Images, Line breaks, Stanzas and Title are a proposal, not his list; right, or his own?
16. **"The first page"** for short stories (instead of "The first 5 pages", kept for novels): right?
17. **Sections inside a chapter:** should a block of a novel be able to hold sections too (a chapter note cut into scenes with marks)?
18. **Versions of long novels:** once he has moved from Obsidian, store only the chapters that changed (recommended)?
19. **One Versions place:** in the app, show a note's versions and the versions of the story it belongs to in one place, or keep them apart as in the plugins?
20. **The story's row on the phone** (his request, 9 Nov: "swipe once to go from planner to board, once more to go to the story framework, once more to go to version, sync"). Proposed: Files · Plan (Curve, guide) · Map · Manuscript · Board · Revision · Versions · Panels (Sync and the rest). Right, or another order? He can change it in Settings anyway.

## Sources

- Tauri crate releases (2.12.5 stable on 21 Oct 2026; 3.0.0-alpha.6 on 6 Nov 2026): https://docs.rs/crate/tauri/latest
- Tauri on Linux renders through WebKitGTK; graphics problems and workarounds: https://v2.tauri.app/develop/debug/linux-graphics/
- Verso (Servo webview for Tauri) has stalled; Tauri's default runtime is still the system webview: https://www.youngju.dev/transcribe/2026-07-17-servo-embedding-crates-io-verso-archived.zh
- Android file access from Tauri (community plugin, pickers and private storage): https://docs.rs/crate/tauri-plugin-android-fs/13.0.0
- Spellbook, a Hunspell-compatible spell checker in Rust (Nuspell rewrite, alpha): https://docs.rs/crate/spellbook/latest
- diffy, diffs and three-way merge in Rust: https://docs.rs/diffy/
- Text input with Android keyboards in Rust-native UI toolkits: https://frontpage-app.vercel.app/news/46350641
