# Notes plugins: project handover

Nov 9, 2026 · @Tom

Everything needed to carry on the author's Obsidian plugins, or to build the author's own writing app from them, in a new Claude project: 16 plugins (14 in use), how the author likes to work, how to build and deliver, why things are the way they are, and what is still open. **For the new app, read `APP_BRIEF.md`, then `APP_DESIGN.md` (how the app is organised, 10 Nov), then `PLAN.md` after this file.** Decided 8 Nov: the app is built with Rust and Tauri, no Electron, for Windows, Linux and Android: a thin Rust layer (files, sync, search, spelling, PDF) and the plugins' TypeScript carried over for the rest.

## Start here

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
| Which time line and which version display to keep | Story Planner | **Decided 9 Nov: keep all three time lines and both displays, behind switches** (PLAN, section 14, questions 13–20 with the rest of his answers) |
| Two devices can give two story versions the same number | Story Planner | Version files are named `<story> · v<n> · <name>.md` with `n` counted on each device: saved on both devices before a sync, two different versions can both be "v4", and with the same step name they share one path and become a sync conflict. Found 9 Nov by reading `versions.ts`; not seen on his devices. **Fixed in the app (0.5.0):** its version files are named by time and device, and the number shown is worked out from the dates (PLAN, section 8, point 11); the plugin is not fixed |
| Versions of a long novel copy every chapter each time | Story Planner | Fine for short stories. **Done in the app (0.7.0):** Settings › Stories › "Only changed chapters", off while Obsidian still opens the vault (PLAN, "Phase 7 status"); the plugin is not changed |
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

1. Confirm on his devices: Story Planner 2.0.0 (start with a short story note: Plan this story, Make block, the board, a revision step) and File Organizer 2.30.1 (the Sidebar views list, and its red error line if any), then the note header (File Organizer 2.28.1, Note Versions 1.8.0).
2. Find the cause of the two open sync issues (`_versions` from the phone, views to the laptop) by comparing the phone's and the laptop's file lists with GitHub's.
3. Run the code review described in `DESIGN.md`, tab "Code review handover", and fix what it finds, most serious first.
4. **Now the main goal:** the author's own writing app, described in `APP_BRIEF.md` (built on `DESIGN.md`): a capable text editor with versions and sync between devices, and tools to plan and write novels, stories and poems. Every module of these plugins becomes part of it. It is built with Rust and Tauri (no Electron) for Windows, Linux and Android; the phases, stack, tests and delivery are in `PLAN.md`, starting with its Phase 0.
5. **Phase 0 is done (9 Nov).** The app is **Writer’s Block** (typographic apostrophe), Android id `com.writers.block`; all Phase 0 answers are in PLAN, section 14. The code is in his private repository **`nannolo45/writers-block`**; start a session by attaching it (`add_repo` with push access) and cloning. CI passes on Windows, Linux and Android, and every push to `main` publishes the installers on the repository's Releases page. All four spikes passed, on his phone (release 0.0.3) and his Fedora machine too (PLAN, "Phase 0 status"), and **Android stays on Tauri**. Found on his phone, for Phase 1: walking the vault on Android's shared storage takes about 2 s, so the app must open from a saved index and check for changes in the background; text scrolls under the transparent status bar (needs a solid band). **Waiting on him:** the go for Phase 1 (not yet tried: dictation and accepting a suggestion on the phone; the Word file opened in Word). From the app on, deliveries are installers from a GitHub release, not plugin files (PLAN, section 11); each delivery bumps the version in `app/src-tauri/tauri.conf.json`.
6. **Phase 1 is built (9 Nov, release 0.1.0)**: the vault with safe writes and the trash, the local history with recovery after a crash, the file list, the writing view with live preview, tabs, themes, settings and a note's History, on Windows, Linux and Android; details, tests and what is not done in PLAN, "Phase 1 status". Tested here: core and Rust tests, screens at laptop and phone size in Chromium (WebKit in CI), and the exit test on the real Linux app (edit, kill while typing, reopen, close at once: nothing lost, nothing else changed). **Not yet on his devices.** On the phone, 0.0.x must be uninstalled once (new fixed test key; the vault is not touched). **Waiting on him:** trying 0.1.0 on a copy of his vault (`RELEASE.md` says what to try); whether to make the app's real Android signing key now (permanent; two GitHub secrets he adds); then the go for Phase 2 (sync). **Decided 9 Nov: test builds stay signed with the test key until he is happy with the app**; the real Android key waits until then.
7. **Phase 2 is built (9 Nov, release 0.2.0; 0.2.1 the same day: a note renamed on one device and edited on the other ends as one note with both edits, his find)**: sync in Rust with a real merge (notes by words, story notes by blocks, data files by fields), conflict versions, the GitHub transport, the simulator with property tests, the sync panel and Settings › Sync, and "Use the settings from Obsidian" (takes Simple GitHub Sync's repository, token, device name and records, so the first sync goes on from where Obsidian was). Details, the bugs the simulator found, and what is not done in PLAN, "Phase 2 status". **Not yet on his devices.** **Waiting on him:** trying 0.2.0's sync on a test repository first, then his own (`RELEASE.md`), with Simple GitHub Sync off on any device where the app syncs; the exit test is a week of real use. Next: Phase 3 (writing tools).
8. **Phase 3 is built (9 Nov, releases 0.3.0, 0.3.1, 0.4.0).** He tested 0.3.0's sync on his devices and **all the sync tests in `RELEASE.md` passed**; his only note on sync: the marks for the same words changed on both devices were hard to read, so 0.3.1 draws each device in its own colour with Keep buttons. 0.3.0: the screen strip (swipe Files · Note · Panels on the phone). 0.3.1, his notes on 0.3.0: same-tab opening (Ctrl/middle click for a new tab), a tab bar that scrolls, the keyboard in the file list and the panels, focus mode (Ctrl+Shift+Enter) and typewriter mode. 0.4.0, the writing tools: spelling in Rust (EN, IT, DE built in; his plugin's personal dictionary and settings taken over), Check my note, typography while typing, find and replace in the note and in all notes, word goals, paste cleaning. Details and what is not tested in PLAN, "Phase 3 status". Tested here in Chromium at laptop and phone size and with Rust and core tests; **not yet on his devices**. **Waiting on him:** trying 0.4.0 (spelling on his real notes, typography with Gboard, paste from Word); Phase 3's exit test is writing a chapter in the app. Next: Phase 7 (Submissions, Story Planner 2, poem tools), as decided in PLAN, section 12.
9. **Phase 7 started (9 Nov, release 0.5.0).** His answers to the Story Planner questions (PLAN, section 14, 13–20): all three time lines and both version displays behind switches; poem steps and "The first page" as proposed for now; a novel's chapter can be cut into blocks; long novels' versions store only changed chapters once he has moved; one Versions place for a note and its story; the story's row as proposed, **with its order changeable in Settings** (built in Phase 7). Built: **Submissions** in the app (the plugin's logic and store carried over with its 19 tests; the screen and its dialogs; a Submissions tab in Panels, "Submit to a magazine…" in the note's ⋯ menu and the file list; the text as sent kept as a Note Versions version; **new: a word limit per magazine**, and the piece's words against it), and **Story Planner 2's logic in `core/story`** with its 29 tests, version files that two devices can never both write (numbered by date), and shared story fixtures read the same way by TypeScript and Rust. Details in PLAN, "Phase 7 status". **Not yet on his devices. Waiting on him:** trying 0.5.0's Submissions on a copy of his vault (`RELEASE.md`). **Next:** the story screens: Plan (the shared header, Curve, guide, protagonist, places, Plotlines), then Map, Edit, the story's row with Settings › Screens, Versions, poems (PLAN, Phase 7, steps 2–7). How a session gets the code: `SESSION_START.md` in the project.
10. **Phase 7 is built (9 Nov, releases 0.6.0 and 0.7.0).** 0.6.0: the story screens carried over from the plugin almost line for line (`app/ui/src/story/`), Plan, Map, Edit with the real editor as the manuscript (block heads, Make block on the editor's selection), Board, Revision with the three time lines, one Versions place for story and note versions, the story's row on the phone (Files · Plan · Map · Manuscript · Board · Revision · Versions · Panels) and Settings › Screens. 0.7.0: chapters cut into sections (`parent`), a novel's versions keeping only changed chapters (Settings › Stories, off by default), and the poem tools (poem mode: line numbers, syllables, rhymes). Details, tests and what is not done in PLAN, "Phase 7 status". **Not yet on his devices. Waiting on him:** trying the story screens on a copy of his vault (`RELEASE.md`), above all Make block with a long-press selection on the phone. **Decided 9 Nov:** typewriter mode only keeps the line in the middle; focus mode is the one that hides the panels (he asked, then agreed it is right as it is). **Next:** Phase 4 (the file list and the interface he arranges), as decided in PLAN, section 12.
11. **His tests of Phase 7 (9 Nov):** he reports almost everything tried on his devices; not tried: two chapters of a novel syncing. That case is now in the simulator (`crates/sim/tests/novel.rs`, and a novel property test in `random.rs`; PLAN, "Phase 7 status"). **Repository access:** he has enabled Claude's access to `nannolo45/writers-block` in his settings, so every session has it; see `SESSION_START.md` in the project.
12. **Phase 4 started (9 Nov, release 0.8.0): the file list with File Organizer.** `core/organizer` carries the plugin's logic over (order, sorting, tags and looks, filters, views, Recent log, undo) on its own files in `_organizer/`, with 11 new core tests (the plugin had none); the file list is rebuilt on it: dragging with mouse and touch, each folder's sorting, Appearance, stars pinned on top, the toolbar as he arranged it, filters and saved views, the tabs Files, his views, Recent, Trash and Archive. Every file now has a creation time (`Entry.ctime`). Details in PLAN, "Phase 4 status". **Not yet on his devices. Waiting on him:** trying 0.8.0 on a copy of his vault (`RELEASE.md`), above all that the list looks as in Obsidian and the drag with a finger. **Next in Phase 4:** the plugin's settings pages (tags tree, views, toolbar editor with live preview, what counts as modified, global sorting), the left sidebar's tabs and the note header, Empty the trash (a delete command for the Platform).
13. **How the app is organised (10 Nov): `APP_DESIGN.md`.** He found 0.8.0 "very buggy" and asked to rethink the layout before building more. After three rounds of mockups (the canvas "Writer’s Block — layouts", boards A–I: his Obsidian setup cleaned up; a novel's Plan · Write · Edit · Publish, story bible and home; one Library of works with kinds; a comfier Paper and Evening look; Canvas; a scene board in columns, from a screenshot of his Obsidian) he said he likes them all and asked for a proper design doc that places every feature, finds overlaps and gaps, and plans before building. `APP_DESIGN.md`:
    - **the model:** Library, work, note; a work is a folder or note marked with a kind, kept in the app's own `_works/<key>.md`, because Story Planner's plan reader turns unknown kinds into "novel";
    - **the screen:** four regions; the phone's rows per mode; what stays in sight;
    - **commands:** one list behind every menu, button and shortcut, with a palette;
    - **the look:** the comfier tokens and fonts;
    - **every feature, placed:** a table per level, built or planned;
    - **overlaps joined and gaps found,** among them sync's backup and the rule builder, never rescheduled since Phase 2;
    - **the revised phases:** **4B the frame, 4C the Library and works, 5, 6 with Publish, 6B Canvas and boards, 8, 9**;
    - **ten decisions for him,** each with a recommendation (section 11).

    **His answers (10 Nov)** are in `APP_DESIGN.md`, section 11, and at the top of PLAN:
    - kinds the app doesn't know stay unknown, with a minimal UI;
    - one kind of tags only (File Organizer's);
    - the reading link is saved for later;
    - the rest as recommended.

    The 0.8.0 bugs come from his screenshot of 9 Nov; they are listed in PLAN, Phase 4B.

    **Next:** Phase 4B, starting with those bugs.
14. **Phase 4B is built (10 Nov, releases 0.8.1 and 0.9.0).** 0.8.1: his seven 0.8.0 bugs (his toolbar's rows and sizes, whole tab names with the outline and the title line, icons, tag pills, wrapping names, sort labels, thin scrollbars), File Organizer's own settings taken over once, and a phone bug found on the way (the tap after a long press's menu was swallowed). 0.9.0, the frame: one list of commands behind ⋯, the palette (Ctrl/Cmd+K) and Settings › Shortcuts; Back and Forward; Search and Submissions as tabs on the left; Versions (with History folded in), Outline and Check on the right; Sync in the status line; Paper, Evening and Night with Fraunces, Nunito Sans and Literata bundled, and his tag colours checked for contrast; the slim toolbar and View menu when no toolbar of his is saved; Settings regrouped, with File Organizer's pages (tags tree, views, what counts as modified with the rule builder) and Settings › Buttons (toolbar editor with live preview, note header buttons kept in `_app/interface.md`); backup and restore, the ask-rules screen and tag rules; Empty the trash (`Platform.erase`, refused outside `_trash`). Details, tests and what is not done in PLAN, "Phase 4B status". **Not yet on his devices. Waiting on him:** trying 0.9.0 on a copy of his vault (`RELEASE.md`), above all the file list next to Obsidian's. **Not done:** the typed boundary with `tauri-specta` (moved to the start of 4C), automatic backups on a timer. **Next:** Phase 4C (the Library and works).
