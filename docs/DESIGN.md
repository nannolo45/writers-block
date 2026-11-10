<!-- Exported from the Claude doc "Notes platform: design document and development plan" (two tabs) on 8 Nov 2026. -->

# Notes platform: design document and development plan

> **Read with `APP_DESIGN.md` (10 Nov).** This doc stays the reference for what each module does and for the UI rules. Where it says where something sits on screen, or proposes a platform or phases, `APP_DESIGN.md` and `PLAN.md` win.

Nov 8, 2026 · @Tom

## Purpose and principles

This is the brief for building a personal, Obsidian-like notes and writing app from scratch, so the author owns every line and no longer maintains plugins against someone else's updates. It collects what was designed and built as thirteen Obsidian plugins (all only compile-checked, never run in Obsidian by the assistant) and adds the fundamentals any serious note and manuscript editor needs.

**Main requirement: write anywhere, and the writing is always there.** The app must work and sync flawlessly between desktop or laptop and phone, so the author can keep writing on whichever device is at hand and find the latest text on the other one, with nothing lost, duplicated or overwritten. Every other decision in this document serves that. It is an app for writing first and foremost (fiction and prose), not a general knowledge or programming tool.

**Principles**

- **Plain files first.** The vault is a folder of ordinary Markdown files. The app can be thrown away and the notes stay readable anywhere.
- **Never lose or overwrite work.** Sync, restore and delete must never push outdated content or delete by accident. The author's words: sync must "work flawlessly".
- **Ask before big changes, and let the author decide when.** Confirmations are configurable by rules, never repeated needlessly.
- **Same look everywhere.** Collapsible sections, a chevron or icon, thin lines, small titles, compact controls.
- **Phone is a first-class device.** Android layout and touch behaviour matter as much as the desktop.
- **Own the code.** Few dependencies, each a well-known library (editor, wrapper), nothing that needs a vendor's plugin API.
- **Honest testing.** Anything that cannot be run is said to be only compile-checked. The new app can be tested in a headless browser, which the plugins could not.

**Author and workload.** One person, a vault of about 2,900 files in 486 folders (mostly fiction and notes, in Italian and English), used daily on a laptop and an Android phone.

## Platform decision

Electron is a sound choice for the laptop, but it is not the decision that decides whether sync is flawless. The sync design does (section 6). The platform choice only has to give real file access on both devices and keep the shared code as large as possible.

| Option | Desktop | Phone | Verdict |
| --- | --- | --- | --- |
| Electron + Capacitor | Electron | Capacitor (Android) | **Recommended.** Both mature, the same web code runs in both, real file access; two thin shells to keep updated |
| Tauri 2 | Tauri | Tauri (Android) | One shell and small downloads, but Android support is newer and the backend is Rust; more risk for the main requirement |
| PWA only | Browser | Browser | Nothing to install, but weak file access and the browser may clear storage or limit background work; too risky for "never lose a word" |
| Two native apps | Native | Native | Two code bases to keep identical; rejected |

Obsidian itself is Electron on desktop and Capacitor on Android, so the shape is proven. Electron's size (about 100 MB) does not matter here.

**Local-first.** Every device keeps the full vault locally and works offline. The network only moves finished changes, so typing never waits on sync.

**Decision to confirm early:** the Android shell. Capacitor is recommended; a PWA is only a stopgap. The sync design (section 6) must not depend on the choice.

**Stack proposal:** TypeScript, a UI framework chosen once (Svelte or React), CodeMirror 6 for the editor (the same editor Obsidian uses, so the live-preview behaviour carries over), SQLite or an in-memory index for search and links, and the GitHub REST/GraphQL API for sync (no Git binary needed on the phone).

## Core features for writing

The app is for writing, so the list is built around that. **Dropped from the earlier draft:** math, diagrams, code highlighting, vim keys, graph view, canvas, web clipper, callouts and a plugin system. **Must** = needed for the first version people can write in; **later** = after it.

**Writing and editing**

- **Must:** a calm writing view: Markdown with live preview where the page reads as prose, with a switch to plain source. Headings, bold, italic, strike-through, lists, quotes, scene breaks, links and footnotes.
- **Must:** smart typography for the note's language: curly quotes (“ ” in English, « » in Italian, „ “ in German), proper dashes and ellipses, non-breaking spaces where the language needs them.
- **Must:** paste from Word, Google Docs and web pages as clean Markdown; undo and redo that survive saving; find and replace in the note and across the project, with case and whole-word options.
- **Must:** autosave every few seconds and crash recovery, so a killed app or empty battery loses nothing.
- **Must:** typewriter scrolling, focus mode that dims everything except the current paragraph, full screen, adjustable font, size, line width, line height and paragraph spacing or indent, light, dark and sepia themes, set per device.
- **Must:** word and character count for the note and the selection, a session counter, a daily word goal, a goal per note and per project, reading time.
- **Must:** spelling and grammar in English, Italian and German as already built, with commands Correct my spelling, Correct my grammar and Check my note.
- **Later:** dictionary definitions and a thesaurus in the same languages (the spelling plugin only checks spelling), read aloud, writing sprints with a timer, streaks and statistics.

**Structure of long works (the Scrivener side)**

- **Must:** chapters and scenes as ordered notes inside folders, reordered by drag and drop (the File Organizer order); an outline of the headings in the open note; a synopsis and a status per note (to do, first draft, to edit, done) shown as coloured labels.
- **Must:** compile: pick folders or notes in order and export one document (Word, PDF, EPUB, Markdown), with title page, chapter breaks and a standard manuscript layout; print.
- **Must:** a reference note beside the one being written (the tiling view), snapshots of a note before a big rewrite (versions), comments and annotations in the margin.
- **Later:** corkboard of index cards and an outliner with synopses and word counts per scene; per-scene targets; character, place and timeline sheets from templates.

**Notes and research**

- **Must:** `[[wikilinks]]` with autocomplete (characters, places), one Links panel showing links to and from the open note, automatic link updates on rename or move, tags with the tag tree, properties, images and files stored in the vault.
- **Later:** templates, a daily journal note, embedded PDF viewing, bookmarks.

**Navigation and search**

- **Must:** file tree with drag and drop, quick switcher, full-text search across the project (accent-insensitive, so "perche" finds "perché"), tabs and panes, back and forward, recent notes, reopening where the author stopped.

**On the phone**

- **Must:** opens straight into the last note in under a few seconds; a toolbar above the keyboard for bold, italic, headings and undo; large touch targets; quick capture (a new note from the share sheet or a home-screen shortcut); works with voice dictation; no loss of text if the app is backgrounded or killed while typing; sync that respects battery.

**Safety (part of the main requirement)**

- **Must:** a local rolling history of every note (a snapshot every few minutes while editing, kept for weeks), independent of sync, so any mistake or bad merge can be undone; a trash with restore; automatic backup to GitHub; a clear status of what is synced.
- **Later:** optional encryption and an app lock on the phone.

**Import and export**

- **Must:** open an existing Obsidian vault as it is; import Scrivener projects and Word files; export everything as plain Markdown at any time.

**Housekeeping**

- **Must:** command palette and configurable shortcuts, a settings screen with collapsible sections, accessibility basics (scalable text, screen reader labels, high contrast).

## Features already designed and built

Each of these exists as an Obsidian plugin and is a requirement for the new app, with the behaviour the author asked for. Note Export and Note Links are the newest; File Organizer, Note Versions and Simple GitHub Sync had the last changes.

### File Organizer (2.28.1): the file list

- **Own order.** Files and folders can be arranged by hand, per folder, by drag and drop; the order is remembered and syncs. A global sorting setting chooses between the author's order and a plain alphabetical one.
- **Per-folder sorting** with direction: Default (follow global), Custom, Name, Created, Modified, Group by tag (no direction: groups follow the order of the tag list, untagged last). Small labels beside folders that sort themselves.
- **Tags (categories)** as a nested tree, as many per item as wanted, reorderable by drag. Each tag has text colour and opacity, background colour and opacity, a side stripe on or off, whether the file or folder icon takes the tag colour, border (box or title) and width, bold or italic, an icon, and whether it reaches what is inside a folder (direct or all). The first tag of an item decides its look. Saved colours reusable everywhere. The look editor groups colour and opacity under Text and Background; each colour button offers "No colour" and "Same as tag" and always shows the current choice.
- **Stars** on items; a starred list.
- **Sidebar views.** Each view is a tab showing only chosen folders at any depth, with its own icon and colour. A view can filter by tags (any or all), by text in the path, and by sort levels (group by tag, name, last modified, created; each a direction; several levels break ties). Built-in Trash, Recent and Archive views. The Files list can be saved the same way: its tags, name filter and sorting are kept with "Update Files" in the Save menu, and "Back to the saved view" returns to them; a device that has not filtered yet opens with the saved filter (stored in the synced layout).
- **Last notes views.** Show the last N notes the author worked on. What counts as working on a note is a chain of rules joined by and / or: opening it, editing it, adding a comment, creating a version.
- **What counts as modified.** A separate setting (same rule chain: editing, commenting, versioning) decides the "Last modified" sort and the "last changed" time on each row.
- **Archive.** Notes kept but not needed. "Archive" in the item and multi-select menus moves them into a hidden `_archive` folder under their own path (undoable); they leave every list, picker, tiling and Recent, and sync like any folder. The Archive view lists them; "Restore from the archive" puts them back (a taken name gets a number). The view is offered once automatically and can be restored from the settings.
- **Toolbars.** Choose which buttons appear above the file list and above each view. The settings show a live preview at the real width of Desktop, Tablet or Phone: drag a button to reorder (the others shift while dragging, mouse or touch), tap it to make it small, medium or big (all the same height) or to hide it, and "+ Row" adds a new row below the existing ones. Undo and redo of order, tag and move changes. The Files search box has an X to clear it.
- **Multi-select.** Rectangle on empty space, Ctrl or Cmd click, Shift click, long-press on a phone; drag the group together. **Delete** (not Backspace) deletes the selection, files or folders, and the editor cursor must not keep blinking while items are selected.
- **New note** is prefilled "Untitled", then "Untitled (1)", "Untitled (2)" when the name exists in that folder.
- **Row display.** Tags, star, when and where (in Recent views), folder, last changed; wrap or shorten with an ellipsis.
- **Data lives in the vault** as small Markdown files with one JSON block (`_organizer/`), including one recent-activity file per device so two devices never write the same file.
- **Add to Note Board.** When Note Board is present, the menu of a note or folder offers "Add to Note Board" (a folder adds every note inside it).
- **Note header.** File Organizer arranges the buttons in every note's header, on laptop and phone. In the settings the author drags them between Shown and Hidden, or taps to move one. The reading or editing button is hidden by default; its options stay in the ⋮ menu. "Add a button" turns ⋮ menu actions into header buttons: Find, Replace, Pin, Rename, Move file to…, Export as…, Tag…, Star, Appearance…, Add to Note Board, Copy path. At most 4 buttons show on a phone and 8 on a laptop, so the header never breaks; ⋮ and the sidebar button are extra. On the phone the button group has the same inner margin on both sides and a few pixels from the screen edge. Hiding takes effect at once on opening, without a flash.
- **Obsidian's interface.** "Export to PDF…" is removed from menus and the command palette (a setting), since Note Export replaces it.

### Simple GitHub Sync (1.13.0): sync

See the dedicated sync design in section 6. Features:

- Two-way sync between the vault and a GitHub repository, automatic every N seconds, pausable, with a push delay so edits are batched.
- A first-cycle review on a new device and a gate until the vault is open, so nothing outdated is pushed.
- Asking first, configurable: always, never, or by rules. **Never is the default** (set and forget): the safety nets are built in (deleted files go to the trash, conflicts become versions), and Never really never asks, not even for Manual sync or Restore from the last backup. The first-cycle mirror review only happens with Always. The old built-in stop ("a sync that would delete 20 files or half of what you track deletes nothing") was removed; it can be rebuilt as a rule. Rules (match any or all): Sending, Receiving, Deleting (either, on GitHub, or here), more than N files, folder, tag (the File Organizer tags), edited within a time. Each can be negated (is / is not). Held changes wait in a review the author approves or rejects.
- **Trash.** Files deleted by sync go to a trash folder (it syncs as well). **Not synced yet** list, collapsible.
- **Backup.** A separate folder on GitHub that normal sync ignores; an automatic backup every X time and a manual one; **Restore from last backup** shows what will be received before writing.
- **Manual sync** (collapsed): make this device match GitHub, or make GitHub match this device.
- **Log** in the settings with rules to clear it after a time or on every open or close of the app.
- **Status button in the note header.** Always present; its icon says what is happening (syncing, waiting for your OK, failed, not sent yet, paused) and is faint with "Everything is synced" when idle. Tapping opens the sync panel. Whether it shows at all is the author's choice in File Organizer's Note header settings, so it never appears or disappears by itself.
- **Names Windows cannot store.** A note or folder named on the phone with `? : * " < > | \`, or ending in a dot or space, is renamed with look-alike characters Windows accepts ("Why do I write?" becomes "Why do I write？"), so the title reads the same everywhere. The phone renames through Obsidian (links, versions and comments follow); a Windows laptop that finds such a name on GitHub renames it there and receives it. A taken name gets a number; a notice and a log line say what happened.

### Notes tiling (1.20.4)

Show several notes at once. On the laptop they are real panes as columns, rows or a grid, with linked scrolling and saved layouts. On the phone the Tiles view (supplied by Note Board) does the same in one tab; it replaced the old Note Wall, and its Overview mode was removed. Each tile is a real editor, so other features (versions, comments, spelling) work inside it, and a tile can be a note or a saved version of a note. Laptop and phone share the same tile header, version pill and menus, so a note and a version look and behave alike everywhere.

- **Picker.** A collapsible tree of folders with checkmarks, remembered between sessions (for now in the plugin settings, so it should move to a vault file to sync). If one folder is chosen it becomes the root of the tree. Tapping a folder row expands or collapses it; there are no chevrons, a collapse-all and expand-all toggle, a "Show hidden folders" row, and the Add button on the right of the footer. The selected list has only a remove cross, and there is no minimum number of notes.
- **Sorting by recent change.** Folders and notes are put in one order by what changed last: a folder counts as the newest note anywhere inside it, its contents follow the same rule, and folders are not forced above notes. The times are the ones File Organizer's "Last modified" uses (editing, commenting, versioning, from any device), so the picker and the file list agree.
- **Panel.** Only a "+" to add; the panel looks the same with nothing tiled, and has a clock button to add a saved version from the start.
- **A note is a version.** The open note is called by its version's name ("V24 Eng 3", or "V24 Eng 3+" once the text has changed since), never by a phrase like "the note as it is now". When the note is exactly a saved version the list shows that one entry, marked "the open note".
- **Adding versions.** The version picker lists only versions of notes already tiled, says to tile a note first when none is, and marks what is already tiled. Something already on screen cannot be added again, and a version identical to a tiled note counts as that note. "Switch" replaces the tile; "Side by side" always opens a new pane beside it, never replacing an existing version pane. On a phone with no tiles open, "Show a version beside…" opens Tiles with the note and the version.
- **Version tiles are editable.** Tap the text of a version to edit it; it is saved into that version as you type, and tapping away returns to the rendered text. While a comparison is showing it is read-only.
- **Tile header.** The right-hand pill holds only fold or expand and close; everything else is in the ⋮ menu: Compare…, link scrolling with another tile, Reading or Editing view, move earlier or later, tiling panel, open in a new tab. On the laptop the same applies to every tiled pane. The version pill sits to the left of that pill, both right-aligned (also when the header wraps), vertically centred, and on a phone the same height as the round header buttons and never squeezed by the title.
- **Compare….** One entry (in the pill menu and in ⋮) that opens a picker of only the notes and versions already tiled, with Stop comparing while a comparison is on.
- **Commands.** Tile the selected file or folder (a folder tiles every note inside it), tile all open tabs, show a version beside the current note, link or unlink all scrolling, save and open layouts, close all tiles except one.

### Note Versions (1.8.0)

Named versions of a note, each a small file in `_versions/<note path>/` plus a folders file. Open a version in the editor, compare inside the text (added text green, removed text red and struck through, updating as you type, with moved text recognised and shown with where it came from) or in a side-by-side window, sort by order, date, last edited, name, size or difference, organise in folders, restore. Fires an event when a version is created.

- **Wording.** A saved copy is always a version, never a note: the button, command, menu and name dialog say "New Version", and unsaved edits offer "Save as a new version".
- **New version after a break.** When the author comes back to a note after a set time away, a version is started automatically and can be kept up to date as the author types. It also works for a note that has never had a version: its text from before the edit is saved first, so the starting point is kept (only for such notes; a note with versions just gets the new one). Editing the text, adding a comment or reply, and renaming the note all count as editing; a rename is written into the version's description automatically ("Title changed from … to …").
- **One version button on every note.** In a note's header the history button is a plain icon like the others, first in the header's button group (its place and whether it shows are set in File Organizer's Note header settings). It turns the accent colour when the text has changed since the open version, and its tooltip gives the version's name. The plugin builds the button itself, exactly one per header, puts it back if Obsidian rebuilds the header, and removes leftovers. The earlier pill with the version's name in the note header was dropped because it crowded the phone header; tiles keep their version pill (see Notes tiling).
- **Its menu.** The open version's name, New Version…, Save the open version when changed, Show a version beside…, Compare…, Open the versions panel. A version tile's pill opens the same menu.
- **Compare….** Opens a picker of the versions already tiled (or, without tiling, of the saved versions); the differences show inside the note, with Stop comparing.
- **Folders and dates.** When sorted by date, version folders are ordered by the newest (or oldest) version inside them, whatever their name, with starred versions on top and empty folders last.
- **Versions panel cards.** Tapping anywhere on a version's card opens it. A version with a description shows "See description" with a chevron under its name and date; it expands the text in place, and tapping the text collapses it again.
- **Used by Notes tiling.** A version can be opened as a tile and edited there; editors hosted in tiles are registered with the plugin together with the note they show, so their button gets its name even before the editor has fully loaded.

### Note Comments (1.2.0)

Comment threads anchored to a passage (quote plus surrounding text so the anchor survives edits), replies, categories the author defines, pinning. The panel was restyled to match the other plugins, with a compact category picker, and there are only two statuses, open and closed (closed ones are faded and can be hidden). One small Markdown file per commented note in a comments folder. Commands to go to the next or previous comment, reply, resolve or reopen, and export a note with its comments. Fires an event when a comment or reply is added.

### Note Board (1.3.11)

A Google Keep style board of chosen notes, separate from tiling. It also supplies the Tiles view that Notes tiling uses on the phone.

- **Cards.** Two columns on the phone, each card showing the title and the start of the note rendered. A pin icon at the top right (pinned cards first), a ⋮ menu, a search field and a "+" to add notes using the same folder picker as tiling, sorted by recent change as described under Notes tiling.
- **Arranging.** Long-press and drag to reorder (immediate drag with a mouse), live reordering with a ghost of the card, masonry layout that fills the shortest column. Tapping a card opens the note full screen in its own tab.
- **Adding.** "Add to Note Board" appears in the right-click or long-press menu of a note or folder, in the File Organizer menus, and as commands (open the board, add the current note, add notes).
- **Storage.** `_note-board/board.md`, a JSON block with the notes and the pinned ones, written through a queue and reloaded when a sync changes it, so it syncs with the vault.
- **Tiles view.** Title "Tiles", used on the phone by Notes tiling in place of the old Note Wall: columns, rows or a grid of real editors, linked scrolling, fold, remove and reorder, notes or saved versions as tiles. Each tile's header is slim and stays above its own text instead of scrolling with it; the Tiles header and toolbar stay visible while a note scrolls.
- **Screen edges.** The app's own header keeps the phone's safe areas (status bar and front camera cut-out). Styling must never remove that spacing; an earlier attempt did and put the buttons under the notifications and the camera.

### Note Export (1.1.0)

Sends a note to someone else as Word, PDF or Markdown, with or without its comments. It replaces Obsidian's own Export to PDF.

- **Where.** "Export as…" in a note's ⋮ menu, in the file list's right-click or long-press menu, in File Organizer's menus and header buttons, and as a command.
- **Dialog.** Word, PDF and Markdown as pills, then "Include comments" and "Include resolved comments", with one line saying how comments will look in that format.
- **Comments, as the reader sees them.** Word: real Word comments on the commented text, replies inside each comment. PDF: the commented text highlighted with a small numbered badge, and the numbered comments listed at the end. Markdown: numbered footnotes. Comments whose text is gone from the note are listed separately, marked "text no longer in the note".
- **Content.** Headings, bold, italic, strike-through, highlights, links, lists and tasks, quotes and callouts, code, tables, horizontal rules and images (proportions kept).
- **Where it goes.** An Exports folder in the vault (settable); on the laptop optionally a folder outside the vault, chosen with a folder picker. After exporting: Share, Open, or Show in folder.

### Note Links (1.0.0)

One Links panel for the open note that replaces Obsidian's separate outgoing links and backlinks panes.

- Two collapsible sections, "Links to" and "Linked from", each link with a line of context.
- A filter box with an X to clear it, and a sort toggle between most recent and name.
- Tapping a link opens the note; its menu also offers a new tab or the right side. Links to notes that don't exist yet are faded, and tapping one creates the note.

### Tidy Archive

Keeps a big archive in order, always with a preview first: lift files that sit alone in a folder, remove empty folders, merge same-named notes into versions, tag notes by language, clear empty notes and unused attachments.

### Tag Sorter

The author ranks tags; each note moves to the folder of its highest-ranked tag, after a preview.

### Scrivener Importer

Imports a Scrivener project from disk (desktop): the binder becomes folders and order, text keeps bold, italic, strike-through, lists, links and guessed headings; optional front matter (dates, label, status, keywords as tags) and synopsis; document notes; duplicates ("Copy of", "copia") merged as versions; snapshots become versions.

### MEGA Sync

Two-way sync with a MEGA folder, same panel as the GitHub sync, content-hash comparison, conflicts kept as a copy, stops when a sync would delete more than 20 files or 30%. Optional in the new app (GitHub sync is the main path).

### Spelling and Dictionary (1.1.0)

A Hunspell-compatible engine written from scratch (prefix and suffix rules, German-style compounds). English is bundled; Italian, German, UK English, Spanish, French, Portuguese and Dutch download once. Wavy underlines, suggestions on right-click or long-press, add to a personal dictionary (`_dictionary/personal.md`, syncs), ignore, per-note language by a property. Commands: look up a word, check this note, **Correct my spelling** (fixes only the sure ones), **Correct my grammar** (repeated words, a/an, agreement, spacing and capitals, then lists tense shifts), and **Check my note** with a rule builder choosing spelling, repeated words, wrong forms, tense consistency, spacing and capitals. Grammar is rule-based for English, Italian and German. Must never freeze the phone: work in slices, compute suggestions one word at a time.

## UI and interaction rules

These come from the author's corrections while the plugins were built. They are rules for the new app, not suggestions.

- **Use the exact names the author gives.** For example "Sending" and "Receiving", "Notes tiling", "Manual sync", "Last modified". Do not substitute synonyms.
- **No redundant controls.** If a dropdown already says Sending, no second Sending-or-Receiving dropdown beside it. Offer only the options that make sense for each rule type; use the user's own data (their tags, their folders) rather than generic lists.
- **Nested pickers for folders and tags**, the same tree the file list shows, never a free-text box.
- **Rule builders everywhere a choice has conditions.** One shared component: rows with a kind dropdown, a negate option where useful, an **and / or** joiner between rows (or a single match-any-or-all toggle), **Add rule** and remove. Used for sync confirmations, last-notes views, what counts as modified, and which checks to run.
- **Sections are collapsible**, with a chevron, a small uppercase title, a thin line, and compact spacing. Settings and side panels follow the same pattern. Order panels by what is used most: status, Sync now, toggles, Not synced yet, Backup, Manual sync.
- **Buttons are compact** (about 32 px tall), well spaced, and big enough to tap on a phone; on mobile every control gets a larger hit area.
- **Confirmation prompts offer "Don't ask again"** and the matching settings control (always, never, or by rules).
- **No stale state.** What the screen shows must match reality: no leftover "not synced" items, no repeated review prompts after reopening, no message the author has already dealt with.
- **The list never freezes the app.** Anything that scans many files or words runs in slices and shows progress.
- **Keyboard:** Delete deletes the selected items; Backspace does not. Selecting files must not leave a blinking cursor in an open note without having to close tabs.
- **Previews before bulk changes.** Anything that moves, merges or deletes many files shows what will happen first.
- **Sort by recency means by what really changed.** In every sorted list (file lists, pickers, version folders) a folder counts as the newest note anywhere inside it, and folders and notes share one order: a note changed yesterday, then a folder whose newest note changed the day before, then a folder from last week, then a note from last month. Folders are not always first. The contents of each folder follow the same rule.
- **A note is a version and a version is a note.** Same pill, same menu, same names; the open note is called by its version's name, never by a phrase that describes it. Something already shown cannot be added again.
- **Desktop and phone get the same changes.** A fix to a header, menu or label is made for both, with the same wording.
- **Safe areas and scrolling.** Headers respect the phone's status bar and camera cut-out, never overlap the text, and never disappear while a note scrolls.
- **Hosted editors need care.** An editor shown inside another view may be replaced after it loads and may not know its file yet; whatever attaches to it must re-attach and be told which note it shows.
- **Wording is plain and short.** Settings descriptions say what a control does in one sentence; no jargon.
- **Set and forget.** Defaults never ask questions a normal user would not understand. Safety nets are built in (trash, versions, backups); guardrails such as confirmations are rules the author adds only if wanted.
- **The header never breaks.** Header buttons are capped (4 on a phone, 8 on a laptop), each one is the author's choice, and none appears or disappears by itself.
- **Settings preview what they change.** An editor that arranges the interface shows it at the real width of each device. Drag works with mouse and touch; on the laptop settings can be a separate window, so drag code uses the window the element is in.
- **Light and dark themes**, and all colours from a small token set so views, tags and the editor agree.

## Data model, file formats and sync

**Everything the app stores is a file in the vault**, so one sync mechanism carries it all. Small data files are Markdown with a short intro and one fenced JSON block (backticks inside the data escaped), which keeps them readable and syncable.

| Data | Where | Notes |
| --- | --- | --- |
| Notes | `*.md` anywhere | Front matter properties, wikilinks, tags |
| Order, looks, sorting per folder | `_organizer/` one file per folder | JSON block; written only when changed |
| Tags, saved colours, views, toolbars, layout | `_organizer/_categories.md` | Views and toolbars must sync between phone and laptop (known open bug in the plugin) |
| Recent activity | `_organizer/recent/<device>.md` | One file per device (open, edit, comment, version times), merged on read; no two devices write the same file |
| Versions | `_versions/<note path>/` one file each, plus `_folders.md` | Named, described, ordered |
| Comments | comments folder, one file per note (`/` in the path replaced by `__`) | Threads, replies, categories, statuses, anchors |
| Note Board | \_note-board/board.md | Notes on the board and which are pinned; the tiling picker's folder choice should move here too |
| Personal dictionary | `_dictionary/personal.md` | One word per line |
| Trash | a trash folder in the vault | Copies of files sync deleted; syncs like any folder |
| Backup | `_sync-backup/` on GitHub only | Excluded from normal sync |
| Device-only settings | app data, not synced | Open panels, expanded folders, filters |
| Note header buttons | File Organizer plugin settings | Order, hidden buttons, added menu actions; known buttons with their icons |
| Exports | Exports/ in the vault, or a folder outside it (laptop) | Word, PDF and Markdown files made by Note Export |

Folders that start with `_` or a dot are hidden from the file list unless the author shows them.

### Sync design (what must be rebuilt, and the lessons learned)

**What "flawless" means in practice.** These are the extra rules that the plugin did not have and the new app should, because the main requirement is writing on any device:

- **Local-first.** All work happens on the device; sync only moves finished changes in the background. The app is fully usable offline.
- **Same note edited on two devices.** Use an automatic three-way text merge, with the last synced version as the base: edits in different places are joined; edits in the same place keep both texts, clearly marked, and tell the author. Text is never silently dropped.
- **Safety net before any overwrite.** Before sync replaces a local or remote file, the old content goes to a local history kept for weeks, so any outcome can be undone.
- **Sync at the right moments.** When the app opens (pull before the author starts writing), after a pause in typing, when a note is closed or the app goes to the background, on a timer, and on demand. Opening a note that changed elsewhere refreshes it first.
- **Honest status.** One clear indicator: synced, syncing, offline, needs attention, with the time of the last sync per device and an always-accurate list of what is not synced yet.
- **Proved by a simulator.** An automated test runs two or three virtual devices through thousands of random edits, renames, deletions and offline periods, then checks they end identical and no text was lost. It runs on every change to the sync code.

* **Three-way comparison** for every file: what is here now, what is on the remote now, and what both looked like at the last successful sync (a content hash per file, plus the remote id). Changed only here: send. Changed only there: receive. Changed on both: keep both, never silently choose.
* **Deleting.** A file removed on one side and untouched on the other is removed on the other side, but into the trash, never destroyed. A file moved into the trash folder is a deletion, not a rename. Rename detection (same content, new path) avoids resending a file.
* **Commits.** Use the GitHub API to create commits in chunks (about 40 files or 8 MB each), so large pushes work from a phone with no Git binary. Edits are batched with a delay of about 10 seconds.
* **Safety gates.** On first run, or after a new device is set up, show a mirror review before anything is pushed. Do not push until the vault is open and indexed. Local edits not yet sent must never be overwritten by a received review (an early bug).
* **No age heuristics.** Whether a file is synced must never depend on how old it is (an earlier "fresh file" rule caused files to hang in Not synced yet and was removed).
* **Asking rules** as in section 4, with held changes that wait for approval, and trash-bound deletions held with the other deletions.
* **Backup and restore.** Same files as sync, stored in one folder, committed per direction in chunks, automatic by timer plus manual; restore shows the receive list first.
* **Do not run sync during a backup,** and defer instead.
* **Known unresolved:** the `_versions` folder was not pushed from the phone, and views did not reach the laptop from the phone. Both need a compare of the phone and laptop file lists before the new sync design is final.

## Architecture

One shared TypeScript core runs in both shells; only the layer that touches files and the network differs. Every feature below the app core talks to the vault through a small interface, so the same code works on Electron and on Android.

| Module | Job |
| --- | --- |
| Vault service | Reads, writes, renames and deletes files; emits change events; knows the trash; wraps the platform file adapter |
| Index | Notes, links, backlinks, tags, properties, word counts; updated incrementally, persisted so a 2,900-file vault opens fast |
| Editor | CodeMirror 6 with live preview, wikilink and tag autocomplete, decorations (comments, version diff, spelling) |
| Workspace | Tabs, split panes, tiling and the note board, history, layout saved per device |
| File tree and views | File Organizer: order, tags, views, selection, drag and drop, toolbars |
| Sync engine | Planner (pure functions, unit-tested), transport (GitHub API), review and ask rules, backup |
| Versions and comments | Sidecar files and the events other features listen to |
| Language tools | Spelling engine, grammar rules, dictionaries |
| Importers and tools | Scrivener import, Note Export (Word, PDF, Markdown with comments), Tidy Archive, Tag Sorter, optional MEGA |
| Settings and rules | The shared rule-builder component, collapsible sections, themes |

**Rules for the code.** Pure logic (sync planning, rules matching, order, hunspell, grammar) lives in modules with no UI and no platform imports, with automated tests that run in plain Node. The platform adapters are thin. Long scans always run in slices. Every write goes through the vault service so events and the index stay correct.

## Development plan

Build in phases, each ending with something the author can use and a test that proves it. The order puts the editor and data safety first, because losing notes is the one unacceptable failure. Each phase is roughly one working conversation or two; the later ones need testing on the author's own devices.

1. **Phase 0, decisions (one short session).** Confirm the shells (Electron plus Capacitor), the UI framework and CodeMirror 6. Set up the project, the build, the automated tests and a headless-browser harness for screenshots.
2. **Phase 1, vault and editor, on both devices from day one.** Open a folder as a vault, a plain file tree, the writing view with live preview, autosave and crash recovery, local history, tabs, themes, settings. The same app must run on the laptop and the phone. Exit test: open a copy of the author's real vault on both, edit, close, reopen, nothing changed except the edit.
3. **Phase 2, sync (the main requirement, so it comes early).** The pure planner with tests first, the simulator, the three-way text merge, the GitHub transport, the safety history, the status indicator, trash, backup and restore, the ask rules and held review. Exit test: the simulator passes, then a week of real use with notes edited on both devices.
4. **Phase 3, writing tools.** Typography, focus and typewriter modes, word counts and goals, paste cleaning, find and replace across the project, spelling and grammar with the dictionaries.
5. **Phase 4, structure.** The File Organizer: order by drag and drop, per-folder sorting, tags with looks, stars, multi-select and Delete, new-note naming, sidebar views, the last-notes and modified rules, toolbars, undo and redo, the shared rule-builder component. Exit test: the author's current `_organizer/` data loads and looks the same.
6. **Phase 5, knowledge.** Index, wikilinks and autocomplete, rename that updates links, the Links panel (links to and from the open note), tags and properties, quick switcher, full-text search, attachments.
7. **Phase 6, long works.** Versions, comments, tiling, the note board, compile and export (Word, PDF, EPUB), import of Scrivener and Word files, status labels and synopses.
8. **Phase 7, phone polish.** Keyboard toolbar, quick capture, battery and background behaviour, performance with a large vault. Exit test: a full day of real writing on the phone.
9. **Phase 8, the long tail.** Corkboard and outliner, Tidy Archive, Tag Sorter, optional MEGA, dictionary definitions and thesaurus, templates, encryption.

**Porting rather than rewriting.** The source of the author's thirteen plugins already holds tested logic: sync planning, ask rules, recent log, order and sorting, Hunspell, grammar, rule builders. Phases reuse it, with the Obsidian API calls replaced by the vault service. The assistant should be given those source files at the start of each phase.

**Working method.** Small deliverables, each compile-checked and, for the new app, run in a headless browser with screenshots. Each delivery states its version and what was and was not tested. The author tests on real devices and reports with screenshots.

## Risks, testing and open questions

| Risk | Why it matters | Answer |
| --- | --- | --- |
| Android | Files, background sync and keyboard behave differently from desktop | Decide the shell in Phase 0; test on the real phone from Phase 1, not at the end |
| Sync bugs | One wrong decision can overwrite or delete notes | Pure planner with a test for every past bug; previews and held reviews; trash instead of delete; backups before risky changes |
| Live-preview editor | The hardest UI piece; many edge cases with lists, tables and IME | Build on CodeMirror 6; keep source mode always available as a fallback |
| Scope | Thirteen plugins plus an editor is a very large project | Phases with exit tests; ship a usable app after Phase 3 and move to it gradually |
| Maintenance goal | The aim is to stop maintaining others' code | Few dependencies, pinned versions, no plugin API to follow; Electron and CodeMirror still need occasional updates |
| Testing | Real devices are not reachable from the assistant's environment | Headless-browser tests and screenshots for the desktop UI; the author tests the phone and reports back |

**Open questions for the author**

- Is Electron on the laptop plus Capacitor on Android acceptable, or should Tauri 2 be tried to have one shell?
- Does GitHub stay the sync service? Its limits (API rate limits, file size) are fine for text, but a small server of the author's own would give more control.
- Should the app read the same files Obsidian does, so both can open the vault during the move?
- Which outputs matter for compile: Word, PDF, EPUB, all three?
- Corkboard and outliner: needed early, or after the sync and the writing view are solid?
- Which languages need smart typography and dictionaries: English, Italian and German only?

## Starting prompt for the new conversation

Paste this document, then this message:

```markdown
I want to build my own Obsidian-like notes and writing app, described in the attached design document and development plan. I am the only user. My main requirement is an app that works and syncs flawlessly between laptop and phone, so I can keep writing anywhere; it is for writing first, not for math, code or diagrams. I use it on a laptop (Electron is fine) and an Android phone. Start with Phase 0: ask me the open questions in section 9 (as multiple choice where you can), then propose the project structure, the stack and the test setup. Then build Phase 1.

Working rules: give me working files, not code in chat; say what version each delivery is and exactly what you tested and what you could not (you cannot run my phone); use headless-browser screenshots to check the UI you build; keep the same compact, collapsible-section look as in section 5; use exactly the names I give you; never lose or overwrite my notes, and ask before any bulk or destructive change. Port logic from my existing plugin source instead of rewriting it, where I attach it.
```

Also attach, when the matching phase starts, the source of: simple-github-sync (sync, ask rules, backup), file-organizer, note-versions, note-comments, note-board, split-notes (Notes tiling), tidy-archive, tag-sorter, scrivener-importer, mega-sync, spell-dict, note-export and note-links.

To have the existing plugin code reviewed instead, use Code review handover.

---

# Code review handover

Oct 31, 2026 · @Tom

For a second Claude to critique the plugin code and find weak spots. Give it the main tab of this doc (what each plugin must do), this tab, the zip of all plugin sources, and the prompt below.

## Prompt to paste

```markdown
I maintain a set of Obsidian plugins (laptop and Android) for writing fiction. The attached doc's main tab says what each plugin must do; its "Code review handover" tab maps the code. The zip holds all the source.

Critique the code and find its weak spots. Do not rewrite anything yet. In order of priority, look for:
1. Anything that can lose, overwrite or duplicate my notes or the plugins' data files, above all in Simple GitHub Sync and anything that writes shared files (_organizer, _versions, _comments, _note-board).
2. Behaviour that differs or breaks between laptop and phone, or between two devices sharing one vault through sync.
3. Stale state: the screen showing something that is no longer true, or data in memory that drifts from the files.
4. Performance on a phone with about 2,900 files: work on every keystroke or every DOM change, scans that are not sliced, listeners or observers that are never removed.
5. Fragile ties to Obsidian: private APIs, matching buttons by label or icon (my interface may be in Italian), DOM that Obsidian may rebuild.
6. Fragile ties between my own plugins: one plugin reaching into another's internals.
7. Code that is dead, duplicated across plugins, or too large to change safely.

For each finding give: plugin and file (with line numbers), what goes wrong, a concrete case where it happens, how bad it is (data loss / broken feature / cosmetic), and the fix you suggest. Separate what you confirmed by reading or running the code from what you suspect. Run the existing tests and any you add; you cannot run Obsidian or my phone, so say what you could not check. Keep it in a list sorted by severity, short sentences, no code in the chat unless it is the evidence.
```

## Code map

Each plugin is one folder in the zip, TypeScript in `src/`, bundled into one `main.js`. Lines are TypeScript in `src/` (and `test/` where present). "Reaches into" means it reads another plugin's object through `app.plugins.plugins[...]`.

| Plugin (folder) | Version | Lines | Main files | Reaches into |
| --- | --- | --- | --- | --- |
| File Organizer (`file-organizer`) | 2.28.1 | 8,700 | `view.ts` file list, `store.ts` the `_organizer` data, `select.ts` multi-select, `explorerDrag.ts`, `viewsEditor.ts`, `settings.ts`, `toolbarEditor.ts`, `tidy.ts` + `headerEditor.ts` + `headerActions.ts` note header, `archive.ts`, `recent.ts` | note-board, note-export, split-notes, simple-github-sync |
| Simple GitHub Sync (`simple-github-sync`) | 1.13.0 | 4,500 | `sync.ts` engine, `plan.ts` three-way planner (pure), `github.ts` API, `backup.ts`, `ask.ts` rules, names.ts names Windows cannot store, `tracker.ts` not-synced markers, `preview.ts` review, `view.ts` panel | file-organizer, note-versions |
| Notes tiling (`split-notes`) | 1.20.4 | 2,500 in one `main.ts` | everything in `main.ts` | file-organizer, note-versions, simple-github-sync |
| Note Versions (`note-versions`) | 1.8.0 | 5,100 | `main.ts` header button and auto versions, `store.ts` `_versions` files, `diff.ts` text diff, `editor.ts` inline diff, `view.ts` panel | split-notes, note-comments |
| Note Comments (`note-comments`) | 1.2.0 | 3,200 | `store.ts` `_comments` files, `anchor.ts` re-anchoring, `view.ts` panel | none |
| Note Board (`note-board`) | 1.3.11 | 1,000 | `tiles.ts` phone Tiles view, `overview.ts` board, `store.ts`, `shared.ts` | file-organizer, split-notes, note-versions |
| Note Export (`note-export`) | 1.1.0 | 1,600 | `parse.ts` Markdown to blocks, `docx.ts`, `pdf.ts`, `md.ts`, `comments.ts`, `modal.ts`; uses docx and pdf-lib | note-comments |
| Note Links (`note-links`) | 1.0.0 | 290 | `links.ts`, `view.ts` | none |
| Spelling and Dictionary (`spell-dict`) | 1.1.0 | 2,200 | `hunspell.ts` engine, `grammar.ts`, `checker.ts`, `dicts.ts` downloads | none |
| Scrivener Importer (`scrivener-importer`) | 1.0.0 | 4,100 | `scrivener.ts`, `rtf.ts`, `xml.ts` (desktop only) | note-versions |
| Tidy Archive (`tidy-archive`) | 1.5.0 | 1,100 | `main.ts`, `languages.ts` | none |
| Tag Sorter (`tag-sorter`) | 1.0.0 | 390 | `sort.ts` (pure), `main.ts` | none |
| MEGA Sync (`mega-sync`) | 0.1.0 | 1,100 | `engine.ts`, `plan.ts`, `mega.ts`; uses megajs; optional, no built main.js in its folder | none |

Also in the zip but not in use: `unnest-single-files` (its job is now in Tidy Archive) and `tidy-interface` (merged into File Organizer). Old files at the root of `simple-github-sync` (`main.ts`, `logic.ts`, `logic.test.ts`) are from the first version; the build uses `src/`.

## Shared files and events

All data lives in the vault so Simple GitHub Sync carries it; hidden folders start with `_`. Several plugins also read each other's settings for these folder names, so renaming one in settings is a risk to check.

| What | Where | Written by | Read by |
| --- | --- | --- | --- |
| Order, looks, tags, views, toolbars, recent activity | `_organizer/` (one recent file per device) | File Organizer | Notes tiling, Note Board, Simple GitHub Sync (tag rules, through File Organizer's store) |
| Versions | `_versions/<note path>/` | Note Versions, Scrivener Importer, Tidy Archive (merges), Simple GitHub Sync (the losing text of a conflict) | Notes tiling, Note Board |
| Comments | `_comments/` | Note Comments | Note Export, Note Versions |
| Board | `_note-board/board.md` | Note Board | Notes tiling |
| Trash | `_trash/` | Simple GitHub Sync, File Organizer | Notes tiling (hides it) |
| Archive | `_archive/` | File Organizer | everything hides it |
| Personal dictionary | `_dictionary/personal.md` | Spelling and Dictionary |  |
| Note header buttons, export folder, other per-plugin settings | each plugin's `data.json` | each plugin | whether these sync depends on the folders ticked in Simple GitHub Sync |

Workspace events: `note-versions:created`, `note-comments:added`, `simple-github-sync:pulled`, `note-board:changed`, `note-board:tile`, `note-board:toolbar`; one DOM event, `split-notes-drop`. Note Versions also listens to Note Comments' store directly (`store.onChange`).

## Build and tests

**Type-checked only against stand-ins.** The npm registry was out of reach where the plugins were built, so Obsidian's real type definitions were never installed. Each plugin was type-checked (`tsc --noEmit`) against a small hand-written stand-in for Obsidian's types, shipped in `tooling/typecheck/` of the handover zip; on 8 Nov all 14 plugins passed that check. A stand-in can be wrong or too loose, so a reviewer with npm access should run `npm install` (obsidian, typescript, esbuild) and `npx tsc --noEmit` in each folder against the real types.

Build, the same for every plugin (some folders have an `esbuild.config.mjs` doing this, the others were built with the command):

```bash
npx esbuild src/main.ts --bundle --format=cjs --target=es2020 --outfile=main.js \
  --external:obsidian --external:electron --external:@codemirror/* --external:@lezer/*
```

| Plugin | Tests | Result (31 Oct, rerun 8 Nov) |
| --- | --- | --- |
| Simple GitHub Sync | `test/plan.test.mjs`: the sync planner, one test per past bug; names.test.mjs; sim/names.sim.mjs runs the real sync pass on a simulated phone, Windows laptop and GitHub | 26, 8 and 8 pass (8 Nov) |
| Note Versions | `diff.test.mjs`, `name.test.mjs`, `store.test.mjs` | 30, names and 13 pass (8 Nov; the store test now has an Obsidian stub) |
| Note Comments | `logic.test.mjs`, `store.test.mjs` | 16 and 12 pass |
| Scrivener Importer | RTF, XML, project, duplicates | all pass |
| MEGA Sync | planner | 13 pass |
| Tag Sorter | `sort.test.mjs` | runs, exit 0 |
| Spelling and Dictionary | `test/*.test.ts` (Hunspell, grammar, checker) | not run here |
| File Organizer, Notes tiling, Note Board, Note Export, Note Links | none |  |

The `.test.mjs` files import prebuilt `*.bundle.mjs` copies of the source, not `src/` itself, so a test can pass against old code: tooling/test-all.sh in the handover zip rebuilds them from src/ first. Interface changes were checked only in throwaway headless-browser pages with a mock Obsidian header; one worked example is in tooling/headless/ of the handover zip. Nothing has been run inside Obsidian by the assistant; the author tests on the laptop and the phone and reports with screenshots.

## Where to look first

The weak spots already known, most serious first. Each is a lead to confirm, not a finding.

| Area | Why it is a risk | Where |
| --- | --- | --- |
| Sync conflicts | A note changed on two devices is not merged: the later edit wins and the other text becomes a version (or a copy if Note Versions is missing). The design asks for a three-way text merge. | `simple-github-sync/src/sync.ts` (conflict handling near line 1200), `plan.ts` |
| Sync open bugs | `_versions` was not pushed from the phone, and File Organizer views did not reach the laptop. Never explained. | `sync.ts`, folder selection in `settings.ts`, `tracker.ts` |
| Bulk deletes with "Never ask" | The default no longer asks and the built-in stop for large deletions was removed, so a wrong plan deletes many files at once (they go to `_trash`). | `plan.ts`, `sync.ts`, `ask.ts` |
| Data in memory | Note Versions keeps the text before an edit, last-edit times and change signatures in memory; a restart, a sync from another device or a rename may leave them wrong. | `note-versions/src/main.ts` (`onEdit`, `baseline`) |
| Settings that should sync | Note header choices and other settings live in each plugin's `data.json`, which syncs only if `.obsidian` is ticked; views and toolbars already had a sync bug. | `file-organizer/src/settings.ts`, `store.ts` |
| Plugins reaching into each other | About 35 lines read another plugin's object (`app.plugins.plugins[...]`) with optional chaining, so a renamed method fails silently. No shared interface. | see Code map |
| Obsidian private APIs | `app.plugins`, `app.commands.removeCommand` (Export to PDF), `executeCommandById`, `openWithDefaultApp`, `showInFolder`; any Obsidian update can break them. | File Organizer `tidy.ts`, `headerActions.ts`; Note Export `modal.ts` |
| Header buttons matched by label | The reading or editing, ⋮ and comments buttons are recognised by English labels or icon names; an Italian interface or a new icon breaks hiding and order. A MutationObserver on the whole page runs on every change. | `file-organizer/src/tidy.ts` (`keyOf`, `watch`) |
| Notes tiling size | 2,500 lines in one file, hosting editors that Obsidian may replace after loading. | `split-notes/src/main.ts` |
| Phone performance | Note Export's `main.js` is 1.7 MB and loads at every start; spelling and scans must work in slices. | `note-export`, `spell-dict/src/checker.ts` |
| PDF text | PDF export uses the standard Helvetica font, so characters outside Western European are replaced. | `note-export/src/pdf.ts` (`clean`) |
