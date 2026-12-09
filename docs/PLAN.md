# Writer’s Block: the development plan (Rust + Tauri)

Nov 10, 2026 · @Tom

The plan for building the author's own writing app, **Writer’s Block**, with **a Tauri shell, a thin Rust layer and a TypeScript core carried over from his plugins, no Electron**, on **Windows, Linux and Android** from one code base. It sits on top of `APP_BRIEF.md` (what the app is, every module, the data to keep) and `DESIGN.md` (features, UI rules, data formats, sync design). Where this plan and `DESIGN.md` disagree about platform, stack or phases, this plan wins: `DESIGN.md` still recommends Electron + Capacitor, which the author ruled out.

## How the plan is kept

The plan is split so that each part can be read in one go:

| Doc | Holds |
| --- | --- |
| `PLAN.md` (this doc) | How the app is built: decisions, stack, architecture, every module, platforms, sync, speed, tests, delivery (sections 1–11) |
| `PHASES.md` | The phases: what each builds, its exit test and where it stands; risks; open questions and his answers |
| `progress/phase-<n>.md` | One per phase begun: what was built, how it was tested, what was left |
| `APP_DESIGN.md` | How the app is organised (Library, works, the screen, commands, the look); the phases from 4B on follow it |
| `HANDOVER.md` | How he works, the plugins, decisions and why, what is open, and what is next |

In the repository they are in `docs/` (`docs/progress/` for the records) and are the newest copies; the claude.ai project keeps copies (`claude/PLAN.md`, `claude/PLAN_PHASES.md`, `claude/progress/…`). A finished phase gets a new `progress/phase-<n>.md`; `PHASES.md` gets one status line per phase, never the whole record.

## Where things stand (8 Dec, after 0.19.0)

- **Built:** Phases 0, 1, 2, 3, 7, 4B, 6 and 6B, the first deliveries of 4C and 5, and Phase 8 (releases 0.0.1 to 0.19.0). Sync passed all its tests on his devices (0.3.0), and he tried the story tools on his devices (0.7.0); the file list, the frame, the works and the links (0.8.1 to 0.11.1) are not yet on his devices.
- **Phase 5 (0.11.0):** the typed boundary is generated with `tauri-specta` (section 4, rule 6, done); the Rust index (SQLite FTS5) answers search, links, names and the bible's mentions.
- **0.11.1:** the leftovers of 4C and 5 (covers, the Archived shelf, the binder's Bible, Link it, picture sizes, Markdown links); web addresses open through Tauri's opener plugin.
- **Phase 6 started (0.12.0):** comments, versions compared with the note and kept after a break, Export as… Word, Markdown and PDF. The PDF is typeset by `crates/typeset` (Typst) from markup made in `core/export/typst.ts`; the app gained the commands `export_pdf` and `open_file` (`progress/phase-6.md`).
- **0.13.0:** Import (Word, new; Scrivener, carried over in `core/import`), chapters' status and synopsis in the binder.
- **0.14.0:** Compile… to PDF (Typst, a book's layout), EPUB 3 (made in `core/export/epub.ts`), Word and Markdown.
- **0.15.0:** Publish mode. Its book page is the real book: `crates/typeset` lays the markup out once (`Book::layout`) and draws pages as SVG on demand (`typst-svg`); the app's commands `book_layout` and `book_page`. Book settings live in the work's `_works` file as `book` (`core/export/book.ts`).
- **0.16.0:** the rest of Phase 6: tiling and Tiles (`state/tiles`, a second CodeMirror editor per tile on the note's own session, kept open while tiled), the Note Board (`core/tools/board`, the plugin's store on the Platform), the binder's table. No Rust changed.
- **0.17.0:** Phase 6B: `core/canvas` (JSON Canvas as Obsidian writes it, byte for byte), `kit/board` (the shared drawing engine) with the Canvas on it, `core/kanban` (the Kanban plugin's Markdown) with free boards in columns, and the story's Board in columns (`core/story/columns.ts`). The Map keeps its own drawing code for now. No Rust changed (`progress/phase-6B.md`).
- **Phase 8 started (0.18.0):** the phone. The keyboard toolbar is built from commands (`_app/interface.md` › `keyboard`); Android's share sheet and a dynamic "New note" shortcut hand text to the screen through files in the app's data folder (`wb-inbox`, written by the patched MainActivity, read by the command `shared_take`), into the Library's Inbox; the sync dot on the phone; the timed sync pauses in the background (`progress/phase-8.md`). **0.19.0:** the speed pass is a screen test (`tests/ui/speed.spec.ts`: 2,900 notes, phone speed simulated, fails past three times a target); the accessibility pass added `--accent-ink` for text and filled buttons.
- **Next:** his tests of 0.10.0 to 0.17.0; Phase 8 (the phone).
- **Order of work from here:** 8, 9 (`PHASES.md`).
- **Test builds stay signed with the test key** until he is happy with the app (his decision, 9 Nov); the real Android key waits until then.

## How the plan changed

- **8 Nov.** First draft, then revised the same day at his request: Rust only where it changes something (files, sync, search, spelling, PDF), the plugins' tested TypeScript carried over for the rest, and a way out on Android (section 3).
- **9 Nov.** Story Planner 2.0.0 became the module "Story planning and editing" (end of section 6; section 8, points 9–11). On the phone you swipe between screens, in rows longer than three for a story (section 7). The literature tools (Phase 7) moved right after the writing tools. Story Planner's questions 13–20 answered (`PHASES.md`, Open questions).
- **10 Nov.** After three rounds of mockups, `APP_DESIGN.md` organised the app (one Library of works with kinds, modes per kind, a story bible, Canvas and boards, a comfier look) and his ten answers. The rest of Phase 4 became Phases 4B and 4C; Phase 6 gained Publish; Phase 6B is new. Later the same day: decision 13, his genre tags say a work's kind and every other tag stays a plain tag (`APP_DESIGN.md`, section 4); the typed boundary moved to the start of Phase 5.
- **9 Dec.** He wants to leave GitHub for the vault's sync: devices sync directly when they can reach each other and through an encrypted storage folder otherwise. This becomes Phase 10 (`PHASES.md`); section 8 stays the GitHub sync until step 2 replaces its transport. Its first step is built (`progress/phase-10.md`).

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
6. **One typed boundary.** The `Platform` commands and events are declared once in Rust; TypeScript types are generated from them (`tauri-specta`), so a renamed field fails the build instead of failing silently, the problem the plugins had with `app.plugins.plugins[...]`. **Done in 0.11.0:** `app/src-tauri/src/lib.rs` declares every command and event (`fn bindings`); the test `bindings_are_current` writes `app/ui/src/bindings.ts`, and CI fails if the file in the repository differs. The crates outside the app derive the types behind a `specta` feature.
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
│     ├─ App.svelte           the frame: top bar, left, centre, right, status line; the phone's strip
│     ├─ state/               what the screens share: the workspace, settings, the commands, the
│     │                       interface file, the organizer, sync, submissions, writing
│     ├─ editor/              live preview, typography, spelling, poem mode, block heads
│     ├─ views/               files, versions, outline, check, find, history, submissions, sync,
│     │                       settings (and its pages: files and tags, buttons, shortcuts, sync more)
│     ├─ story/               Story Planner 2's screens, carried over almost line for line
│     └─ kit/                 the shared look and parts: menu, palette, dialog, screen strip, rule
│                             builder, row order, folder picker, icons, contrast
├─ tests/
│  ├─ fixtures/vault/         a small vault with the same structure and data files as his
│  ├─ fixtures/formats/       data files both Rust and TypeScript must read and write the same way
│  ├─ ui/                     Playwright: Chromium and WebKit, 390 px phone and laptop widths
│  └─ e2e/                    WebDriver tests of the real app (tauri-driver) on Windows and Linux
├─ .github/workflows/         build.yml: tests, installers for all three, the release
└─ docs/                      HANDOVER, APP_BRIEF, DESIGN, APP_DESIGN, PLAN, PHASES,
                              STORY_PLANNER_2, progress/phase-<n>.md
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
| Rule builder | file-organizer `modifiedRules.ts`; simple-github-sync `ask.ts` | One screen component (`kit/RuleBuilder`); matching in TS `core/organizer`, sync's in Rust | Carry over (TS), port (sync's) | – | 2 (matching), 4B (screens, built 0.9.0) |
| Spelling | spell-dict 1.1.0: `hunspell.ts`, `dicts.ts`, its tests | Rust `spell` | `spellbook` (decided in Phase 3: it passed the plugin's test words in all three languages); EN, IT and DE built into the app | `spellbook` | 3 |
| Grammar, typography, Check my note | spell-dict `grammar.ts`, `checker.ts` | TS `core/writing` | Carry over | – | 3 |
| File list, tags and looks, views, Recent, Archive, toolbars, multi-select (built 0.8.0; settings pages 0.9.0) | file-organizer 2.30.1: `store.ts`, `format.ts`, `explorerOrder.ts`, `tagTree.ts`, `filter.ts`, `folderView.ts`, `recent.ts`, `modifiedRules.ts`, `archive.ts`, `toolbar*.ts`, `select.ts`, `dnd.ts` | TS `core/organizer`; screen `views/files`, `kit/` | Carry over the logic; list rebuilt | – | 4 |
| Sidebar tabs, note header | file-organizer `sidebar.ts`, `viewsEditor.ts`, `headerActions.ts`, `headerEditor.ts` | TS `core/organizer` (layout); the note header in `_app/interface.md`; screen | Rules carry over; screens rebuilt (no more DOM matching) | – | 4B (built 0.9.0) |
| Index, links, search, quick switcher (built 0.11.0) | note-links `links.ts` (it read Obsidian's own index; the parsing is new) | Rust `index` (SQLite, FTS5); the reading of a note owned by TS `core/links`, Rust following it through shared fixtures; Links panel on screen | New; the panel rebuilt | `rusqlite` with FTS5 (`remove_diacritics 2`), `unicode-normalization` | 5 |
| Versions | note-versions 1.8.0: `store.ts`, `format.ts`, `diff.ts` (43 tests) | TS `core/versions` | Carry over; panel, pill and diff in the text rebuilt | – | 2 (format), 6 |
| Comments | note-comments 1.2.0: `anchor.ts`, `format.ts`, `store.ts`, `export.ts` (28 tests) | TS `core/comments` | Carry over; margin view rebuilt | – | 6 |
| Notes tiling, Note Board, Tiles | split-notes 1.20.4, note-board 1.3.11 | TS `core/tools` (layouts, board); screen | Rebuild, keep the behaviour | – | 6 |
| Export and compile | note-export 1.1.0: `parse.ts`, `model.ts`, `docx.ts`, `md.ts`, `comments.ts` | TS `core/export` for the model, Word and Markdown; Rust `typeset` for PDF and EPUB | Carry over (Word, Markdown); new (PDF, EPUB, compile); built 0.12.0 (Export as…) and 0.14.0 (Compile…, EPUB in TS) | `docx` (JS, loaded only when exporting); Typst | 6 |
| Import | scrivener-importer 1.0.0: `scrivener.ts`, `rtf.ts`, `xml.ts`, `zip.ts` (27 tests) | TS `core/import` (Scrivener carried over; Word new, on the same zip and XML readers) | Carry over; dialog rebuilt (built 0.13.0) | none (the plugin's own zip reader) | 6 |
| Submissions | submissions 1.2.0: `logic.ts`, `store.ts` (19 tests) | TS `core/tools` | Carry over; tabs rebuilt (mockups in `mockups/`) | – | 7 |
| Story planning and editing | story-planner 2.0.0: `frameworks.ts`, `plan.ts`, `manuscript.ts`, `story.ts`, `revision.ts`, `versions.ts`, `store.ts` (29 tests: 14 logic, 5 store, 10 story); spec in `specs/STORY_PLANNER_2.md` | TS `core/story` | Carry over the logic; Plan, Map, Edit, Revision, time lines, versions drawer and strip rebuilt (about 2,000 lines of view code in the plugin) | – | 7 |
| Poem tools (all four, his choice) | APP_BRIEF proposals | TS `core/writing` | New | – | 7 |
| Housekeeping | tidy-archive 1.5.0, tag-sorter 1.0.0 `sort.ts` | TS `core/tools` | Carry over; previews rebuilt | – | 9 |
| MEGA sync (optional) | mega-sync 0.1.0 `plan.ts` (13 tests) | Rust `sync` (second transport) | Port | a MEGA client, if one is good enough | 9 |
| Commands, palette, shortcuts, the four regions, the look | New (APP_DESIGN, sections 5–7) | Screen `state/commands`, `kit/Palette`, `App.svelte` | New | Fraunces, Nunito Sans, Literata (bundled) | 4B (built 0.9.0) |
| Library, works and kinds (genre tags), modes, binder, a work's home, goals over time | New (APP_DESIGN, sections 3–5) | TS `core/works` (`_works`, `_stats`); screen | New | – | 4C (built 0.10.0) |
| Story bible | New (APP_DESIGN, section 5.4); Story Planner's characters and places | Notes in the work's `Bible` folder; Rust `index` for mentions | New | – | 5 |
| Canvas, the Board's Columns, free boards | New (APP_DESIGN, section 5.5) | `kit/board`; JSON Canvas 1.0; the Kanban plugin's Markdown | New | – | 6B |
| Publish | New (APP_DESIGN, section 10) | Rust `typeset`, `core/export` | New | Typst | 6 |

### Story planning and editing in the app

Story Planner 2 is the largest single module after sync and the file list: one story in three views of the same blocks (Plan ⇄ Map ⇄ Edit), the manuscript with blocks cut from it, the board, his revision steps with three time lines, and versions of the whole story. Its logic is pure and tested, so it is carried over as it is. What changes in the app:

- **The manuscript is the real editor.** In the plugin it is a separate reading pane and editing happens in Obsidian's editor; in the app the Edit view's manuscript is CodeMirror itself (the spec's open question 5). The `%% sp:id · Title %%` marks are drawn as block heads coloured by plotline, crossed-out bodies as struck or folded text, blocks not written yet as dashed placeholders with "Write it". The marks stay plain text in the file, so Obsidian can still open it.
- **Make block belongs to the app.** Ctrl/Cmd+Shift+B is the app's own shortcut, so the clash feared in Obsidian disappears; on the phone it is a button in the toolbar above the keyboard, working on a long-press selection.
- **One block panel, one look.** The panel (floating on the laptop, a bottom sheet on the phone), the header with Novel / Short story / Poem and Plan ⇄ Map ⇄ Edit, and the 38 px phone buttons are rebuilt from the spec and the screenshots in `mockups/story-planner-2-screens/`. **From Phase 4C** the app's modes bar replaces Story Planner's own header, and the kind moves to the work (APP_DESIGN, sections 4 and 9.1).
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
  - **The rows.** For a note, the row is **Files · Note · Panels**, as in Obsidian. Panels holds the note's Versions (with History), Outline and Check as tabs; Search and Submissions are tabs of Files (0.9.0). For a story the row is **Files · Plan · Map · Manuscript · Board · Revision · Versions · Panels** (question 20, built in 0.6.0). **From Phase 4C, a work has one row per mode** with a mode chip (APP_DESIGN, section 5.2, his decision 2). The order of the rows is his to change in **Settings › Buttons** (Settings › Screens until 0.9.0), with a live preview at phone width.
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

