# Writer’s Block and the notes plugins: handover

Nov 10, 2026 · @Tom

Everything needed to carry on the author's work in a new chat: **Writer’s Block**, his own writing app (Rust and Tauri, for Windows, Linux and Android, decided 8 Nov), and the 16 Obsidian plugins it is built from (14 in use until he moves). This doc says how the author likes to work, how to build and deliver, why things are the way they are, what is open and what is next.

**Reading order for the app:** this doc; `APP_DESIGN.md` (how the app is organised); `PLAN.md` (how it is built); `PHASES.md` (the phases, where each stands, open questions); `progress/phase-<n>.md` for the detail of a phase. `APP_BRIEF.md`, `DESIGN.md` and `specs/STORY_PLANNER_2.md` are the background: the brief, the plugins' design and Story Planner 2. **How a chat gets the code:** `SESSION_START.md` in the project.

## The app today

- **The code** is in his private repository `nannolo45/writers-block`. Every push to `main` makes CI test everything and publish the installers of the version in `app/src-tauri/tauri.conf.json` on the Releases page; each delivery bumps that version.
- **Built** (`PHASES.md`, "Where things stand"): Phases 0, 1, 2, 3, 7, 4B, 6 and 6B, the first deliveries of 4C and 5, and Phase 8. The latest release is **0.48.0** (21 Dec): Toolbar and View (his pick B: `kit/ArrangeToolbar.svelte`, one list in three shelves On the toolbar / In the View menu / Hidden; hold the Folders toolbar or View › Arrange the toolbar…; ToolbarItem.hide; core `IN_VIEW`). Before it, **0.47.2** (21 Dec): List or grid only in the View menu (no toolbar button by default; FIRST_ON note, folder, view). Before it, **0.47.1** (21 Dec): Android Back handled by the page (Tauri onBackButtonPress → appBack, WBApp.leave), the icon's W+B mark on the W button. Before it, **0.47.0** (21 Dec): on the phone one W app button (sync dot on it; Sync, Settings, Import, Tour, Every command) replaces the dot, ⚙ and ⋮; the note's own actions in a ⋯ on its header; Settings › About (version, updates). Before it, **0.46.2** (21 Dec): grid rows as tall as their tallest tile (big folders piled up), Android Back goes back in the app. Before it, **0.46.1** (21 Dec): his notes on 0.46.0 (grid names no longer sliced: Android text zoom applied by the page itself; Library buttons on one line; an evenly spaced Folders toolbar; ⋮ shows the note's items only on the note). Before it, **0.46.0** (21 Dec): Settings › Buttons and keys shows each place on a live picture of the screen (`kit/PlaceMock.svelte`), the place lit and the button being changed ringed. Before it, **0.45.3** (21 Dec): one Folders toolbar (no switch; New note, New folder, List or grid, View by default; Where it sits always), the phone's sync/Settings/⋮ at the end of the Screen row, grid names in full. Before it, **0.45.2** (21 Dec): roomier Folders rows, whole names in the grid, the slim Folders toolbar as a column on the left or right (settings.filesBar). Before it, **0.45.1** (21 Dec): icons follow Menu text size (bigger on the phone), bigger phone toolbar, Screen row and views bar. Before it, **0.45.0** (20 Dec): bigger, clearer text (menus and lists 110% with Settings › Look › Text and size › Menu text size, small-drawn fonts lifted up to 18%, stronger contrast in every look) and Obsidian's new tab (a screen of choices; New note makes an empty note at once), New note in the Library header and the phone's Note tabs. Before it, **0.44.1** (20 Dec): the tour's card stays put. Before it, **0.44.0** (20 Dec): note tabs on the phone (the count in the note's Header opens Note tabs: show, close, swipe, drag, New tab, Reopen), a tab menu and drag on the laptop, Reopen the closed tab (Ctrl+Alt+Shift+T), Settings › General › Notes open in a new tab. Before it, **0.43.3** (20 Dec): the Keyboard toolbar in pages that swipe and snap (dots under it, tap to jump; no ⋯). Before it, **0.43.2** (20 Dec): Recent, the trash and the archive keep the Files toolbar (View, filter by name; Recent sorts when asked). Before it, **0.43.1** (20 Dec): a tidier Versions panel. Before it, **0.43.0** (20 Dec): round 3's looks (Lampada, Pagina, Schedario, Grafite and a reworked Taccuino, soft accents) replace 0.42.0's five. Before it, **0.42.5** (20 Dec), a dummy build to try updates. Before it, **0.42.4** (20 Dec): phone updates finish by themselves (the question over other apps, the app reopened) once "Finish updates by themselves" is on (Android's "Display over other apps"). Before it, **0.42.3** (20 Dec): his notes on the new looks (no title row on Files, its sync/cog/⋮ end the toolbar; one gold line in Stilografica; a short ribbon; fewer colours; Quadretti's grid fainter and lined up; the note's goal line only with a goal). Before it, **0.42.2** (20 Dec), only a version step to try 0.42.1's update flow. Before it, **0.42.1** (20 Dec): the phone's update prompt opens as soon as the app is back (a notification when it is ready in the background), and a notification reopens the app after an update. Before it, **0.42.0** (20 Dec): five looks taken from real writing objects (Taccuino, Rossa, Stilografica, Quadretti, Cristallo, `kit/looks.ts` + the end of `kit/looks.css`) replace Classic, Fiume, Rivista, Pop and Lettera. Before it, 0.41.0: a guided first setup (look, vault made or chosen, ready) and a tour of the app over the real screens (`views/Setup.svelte`, `kit/Tour.svelte`; ⋮ › App › Tour of the app). Before it, **0.40.1** (20 Dec), only a version step so 0.40.0 has a build to update to. Before it, **0.40.0** (20 Dec): Windows and Linux update themselves too (download, install, reopen; `src-tauri/src/update.rs`). Before it, **0.39.1** (20 Dec), only a version step so 0.39.0 has a build to update to. Before it, **0.39.0** (20 Dec): the app finds newer builds on GitHub and, on the phone, downloads and installs the APK itself (Android asks once to allow installs from the app, then "Update this app?"); the laptop opens the installer to download (Settings › General › App › Updates). Before it, **0.38.2** (13 Dec): Files' icons sit on the name's first line (also when it wraps), and the phone's Files header shows the open note's name bigger, on up to two lines. Before it, **0.38.1** (13 Dec): each font's weight and italic (Settings › Look › Text and size) reach everything in that font in every look, via a build step (app/fontRoles.ts) that rewrites every weight and italic in the styles. Before it, **0.38.0** (13 Dec): Settings › General › Parts names each part of the app on pictures (laptop and phone), and those names are used everywhere (`NAMES.md`); the laptop's view of everything is now Folders, as on the phone. Before it, **0.37.1** (13 Dec): the side panel's tabs as separate slots (soft tiles, or short rules in Edizione and Lettera), More shows how many it holds, Settings › Look › Bars › Panel tabs at once (settings.panelTabs), hold and drag the laptop's tabs to reorder. Before it, **0.37.0** (13 Dec): zoom in a note (two fingers on the phone; Ctrl+scroll or Ctrl+Alt+=/-/0 on the laptop; a Zoom row in Aa), apart from the interface size and the text size. Before it, **0.36.2** (13 Dec): Settings › Shortcuts groups (Note, View, Work…) are cards that fold, all closed at first; the open group's header stays on top while its rows scroll; finding a command opens the groups with a match. Before it, **0.36.1** (11 Dec): Comment in the phone's keyboard toolbar (after Italic) and in the laptop's right-click menu on selected words. Before it, **0.36.0** (11 Dec): every comment and version tagged with the stage or revision pass it was made in (tap a tag to filter), and revision passes inside Edit (Start pass N, named passes). Before it, **0.35.0** (11 Dec): the Story panel (his design H: a vertical timeline of the story's stages, laptop keys Ctrl+Shift+S/1–4 and arrows), "Part N of <story> ›" under a part's title instead of the chip, and Settings › Views and works › Flow (ready-made flows, his own in `_works/_flows.md`, a default, a flow per story). Before it, **0.34.0** (11 Dec): Library sections in his order (long-press drag, or Settings › Views and works › Library, with take away/bring back), shelves capped (All in Files), the note title wraps and the phone header shows the folder. Before it, **0.33.0** (11 Dec): Settings › Look as one screen (looks on top, then Colours, Text and size, Bars, More of the look, with small pictures; the Text tab folded in), a folder's tag colour no longer repeated on the rows inside it. Before it, **0.32.1** (10 Dec): the open note in Folders is a soft fill and a bolder name in every look (left edges mean tag colours only), Keyboard shortcuts… in ⋮ and in the laptop status line. Before it, **0.32.0** (10 Dec): round 2 of Edizione and Lettera (Library goal row, numbered chapters in Folders, a goal line at a note's end, Lettera's place and date line, phone margin, bracketed panel tabs). Before it, **0.31.0** (10 Dec): Rivista restyled as Edizione (his pick: space over rules, underlined small-caps bars, Continue writing card, italic work titles, round-2 dark) and the new typewriter look Lettera (Courier Prime + Special Elite, light and dark), a goal progress line on works. Before it, **0.30.0** (10 Dec): interface size (Auto with the screen, A−/A+), font weight/italic per font, fonts added by download, file or name, Text tools (Aa) in the note, one search style, the app's own pickers, clear nesting in Folders, laptop panels following Bars, many more shortcuts. Before it, **0.29.5** (10 Dec): the app icon is his pick, R4 Capolettera (phone in the accent, desktop forest green). Before it, **0.29.4** (10 Dec): the WB icon on the desktop too (app/src-tauri/icons/source.png). Before it, **0.29.3** (10 Dec): one bar layout at a time (settings.barLayout), Settings search, the WB launcher icon in the accent. Before it, **0.29.2** (10 Dec): one design language for top and bottom bars (.bbar/.bitem, Quiet/Bold), keyboard toolbar drag to reorder, the launcher icon in the accent. Before it, **0.29.1** (9 Dec): phone panel tabs at the bottom (reorderable), block end marks, quieter Versions. Before it, **0.29.0** (9 Dec): Phase 10 steps 1–2, the vault syncing through an encrypted folder on his NAS (WebDAV over Tailscale) instead of GitHub, switched to in Settings › Sync › Your NAS (`progress/phase-10.md`). Before it, **0.28.2** (9 Dec): the laptop top row aligned to the tabs. Before it, **0.28.1** (9 Dec): bigger keyboard toolbar with More instead of sideways scrolling; story block marks as § labels with a menu. Before it, **0.28.0** (9 Dec): Files filter row + grid, Check one at a time, works with real chapter order/roles/drag, Today and next as a panel and configurable, alignment pass. Before it, **0.27.4** (9 Dec): Save as a view always reachable (View menu, chips, Sort/Tags panels, views sheet, switcher). Before it, **0.27.3** (9 Dec): long press fixed at its cause (the system's contextmenu closed the menu via its veil), mouse hold opens the row menu, pills whole or hidden. Before it, **0.27.2** (9 Dec): a short View menu with submenus, panels side by side (settings.extraPanels), fit-to-content columns (Ctrl+Alt+W), Ctrl+T new tab, a compact Versions list with identical copies collapsed, softer Rivista rules. Before it, **0.27.1** (9 Dec): icons per look (kit/icon.ts + kit/icons/, Phosphor via scripts/look-icons.mjs), two-line list rows, folders close in filtered views, Library first in the switcher, resizable columns (kit/Splitter.svelte), File Organizer folder list. Before it, **0.27.0** (9 Dec): Settings reorganised (General first; Look › File Organizer for folder and note looks; Buttons and Screens as tap-to-edit, drag-to-move lists in `kit/SortList.svelte`). Before it, **0.26.3** (9 Dec): long press fixed for good (the lifted finger's click swallowed), simpler settings (`kit/Toggle.svelte`, short labels, rarer options under More), colours from the look only (no colour wheel; More colours). Before it, **0.26.2** (9 Dec): his notes on 0.26.1: long press fixed (the menu's veil took the lifted finger's click), tags under Settings › Look › Colours and tags with previews that update, items' own colours shown and removable, a folder's tag passing to everything inside by default (`fo.tagsPass`), the genre tags repaired once, a second accent per look (`--accent-2`) and ten-colour palettes. Before it, **0.26.1** (9 Dec): fewer lines (Rivista's rules per row and frames gone) and a palette of six colours per look (`palette` in `kit/looks.ts`), offered first for tags and item colours; new tags take the next unused one. Before it, **0.26.0** (9 Dec): after five rounds of mockups, his pick: on the phone the open view is a big button at the bottom (a sheet with the first four, All views with drag to reorder and categories, no pins; Files is called Folders); on the laptop the Library is the first tab and a hub (files, overview, Today and next), views (Ctrl+G, Ctrl+1–9, never the Library) zoom it in, and the panels have one switcher (Ctrl+Shift+P). Before it, **0.25.0** (9 Dec): the views of Files never scroll sideways on the laptop either (as many as fit, the rest under More), a header that fits the sidebar in every look, and Classic redesigned as a bound notebook (ink-blue cover, cream paper; Night is ink and amber, no longer Obsidian's grey and violet). Before it, **0.24.1** (9 Dec): the phone's view bar never scrolls sideways (four and More), a clearer top bar, and on the laptop the window's buttons on the left or the right. Before it, **0.24.0** (9 Dec): simpler menus, after his notes on 0.23.0: on the phone the screen names on top and Files' views at the bottom; Settings in five sections with tabs; tags edited one at a time with a preview and their genre chosen there; a shorter file menu. Before it, **0.23.0** (8 Dec): his notes on 0.22.0, the phone's launcher icon (Flusso, it was Tauri's default), the swipe from the Library, three fonts (writing, titles, menus and lists) changeable in every look, Settings as colour-coded cards opening as pages, and the file list in one font with a clear hierarchy. Before it, **0.22.0** (8 Dec): fonts in one place with previews (Settings › Look › Text, the same ten fonts in every look), one type scale per look, folders and notes told apart, a settings cog in every header and a short ⋮ menu with submenus. Before it, 0.21.1–0.21.3 (signing with the fixed test key, the Flusso icon, the release APK) and **0.21.0** (8 Dec): the looks restyle the whole chrome (Files, icons, type scale, writing font, menus), after his test of 0.20.0. Before it, **0.20.0** (8 Dec): **looks**, Classic, Fiume, Rivista and Studio Pop, switched in Settings › Look, each with its own settings (accent, light or dark, layout choices), so he can try three design directions before committing to one (`progress/phase-8.md`, `kit/looks.ts`, `kit/looks.css`). Before it, **0.19.0** (8 Dec), Phase 8, the phone (`progress/phase-8.md`; 0.18.0 was built but not published, the artifact storage being full): the toolbar above the keyboard (Bold, Italic, Heading, list, link, Make block in a story, undo, redo; his choice in Settings › Buttons, synced in `_app/interface.md`; Ctrl/Cmd+B and I on the laptop), the Library's **Inbox** (+ Quick note, Ctrl/Cmd+Shift+N; Share › Writer's Block from other apps; the New note shortcut on the app icon), the sync dot in place of the phone's ⟳, the 5-minute sync only while the app is in sight, the speed pass (`tests/ui/speed.spec.ts`, a 2,900-note vault at phone speed) and the accessibility pass (contrast with `--accent-ink`, names, landmarks). Before it, **0.17.0** (11 Nov), Phase 6B (`progress/phase-6B.md`): the Canvas (his Obsidian `.canvas` files opened from Files, a work's binder (Boards) or the quick switcher, and saved exactly as Obsidian writes them; text cards, live notes, pictures, web pages, groups, arrows; made, moved, resized, joined, coloured, undone; pinch and long press on the phone), free boards in the Kanban plugin's format opening as columns (cards added, ticked, dragged, archived; Show as text), and the story's Board in columns (by beat, act, plotline or chapter; a card moved to another column changes its block). Before it, **0.16.0** (11 Nov), the rest of Phase 6: notes side by side (Files › Open beside, Tile its notes; ⋯ › Open a note beside…; Side by side, Stacked or Grid; linked scrolling; fold; Make it the main note; saved layouts; on the phone the tiles stacked under the note), the Note Board in the Library (Obsidian's Note Board file, so both show the same board), and the binder's table (number, status, words, synopsis; List | Table on the phone). Before it, **0.15.0** (10 Nov): Publish mode for novels and collections: the real book page (laid out by Typst) beside the text on the laptop, Binder · Book · Book settings on the phone; Book settings kept with the work (Classic, Modern or Manuscript; five page sizes; chapter numbers, in words in three languages; scene breaks; cover, title page, copyright, dedication, epigraph, contents, acknowledgements, about the author); Publish as PDF, EPUB, Word or Markdown. Before it, **0.14.0**: Compile… a folder work into one book, PDF (a book's layout), EPUB, Word or Markdown. Before it, **0.13.0**: Import… a Word file (one note or a note per chapter, its comments kept) or a Scrivener project, either becoming a work; chapters' status and synopsis in the binder. Before it, **0.12.0**, the start of Phase 6 (`progress/phase-6.md`): comments (Note Comments' own files; the Comments tab, words tinted in the text, Ctrl/Cmd+Alt+M), versions compared with the note (in the panel and in the text), renamed, starred, deleted, and kept by themselves after a break; a note's comments and versions follow it when the app renames it; Export as… Word, Markdown and PDF (Typst) with comments, into the vault's Exports folder. Before it, **0.11.1**: the leftovers of 4C and 5 (covers, the Archived shelf, a collection's piece in the collection's modes, the binder's Bible and the Bible on the phone's Plan row, Link it, picture sizes and Markdown pictures, Markdown and web links opened on a tap). Before it, **0.11.0**: links, search and the story bible (`progress/phase-5.md`): the typed boundary generated from Rust, the Rust index (SQLite FTS5, accents aside), Search on the index, the quick switcher (Ctrl+O), `[[` autocomplete, renames that update links, the Links panel, pictures pasted and shown, the Bible tab with names marked, Turn #tags into tags. Before it, **0.10.0**: works and the Library. A work's kind comes from his **genre tags** (decision 13: Racconti holds short stories, Poesie poems, Romanzo is a novel; every other tag stays a plain tag), a Story Planner plan, or `_works`. The Library, a work's home and binder, the modes (Plan, Write, Edit, Submit, Order), one row per mode on the phone with the chip under the title, the Plan tab, New work, words per day in `_stats`. 0.9.1 before it fixed his empty Racconti and Poesie views and five other consistency points.
- **Tried on his devices:** sync (all the sync tests in `RELEASE.md` passed, 0.3.0) and the story tools (almost everything, 0.7.0). **Not yet:** the phone features of 0.19.0, the writing tools of 0.4.0, the file list of 0.8.x, the frame of 0.9.x, the works of 0.10.0, the links of 0.11.0 and 0.11.1, the comments, versions and export of 0.12.0, the imports and statuses of 0.13.0, Compile of 0.14.0, Publish of 0.15.0, tiling, the Note Board and the binder's table of 0.16.0, the canvases and boards of 0.17.0.
- **Releases do not wait on the screen tests** (8 Dec, his choice): CI's Playwright job (`screens`) runs beside the builds and reports, but no longer holds up the release; the release waits only on the core and Rust tests (about 2 minutes). Locally, run only the screen tests a change touches.
- **He tests most releases on his Android phone now** (8 Dec): phone features and phone-facing fixes come first, and each release's `RELEASE.md` ends with a numbered list to try on the phone.
- **Next: try 0.20.0's looks and 0.19.0 on the phone; when he picks a direction, give it the shapes the looks do not touch yet (Plan, Map, Canvas, Publish) and retire the others; Phase 8's exit test (a day of writing on the phone).**

## The plugin package (8 Nov)

The move takes five steps. The files are in `notes-plugins-handover.zip` (and the four Markdown files also come on their own, for the project's knowledge).

1. Create the project and paste `PROJECT_INSTRUCTIONS.md` into its custom instructions.
2. Add to the project's knowledge: `HANDOVER.md` (this doc), `APP_BRIEF.md` (the brief for the new app), `PLAN.md` (the development plan for the app: Rust and Tauri, phases, tests, delivery), `DESIGN.md` (the design doc with its Code review handover tab), `specs/STORY_PLANNER_2.md` (the story planning and editing module) and, if there is room, the files in `project-knowledge/source/` (each plugin's source as one Markdown file, so Claude can read code without unzipping).
3. In the first chat that changes code, attach `notes-plugins-handover.zip`. Claude unzips it, builds from `source/` and checks with `tooling/` (see Build, test and deliver).
4. Keep `builds/` as the reference of what is installed today: every plugin's `main.js`, `styles.css`, `manifest.json`.
5. After each working session, ask Claude to send the changed sources (a new zip) and to update `HANDOVER.md`, so the next chat starts from the latest code.

What is in the zip:

| Folder or file | What it holds |
| --- | --- |
| `README.md` | This list and the first steps |
| `PROJECT_INSTRUCTIONS.md` | Text for the project's custom instructions |
| `HANDOVER.md`, `DESIGN.md` | This doc and the design doc, as Markdown |
| `APP_BRIEF.md` | The brief for the author's own writing app: every module, the data to keep, how to start |
| `specs/STORY_PLANNER_2.md` | Story Planner 2 (Plan ⇄ Map ⇄ Edit, revision steps, versions): his requests in order, what was built, the formats on disk, what was tested |
| `mockups/` | The interactive mockups made with the author (Design canvas files), for reference; `mockups/story-editor/` holds the story editor canvas, `mockups/story-planner-2-screens/` screenshots of the built plugin |
| `source/<plugin>/` | Source, tests, build config, README of all 16 plugins (no built `main.js`; the only `node_modules` are two small Obsidian stand-ins the Note Versions and Note Comments tests need) |
| `builds/<plugin>/` | The installed versions, ready to copy into `.obsidian/plugins/<plugin>/` |
| `tooling/` | Type-check stand-ins and configs, build and test scripts, the headless phone-test example, and `headless/pretend/`: a pretend Obsidian that runs the plugins' real code in a headless browser |
| `project-knowledge/source/` | One Markdown file per plugin with its whole source |

A first message for the new project, once the files are in: "Read the handover, the app brief and the design doc. Then tell me in a few lines what you understood the current state to be, and wait for my next request." To start the new app straight away, use the message at the end of `APP_BRIEF.md`.

## The plugins today

Fourteen are in use on a Windows laptop and an Android phone, with one vault of about 2,900 files kept in step by Simple GitHub Sync. The full behaviour of each is in `DESIGN.md`, section "Features already designed and built"; what came after that doc (sidebar tabs, Submissions, Story Planner) is in `APP_BRIEF.md` and below; Story Planner 2 in full in `specs/STORY_PLANNER_2.md`.

| Plugin (folder) | Version | State | What it does |
| --- | --- | --- | --- |
| Simple GitHub Sync (`simple-github-sync`) | 1.13.0 | In use; most important | Two-way sync with a GitHub repo, set and forget; trash, backup, ask rules, conflict versions, safe names for Windows |
| File Organizer (`file-organizer`) | 2.30.1 | In use | The file list: own order, tags with looks, views, archive, toolbars; also arranges the note header and the left sidebar's tabs |
| Submissions (`submissions`) | 1.2.0 | New, in use | Pieces sent to literary magazines: sent, answer, what they said; Pieces and Magazines; sidebar tab |
| Story Planner (`story-planner`) | 2.0.0 | New, not yet on his devices | Plan ⇄ Map ⇄ Edit: plot planner with frameworks, a free map shared with the editor, blocks cut from the manuscript, branches, crossed-out traces, his revision steps, versions of everything; sidebar tab |
| Note Versions (`note-versions`) | 1.8.0 | In use | Named versions of a note, diff in the text, automatic versions after a break (Submissions keeps the text sent as a version through it) |
| Note Comments (`note-comments`) | 1.2.0 | In use | Comment threads anchored to text, categories, open and closed |
| Notes tiling (`split-notes`) | 1.20.4 | In use | Several notes or versions side by side, linked scrolling, layouts |
| Note Board (`note-board`) | 1.3.11 | In use | Keep-style board of notes; also the phone's Tiles view |
| Note Export (`note-export`) | 1.1.0 | In use | Word, PDF or Markdown export with comments |
| Note Links (`note-links`) | 1.0.0 | In use | One panel of links to and from the open note |
| Spelling and Dictionary (`spell-dict`) | 1.1.0 | In use | Hunspell spell check and rule-based grammar (EN, IT, DE) |
| Scrivener Importer (`scrivener-importer`) | 1.0.0 | Used once per import, laptop only | Scrivener projects into folders, notes and versions |
| Tidy Archive (`tidy-archive`) | 1.5.0 | Occasional | Clean-ups with a preview first |
| Tag Sorter (`tag-sorter`) | 1.0.0 | Occasional | Moves notes to the folder of their highest-ranked tag |
| Unnest Single Files (`unnest-single-files`) | 1.1.0 | Superseded by Tidy Archive | Lifts a file that sits alone in a folder |
| MEGA Sync (`mega-sync`) | 0.1.0 | Never built here (needs `megajs`); optional | Two-way sync with MEGA |

`tidy-interface` (1.0.0) was merged into File Organizer on 28 Oct and should be uninstalled; it is in the zip only for history.

## How the author works

The author (Tom) writes fiction and course notes in Italian and English, and uses the plugins every day on the laptop and the phone. He is not a programmer and judges everything by using it. These are the rules he has set, most of them after a correction.

**Delivery**

- **The app:** push to `main` with the version bumped in `app/src-tauri/tauri.conf.json`; CI publishes the installers as a release, and `RELEASE.md` (the release's text) says what to try. The final message gives the version, the release, what changed and exactly what was tested. The plugin rules below still hold in spirit: never code to copy, an honest "tested here / in CI / not on his devices".
- Every change ships as the three files `main.js`, `styles.css`, `manifest.json`, sent as files (one message per plugin, caption "\<Plugin> \<version> — main.js, styles.css, manifest.json"). Never code in the chat for him to copy.
- Bump the version in `manifest.json` on every delivery and say it.
- Say exactly what was tested and what was not. Nothing has ever been run inside Obsidian by Claude: say "compile-checked" or "tested in a simulated phone header", never "works".
- Always also simulate the phone in a headless browser (touch, narrow width, `is-mobile`), not only the laptop. He asked for this explicitly.
- Desktop and phone get the same change, with the same wording, unless he says otherwise.

**Talking to him**

- Short final messages: what changed, the version, what was tested. No long explanations, no recap of steps.
- He reports with screenshots, often with a red circle. Read the circle carefully: twice a request about one margin was taken for another.
- He types fast, with typos ("jambled", "foe"). Read for intent.
- When he asks "what does this mean", answer plainly, then offer a fix in one line.
- Use his exact names ("Sending", "Receiving", "Notes tiling", "Manual sync", "Last modified", "See description", "Export as…", "Links"). No synonyms.
- When a request can be read two ways and redoing it is cheap, do the likely one and say so; ask first only for big or irreversible work.

**What he wants from the software**

- Set and forget. Sync must "work flawlessly" and never ask questions a normal user would not understand. Safety nets are built in (trash, versions, backups); guardrails are rules he can add, not defaults.
- No stale state: what the screen shows must be true now. No repeated confirmations, no leftover messages.
- One look everywhere: compact, thin lines, small uppercase section titles, collapsible sections with a chevron, pill-shaped chips, buttons about 32 px with large tap areas on the phone.
- Settings explain each control in one plain sentence. Editors that arrange the interface show a live preview at the real device width; drag works with mouse and touch.
- Recency sorting means what really changed: a folder counts as the newest note inside it, and folders and notes share one order.
- A note is a version and a version is a note: same names, same menu.
- The phone header never breaks: few buttons, capped, each one his choice.

The full list of interface rules is in `DESIGN.md`, section "UI and interaction rules".

## Build, test and deliver

Work happened in a cloud Linux workspace where the npm registry was blocked. esbuild, TypeScript, docx, pdf-lib and jszip were already installed in `/opt/npm-tools/node_modules`, and Playwright with Chromium was available for Python and Node. If the new environment can reach npm, install the real tools per plugin (`npm i -D obsidian typescript esbuild`, plus `docx pdf-lib` for Note Export) and prefer Obsidian's real types.

**Every change, in order**

1. Unzip the latest sources (the newest zip he attached, or the last one Claude sent).
2. Edit in `source/<plugin>/src/`.
3. Type-check: `tooling/check-all.sh <plugin>`. Without npm it checks against the hand-written Obsidian stand-ins in `tooling/typecheck/<plugin>/`; when a real Obsidian API is missing from a stand-in, add it there (it is a stand-in, not the truth).
4. Run the plugin's tests: `tooling/test-all.sh <plugin>`. Test bundles are rebuilt first, so they never test old code.
5. Simulate what he will see: for anything visible, a Playwright page at phone width (390 px, touch, `body.is-mobile`) with the plugin's CSS and a mock of the Obsidian DOM it touches; see `tooling/headless/README.md` for the note-header example, and `tooling/headless/pretend/` to run a plugin's real views (Story Planner 2: `sp3_test.py`, `sp3_shots.py`; Submissions; the sidebar) at laptop and phone size. For sync, extend `source/simple-github-sync/test/sim/`, which runs the real sync pass on simulated devices and a simulated GitHub.
6. Bump `manifest.json`, build with `tooling/build-all.sh <plugin>`, send the three files, then say what was tested.

**Build settings.** Every plugin is one bundle: `esbuild src/main.ts --bundle --format=cjs --target=es2020 --charset=utf8 --outfile=main.js` with `obsidian`, `electron`, `@codemirror/*` and `@lezer/*` external, and `.aff`/`.dic` loaded as text (Spelling and Dictionary bundles its English dictionary from `dict/`). Some older builds in `builds/` were made with Bun; they behave the same, but their bytes differ from an esbuild build.

**Pitfalls already met**

- Settings can open in a separate window on the laptop: drag code must use the element's own `ownerDocument` for ghosts, `elementFromPoint` and listeners.
- On the phone, a drag needs `touch-action: none` and pointer capture, or the browser scrolls instead.
- Obsidian may rebuild a view's header or replace an editor after it loads: anything attached to it must be re-attached, exactly once.
- Windows cannot store `? : * " < > | \` in names; the phone can (now handled by the sync).
- **Never name a view method like one of Obsidian's own.** Story Planner 1.1.0 was blank because its `open()` replaced Obsidian's `View.open()`, which attaches and opens the view. Prefer specific names (`showStory`, `change`).
- **Obsidian loads a sidebar tab only when it is first shown** (deferred views): code that decorates a tab must not assume it exists at startup; CSS that targets `.workspace-leaf-content[data-type=…]` is safer.
- **The pretend Obsidian in `tooling/headless/pretend/`** opens views through `open()` as Obsidian does, so this kind of clash shows in tests.
- Hidden data folders start with `_` (`_organizer`, `_versions`, `_comments`, `_note-board`, `_trash`, `_archive`, `_dictionary`, `_submissions`, `_planner`); plugins read each other's folder settings.

## Decisions and why

The reasoning behind how things are now, so a new chat does not undo it. What each plugin does in detail is in `DESIGN.md`.

**Simple GitHub Sync**

- **Three-way comparison** (here now, GitHub now, both at the last sync), so a file is only sent or received when one side really changed it. No rule may depend on a file's age: an old "fresh file" rule left files stuck in Not synced yet.
- **Conflicts are not merged yet.** When a note changed on both devices, the later edit stays and the other text becomes a version named "Edit on \<device>, \<date>". Nothing is lost; a real text merge is planned for the new app.
- **"Never ask" is the default and means never**, including Manual sync and Restore. He wants a normal user to set it once and not answer questions they do not understand. The built-in stop for large deletions was removed for the same reason: deleted files go to `_trash` (here and on GitHub), and he can add a rule if he wants one.
- **The header button is always there**, and File Organizer decides whether it shows. Before, it hid itself when idle even when he had chosen to show it.
- **Names Windows cannot store** get look-alike characters ("?" becomes "？") rather than "\_", so the title still reads right in the file list. The phone renames through Obsidian so links, versions and comments follow; a Windows laptop renames old ones on GitHub.

**File Organizer**

- **All data lives in vault files** (`_organizer/`, one recent-activity file per device), so the sync carries it and two devices never write the same file.
- **Tag looks:** colour buttons offer "No colour" and "Same as tag" and always show the real choice; colours are picked in a panel inside the same window (a second window flickered). "Colour the icon" also colours folder icons.
- **Toolbar editor:** a live preview at the real width of Desktop, Tablet or Phone (he found "narrow sidebar / sidebar / phone" confusing). Dragging only reorders; "+ Row" adds a row below the others (he asked twice: below). Medium and big buttons keep the same height as small ones.
- **Note header:** File Organizer arranges every note header because doing it in two plugins made the phone header jump and overflow. The reading or editing button is hidden by default (he never uses it), Obsidian's Export to PDF is removed (Note Export replaces it), ⋮ menu actions can become buttons, and at most 4 show on a phone (8 on the laptop) so it never breaks.
- **Tidy Interface was merged in** on his suggestion, because File Organizer already held the interface changes.

**Left sidebar (File Organizer 2.29–2.30)**

- **The toolbar stays as he set it** (three rows of big buttons): he said they are all important. What changed is around it.
- **The tabs above the toolbar** were too small: "Large" spreads them over the whole width (they never scroll), the open one is outlined all round, names under them are optional.
- **Every tab shows the same title under the tabs** (icon, name, one grey line, same height). Search's title is drawn by CSS alone (`::before` on its leaf), because code that added it ran before Obsidian built that tab. A view's own colour stays on its icon.
- **The left ribbon** (the column of icons on the far left): he never uses it. On the laptop the setting drives Obsidian's own "Show ribbon"; on the phone CSS hides the drawer's ribbon.
- **"Sidebar views" lists every tab of the left sidebar in its real order**, including Search, Submissions and Story Planner; the order is kept both ways (arrows in the settings, or dragging tabs) and syncs. The first run takes the sidebar's order as it is. Other plugins' tabs can be hidden; Submissions and Story Planner check that before adding their tab back.

**Submissions and Story Planner**

- **Submissions** keeps one small file per submission in `_submissions/` (two devices never write the same file), and the text as sent as a Note Versions version "Sent to <magazine>, <date>". When a piece is accepted while waiting elsewhere, a banner offers to withdraw it there.
- **Story Planner** is one plan with three views (Map, Mind map, Board), because he said "the planner looks great, build it" after seeing three proposals. Scenes are real notes in the story's folder; a scene keeps a position from 0 to 1, so changing framework moves it to the nearest beat. The plan is one file per story in `_planner/`.
- **Both have a tab in the left sidebar** and an "Open in a tab" button on their title, at his request.

**Story Planner 2 (8 Nov, evening)**

- **Plan ⇄ Map ⇄ Edit in one module.** He wanted his existing plot planner and the new visual editor together, with a free map "common to both, registering changes both to and from" them. All three views show the same blocks.
- **The old Map is now Plan's "Curve"; the old Mind map became the shared Map.** The old Board became "Plotlines".
- **The editor is proposal C** (the cut-up table), his choice: the story bar on top or at the side, the table for set-aside blocks, links and pen.
- **The revision steps live in Edit,** not in Plan. He pointed out they are part of editing.
- **Blocks come from the manuscript.**
  - In a short story or a poem (one note), blocks are sections marked by hidden comment lines (`%% sp:id · Title %%`). They survive editing by hand, and readers and exports never see them.
  - In a novel (a folder), each block is a note, as with 1.x scenes.
- **Crossing out keeps the trace**, as he asked ("sbarrare"). The block keeps its place, struck through; its text stays in the note, hidden; Restore undoes it.
- **Branches** are directions a story could take. They can be used after their block, or instead of it (which crosses the block out).
- **One version holds everything:** text, map, plan and revision.
  - Versions are named by the revision step ("after 2 Protagonist and plot", "3 Character questionnaire, in progress").
  - They are kept in `_planner/versions/`, not `_versions/`, because Note Versions reads everything under `_versions/`.
- **The time line is general.** "When" is a position plus a free label, so the same tool works for any story, not only one night.
- **Both variants are kept behind switches,** because he has not chosen yet: three time lines (Line of time, Tracks, Told vs happened) and two version displays (List, Strip).

**Note Versions**

- **Automatic versions after a break** also work for notes that never had one; only those get the text from before the edit saved first (for others it would be a redundant extra version). Comments and renames count as editing, and a rename is written into the description.
- **The header button is a plain icon** (name in the tooltip, accent colour when changed). The pill with the version's name crowded the phone header, and he does not always need it.
- **Version cards** open with a tap anywhere; "See description" expands the text in place.

**Note Export and Note Links**

- **Export is its own plugin**, reached by "Export as…" in the note menu and the file list. Comments are shown the way the recipient expects in each format: real Word comments, numbered highlights plus a list in PDF, footnotes in Markdown. On the laptop it can save outside the vault.
- **Links** replaces Obsidian's two panes (outgoing links and backlinks), which he found clunky, with one panel.

## Change history

Deliveries since the design doc's state of 24 Oct, newest first. Earlier work is described in `DESIGN.md`; dates before 26 Oct are approximate.

| Date | Plugin and version | Change |
| --- | --- | --- |
| 8 Nov | Story Planner 2.0.0 | Rebuilt as Plan ⇄ Map ⇄ Edit: blocks from the manuscript (Make block, Ctrl/Cmd+Shift+B), the shared Map with branches and crossed-out traces, the board (proposal C), his revision steps with three time lines, versions of the whole story saved at each step. 1.x plans are read as folder stories |
| 8 Nov | File Organizer 2.30.1, Story Planner 1.1.1 | Planner was blank (its `open()` replaced Obsidian's): fixed; Sidebar views list fails safe and shows its error |
| 8 Nov | File Organizer 2.30.0, Submissions 1.2.0, Story Planner 1.1.0 | Sidebar views list every tab in the real order, kept both ways, Show/Hide for other plugins' tabs; "Open in a tab" on the Submissions and Story Planner titles; Story Planner sidebar tab |
| 8 Nov | Story Planner 1.0.0, File Organizer 2.29.3 | New: Map, Mind map, Board with frameworks for novels and short stories; "Plan this story" in folder menus |
| 8 Nov | File Organizer 2.29.0–2.29.2, Submissions 1.0.0–1.1.1 | New Submissions plugin; large sidebar tabs with outline; same title for every tab (Search by CSS); left ribbon setting; "Submit to a magazine…" in menus and as a header button |
| 8 Nov | Simple GitHub Sync 1.13.0 | Names Windows cannot store get look-alike characters, on the phone and on GitHub; simulation test of phone, laptop and GitHub added |
| 31 Oct | Design doc | Updated to 28 Oct; Code review handover tab and source zip for a code review |
| 28 Oct | Note Versions 1.8.0, File Organizer 2.28.1 | Versions button back as a plain icon inside the header's button group; same inner margin on both sides of the group |
| 28 Oct | File Organizer 2.28.0, Simple GitHub Sync 1.12.0 | Sync button always present; shown or hidden by his choice |
| 28 Oct | File Organizer 2.27.0 | ⋮ menu actions as header buttons; at most 4 on a phone, 8 on the laptop |
| 28 Oct | File Organizer 2.26.0–2.26.1 | Note header settings (Shown, Hidden, order); a few pixels between the buttons and the screen edge |
| 28 Oct | File Organizer 2.25.0–2.25.1, Note Versions 1.7.0–1.7.1 | Tidy Interface merged in: reading button hidden, Export to PDF removed; versions pill moved into the title area |
| 28 Oct | Tidy Interface 1.0.0 | Separate plugin for the header clean-up; superseded the same day |
| 28 Oct | Note Versions 1.6.1–1.6.3 | Fixes for the phone header overflowing |
| 28 Oct | Note Versions 1.6.0 | Automatic versions for notes never versioned; comments and renames count as editing |
| 27 Oct | File Organizer 2.24.1 | Toolbar drag and live preview fixed on the laptop (settings in a separate window) |
| 26 Oct | Note Export 1.1.0 | Export to a folder outside the vault (laptop) |
| 26 Oct | Note Links 1.0.0 | New: one Links panel |
| 26 Oct | Note Export 1.0.0, File Organizer 2.24.0 | New: Word, PDF and Markdown export with comments; "Export as…" in File Organizer menus |
| 26 Oct | File Organizer 2.23.1 | "+ Row" in the toolbar editor; dragging only reorders |
| 24–26 Oct | File Organizer 2.22–2.23.0 | Archive, saved Files view, X in the search box, tag colour options, toolbar editor with drag and live preview |
| 24–26 Oct | Simple GitHub Sync 1.10–1.11.0 | "Never ask" as the default, also for Manual sync and Restore; large-deletion stop removed |
| 24–26 Oct | Note Versions 1.5.1–1.5.4 | "See description" toggle; tap anywhere on a card to open it |

## Open issues

Nothing below has been confirmed on his devices unless it says so. Ask him about the unconfirmed ones before building on them. The known weak spots in the code are in `DESIGN.md`, tab "Code review handover", section "Where to look first".

| Issue | Plugin | Status |
| --- | --- | --- |
| Sidebar views list was empty in his Obsidian with 2.30.0 | File Organizer | 2.30.1 shows the error in red under the list instead; cause not known yet. Ask for a screenshot of that line |
| Tabs moved in place with Obsidian's internal `removeChild`/`insertChild` | File Organizer | Not documented API; tested only against a pretend sidebar. On the phone's drawer it may not work (own views then fall back to close-and-reopen) |
| Bigger tabs and outline on the phone | File Organizer | Not done: the phone's left drawer is built differently; needs a screenshot of his phone drawer |
| Stray "Tags" label over the first row | File Organizer | Not found in the code; may have been a tooltip. Ask if it stays when the mouse is away |
| Story Planner 2.0.0 on real devices | Story Planner | Tested only in Node and a pretend Obsidian (see `specs/STORY_PLANNER_2.md`, section 5). Not tested: the real editor command and its shortcut (Ctrl+Shift+B may be taken in his Obsidian), the split on the laptop, long-press selection on Android, the sync of version files, long novels |
| Which time line and which version display to keep | Story Planner | **Decided 9 Nov: keep all three time lines and both displays, behind switches** (`PHASES.md`, Open questions, 13–20) |
| Two devices can give two story versions the same number | Story Planner | Version files are named `<story> · v<n> · <name>.md` with `n` counted on each device: saved on both devices before a sync, two different versions can both be "v4", and with the same step name they share one path and become a sync conflict. Found 9 Nov by reading `versions.ts`; not seen on his devices. **Fixed in the app (0.5.0):** its version files are named by time and device, and the number shown is worked out from the dates (PLAN, section 8, point 11); the plugin is not fixed |
| Versions of a long novel copy every chapter each time | Story Planner | Fine for short stories. **Done in the app (0.7.0):** Settings › Stories › "Only changed chapters", off while Obsidian still opens the vault (`progress/phase-7.md`); the plugin is not changed |
| Submissions on real devices | Submissions | Not confirmed |
| A note renamed on one device while edited on the other loses the edit | Simple GitHub Sync 1.13.0 | Found 9 Nov by the app's sync simulator: the old name is deleted on GitHub quietly as a rename, so the other device's edit survives only in Git's history. Fixed in the app (0.2.0: nothing lost; 0.2.1: one note under the new name, both edits merged); the plugin is not fixed |
| `_versions` was not pushed from the phone | Simple GitHub Sync | Open since before 24 Oct; never explained |
| File Organizer views did not reach the laptop from the phone | Simple GitHub Sync, File Organizer | Open; may be the same cause as above |
| Safe names for Windows (1.13.0) | Simple GitHub Sync | Delivered 8 Nov. "Esercizio 0 - Why do I write？" shows in his laptop's file list in a screenshot from 8 Nov, so it arrived; not confirmed by him in words |
| Search title, same titles for every tab, Submissions tab | File Organizer 2.29.2+, Submissions 1.1.1+ | He confirmed the earlier state was wrong; the fixes are not confirmed |
| Note header: hiding and order, cap, sync and versions buttons, inner margin | File Organizer 2.28.1, Note Versions 1.8.0 | Delivered 28 Oct; he said the earlier version was "mostly fixed"; the latest not confirmed |
| Header buttons are recognised by English labels and icons | File Organizer | Risk if Obsidian runs in Italian or changes icons |
| Note Export on real devices, including Share on Android | Note Export | Not confirmed |
| Note Links on real devices | Note Links | Not confirmed |
| Toolbar drag on the phone and the laptop after 2.24.1 | File Organizer | Not confirmed |
| Colour picker flicker (inline panel) and the Background button | File Organizer | Not confirmed |
| Tile header scrolling, and the wording for picking a different note | Notes tiling, Note Board | Left open from earlier sessions |
| MEGA Sync never built | MEGA Sync | Optional; needs `megajs` |
| Real Obsidian types never used for type-checking | all | Stand-ins only; see Build, test and deliver |

## Next steps

**The app**

0. **Phase 10, sync without GitHub** (`PHASES.md`, `progress/phase-10.md`), started 9 Dec on branch `device-sync`: step 1, the engine on version stamps with its simulator, is built. **Next:** step 2, WebDAV storage with encryption and Switch to device sync; it needs his answer to which storage he has or wants (Nextcloud, a WebDAV host, or S3-style).
1. **Phase 8, the phone** (`PHASES.md`, `progress/phase-8.md`). Built in 0.18.0 and 0.19.0: the keyboard toolbar with Make block and the formatting buttons, the share sheet and quick capture into the Library's Inbox, backgrounding and battery, the sync dot on the phone, the speed and accessibility passes. **Next:** what his phone tests of 0.19.0 show (above all Share and the New note shortcut, which only CI has compiled; his whole vault's speed; Android's largest font size), then the exit test (a day of writing on the phone). Also open: pictures shared from other apps, a control for the Inbox folder. Phase 6B is built (0.17.0); its leftovers (`progress/phase-6B.md`): the Map and the Board's table moved onto `kit/board` (only if still wanted), the Board's Columns by status, copy and paste of canvas cards, pictures from the device onto a canvas. Phase 6's leftovers (`progress/phase-6.md`): Publish's two-page spread, chapters on right-hand pages, front and back matter from notes, the page's speed with his whole novel on the phone; a version tiled beside its note.
2. **Whatever his tests of 0.10.0 to 0.14.0 show** (`RELEASE.md`), above all: whether his genre tags are guessed right (Settings › Works), whether the folder-note rule fits his story folders, the phone opening on the Library, the first index on his phone, a web link opened from the phone.
3. **Left from 4C and 5:** one pill shape per job in full (fix 11), covers made from a picture not yet in the vault.
4. **Waiting on him:**
   - trying 0.43.0's five looks on the phone (`RELEASE.md`);
   - trying 0.19.0 on the phone (`RELEASE.md`, its numbered list): the keyboard toolbar, Make block from it in a story, Settings › Buttons, + Quick note, the New note shortcut, Share from Chrome and another app, the sync dot, a day's battery, his vault's speed, the largest font size;
   - trying 0.17.0 (`RELEASE.md`): one of his Obsidian canvases opened on the laptop and the phone, a card added and joined with an arrow, then the same canvas in Obsidian; a Kanban board of his (if he has one) with a card moved between columns, then in Obsidian; his novel's Board in columns by act on the phone, a scene dragged to another act (6B's exit test);
   - trying 0.16.0 (`RELEASE.md`): two chapters side by side on the laptop with the scrolling linked, typing in the one beside (and how fast it stays on Linux); a note and its notes stacked on the phone with the keyboard up; a few notes on the Note Board, then Obsidian's Note Board on the other device; his novel's Chapters table;
   - trying 0.15.0 (`RELEASE.md`): his novel in Publish on the laptop (Classic, A5, a dedication, numbers in words), the page following the chapter he edits, then Publish PDF and EPUB (on the phone or his Kindle); a collection as a Manuscript at A4; how fast the page comes on the phone;
   - trying 0.14.0 (`RELEASE.md`): his novel compiled to PDF and to EPUB, opened on the phone or sent to Kindle;
   - trying 0.13.0 (`RELEASE.md`): a Word file of his with comments imported as a novel, a zipped Scrivener project imported on the phone from the vault, whether **Choose a Word file…** opens Android's file picker, statuses on a few chapters;
   - trying 0.12.0 (`RELEASE.md`): a comment made on the phone and seen on the laptop and in Obsidian, a version compared with the note after rewriting a paragraph, an automatic version after a day away, Export as… Word with comments opened in Word, a PDF of an Italian story, **Open** on Android;
   - trying 0.11.1 on a copy of his vault (`RELEASE.md`): pictures at their size, Link it, the Bible in the binder and on the phone's Plan row, a cover, Archive; and from 0.11.0, search without accents on the phone, a chapter renamed with its links kept (also in Obsidian), a novel's Bible tab, Turn #tags into tags with its preview;
   - trying 0.10.0's part of it: his Racconti, Poesie and Giovanni e Annie views (0.9.1), the Library's shelves from his genre tags, a short story and a novel from Plan to Edit on both devices (4C's exit test), the file list beside Obsidian's; if his toolbar still differs, his `_organizer/_categories.md`;
   - the writing tools of 0.4.0 (spelling on his real notes, typography with Gboard, paste from Word); the exit test of Phase 3 is writing a chapter in the app;
   - two chapters of a novel syncing between his devices (covered in the simulator);
   - a week of real use of the app's sync, with Simple GitHub Sync off on that device (Phase 2's exit test);
   - the file lists of his phone, laptop and GitHub, to find the two old sync issues.
5. **Decided, waiting:** test builds keep the test signing key until he is happy with the app; then the real Android key (two GitHub secrets he adds, and a copy he keeps).

**The plugins, while Obsidian is still in use**

1. Confirm on his devices: Story Planner 2.0.0 (start with a short story note: Plan this story, Make block, the board, a revision step) and File Organizer 2.30.1 (the Sidebar views list, and its red error line if any), then the note header (File Organizer 2.28.1, Note Versions 1.8.0).
2. The two open sync issues (`_versions` from the phone, views to the laptop): compare the phone's and the laptop's file lists with GitHub's.
3. The code review described in `DESIGN.md`, tab "Code review handover", if he still wants it for the plugins.
4. Bugs the app found in the plugins, not fixed there: a note renamed on one device and edited on the other loses the edit (Simple GitHub Sync); two devices can give two story versions the same number (Story Planner).
