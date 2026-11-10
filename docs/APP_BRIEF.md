# A writing app of his own: brief and handover

Nov 9, 2026 · @Tom

The author wants to stop extending Obsidian with plugins and build **his own app, based on this modified Obsidian**: a capable text editor with versions and sync between devices, and tools that help write and plan literature (novels, short stories, poems). **Every feature and module of the sixteen plugins in this package becomes part of the new app.**

This brief sits on top of `DESIGN.md`, which stays the detailed design: principles, core writing features, UI rules, data formats, the sync design and architecture. **Its platform decision (Electron + Capacitor) and its phased plan are replaced** by "Platforms and stack" below and by `PLAN.md`, the development plan for Rust and Tauri. This brief adds what came after that doc (the sidebar work, Submissions, Story Planner 2), widens the scope from fiction to all literature, and maps every module to the code that already exists. Story Planner 2 is described in full in `specs/STORY_PLANNER_2.md`. `HANDOVER.md` says how the author works and what is still open. **`APP_DESIGN.md` (10 Nov)** says how the app is organised: one Library of works with kinds, modes per kind, where every feature lives on screen, and the remaining phases.

## What the app is

- **A calm, capable editor for literature.** Markdown files, live preview that reads as prose, smart typography in Italian, English and German, spelling and grammar, word counts and goals, focus and typewriter modes (DESIGN, "Core features for writing").
- **Nothing is ever lost.** Named versions and automatic versions after a break, a local rolling history, trash, backups; sync between laptop and phone that never loses, duplicates or overwrites, with a real three-way text merge (DESIGN, "Sync design").
- **Tools for the work around writing.** Plan a story with a known framework, keep its scenes in order, see notes side by side, comment in the margin, export to Word, PDF and Markdown with comments, track submissions to magazines.
- **One look everywhere, phone first-class.** Compact, thin lines, small uppercase section titles, collapsible sections with a chevron, pill chips, big tap areas on the phone; desktop and phone always get the same change with the same wording (DESIGN, "UI and interaction rules").

## Platforms and stack (decided 8 Nov)

Requirements set by the author on 8 Nov. They replace DESIGN's "Platform decision" and "Stack proposal"; the details and the reasons are in `PLAN.md`.

- **No Electron.** The app is built with **Rust and Tauri 2**: a thin Rust layer for files, safety, sync (with the word merge), search, the spelling engine and PDF; the rest of the logic in TypeScript, carried over from the plugins with their tests; the screen in the system webview (Svelte, CodeMirror 6 for the editor). If Tauri fails on Android in Phase 0, Android alone moves to Capacitor with the same code.
- **Fast.** Starts quickly, never stutters while typing, opens the 2,900-file vault without waiting (targets in PLAN, "Speed targets").
- **Cross-platform: Windows, Linux and Android**, from one code base, one installer per platform (`.exe`, `.AppImage`/`.deb`, `.apk`). Windows and Android are used daily; Linux is new. macOS and iOS are not required.
- **The same app on every platform**, with the same change and the same wording everywhere.
- **Built by CI**: a private GitHub repository for the code, with GitHub Actions building and testing all three platforms and publishing the installers as a release.

## Every module, and where its code is

"Port" means pure logic that can move almost as it is (no Obsidian, tested in Node); "rebuild" means the interface has to be written again for the app, following the behaviour described.

| Module of the app | What it does for the writer | Comes from (plugin version: key files) | Port or rebuild | How it was checked |
| --- | --- | --- | --- | --- |
| Vault | Plain Markdown files in folders; hidden data folders start with `_` | Obsidian itself | Rebuild (DESIGN, "Vault service") | – |
| Editor | Writing view, live preview, decorations for spelling, comments, version diffs | Obsidian + spell-dict `editor.ts`, note-comments `editor.ts`, note-versions `editor.ts` | Rebuild on CodeMirror 6; the decorations port | Compile-checked |
| File list | His own order by drag and drop, tags with colours and looks, views of chosen folders, Recent, Trash, Archive, multi-select, toolbars he arranges | file-organizer 2.30.1: `store.ts`, `format.ts`, `explorerOrder.ts`, `dnd.ts`, `select.ts`, `tagTree.ts`, `filter.ts`, `folderView.ts`, `recent.ts`, `modifiedRules.ts`, `archive.ts`, `trash.ts`, `toolbar*.ts` | Data and rules port; list rebuild | Compile-checked, headless checks of the sidebar |
| Sidebar and note header | Left sidebar tabs in his order (Files, views, Search, Submissions, Story Planner), large tabs with the open one outlined, the same title under every tab; note header buttons he chooses, capped at 4 on a phone and 8 on a laptop | file-organizer: `sidebar.ts`, `main.ts` (tab order), `viewsEditor.ts`, `headerActions.ts`, `headerEditor.ts`, `tidy.ts` | Rebuild; the rules are in HANDOVER, "Decisions and why" | Headless checks; not confirmed on his devices |
| Sync | Two-way sync with GitHub, set and forget; trash, backup, ask rules he can add, conflict versions, names Windows cannot store | simple-github-sync 1.13.0: `plan.ts`, `tracker.ts`, `ask.ts`, `names.ts`, `backup.ts`, `github.ts`; simulator in `test/sim/` | Planner, rules, names and simulator port; transport ports | 42 tests and a simulation of phone, laptop and GitHub |
| Versions | Named versions, diff in the text, automatic versions after a break, a version is a note | note-versions 1.8.0: `store.ts`, `format.ts`, `diff.ts` | Port; view rebuild | 43 tests and a naming check |
| Comments | Threads anchored to the text, categories, open and closed, exported with the note | note-comments 1.2.0: `anchor.ts`, `format.ts`, `store.ts`, `export.ts` | Port; margin view rebuild | 28 tests |
| Notes tiling | Several notes or versions side by side, linked scrolling, layouts | split-notes 1.20.4: `main.ts` (one large file) | Rebuild, keep the behaviour | Compile-checked |
| Note Board | A board of notes, also the phone's Tiles view | note-board 1.3.11 | Rebuild | Compile-checked |
| Export | Word, PDF, Markdown, with comments shown the way each reader expects; "Export as…" | note-export 1.1.0: `parse.ts`, `model.ts`, `docx.ts`, `pdf.ts`, `md.ts`, `comments.ts` | Port (uses `docx`, `pdf-lib`) | Compile-checked |
| Links | One panel of links to and from the open note | note-links 1.0.0: `links.ts` | Port; panel rebuild | Compile-checked |
| Language tools | Hunspell spelling (EN bundled, IT, DE and more downloaded), rule-based grammar, personal dictionary, Check my note | spell-dict 1.1.0: `hunspell.ts`, `grammar.ts`, `langs.ts`, `dicts.ts`, `checker.ts` | Port | Compile-checked |
| Submissions | Pieces sent to magazines: when sent, when the answer came and what it said; filters by status; Pieces and Magazines tabs; usual wait and your average; banner when a piece accepted elsewhere is still waiting; the text sent kept as a version | submissions 1.2.0: `logic.ts`, `store.ts` | Port; view rebuild (mockups in `mockups/`) | 19 tests, headless at three widths |
| Story planning and editing | One story in three views of the same blocks. **Plan**: the plot planner, a framework's beats on its curve with a guide, ideas, the protagonist, places, plotlines. **Map**: free, shared by Plan and Edit, with branches, links, a pen, and crossed-out blocks kept as traces. **Edit**: the manuscript, with blocks cut from it, beside the board (story bar and table) or the revision (his steps, three time lines, passes). Versions of everything, named by revision step. Novel / Short story / Poem | story-planner 2.0.0: `frameworks.ts`, `plan.ts`, `manuscript.ts`, `story.ts`, `revision.ts`, `versions.ts`, `store.ts`; full spec in `specs/STORY_PLANNER_2.md` | Port the logic (all tested in Node); views rebuild | 29 tests, headless at laptop and phone size with drags |
| Import | Scrivener projects into folders, notes and versions | scrivener-importer 1.0.0: `scrivener.ts`, `rtf.ts`, `xml.ts`, `zip.ts` | Port | 27 tests and a duplicate check |
| Housekeeping | Clean-ups with a preview first; move notes by tag; lift lone files | tidy-archive 1.5.0, tag-sorter 1.0.0 (`sort.ts`), unnest-single-files (superseded) | Port the rules | Tag Sorter tested |
| Other sync (optional) | Two-way sync with MEGA | mega-sync 0.1.0: `plan.ts` (tested), needs `megajs` | Optional | 13 tests; never built |
| Rule builders | One shared component for conditions (sync asks, modified rules, checks to run) | file-organizer `modifiedRules.ts`, simple-github-sync `ask.ts` | Port the matching; one component rebuilt | Tested in sync |

Each plugin's whole source is also in `project-knowledge/source/<plugin>.md`, for reading without unzipping. Which modules stay TypeScript and which move to Rust (sync, files, search, spelling, PDF) is in PLAN, "Every module: from plugin to app".

## New for literature: proposals to confirm with him

He asked for tools for "literature": novels, stories and poems. The plugins cover prose; poems are new. Offer these as choices in the first session, do not build them unasked.

- **Poems:** Story Planner 2 already has the Poem kind, with two shapes (Volta, Three movements) and poem revision steps; to confirm with him. Beyond that: a poem mode that keeps every line break (also in export), with no paragraph indent; line and stanza counts; optional line numbers; rhymes at the end of lines highlighted; a syllable count per line (Italian metric syllables need synalepha rules, harder than English). A collection planner: the order of poems in a collection, on the Board.
- **Short stories:** a word target per piece, and per magazine (each magazine's limit, next to its usual wait in Submissions).
- **Novels:** compile chapters in order into one manuscript (DESIGN, "Structure of long works"), with the Story Planner's scenes as the order.

## The data the app must read as it is

The app should open his vault as it is today, so he can move to it gradually with Obsidian still able to open the same files. Everything is a file in the vault; small data files are Markdown with one line of text and one JSON block (backticks inside the data escaped). DESIGN, "Data model", lists the older ones; added since:

| Data | Where | Notes |
| --- | --- | --- |
| Submissions | `_submissions/<id>.md`, one per submission; `_submissions/_magazines.md` | Status waiting, accepted, declined or withdrawn; dates as YYYY-MM-DD; the version sent by id and name |
| Story plans | `_planner/<folder, with / as __>.md` (a folder story) or `_planner/<note, with / as __> · note.md` (a note story), one per story | Format 2: blocks, order, links, stickies, strokes, revision (see `specs/STORY_PLANNER_2.md`). 1.x plans with `scenes` are still read |
| Story manuscripts | The story's own note | Blocks marked by hidden lines `%% sp:id · Title %%`; crossed-out and set-aside text kept hidden in the note |
| Story versions | `_planner/versions/<story>/<name> · v<n> · <step>.md` | The story as it read, then the whole state hidden in a `%%` comment |
| Sidebar tab order | `_organizer/_categories.md`, `layout` | `order` also holds other tabs as `type:<view type>`; `hidden`; `adopted` |
| Texts sent | `_versions/…` (Note Versions) | Named "Sent to <magazine>, <date>" |

## Lessons already paid for

- **No rule may depend on a file's age** in sync; compare what is here, what is there, and both at the last sync.
- **Two devices never write the same small data file** (one file per device or per item), or sync conflicts follow.
- **Names Windows cannot store** (`? : * " < > | \`) arrive from the phone: use look-alike characters, never `_`.
- **A view's code must not take names the host uses** (Story Planner was blank because of `open()`); and tabs may be built late, so decorate them in a way that does not depend on timing.
- **Settings can be in a separate window** on the laptop: drag code uses the element's own document. **On the phone** a drag needs `touch-action: none` and pointer capture.
- **No stale state, no repeated questions, no leftover messages**: what the screen shows is true now.

## Starting the new conversation

Give the new chat this package (`notes-plugins-handover.zip`), `PROJECT_INSTRUCTIONS.md` as its custom instructions, and `HANDOVER.md`, `APP_BRIEF.md`, `PLAN.md`, `DESIGN.md` and `specs/STORY_PLANNER_2.md` as knowledge. Then:

```markdown
Read HANDOVER.md, APP_BRIEF.md, PLAN.md, DESIGN.md and STORY_PLANNER_2.md. I want my own writing app built from this modified Obsidian, with Rust and Tauri (no Electron), on Windows, Linux and Android: a capable text editor with versions and sync between my devices, and tools to plan and write novels, short stories and poems. Every feature and module of my plugins in the zip must become part of it. Start with Phase 0 of PLAN.md: ask me its open questions (as multiple choice where you can), set up the repository, CI and tests, run the spikes, then build Phase 1.
```

The working rules are in `PROJECT_INSTRUCTIONS.md` and HANDOVER, "How the author works": working files, never code to copy; a version and an honest "tested / not tested" with every delivery; check every screen at phone size in a headless browser; his exact names; ask first only for big or irreversible changes.

**The full list of Phase 0 questions is in PLAN, "Open questions"** (it replaces DESIGN's list: the shell is decided). Among them, from this brief: which poem tools, if any, in the first version; whether Submissions and Story Planner come in the first version or with "long works"; and whether the app must read the vault while Obsidian still uses it (recommended: yes, the formats are already shared). Story Planner 2's own open questions (which time line, which version display, the poem steps, versions of long novels) are in PLAN too, and he can answer them by using the plugin before the app gets there.
