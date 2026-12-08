# What was built in Phase 8: the phone

Dec 8, 2026 · @Tom

The record of Phase 8: what was built, how it was tested, and what was left. What the phase is for and its exit test (a full day of real writing on the phone) are in `PHASES.md`; the phone's screen is in `APP_DESIGN.md`, section 5.2. He tests most releases on his Android phone from now on, so the phone comes first in this phase.

## 0.18.0 (8 Dec): the keyboard toolbar, the Inbox, Share, the sync dot, battery

### Built

- **Formatting** (`editor/format.ts`): bold, italic, strikethrough, highlight (each toggles: the marks inside or just outside the selection come off; no selection takes the word at the cursor), heading (none, ##, ###, none), bulleted list, checklist and quote (on every line the selection touches; off when all have it; a list line becomes a task and back), link (`[[ ]]` round the selection, so the link suggestions open). One undo step each (`userEvent` `input.format`).
- **Commands** for them (`format.*`, `edit.undo`, `edit.redo`, group Note, not in ⋯, in the palette and Settings › Shortcuts). **Ctrl/Cmd+B** bold, **Ctrl/Cmd+I** italic (CodeMirror's own Mod-i, select parent syntax, is taken out of its keymap). The editor hooks gained `format`, `undo`, `redo`; a shortcut pressed in a tile's editor does nothing to the main note.
- **The toolbar above the keyboard** (`views/Editor.svelte`): built from commands, the ones in `_app/interface.md` › `keyboard` that apply now (Make block only in a story's note). Starts as Bold, Italic, Heading, Bulleted list, Link to a note, Make block, Undo, Redo; the row scrolls sideways; ⌄ (hide the keyboard) stays at the right. 40 px buttons. The note gets room under its text while the toolbar (and the spelling bar) are up. **Make block left the Manuscript's header** (APP_DESIGN 5.2: at most 4 header buttons).
- **Settings › Buttons › The toolbar above the keyboard**: add (commands with an icon from Note, Work, Tools), remove, order, back to the usual. Synced with the vault (`state/interface.svelte.ts`, field `keyboard`; a file without it gets the default).
- **The sync dot on the phone** (fix 10, `kit/SyncDot.svelte`): the Library's and Files' ⟳ became the dot (40 px tap area); under a note's title, the dot and its word beside the words and "Saved". The dot's state and word moved into `state/sync` (`dot`, `word`), so the laptop's status line uses the same; the Sync sheet's open state is `ui.syncSheet`.
- **The Inbox** (`state/inbox.svelte.ts`, the Library's section after "Pick up where you left off"): the notes of the folder `Inbox` (Settings field `inbox`, per device, default "Inbox"), newest first, six shown. **+ Quick note**, ⋯ › **New quick note**, **Ctrl/Cmd+Shift+N**: an empty note "Quick note YYYY-MM-DD HH.MM" in the Inbox, opened with the cursor in it. The folder is made when first needed.
- **Share and the shortcut on Android** (`scripts/android-manifest.mjs`, `scripts/android-activity.mjs`, run by CI after `tauri android init`):
  - the main activity accepts `SEND` of `text/*`; MainActivity writes the text and subject as `<ms>.share` (JSON) into `wb-inbox` in the app's data folder (`Context.dataDir`, which is Tauri's `data_dir` on Android), on create and on `onNewIntent`, then sets the intent's action to MAIN so a recreated activity does not share it twice;
  - a dynamic shortcut **New note** (long-press on the icon; it can be dragged to the home screen) opens the activity with `com.writers.block.CAPTURE`, written as `<ms>.capture`;
  - the Rust command `shared_take` returns and removes them, oldest first; the screen takes them when the vault opens and each time the app comes back, making a note per item in the Inbox and opening the last. A web address alone becomes `[title](url)` named by the page's title; other text is named by the subject or its first eight words (`safeTitle`: no `/ \ : * ? " < > | # ^ [ ]`, at most 60 characters).
- **Backgrounding and battery** (`App.svelte`, `state/sync`): the 5-minute sync runs only while the app is visible; back in the app after less than a minute, the files are looked at again but no sync starts (after a minute or more it does, as before). Leaving the app still saves, journals and syncs at once.
- **Tests run here**: Rust `cargo test --lib` in `app/src-tauri` (bindings, and `shared_items_are_taken_once_oldest_first`), core (Node) unchanged and passing. Screen tests in Chromium at laptop and phone size: 194 passed, 16 skipped (`tests/ui/phone.spec.ts`, 5 new: the keyboard toolbar, its settings, Ctrl+B and I, the sync dot, the Inbox with a quick note and two shares). `svelte-check` 0 errors. The Kotlin and manifest patches were run on a copy of Tauri 2's template here; they compile only in CI's Android build.

### Not done or not tested

- **Not on his phone yet:** everything above. Share and the New note shortcut have never run on a device: CI only proves the Kotlin compiles. Whether the keyboard toolbar sits right on top of Gboard (it follows `visualViewport`, as before) and whether Gboard keeps its suggestions after a toolbar tap.
- **Not built:** pictures and files shared from other apps (only text); the Inbox folder chosen in Settings (the field exists, no control yet); a long-running sync finishing after Android puts the app to sleep (the WebView's timers stop: what was sent on leaving may finish only on return).
- **Still to come in Phase 8:** the speed pass with his large vault (PLAN, section 9), the accessibility pass (labels, text size, contrast, TalkBack), the exit test (a day of writing on the phone).
