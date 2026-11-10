# What was built in Phase 4B: the frame

Nov 10, 2026 · @Tom

The record of Phase 4B: what was built, how it was tested, and what was left. What the phase is for and its exit test are in `PHASES.md`; the plan as a whole is in `PLAN.md`.

## His 0.8.0 bugs (from his screenshot of 9 Nov)

- the toolbar shows two rows of small icons instead of his three rows of big buttons (the rows and sizes in `_categories.md` aren't followed);
- the names under the tabs are cut off, the open tab has no outline, and there is no title line under the tabs (the vault's name shows in capitals instead);
- there are no folder and note icons;
- there are no tag chips;
- long names are cut off instead of wrapping;
- the sort badges are missing;
- a thick system scrollbar shows.

## 0.8.1 (10 Nov): his 0.8.0 bugs

- **The toolbar** is drawn as File Organizer draws it: each row he made stays one row across the whole width, the buttons sharing it (flex 1, 1.6 and 2.2 for small, medium and big), big icons 30 px (34 on the phone), medium 24 (27). His three rows: seven buttons, Filter by name alone across the width, then Undo, Redo, More, Settings.
- **The tabs above the list:** names show whole or not at all (when one would be cut, the names hide and the title line names the tab); the open tab outlined all round; under the tabs the open tab's title line (icon and name, 2 px line), instead of the vault's name in capitals.
- **Rows:** folder and note icons in the tag's colour; tag pills; long names wrap (File Organizer's `rowInfo.wrap`, on by default); sort labels for folders that sort themselves; indent per level; a ⋯ on the row under the mouse (laptop).
- **Thin scrollbars** without arrows (`kit/look.css`).
- **File Organizer's own settings** (its `data.json` in Obsidian: what a row shows, wrap, indent, sort labels, tab names, what counts as modified, the open folders) are taken over once per vault (`settings.fo`).
- **Fixed:** after a long press opened a row's menu on the phone, the next tap on a row was swallowed.
- Why the toolbar showed two rows of small icons is not certain: his `_categories.md` is read exactly as the plugin reads it (same code), and an app with no saved toolbar draws the default (two rows of small icons). If it still differs, his `_organizer/_categories.md` will tell.

## 0.9.0 (10 Nov): the frame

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

### Not done or not tested in 4B

- **Not on his devices**: above all his toolbar and rows against Obsidian's, the new look on Windows and Android, full screen on Android, and backup and restore against his real repository.
- **The typed boundary** is still written by hand (`host.ts`, `lib.rs`), not generated with `tauri-specta`: moved to the start of Phase 4C, before its new commands.
- **Comments and Links** in the right panel come with their phases (6 and 5); **Bible** with Phase 5; the **Work** tab of the left side with 4C.
- **The keyboard toolbar** (Settings › Buttons) is Phase 8; **automatic backups on a timer** (the plugin's `backupEverySec`) are not built: backups are made by hand.
- **Screen-reader labels** were added to the new controls; a full accessibility pass (contrast of every theme, labels everywhere) waits for the phone pass in Phase 8.
- The screens' rows stay this device's setting (`settings.noteRow`, `storyRow`), not yet in `_app/interface.md`.

## 0.9.1 (10 Nov): the consistency fixes 1–6

From his four phone screenshots of 0.9.0 (`APP_DESIGN.md`, section 9.4).

### Built

- **His Racconti and Poesie views were empty**: a view made from a tag with no folders chosen showed nothing. Now it looks through the whole vault, as File Organizer's `topItems` does; a chosen folder inside another chosen one is left out (it shows there already).
- The title line under the tabs names the open tab in words, with no icon (decision 11).
- No tag pill on a folder when the tag is the folder's own name; its colour and bar still show.
- A view's own rule is not a removable chip; View (or his toolbar's Tags, Filter by name and Sort buttons) lights up only for a filter he added.
- The row of screens in sentence case.
- A `.canvas` file: its name without the extension, a canvas icon, not greyed out; a tap says it opens in Obsidian for now.
- **Tests run here:** 1 new screen test at laptop and phone size (`files.spec.ts`), all 112 others in Chromium. CI passed on all three platforms, WebKit included.

### Not done or not tested

- Not yet on his phone: his Racconti, Poesie and Giovanni e Annie views.
