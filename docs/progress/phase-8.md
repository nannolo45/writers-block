# What was built in Phase 8: the phone

Dec 8, 2026 · @Tom

The record of Phase 8: what was built, how it was tested, and what was left. What the phase is for and its exit test (a full day of real writing on the phone) are in `PHASES.md`; the phone's screen is in `APP_DESIGN.md`, section 5.2. He tests most releases on his Android phone from now on, so the phone comes first in this phase.

## 0.18.0 (8 Dec): the keyboard toolbar, the Inbox, Share, the sync dot, battery

Built and tested in CI, but not published: GitHub's artifact storage was full (3.3 GB of November builds), so its release job never ran. Its work was first published in 0.19.0.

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
- **Still to come in Phase 8:** done in 0.19.0 below, except the exit test (a day of writing on the phone).

## 0.19.0 (8 Dec): the speed pass, the accessibility pass

### Built

- **The speed pass** (`tests/ui/speed.spec.ts`): the screen with a vault the size of his, `?big=2900` in the browser (`bigVault` in `demo.ts`: 2,900 notes in 30 folders, some nested, with links and tags, and a novel of 60 chapters), in Chromium at phone size with the processor slowed four times (CDP CPU throttling). Each step prints its time and fails past three times the phone's target (PLAN, section 9). Measured here: the Library up in 1.2 s (target 2 s), the Files screen 0.43 s (1.5 s), a folder of 97 notes unfolded 0.12 s (0.3 s), a 60-paragraph chapter opened 0.73 s (2 s), a key to the letter on screen 17 ms median and 37 ms worst, back to the Library 0.48 s (1 s). Search is printed only: in the browser the core's MemoryIndex stands in for Rust's index.
- **Found by it:** `fold` (`core/links/search.ts`, accents and case aside, used by the browser's index and by Link it) normalised every character on its own; it now lowercases ASCII runs at once and remembers other characters, with the same result and the same length (a new core test compares it with the old way). The browser index waits 2.5 s with the large vault, as Rust's index works on its own thread in the app. With both, opening went from 3.7 s to 1.2 s (the fold alone: to 2.2 s); in the app, Link it on a long chapter gains the same.
- **The accessibility pass** (axe-core on the phone's Library, Files, note with the keyboard toolbar, Panels, a work's binder, ⋮ and Settings, in the three themes; and the laptop's start and note): a new token `--accent-ink` (Paper: `#985c2a`, 5.2:1 on the page; the dark themes keep their accent) for filled buttons and accent-coloured text, which were 3.3–3.6:1; the note's text has the name "Note text"; a work's card is named by what it shows; the phone's screens are a `main` landmark, each screen a region ("Binder screen"), the row of names a `nav`; the laptop's centre is `main`; ⋮'s Cancel is a menu item; Settings' screen rows are lists. What is left: the laptop's tabs hold their × button inside the tab (nested controls).
- **CI:** the release job now makes the release first (after the tests), and the Desktop and Android jobs put their files straight onto it (`gh release upload --clobber`), so pushes to main no longer go through the account's artifact storage, which was full; artifacts remain only for other runs (kept 3 days, allowed to fail). The repository was made public on 8 Dec (his choice; the history was checked for secrets first: none).
- **Tests run here**: core 255 (Node; 1 new), Rust `cargo test --lib` in `app/src-tauri`, screen tests in Chromium at laptop and phone size 195 passed, 17 skipped (the speed test runs at phone size in Chromium only), `svelte-check` 0 errors.

### Not done or not tested

- **On his phone:** the speed with his real vault (Rust's index and file listing included), the Android font size at its largest (WebView may scale the text in fixed-size buttons), TalkBack itself.
- **Not built:** an interface size setting of the app's own (only the note's text size exists), if the Android font size test shows it is needed.

## 0.20.0 (8 Dec): looks

He liked three of the ten design directions explored on 8 Dec (the Design artifact "Writer's Block: 10 design directions": Fiume, Rivista, Studio Pop) and asked for them as themes inside the app, each with its own settings, to try before committing to one.

### Built

- **Looks** (`kit/looks.ts`, `kit/looks.css`): Classic (look.css as it was: Paper, Evening, Night), Fiume, Rivista and Studio Pop. A look is CSS only: App.svelte sets `data-look`, `data-dark` and one `data-lk-<setting>` per setting on the root, and the accent with `--accent-ink` (via `readable`, 4.5:1 on the page), `--accent-soft` and `--select` as inline variables. Each look sets the shared tokens, so every view follows, then the shapes: the bars, the phone's row of screen names, the Library's layout, the laptop's panels.
- **Settings** (this device's `settings.json`): `look` and `lookPrefs` (per look: accent, mode, and the look's options). Settings › Look shows the four as cards, then the chosen look's options (phone-only and laptop-only ones shown where they apply) and Back to its own settings. The command **Change the look…** (`app.look`).
- **Fiume:** Manrope; Grey cool, warm or ink; screen names as chips on top or a bar at the bottom; the Library as a river or cards; the laptop's note as a sheet or flat; spacing comfortable, compact or airy.
- **Rivista:** Playfair Display, Source Serif 4 (as the look's serif, so the note's text too), Jost; paper ivory, white or newsprint; a floating dark pill or a rule for the screen names; headlines in Playfair, Source Serif or Jost caps; works as covers or a table of contents; rules hairline, double or none.
- **Studio Pop:** Bricolage Grotesque and DM Sans; background lilac, mint, peach, sky or cream (dark: the same colour, deep); screen names as a bottom bar with icons (with or without names) or blocks on top; corners; a candy colour per work (`hueOf(path)` on the Library's cards, `data-hue`); the laptop's panels as floating cards or flat.
- **ScreenStrip:** an icon per screen (shown only by Pop's bar), and `typing` (an editable thing has focus and the screen got shorter): a bottom row of names hides while the keyboard is up.
- Fonts bundled with fontsource (SIL OFL), fetched by the WebView only when a look uses them.
- **Tests run here:** screen tests in Chromium at laptop and phone size 198 passed (`tests/ui/looks.spec.ts` new: the looks from Settings, settings kept per look, Classic back; the bottom row stepping aside while typing), `svelte-check` 0 errors.

### Not done or not tested

- **On his phone:** all of it, above all the bottom bars with the keyboard (Android may resize the window rather than the visual viewport: the check uses both) and the fonts' look on the phone.
- The looks restyle the frame, the Library and the shared tokens. Views with their own strong shapes (Story Planner's Plan and Map, Canvas, Publish's page) take the look's colours and fonts but not new shapes. More per-look shapes once he picks a direction.

## 0.21.0 (8 Dec): the looks, all the way through

His test of 0.20.0 (a screenshot of Pop's Files on the phone): the views' icon row, the file tree, the icons and the font sizes were still Obsidian's and Classic's, not the look's.

### Built

- `kit/looks.css`, second part: per look, the Files screen (the views' row scrolling sideways with names: chips, small-caps words or colour tiles; the view's title; File Organizer's toolbar flowing in one line in his order; the tree's rows, icons, folders, tags), the icons' stroke (`svg[stroke="currentColor"]`), the body's type scale, pills, menus and dialogs, the note's title, headings (`.cm-h1`–`.cm-h3`) and the phone's note header.
- **Writing font** per look (`write` in `kit/looks.ts`, `--editor-font` set on body, so it wins over the root's inline value); Settings' Typeface row shows only in Classic.
- The screen names' rules were scoped to `.strip .names` (they also matched Files' `.name`).
- **Tests run here:** screen tests in Chromium 198 passed, `svelte-check` 0 errors.

### Not done or not tested

- On his phone: all of it. Story Planner's Plan, Map and Board, Canvas and Publish still take only the colours and fonts.

## 0.21.1 (8 Dec): test builds install over the last one

He found the APK no longer installed over the one on his phone. The APKs of 0.19.0 and 0.21.0 had different certificates, neither the repository's test key: copying the key to `~/.android/` was not enough on GitHub's runners. `scripts/android-signing.mjs` now names the key in the generated `app/build.gradle.kts` (signingConfigs debug), CI sets `ANDROID_USER_HOME` too, and a new step fails the build unless `apksigner` shows the test key's SHA-256 (b3b79e6a…ceb83). He uninstalls once; from 0.21.1 each APK installs over the last.

## 0.21.2 (8 Dec): the app icon

He picked **Flusso** (F2) from the icon mockups (Design artifact "Writer's Block: app icons"): three lines of text in graphite, the middle one a wave, ending on a violet dot, on Fiume's cool grey. `app/src-tauri/icons/source.png` is it at 1024 px (rendered from the SVG); CI makes every size from it (`tauri icon`). The other looks' icons, or an icon that follows the look, stay possible later.

## 0.21.3 (8 Dec): the release APK

He could not install 0.21.2 and asked why the file still said "debug". 0.21.2's APK was sound (same test key as 0.21.1, versionCode 21002, intact), so the likely causes were a copy on the phone from before 0.21.1 (another key) or Play Protect refusing a debuggable app. CI now builds the **release** APK (`tauri android build --apk --target aarch64`, R8 minify as Tauri's template sets it), signed with the same test key (`scripts/android-signing.mjs` sets it on both build types), named `writers-block-<version>.apk`, and still checks the certificate.

## 0.22.0 (8 Dec): one look, all the way through

His notes on 0.21.3: fonts did not seem to change and had no preview, there were several font settings in different places, text sizes varied, folders and notes looked alike in some looks, the ⋮ menu had too many items and there was no settings cog.

- The fonts did change (each look's writing font reached the editor), but nothing showed it in Settings. Now every look, Classic included, has the same writing-font option (`FONTS` in `kit/looks.ts`, ten bundled fonts, each look's own first), set as `--editor-font` from `App.svelte` instead of CSS per value. Settings › Look is the look, **Colours**, layout settings, then **Text** (writing font with each name in its font, Rivista's headlines, size, line width, a sample paragraph). Classic's old `font` setting is read until a font is chosen (serif → Literata, sans → Nunito Sans).
- A type scale per look (`--fs-small`, `--fs-ui`, `--fs-head` in `kit/looks.css`) for menus, settings, Files' hints and dialogs.
- Folders vs notes per look (end of `kit/looks.css`, with `:has(.name.folder)`), keeping a tag's colour on the name.
- The cog (`button.cog`) in every header; the ⋮ menu is Search commands…, six quick note items, then groups as submenus with ‹ Back (`menuItems`, `groupMenu` in `App.svelte`). Tests reach items through `tests/ui/more.ts` (`moreItem`), which looks in the submenus.

## 0.23.0 (8 Dec): his notes on 0.22.0

- **Icon:** CI ran `tauri icon` before `tauri android init`, so `gen/android` did not exist and the APK kept Tauri's template icon (checked in the 0.22.0 APK). `tauri icon` now runs after init; the adaptive icon's background is #EEF0F4.
- **Swipe from the Library:** `.library` had `overflow: auto`, so a Library a pixel too wide scrolled sideways and `ScreenStrip.blocked()` refused the swipe. `.library` is `overflow-x: hidden`, and `blocked()` ignores sideways overflow of 8 px or less.
- **Fonts:** every look has `write`, `headline` and `ui` options (`TEXT(...)` in `kit/looks.ts`), the same ten fonts each; `App.svelte` sets `--editor-font`, `--title-font` and `--font` inline. Settings › Look › Text says where each shows (`TEXT_WHERE`). Rivista's old headline values (serif, caps) fall back to Playfair.
- **Settings:** `ui.settingsPage`; the list of sections is cards (`SECTIONS`, colours `--sc0…5` per look in `kit/looks.css`); a section opens as its own page with a history entry, and `App.svelte`'s popstate closes the page first. Tests: `openSection()` in `tests/ui/more.ts`; leaving Settings from a section's page on the phone is two Backs.
- **Files:** rows in `--font` in every look; folders `--weight` 650 (750 at the top, a step larger), notes 400 with a 14 px icon; `data-depth` and a guide line per level. Rivista's serif rows, caps folders and italics are gone from the list.

## 0.24.0 (9 Dec): simpler menus

His notes on 0.23.0: screen names on top and the views at the bottom; section colours repeating (pointless); long pages and long lists; no preview of tag colours, cut names; "Just a tag" confusing; simplify every menu.

- Phone: `data-lk-nav="top"` always (the looks' `nav` option is gone); Files' `.vtabs` is a bottom bar on the phone (`order: 10`, end of `kit/looks.css`). The `tabNames` setting is no longer shown (names always).
- Settings: `SECTIONS` in `views/Settings.svelte` is five sections with tabs (`ui.settingsTab`); each tab's panel is `#set-<tab id>` (look, text, writing, language, goals, versions, tags, files, views, works, links, buttons, shortcuts, sync, general). `openSettings(at)` takes a tab id. Tests: `openSection()` in `tests/ui/more.ts`.
- `FilesSettings` has `part` (list, tags, views). Tags: one row per tag with its preview; one open at a time; the tag's kind (`works.store.setTagKind`) is chosen there. The old genre list showed every tag as Short stories because a `<select value>` was set before its options existed: options now carry `selected`.
- Files' row menu: Rename, Move, Star, Tags and colour…, Sort, then "New here ›" and "As writing ›" submenus with ‹ Back.

## 0.24.1 (9 Dec): the phone's bars, the window's buttons

- Files' bar of views on the phone: `barTabs` (four) and a More button (`restTabs` in a menu); the open view takes the fourth place when it is among the rest; never sideways. `.vtabs[data-all]` lists every view in order (tests: `openView`, `viewNames` in `tests/ui/more.ts`).
- The screen names: a full-width segmented bar in every look (end of `kit/looks.css`), the open one filled with `--accent-ink` (ink in Rivista).
- `settings.windowButtons` (system, left, right): `host.windowFrame()` sets the window's decorations; the app's own buttons in the laptop's top bar (`winCtl` in `App.svelte`), which is a `data-tauri-drag-region`. Capabilities: set-decorations, minimize, toggle-maximize, close, start-dragging.

## 0.25.0 (9 Dec): no sideways scrolling, Classic as its own look

His notes on 0.24.1: Pop's tiles and the laptop's views cut and scrolling sideways ("I want to avoid that... not necessarily all at once"); the filter and View cramped; Rivista's header crossing the divider; Classic still too like Obsidian.

- Files' row of views, every layout: `measureSlots` in `views/Files.svelte` counts the slots from the row's width (`SLOT` 60 px, at most 5 on the phone, 8 on the laptop, at least 3), then drops one while a name would be broken inside a word. `barTabs` holds the first ones (the open view always), `restTabs` go to More. No look scrolls it any more (`kit/looks.css`: the 0.21 "scrolls sideways" block replaced; a 0.24.2 laptop block gives every look icon over name in equal parts).
- The slim header: placeholder "Filter"; View is an icon and a label, the label hidden under 220 px (a container query on `.head`). The demo opens without his File Organizer toolbar with `?slim` (to see the slim header).
- Classic: the block at the end of `kit/looks.css` (`:root:not([data-look])`): `--cover*` per theme, the laptop's files `aside` takes the cover's tokens and a stitched edge; `--mark` colours the phone's open screen and view. Night (`kit/look.css`) is ink #141a26 with amber #e0a458.

## 0.26.0 (9 Dec): the views and the Library hub

His notes on 0.25.0 (views swapped into the last slot, the side-panel buttons, the small Library crumb) led to five rounds of mockups (canvas artifact cdd71d64…). His pick: laptop N (round 5), phone L (round 4) with "a limited number of views served and the rest under All views… drag drop… avoid pin icons… subtle categories", and "don't include Library in the same list as the other views".

- `state/views.svelte.ts`: the views (moved out of `Files.svelte`), each with a category (`CATS`: write, find, out, aside); `settings.viewOrder` (his order, ids) and `settings.served` (how many are a tap away on the phone, 4); `grouped`/`flat` for the laptop's switcher (never `main`); `describe()` and `scopeOf()` (a view's roots and tag filter, for the Library's overview).
- Phone, `Files.svelte`: `.vbar .vbig` (the open view, `data-all` lists every view), the sheet `.vsheet` (served + `.vallrow`), All views `.allv` (pointer drag on `.vhandle`, the line `.vline` between served and the rest, `views.move(id, to, serve)`). `main` is "Folders" on the phone, "Library" on the laptop.
- Laptop, `Files.svelte`: `.vsw .vswb` (Ctrl+G via `ui.wantViews`), the popover `.vsw-pop` with a filter, arrows and Enter; `.vout` leaves a view. Commands `go.views` (Mod+G), `go.view1…9` (Mod+1–9); the work's modes moved to Mod+Shift+1–4.
- `App.svelte`: `.libtab` first in the header (not `.tab`, so tab counts stay the notes'); the panel-left and panel-right buttons and the crumb are gone. The right column: `Library part="side"` on the Library screen (hidden under 1100 px), otherwise the panels, open by default beside a note (`panelOpen`), on other screens only when asked (`panelHere`). The panels' pills are the phone's; the laptop has `.pswb` (a menu, Ctrl+Shift+P `view.panelSwitch`, ← → step).
- `Library.svelte`: `part` (all, main, side), `scope`, `scopeName`, `scopeDesc`, `onall`.
- Tests: `openView`/`viewNames` in `tests/ui/more.ts` use the new controls; a phone drag test in `files.spec.ts`.

## 0.26.1 (9 Dec): fewer lines, a palette per look

His notes on 0.26.0: "too many lines make this visually confusing" (Rivista dark, Folders) and "tags getting the color palette of the theme first and foremost before custom colors".

- `kit/looks.css`, the 0.26.1 block at the end: no rule per row in Rivista (folders keep their weight and 44 px), no rule under Files' head, the filter's underline in `--line`, the header's rule a single `--line` hairline, no frame around the screen names, no line above the phone's big view button.
- `kit/looks.ts`: `palette` per look (six [name, hex]), `lookPalette()`, `nextPaletteColour()`. `FilesSettings.svelte` (tags) shows the look's colours in their own row first; `Appearance.svelte` lists them first; a tag made in either takes the next unused one.

## 0.26.2 (9 Dec): colours, tags, long press

His notes on 0.26.1: folders keep old colours; the colour panel's previews don't update and some options appear only after leaving; long press does nothing; tags belong under Look; a primary and a secondary accent per look; a larger palette that pairs well; tagging a folder should apply to everything inside (a setting for it).

- Long press: `kit/Menu.svelte`'s veil closed on the click that the lifted finger sends after a long press. It now closes only on a press that starts on the veil. Test: a real touch through CDP in `files.spec.ts`.
- `FilesSettings.svelte` (tags): rows are copies of the tags, taken again on `tagTick`, so a change shows at once; `setCat` changes the real tag by id. The page moved to Settings › Look › Colours and tags (`tags` tab of the `look` section; `openSection(page, "tags")`).
- Own colours: `OrganizerStore.ownColoured()` and `letTagsColour(paths)`; the page lists them and offers to take them away.
- `OrganizerStore.defaultExtend` (the app's `settings.fo.tagsPass`, default "all"); a tag's `extend` may now be "none" (kept in the file) to say nothing explicitly.
- `WorkStore.repairTagKinds()`: once (`settings.tagKindsFixed`), a stored "short" on a tag whose name guesses another kind is removed.
- `kit/looks.ts`: `secondaries` and `prefs.accent2` → `--accent-2`, `--accent-2-ink`, `--accent-2-soft` (`accent2Set`, set in `App.svelte` for every look); used by the Library's numbers, progress and banner, the week's bars, tag kinds and Files' kind labels. Palettes are ten colours each.

## 0.26.3 (9 Dec): long press, simpler settings

His notes on 0.26.2: long press worked once, then not (and the folder was not highlighted); settings have a million items, controls in colours outside the palette; the colour wheel is ugly; a dark accent swatch invisible on a dark page.

- Long press: the click the lifted finger sends can land on the menu that opened under it (a menu item!). `Files.svelte` sets `swallowNext` when a long press opens the menu; a capture listener on the window drops the next click, any new pointerdown clears it. `.item.menuon` marks the row whose menu is open.
- Settings: `kit/Toggle.svelte` (a switch on one line) for on/off settings; `.lab` short labels; `details.more` with rarer options per page; a look's options other than light or dark under "More of <look>". `kit/look.css` gives checkboxes, sliders and radios `accent-color: var(--accent)`.
- Colours: no conic colour wheels; `.anycol` "More colours" / "Any colour…"; swatches with a ring; Rivista's accent #1b1b1b replaced by #a86b12; `Appearance.svelte` offers the look's palette and his saved colours only.

## 0.27.0 (9 Dec): calmer settings

His notes on 0.26.3: Buttons (a size dropdown, checkbox, new-row and arrow buttons on every row, labels wrapping) and the screens' order still very chaotic; "File Organizer" nowhere in Settings; wants a General tab (language and other app settings) and the folder look settings under Look.

- `kit/SortList.svelte`: a list of icon + name rows; drag the grip (pointer capture, a slot line shows where it lands), Alt+↑/↓ on the focused row, a tap opens the row's `edit` snippet. Used by `ButtonsSettings.svelte` (part "buttons": four places as accordions, one open at a time; part "screens": a place per row). `kit/RowOrder.svelte` is gone.
- Settings sections: general (tabs general = App, language), look (look, text, tags, files = File Organizer), writing, works (views, works, links), keys (buttons, screens, shortcuts), vault (sync only). `openSettings("files")` (the file list's ⚙) now lands on Look › File Organizer. Tabs wrap (no sideways scrolling).
- `FilesSettings.svelte` part "list" is File Organizer: own-coloured items listed (tap opens `Appearance.svelte`), three row switches, folder order, the rest under More (including the folder-tag setting moved from Tags).
- No UI translation exists yet: the app's own words are English only; Language holds the writing languages.

## 0.27.1 (9 Dec): icons per look, steady rows, laptop fixes

His notes on 0.27.0: rows one line or two at random (tags wrapping, a date beside one name), notes not distinct; a None second accent; the Library tab not distinct and no way back to it from a view; "Racconti" cut to "Rac…"; folders not opening or closing; resizable side columns; a tab across the column divider; the panel menu narrower than its button and without icons; icons matching each look (asked since the first mockups); File Organizer should set any folder's looks; oval swatches.

- Icons: `kit/icon.ts` draws Lucide for Classic and Phosphor (MIT) for the others, fiume = regular, rivista = light, pop = duotone, from `kit/icons/<weight>.ts` (generated by `scripts/look-icons.mjs` from `@phosphor-icons/core`, a Lucide→Phosphor name map; loaded with the look). `setIconLook` (App.svelte) redraws every icon on screen. `story/dom.ts` uses `iconNode` too.
- Rows: a row with `sub` (Recent) is `.main.two`: `.l1` name and star, `.l2` sub and tags as `.mtag` (dot + name). Tree rows keep pills in one `.pills` group that never wraps.
- Filtered views: `open` is `{ has }`; while filtering, folders are open unless in `shut` (closed by hand); "Open or close all" works on `shut` there.
- `looks.ts` `accent2Set("none")`: `--accent-2*` from the text colours.
- Laptop: `.vsw-lib` row (swAt -1) in the switcher; `.vswb .vtn` capped at 22px, no Ctrl+G label; `.hleft` holds back, forward and the Library tab and is as wide as the file list (`bind:clientWidth`); `kit/Splitter.svelte` (role separator, drag, ←/→, Shift for big steps, Home/double-click resets) with `settings.colFiles`/`colSide`; `Menu.svelte` takes `width` and item `icon`.
- `FilesSettings` list part: every folder (chevrons), search for any note, each painted with `store.effective`, tap opens `Appearance`.
- `look.css`: `button.sw:not(.word), span.sw, button.acc` get `min-width: 0; aspect-ratio: 1` (the button minimum width made ovals).

## 0.27.2 (9 Dec): View menu, panels side by side, fitting columns

His notes on 0.27.1: the View menu overwhelming (17 items); a shortcut to size a column so nothing is cut; the Versions panel too busy (V16 seven times: an import run more than once); two or more panels side by side; a + and a shortcut for a new tab; too many bright lines in Rivista dark's Library.

- `Files.svelte` `viewItems`: sort and filter (with what is on in the keys column), Clear/Save only while filtering, open/close all, select; "New ›" and "More ›" are submenus with "‹ Back" (the ⋮ menu's convention; tests' `moreItem` walks them).
- `App.svelte`: `fitWidth` adds the widest shortfall of any element cut with … or clipped; `fitFiles`, `fitSide`, `fitExtra`; Splitter `onfit` (double-click, Enter); command view.fitColumns Mod+Alt+W.
- Panels beside: `settings.extraPanels` (names) and `colExtra`; `panelBody(tab, idx)` (idx -1 the first); `besideMenu`, `addBeside`, `closeBeside`; command view.panelBeside Mod+Alt+P.
- New tab: `go.newTab` Mod+T opens the Switcher with `newTab` (always a new tab); a + after the tabs.
- `Versions.svelte`: `.vrow`/`.vpick` rows; `groups` collapses versions with the same name, minute and text (×N); ⋯ › Remove the N identical copies.
- Rivista `--rule` is soft (#b8b1a3 light, #4a4640 dark); covers have no border.

## 0.27.3 (9 Dec): long press at its cause

His note: long press still works only the first time; a desktop equivalent; a stray "—" after a name.

- Cause: Android fires its own `contextmenu` for a long press (~400–500 ms). When our timer (480 ms) won, the menu's veil was under the finger and got that `contextmenu`, and `Menu.svelte` closed on any contextmenu. Now the veil closes only for a non-touch contextmenu on itself more than 700 ms after opening; `Files.svelte` `contextmenu()` ignores a touch one when the row's menu is already open, and cancels the pending timer otherwise. Test: files.spec "0.27.3, phone" dispatches that contextmenu during CDP touch presses.
- Laptop: a still mouse press of 600 ms opens the row's menu (`down()`), besides right-click, Menu key, Shift+F10.
- `.pills` wrap inside a one-line box (height 22px, overflow hidden), pills `flex: none`: a pill is whole or out of sight (Rivista's `— ` prefix showed alone).

## 0.27.4 (9 Dec): saving a view always reachable

His note: "The option to save a view is not there" (0.27.2 had put it under `filtering || sorts.length`).

- `Files.svelte` `saveView(x, y, fromView)`: with `org.hasFilter(filter)` it opens `saveMenu` (title now "Save as a view"); otherwise a short menu: nothing sorted yet, Sort first…, Filter by tags first…, A view of this folder… (`saveMenu`), From a folder, a tag or a search… (Settings › Views). Always in `viewItems`; his toolbar's save button calls it too.
- Also: `.chips` row shows a sort chip and a `.savev` pill; the Sort and Tags panels end in `saveRow()` (Done + Save as a view…); `.vsheet .vnewrow`, All views' `.vnew` and the switcher's `.vsw-new` call `saveView`.
- Test: files.spec "0.27.4: saving a view is always there".

## 0.28.0 (9 Dec): a round of his notes

- Files: `.sfind` on its own row under `.slim`; `settings.fo.layout` "list" | "grid" (`.list.grid`, one folder at a time via `gridAt`, `.gcrumb`, Backspace up). The `.chev` column is gone (folder / folder-open icon shows state), so siblings line up.
- Check.svelte: one finding at a time (`entries`, `at`, `.card` with context from `offsetOf`, keys ←/→/1–9/Enter/D), `settings.checkAll` for the list; kinds and Correct my spelling/grammar under the "More ›" fold.
- Works (`works.notesOf`): each top item has a role (chapter/notes/research/out): plan's notes, else `W.chapterNumber(name)`, else all; `guessRole` for research. `sortBy` number/name/own; drag (⠿) or Move up/down → `works.reorder` → `OrganizerStore.setOrder` (File Organizer Custom order, so Files and the Obsidian plugin agree). Roles and sortBy in `_works/<key>.md`. Table: chapters only; words: manuscript only. The work is no longer in the views list (`~work` row under the Library in the switcher, × closes; header × too); switching view or opening an outside note leaves the work.
- App: tab row aligned (libtab/newtab `align-self: flex-end`, one height; Classic's `.libtabs-bar` typo fixed); ⋯/⋮ are icons; `cog()` toggles Settings; `.edge` buttons bring back a closed file list or panel; `shownExtras` keeps the note ≥420px; panel "Today and next" (Library part="side"); `settings.todayOrder/todayHidden` + `TODAY_BLOCKS`, edited with SortList in Settings › Works; Week takes `show`.

## 0.28.1 (9 Dec): keyboard toolbar and block marks

- Editor.svelte: `.kb` no longer scrolls (his rule, and the swipe never reached it); icons only, 48px; `kbFit` from its width, the rest behind `.kbmore` which wraps a second row (`kbMore`).
- live.ts Chip: a block mark (`cm-chip-mark` / `-crossed`) reads "§ title" in the note's case (look.css); tapping it dispatches `wb-block`, and Editor.svelte shows a menu (what it is, See it in Plan, Move it on the board, Show the mark to edit it).

## 0.28.2 (9 Dec): top row aligned

- App.svelte: `:where(.tabs-bar > *, .tabs-bar .hleft > *)` sit at the bottom (the tabs' line); ghost buttons, crumbs and modes are 32px high, icon buttons 32×32 (his note: the forward arrow sat higher than the tabs).

## 0.29.1 (9 Dec): panels at the bottom, block ends

- His rules: minimise scrolling everywhere, never scroll sideways; frequent controls go near the bottom of the phone (Library/Files/Note/Panels headers stay on top); lists he uses often reorder by long-press drag.
- editor/live.ts: end chips carry the label of the mark they close ("Name §", right-aligned, `.cm-chip-end`); `blockLinesField` gives lines inside an outermost block `.cm-inblock` (soft inset accent rule).
- App.svelte: phone panels = `.pphone` (body + bottom `.pbar`); tabs fit `floor(width/68)` plus More; 450 ms hold then drag reorders, saved as `settings.panelOrder`.
- Editor.svelte: hide-keyboard button removed; spelling bar wraps and shows 3 suggestions. Versions.svelte: history summary in body text.
- Word long-press menu = Android's system selection menu; the app cannot reorder it.

## 0.29.2 (10 Dec): one design language

- His rule: one design language everywhere, top bars as bottom bars; any alternative goes in Settings, applied to all. Global classes in kit/look.css: `.bbar` (the bar) and `.bitem` (its items; `.on`/`.lead` = the open one). `settings.bars` ("quiet" | "bold") sets `data-bars` on the root. The screen strip (kit/ScreenStrip.svelte) is restyled to match at the end of kit/looks.css.
- kit/holdDrag.svelte.ts: long press then drag along a bar (`data-hold-id`); used by the keyboard toolbar (saves `iface.setKeyboard`).
- Files: phone header without the app name; grid tiles: `.main` no wrap, name clamped to 2 lines, pills/meta hidden, no fixed heights; `html { text-size-adjust: 100% }`.
- Launcher icon: `scripts/android-icons.mjs` (CI) adds aliases `<id>.Icon0…15` of MainActivity with vector icons (the dot in kit/launcherColours.json's colours); MainActivity loses LAUNCHER. The screen calls `launcher_icon` (lib.rs, writes `wb-icon` beside `wb-inbox`) with the nearest colour (kit/launcher.ts); MainActivity.onStop switches aliases and republishes the New note shortcut on the enabled alias.

## 0.29.3 (10 Dec): one bar layout, Settings search, WB icon

- His rule: he likes both bar layouts, but every bar follows one at a time. `settings.barLayout` ("tabs" | "one"): Files' views (`.vtrow` of `.vt` items + `.vopen` for the sheet) and the phone panels (`.pone` in "one") both follow it; Settings › Look › Design has Bars and Open item (not under More any more). Tests open the views sheet with `.vopen`.
- Settings search: `FIND` in Settings.svelte (label, tab, other words); a result opens the page/tab, opens a closed fold, scrolls to the setting and outlines it (`.found`).
- Launcher icon: the WB lettering of the Manifesto direction (Archivo 900, path baked into scripts/android-icons.mjs) white on `@color/wb_accent_N`. 0.29.2 did not switch on his phone: MainActivity now reads `wb-icon` from dataDir, filesDir or dataDir/files (newest), `launcher_icon` writes it beside wb-inbox and in Tauri's data folder, and the alias loop no longer stops at getActivityInfo. The accent used is the look's own (not the darkened screen value).

## 0.29.4 (10 Dec): WB on the desktop

- `app/src-tauri/icons/source.png` (every desktop icon and Android's fallback launcher icon, made by `tauri icon` in CI) is now the WB lettering, white on #1f5c3f in a rounded square. A static icon: only the phone's follows the accent.

## 0.29.5 (10 Dec): the Capolettera icon

- His pick of the nine on https://claude.ai/artifact/HxkiNTQxSM7TenFkZKsz23: R4 Capolettera. scripts/android-icons.mjs draws it (Playfair Display 800 W in the accent, Jost 600 B in ink, paths baked in) on `@color/wb_paper` (#FBF9F3), one `wb_mark_N` per accent; `app/src-tauri/icons/source.png` is the same on an ivory rounded card with the W in #1f5c3f (desktop and Android's base icon, so the install screen matches). CI's adaptive background is now #FBF9F3.

## 0.30.0 (10 Dec): a bigger, more adjustable interface (his UI feedback round)

- Interface size: `settings.uiScale` (0 Auto, else %), kit/uiScale.ts. Laptop: Tauri webview zoom (`core:webview:allow-set-webview-zoom`); Auto = 100% up to 1280 px wide, +50% of the extra up to 130%. Phone: the viewport tag (`width=screen/scale, initial-scale=scale`); MainActivity.onWebViewCreate turns `useWideViewPort` on so the WebView follows it (scripts/android-activity.mjs). Wry's Android zoom is a no-op, and textZoom is off because of text-size-adjust.
- Fonts: `settings.fontStyle[slot] = {w, i}` → `--ui-w` / `--title-w` / `--write-w` and `data-*-italic` (kit/look.css); folder names are `--ui-w + 250`. His fonts live in `_app/interface.md` `fonts` (kit/myFonts.ts): files in `_app/fonts/`, downloads from Google Fonts css2 (Latin subsets), or installed names; `looks.setMyFonts` puts them in every list.
- Text tools: views/TextTools.svelte, command `view.text` (Ctrl+Shift+T), Aa in the laptop note header; added once to the keyboard toolbar (`interface.added`). `==text==` is drawn (`.cm-hl`, `--hl` from `settings.highlight`) in editor/live.ts.
- One search style: `.wbfind` / `.wbres` / `.wbhint` in kit/look.css, used by Switcher, Palette, Settings, Files' filter, Go to a view, Find and Shortcuts.
- kit/Pick.svelte replaces every `<select>` (groups open one at a time when long).
- Folders' rows indent by margin (`--lm` per look), so a row's colour, frame and bar step in; the guide line is an `::after`. FO indent default 24 (18 is moved to 24 once).
- Laptop panel tabs follow `settings.barLayout` (`.pdtabs`); Folders toolbar has a "Use this toolbar in Folders" switch (`toolbars["main:off"]` keeps his arrangement).
- Shortcuts added (see RELEASE.md); a global `:focus-visible` ring.

## 0.31.0 (10 Dec): Edizione and Lettera (his picks from the look mockups)

- Rivista keeps its id (`rivista`, saved prefs carry over) and is restyled as R1 "Edizione": section hairlines only (no dotted rows), the quiet bar's open item underlined (`:not([data-bars="bold"])`, also `.bbar .bitem` and `.pdtabs`), `section.recent .card.pick:first-child` = Continue writing (accent-soft), works list default (`library` option now "A list of titles" first), round-2 tuned dark (bg #141413, paper #1c1c1a, text #ede7da, line #2a2926, rule #3d3a35). Round 2's other changes wait for his approval.
- New look `lettera` (kit/looks.ts, kit/looks.css end): @fontsource/courier-prime + special-elite (main.ts, FONTS `courier`, `elite`), Phosphor bold icons (scripts/look-icons.mjs now also writes kit/icons/bold.ts), `[`/`]` round the open bar item, folders uppercase, the Library's works as a counter-numbered contents list with a dotted leader (`strong::after`), red margin line as a background on `.note .scroll` (laptop, `--margin-red`).
- Library `.wprog`: words against `goal.words` from `works.counted` (each work home's last count, localStorage `wb.counted`).

## 0.32.0 (10 Dec): round 2 of Edizione and Lettera (approved by him)

- Markup shared by every look, shown only by these two (kit/looks.css end): Library `.ltoday` (words today, % of settings.dailyGoal, W.streak), Editor `.nfoot` (goal line after the text) and `.ndate` (Lettera: `place:`/`luogo:`/`ort:` property + the note's mtime), Files `.ico[data-num]` (chapterNo() in Files.svelte; the number replaces the icon via ::before).
- Lettera: phone margin line on `.note .scroll`, italic `.sub` metas, brackets on `.bbar .ptab.on`.

## 0.32.1 (10 Dec): the open note's marker, the shortcuts list

- He read Rivista's open-note edge (`.item.active` inset 3px accent) as a tag colour: the open row is now accent-soft + a bolder name in every look (kit/looks.css end); left edges (`.bar`) are tag/folder colours only.
- "Keyboard shortcuts…" ends the ⋮ menu (menuItems in App.svelte), and the laptop status line has a button for it (command `app.shortcuts`).

## 0.33.0 (11 Dec): the Look screen (his ask: pick a look, then change everything about it in one place, and see what each setting changes)

- Settings.svelte: the Look page's tabs are Look, Tags, File Organizer. `#set-look` = look cards, then `details.csec` sections (`lookSec`, one open at a time): Colours, Text and size (`#set-text`), Bars (`.pics` / `.picopt` / `.bdemo` pictures), More of the look (`LookOption.hint` says what each changes). `openPage("text")` opens Look with Text and size; goFound opens the section holding a found setting. tests/ui/more.ts openSection opens Colours for "look" and Text and size for "text".
- Files.svelte lookOf(): a bar passed down from a folder (`up.bar && up.accent === e.accent`) is not drawn again on rows inside it.

## 0.34.0 (11 Dec): the Library arranged his way

- settings.libraryOrder / libraryHidden, LIBRARY_SECTIONS + libraryOrder() + moveLibrarySection() (state/settings). Library.svelte renders sections in that order (each top element carries `data-sec`); a long press (450 ms) on a title lifts it, dragging shows `data-dropbefore`, release saves. Settings › Views and works › Works has the SortList ("Library").
- Shelves: CAP 4 (phone) / 8 (laptop); folderOf() finds the shelf's shared folder for "All N in Files ›" (App openFolder → reveal).
- Editor: the title is a growing `<textarea class="title">` (fitTitle); App whereOfNote() for the phone's note header.
- "Open its story" is unchanged here: its redesign is being mocked up elsewhere.

## 0.35.0 (11 Dec): the story's timeline and his flows

- core works/flows.ts: Flow (id, name, stages in his order, about, a note per stage), FLOWS (ready-made; "kind" = each kind's own), FLOW_STAGES, STAGE_ABOUT, cleanFlow(). WorkStore reads/writes `_works/_flows.md` ({ mine, default }) like `_tags.md`; setFlows().
- state/works: flows / mine / defaultFlow / flowOf(w) (a work's `flow`, else the default for novels, short stories and poems) / setFlow; modesOf() follows the flow's order. stageOf(w) (`stage` in the work's file, else Plan when nothing is planned, else Write) and setStage() (keeps `stageDays`).
- views/Story.svelte: the timeline (one stage open; Write: card + parts from notesOf(); Edit: revision step from the plan, comments placed in the note, listVersions; Submit/Publish run commands). Keyboard inside it (rows are `[data-tl]`); ui.storyAsk opens a stage and focuses it; ui.storyWhere feeds the status line.
- App: PanelTab "story" first (rank -1 unless he placed it), storyWork = the note's work or the open one; commands story.focus (Mod+Shift+S) and story.stage1–4 (Mod+Shift+1–4; work.mode1–4 kept without keys). chipText's `part` hides the chip for a part of a story; Editor shows `.partof` (onstory → openPanel("story")).
- views/FlowSettings.svelte in Settings › Views and works › Flow (FIND: "Flow for every story", "Your own flows").
- Tests: tests/ui/flow.spec.ts; frame/publish specs reach panels under More panels.

## 0.36.0 (11 Dec): stage tags and revision passes

- state/works: setStage keeps `stageFrom` (when each stage began) and starts a pass on entering Edit; `passes` [{n, name?, from}] in the work's file; passesOf() (a pass 1 from the day the stage before Edit ended when none is kept), startPass(), namePass(), tagOf(w, iso) (pass, else the stage whose stageDays covers the day, else the current stage; null with no dates).
- kit/StageTag + kit/TagFilter in Comments and Versions (ui.tagOnly shared by both); Story panel Edit: Passes list, "+ Start pass N" (addVersion "End of pass N"), inline name input.
- Round 8 mockups: https://claude.ai/artifact/ToujxiehYnCQzB52BfdBHb (he chose A; B, passes as flow stages, not built).

## 0.36.1 (11 Dec): comments one tap away

- state/interface: KEYBOARD_DEFAULT has note.comment after format.italic; NEW_KEYS adds it once to an existing arrangement (after Italic, else at the end).
- Editor: selectionMenu() on right-click inside a selection (laptop; spelling's menu wins on a misspelled word): Comment on the selection, Copy.

## 0.36.2 (13 Dec): shortcut groups that fold

- His ask: in Settings › Shortcuts the group names (Note, View…) did not stand out from the rows, and groups should fold.
- views/Shortcuts.svelte: each group is a bg-2 card with a header button (look icon, name 17px/650, count, › turning down; aria-expanded). Open: header in accent-soft, sticky under Settings' tabs (top 45px; the card uses overflow: clip so sticky works), rows on paper inside. All closed at first; which are open is kept while the app runs (module `kept`). Open all / Close all; a search opens every group with a match.
- tests/ui/frame.spec.ts: a fold test (laptop + phone); the Change test opens all first.

## 0.37.0 (13 Dec): zoom in a note

- His note: "in a note there's no way to zoom in/out to adjust the view (ctrl scroll and or another shortcut would be great)".
- kit/noteZoom.ts: settings.noteZoom (percent, 50–300, per device). App's style effect sets `--text-size` = textSize × zoom and scales `--line-width` with it, so the text, title and column grow together; textSize stays his chosen 100%. attachNoteZoom(window): Ctrl/Cmd+wheel over `.note, .cm-editor` (a notch = one step of ZOOM_STEPS, trackpad deltas smooth) and two-finger pinch (non-passive touchmove, snaps to 100% within ±4). onZoomShown feeds App's `.zoompill` (1.6 s, Reset).
- Commands note.zoomIn (Mod+Alt+=, Mod+Alt++, Mod+Alt+Shift+0 for an Italian "="), note.zoomOut (Mod+Alt+-), note.zoomReset (Mod+Alt+0), group View. note.textBigger/Smaller and app.uiAuto keep their commands without keys. Ctrl+=/- stay the interface size, Ctrl+0 the Library.
- TextTools (Aa): Zoom row (− n% +, the number resets). Icons zoom-in/zoom-out mapped to Phosphor magnifying-glass-plus/minus in scripts/look-icons.mjs.
- Test: tests/ui/writing.spec.ts "note zoom" (laptop wheel + keys + palette; phone synthetic two-finger touch).

## 0.37.1 (13 Dec): the side panel's tabs, separated, and how many show

- His note (laptop screenshot, Edizione dark): the panel tabs (Story, Versions, Comments, ⌄) were not separated enough, and where can he change how many are shown at once? There was no setting: the laptop fitted as many as the width allowed.
- App.svelte: laptop `.pdtab`s are separate slots: 6px apart and a faint tile (text 6%) when idle; Edizione and Lettera 10px apart with a faint short rule under each idle tab (looks.css), the open one as before. More sits at the end with "+N" and lists the hidden names in its tooltip. The fit now reserves room for the open tab's name (8px per letter + 52) and More (56).
- settings.panelTabs (0: as many as fit; 3–6): Settings › Look › Bars › "Panel tabs at once" (only with Bars: Side by side), phone and laptop, never more than fit. In the Settings search.
- The laptop's panel tabs now reorder by holding one and dragging (same settings.panelOrder as the phone).
- Phone fixes seen while checking every look: Lettera's [brackets] stacked over the open panel tab's icon and hid its name (now round the name); Edizione's and Lettera's phone panel names cut ("COMME…"), now tighter.

## 0.38.0 (13 Dec): the parts of the app, named

- His ask: a section in Settings that shows the right name for each part (with screenshots), and the names used consistently across the app.
- docs/NAMES.md is the list (one name per part, laptop and phone). kit/parts.ts holds the same names and texts; views/Parts.svelte is Settings › General › Parts (tab "parts", in the Settings search; command app.parts "Parts of the app…" in ⋮ › App): numbered spots over pictures, tap to mark, a picture opens large, Laptop/Phone pills.
- scripts/parts-shots.mjs takes the pictures (Rivista, demo vault, `vite preview` on 4173) into app/ui/src/assets/parts/*.jpg and parts.json (each part's spot in %). Rerun after a layout change.
- Renames: the laptop's main view is Folders (views.svelte.ts MAIN), FilesSettings' "Files" row too; "file list" → Files, "the panel"/"right column" → Panels in commands, edge buttons, splitters and hints; Settings › Buttons places "Top bar, laptop", "Header, phone", "Keyboard toolbar"; the laptop's More button is ⋮ with the title "More menu" (aria-label stays "More" for the tests).
- tests/ui/parts.spec.ts (the page on both devices, and a scan of labels for the old names); files/frame/phone specs updated for the new names.
- Not done: the pictures are in one look (Rivista light), not his current one. tests/ui/strip.spec.ts:180 (laptop panel switcher focus) already failed before this change.

## 0.38.1 (13 Dec): the fonts follow their settings

- His notes: folder names in Files stayed bold with Menus and lists at Light or Regular; "same for every other font, they're not really following the settings that closely".
- Cause: each font's weight/italic (settings.fontStyle) only set `--ui-w`/`--write-w`/`--title-w` on the body, the editor and a hand-kept list of title selectors; ~300 hard-coded weights and 33 italics in kit/*.css and components ignored them.
- app/fontRoles.ts, a PostCSS plugin in app/vite.config.ts: gives every rule a role (title if it uses var(--title-font) or styles .cm-h1–4, write if var(--editor-font) or .cm-/.tok-, else ui; a rule that only sets a weight takes the role of a rule naming the same thing anywhere in ui/src, by its last two selector parts) and rewrites `font-weight: N` → `var(--<role>-wt[-b], N)` (-b above 450), `font-style` → `var(--<role>-it, …)`, `font:` shorthands (either order, calc sizes) and font shorthands kept in :root variables (Rivista's --label); row fallbacks like `var(--weight, normal)` too. Title/writing rules that set no weight or style get twins guarded by `:root[data-title-weight]`/`[data-title-italic]`; rules that put an element back in the menus font get twins keeping it out of titles' italic.
- App.svelte sets the variables only when a weight/italic is chosen: ui wt=W, wt-b=W+200; titles W for both; writing W and max(700, W+300). editor/setup.ts: heading and strong weights use them. The hand-kept title list in look.css is gone; `:where(:root[data-ui-weight]) :where(h1–h6, strong, b, th, summary)` covers the browser's own bold.
- Checked with a script that dumps every text element's weight/style/font in all five looks (laptop + phone): identical to 0.38.0 with "Its own"; with Light/Bold/italic all follow except two minor spots (Classic's Library tab name and Pop's view switcher button inherit the title font but take the button's weight).

## 0.38.2 (13 Dec): icons on the first line, the note's name in Files' header

- His notes (phone screenshots): a wrapped name's folder icon sat between its two lines; the Files header's note name could take two lines and be bigger or more visible; the sync dot looked out of line.
- kit/looks.css: list rows (not grid) align their parts on the name's first baseline (`align-items: first baseline`, `flex-wrap: wrap` + `align-content: center` to keep the line centred in the row's min-height; `.main` flex-basis 0 so nothing wraps). The icon's first item is a zero-width character with the name's line height (`.ico:not([data-num])::before`; Edizione's/Lettera's chapter numbers already are text), so the icon box, whatever its size, is centred on the first line.
- App.svelte: `.fhead .fnt` title font 18px/600, two lines (line-clamp); › in the accent (`.fgo`); `header.bar button.icon > span { display: flex }` centres the header icons (the inline span left them ~3px high).
- scripts/parts-shots.mjs rerun for the new header.

## 0.39.0 (20 Dec): updates from inside the app

- His ask: the app pulls new builds from GitHub, so he no longer downloads and installs each APK by hand.
- `state/updates.svelte.ts`: reads GitHub's releases list (`/releases?per_page=10`, since every build is a pre-release and `/releases/latest` skips those), picks the newest release above this version that already has this device's file (`.apk`, `-setup.exe`, `.AppImage`; the release job runs before the Android and Desktop jobs upload, so a release without the file is skipped). Checked 4 s after start and on coming back (at most every 6 h), only in the app and with `settings.updateCheck` (default on). A found build shows a message with Update.
- Phone: `scripts/android-activity.mjs` adds `window.WBUpdater` (a `@JavascriptInterface` object on the WebView). `install(url)` accepts only this repository's release downloads, asks for "Install unknown apps" the first time (`REQUEST_INSTALL_PACKAGES`, `scripts/android-manifest.mjs`; resumes the download in `onResume` once allowed), streams the APK into a `PackageInstaller` session and commits it with a PendingIntent back to MainActivity (`com.writers.block.UPDATE`), which opens Android's confirm screen. `state()` gives phase, bytes and error; the page polls it every 0.5 s. It installs over because every APK is signed with the fixed test key and Tauri's versionCode grows with the version.
- Laptop: Update opens the file in the browser (no in-app installer on Windows/Linux yet: Tauri's updater plugin needs a signing key and a `latest.json` from CI).
- Settings › General › App › Updates: version, Check for updates / Update to X, status line and progress bar, the Look for updates switch; "Updates" in the Settings search.

### Not done or not tested

- The Kotlin compiles only in CI's Android build; the install flow has not run on a device. 0.39.1 follows to try it.
- Laptop installs are still by hand (the download is one click).

## 0.39.1 (20 Dec): a build to update to

- Only the version: the first release 0.39.0 can find and install, to try the update on his phone. CI's 0.39.0 APK was checked to carry REQUEST_INSTALL_PACKAGES and the `WBUpdater` bridge (`@JavascriptInterface` kept through minification).

## 0.40.0 (20 Dec): the laptop updates itself too

- His ask after 0.39.0: the Windows and Linux builds should download and install updates like the phone.
- `src-tauri/src/update.rs` (commands `update_kind`, `update_download`, `update_state`, `update_apply`): `update_kind` tells which release file fits this installation (`APPIMAGE` set → appimage; else Tauri's `bundle_type()` → deb / rpm; Windows → the NSIS setup; a dev build → none). The download runs in a thread with ureq (already built for wb-sync), only from this repository's release downloads and only the file that fits; a short download is refused. `update_apply`: Windows runs the setup with `/P /UPDATE` (passive, reopens the app, as Tauri's updater does) and exits; AppImage: written beside the old file, made executable, renamed over it, started, exit; deb/rpm: `pkexec dpkg -i` / `pkexec rpm -U`, then `app.restart()` (a refused password leaves it ready to retry).
- `state/updates.svelte.ts`: one bridge shape for both (the phone's `WBUpdater`, the laptop's commands); on the laptop, phase `ready` → the screen flushes notes and settings, then `update_apply`. A copy not installed from a release (kind none) still opens the file in the browser.
- Stop the update (his ask, 20 Dec): a button while downloading. Laptop `update_cancel` (an AtomicBool the loop checks per block; the part file is removed; a downloaded file waiting is dropped). Phone `WBUpdater.cancel()` (the loop throws, the PackageInstaller session is abandoned). Phase goes back to found. The Look for updates switch only stops checks, never a running download (his rule).
- No Tauri updater plugin: it needs a signing key kept as a CI secret and a `latest.json`; the files are taken over HTTPS from this repository's releases only, as on the phone.

### Not done or not tested

- Run only in CI's builds; the install on Windows and Fedora has not run yet. 0.40.1 follows to try it. macOS has no build.

## 0.40.1 (20 Dec): a build for the laptop to update to

- Only the version, so 0.40.0 on Windows and Linux has a release to install by itself. 0.40.0's Android, Windows and Linux builds passed CI.

## 0.41.0 (20 Dec): a guided first setup and a tour of the app

- His ask: update and refine the first setup and the tutorial, and guide people around the app after the setup. Before this the first run was one screen ("Choose the vault folder") and there was no tour.
- `views/Setup.svelte` replaces the welcome screen (shown while there is no vault, or the saved one fails to open; `?setup` shows it in the browser): 1. look + light or dark, applied at once (Classic maps to settings.theme, the others to lookPrefs.mode); 2. the vault: the folder at Documents/Vault opened if it is there (with its note count), else **made** (new Tauri command `make_folder`, create_dir_all), or any folder through FolderPicker; 3. ready: Show me around / Start writing. Controls at the bottom (his rule for the phone).
- `kit/Tour.svelte`: a generic tour over the real app: a veil with a lit hole round one element (box-shadow), a card with "n of N", dots, Back / Next (44px on the phone), End tour; the card goes under the part, else over it, else inside it; on the phone it keeps to the bottom. Each step's `before` moves the app (phone: `show(screen)`; laptop: the Library, Files shown, Panels opened); `when` drops stops that do not apply (Text tools with no note). Taps during a move are queued, not lost. Keys: → / Enter, ←, Esc; nothing else reaches the app.
- The steps live in App.svelte (`tourSteps`), titled with the names of `kit/parts.ts`. The Note and Panels stops open the newest note when none is open. On the phone a work's row is left first, so the tour walks Library · Files · Note · Panels.
- Started from the setup, the command `app.tour` (⋮ › App › Tour of the app, the palette), Settings › General › Parts (button; Settings search "tour"; via `ui.wantTour`). `settings.tourSeen`: an install from before 0.41.0 gets one message offering the tour.
- Test: `tests/ui/setup.spec.ts` (setup → tour to the end, both sizes; the tour from the command, Esc).

### Not done or not tested

- Only in the browser build and CI; the phone's real screens (safe areas, the keyboard) and `make_folder` on Android's shared storage have not run on his phone. The tour's texts and stops await his notes.

## 0.42.0 (20 Dec): five looks from real writing objects

- His ask (20 Dec): new polished themes inspired by real writing staples, precise and consistent rules (margins, corners, buttons, type hierarchy), light and dark for each. Round 1 mockups (https://claude.ai/artifact/DVbBHrKkxcXN8DC77XbLt3) were too alike and too generic; round 2 (https://claude.ai/artifact/23NvXXG6Mkra9AAYsjQx3Z) took each look from one named object. He approved round 2 and asked to build it and remove the old looks.
- `kit/looks.ts`: LOOKS = taccuino, rossa, stilo, quadretti, cristallo (names in the app carry no maker's name), each MODE + three fonts; `OLD_LOOKS` maps the old ids (classic→taccuino, rivista→stilo, lettera→rossa, fiume→cristallo, pop→quadretti); `settings.svelte.ts` moves the saved look on loading, Classic's Paper/Evening/Night becoming the new look's light/dark. Six bundled fonts added (FONTS now 18).
- Classic's special cases removed (App.svelte, Settings Colours, Setup, TextTools): every look sets `data-look`, light or dark is always the look's own setting; look.css's :root values remain the fallback.
- `kit/looks.css`: the old looks' rules removed (PostCSS pass); Edizione/Lettera's goal row, numbered chapters and goal line now apply to every look; the old looks' one-line File Organizer toolbar removed, so his rows show everywhere. New section at the end: shared "cover" tokens (`--cv*` top bars, `--cb*` bottom bars and status line, `--tab-bg/--tab-ink` open item, `--radius-s`), then each look's tokens (light and dark) and details from its object.
- Icons: Taccuino Lucide, Rossa Phosphor bold, Stilografica light, Quadretti regular, Cristallo duotone (`kit/icon.ts`).
- Tests: `looks.spec.ts` (the five, per-look settings, the move from an old look, fonts 18), `setup.spec.ts`, `app.spec.ts` (light/dark), `files.spec.ts` (colours from Taccuino's palette and page). Full chromium screen suite run: all pass but `strip.spec.ts:180` (Ctrl+Alt+arrows focus), which fails the same way on 0.41.0.

### Not done or not tested

- Not on his phone yet. The mockups' page-inside-the-cover frame for Taccuino and the grammar's exact type sizes were not carried into every screen (titles follow the look's fonts; sizes stay the app's). Plan, Map, Canvas and Publish only take the tokens.

## 0.42.1 (20 Dec): phone updates finish by themselves

- His test of 0.40.x: a download finished in the background never showed Android's prompt (he had to tap again on return), and after installing the app stayed closed.
- `scripts/android-activity.mjs`: the PackageInstaller answer now goes to a broadcast receiver on the application context (`PendingIntent.getBroadcast`, `RECEIVER_NOT_EXPORTED`), not to the activity (an activity cannot start from the background). In sight: "Update this app?" opens at once. Away: the confirm intent is kept (`updConfirm`), a notification "Update ready" is posted, and `onResume` opens the prompt. `UpdatedReceiver` (manifest, `MY_PACKAGE_REPLACED`, `scripts/android-manifest.mjs`) posts "Writer’s Block updated, tap to open" and tries to start MainActivity (blocked on most phones from the background; the notification is the fallback). `POST_NOTIFICATIONS` is asked when Update is tapped (Android 13+).

### Not done or not tested

- Compiled only in CI. Takes effect from the update after 0.42.1 (the build doing the installing is the one that matters).

## 0.42.2 (20 Dec): a build for 0.42.1 to update to

- Only the version, so 0.42.1's new install flow (prompt on return, notifications, reopen) can be tried. 0.42.1's APK was checked to carry POST_NOTIFICATIONS and UpdatedReceiver for MY_PACKAGE_REPLACED.

## 0.42.3 (20 Dec): his notes on the new looks

His notes from the phone (photos): Stilografica's three lines distracted and spacing was uneven; Taccuino's ribbon hung over a title; too many colours (folders did not match, Rossa's red too much); Quadretti's grid distracting and not lined up with anything; "what's the line at the end of a note?"; the open note's title on top of Files bloats the screen. He also said none of the five yet hits "clean but cozy and analog": a new round of mockups follows in its own canvas.

### Built
- Files (phone): the header row with the open note's name is gone; App.svelte passes `tail` (sync dot, cog, ⋮ in `.ftail`) to Files, which ends its toolbar with it (slim row, or the first of his own rows; a row of its own for special views). Tests reach ⋮ there via `:is(header, .ftail)`. `scripts/parts-shots.mjs` rerun.
- `kit/looks.css`: Stilografica one 1 px gold line; Taccuino ribbon 9 px; Rossa softer red, plain folder icons; Cristallo no facet lines or hexagons; Quadretti grid half strength, only on Files (17 px laptop / 21 px phone squares = half a row pitch, from 10 px 4 px) and the note's `.cm-content` (1lh squares); a tagged name mixes 35 % of its colour into the text colour in every look.
- Editor: the goal line at the end of a note shows only with a goal.

## 0.42.4 (20 Dec): updates that finish by themselves

- His test of 0.42.2: the question still waited for the app to be back, and the app stayed closed after the update (Android blocks starting an activity from the background).
- The exemption Android offers is "Display over other apps" (`SYSTEM_ALERT_WINDOW`; Xiaomi adds its own background pop-up permission). `WBUpdater.canReopen()` (`Settings.canDrawOverlays`) and `askReopen()` (MIUI's permission editor on Xiaomi/Redmi/POCO, else `ACTION_MANAGE_OVERLAY_PERMISSION`, else app details). With it, the install answer away from the app starts Android's confirm at once, and UpdatedReceiver's start after `MY_PACKAGE_REPLACED` reopens the app. The switch "Finish updates by themselves" in Settings › General › App › Updates shows the permission (read again each time the app comes back) and opens the page.
- The code went out first by mistake in a push without a version bump (it replaced 0.42.3's files); 0.42.4 is the same code under its own version.

### Not done or not tested

- Compiled only in CI; whether Xiaomi's background pop-up is needed besides the overlay permission depends on his phone. 0.42.5 follows as a dummy build to try it.

## 0.42.5 (20 Dec): a dummy build to update to

- Only the version (his ask: a dummy update to test). 0.42.4's APK was checked to carry SYSTEM_ALERT_WINDOW.

## 0.43.0 (20 Dec): round 3's looks

He found none of 0.42.0's five "clean but cozy and analog" and asked for new directions (round 3 canvas https://claude.ai/artifact/22HEmRieya9ozjAhyvXTJQ). He liked the directions, asked for pastel/subdued accents (no yellow, no blue), dropped Scrivania (a sheet on a desk) and asked for Taccuino reworked by the new rules instead, then to build them.

### Built
- `kit/looks.ts`: Lampada, Pagina, Schedario, Grafite, Taccuino (default Lampada); `OLD_LOOKS` moves rossa→lampada, stilo→pagina, quadretti→schedario, cristallo→grafite (and the looks before 0.42); `loadSettings` drops 0.42.0 Taccuino's dark accents. Fonts added: IBM Plex Serif, IBM Plex Mono, Instrument Serif, Spectral, Geist (23 in each list).
- `kit/looks.css`: each look's tokens (light and dark) and details: Lampada's glow and tiles, Pagina's small capitals and rubric open item, Schedario's folder tabs and heading lines, Grafite's uneven highlighter stroke and 40 px Library title, Taccuino's charcoal cover. No rule under the bars in any look. Icons: Lampada and Schedario Phosphor regular, Pagina and Grafite light, Taccuino Lucide.
- Tests: looks, setup, app, files specs updated for the new looks and colours; Parts pictures retaken (Lampada).

### Not done or not tested
- Mockup details not carried over: Lampada's floating bottom tray, Pagina's table-of-contents leaders and centred titles, Taccuino's page inside the cover with rounded corners on the phone.
- `strip.spec.ts:180` (Ctrl+Alt+arrows focus, laptop) still fails as it did before 0.42.

## 0.43.1 (20 Dec): a tidier Versions panel

His ask (with a phone screenshot of a long list): separate the versions more clearly, show only the last 5 and hide the rest under a tap.

### Built
- `views/Versions.svelte`: each version a soft tile (`--bg-2`, the look's radius, 6 px apart, more padding), no rules. Only the first 5 groups show; a quiet `.vmore` button toggles "Show N older versions" / "Show only the last 5" (resets on another note). The tag filter applies before the cap.
- Test: `long.spec.ts` "versions: only the last 5 show, the older ones under one tap".

### Not done or not tested
- The story's own Versions (Story panel) is unchanged.

## 0.43.2 (20 Dec): the toolbar back in Recent, the trash and the archive

His note: "the sorting and filters shouldn't disappear from the other Views" (Recent showed only an empty row after 0.42.3 took away the Files title row). Files' slim toolbar (View, list/grid, filter by name, then sync/Settings/⋮) now shows in Recent, the trash and the archive too (New note in Recent, no New buttons in the trash/archive); his own toolbar rows still show in the other views. Recent applies a sort picked in View (else newest first). Test: `files.spec.ts` Recent.

## 0.43.3 (20 Dec): the Keyboard toolbar in swipeable pages

His ask: the Keyboard toolbar should swipe left and right to reveal more options (his one exception to "no sideways scrolling": pages that snap, never free scrolling).

### Built

- `views/Editor.svelte`: the buttons are split into pages as wide as the bar (as many 52 px slots as fit, no ⋯ slot). A sideways move past 10 px is a swipe (own pointer handling, `touch-action: none`): the track follows the finger, past the ends only a quarter as far, and on release snaps to the next page past 20 % of the width or after a quick flick. Dots under the buttons (`Buttons, page N of M`, tap to jump); pages out of sight are `inert` + `aria-hidden`. Back to page 1 for a new note or when the keyboard comes up. Touches between buttons no longer blur the editor. Hold and drag reorders within the page.
- Tests: `phone.spec.ts` (a swipe moves exactly one page, presses nothing; `kbFind` goes through the pages), `story.spec.ts` (Make block through the pages). A real touch swipe (CDP touch events) checked by hand at 390 px.

### Not done or not tested

- On his phone.

## 0.44.0 (20 Dec): note tabs on the phone, a browser's tabs everywhere

His ask: "multiple tabs in note view, to open multiple notes at once, like Obsidian or Firefox". The laptop already had note tabs (+, Ctrl+T, Ctrl+click, middle click, Ctrl+Tab); the phone only showed a count when two were open, with a plain menu and no way to close or add one.

### Built
- `views/Tabs.svelte`: the Note tabs list (a Dialog: bottom sheet on the phone, centred on the laptop). Rows = name + folder (and Unsaved/Not saved yet); the open note soft-filled and bolder; tap shows; × or a swipe left closes; hold and drag moves; keys ↑ ↓, Enter, Delete, Alt+↑ ↓. Bottom: New tab (Switcher in tab mode), Close the others, Reopen.
- Phone: the note's Header shows the tab count (`.tabcount`, a rounded square with the number) whenever a note is open; a second tap closes the list. `go.newTab` now applies on the phone too.
- Laptop: tabs drag to a new place (pointer, 6 px threshold); right click / Shift+F10 opens the tab's menu (Close, Close the other tabs, Close the tabs to the right, Reopen the closed tab, Open beside, All note tabs…); Alt+← / → moves the focused tab; Delete closes it; the ⌄ of a full row opens the list.
- `state/workspace`: `moveTab`, `closeOthers`, `closeAfter`, `closedTabs` (last 20, cleared with another vault) and `reopenClosed`; `closeTab(path, keep)` (a note replaced in its tab is not "closed").
- Commands: `tabs.all` (All note tabs…), `tabs.reopen` (Reopen the closed tab, Ctrl+Alt+Shift+T: Ctrl+Shift+T is Text tools), `tabs.closeOthers`.
- Setting `newTabs` (Settings › General › App › Notes open in a new tab, off by default; in the settings search).
- Tests: `tests/ui/tabs.spec.ts` (phone list, swipe, reopen, reload; laptop drag, menu, key, list; the switch on both).

### Not done or not tested
- Not tried on his phone. No swipe between tabs on the Note screen itself (sideways swipes already change screens). Parts pictures not retaken (the count shows only with a note open).


## 0.44.1 (20 Dec): the tour's card stays in one place

- His note on 0.41.0's tour (laptop, Windows): the buttons jumped about from stop to stop, and he wanted keys to go forward, back and end. The card (kit/Tour.svelte) is now fixed at the bottom middle with a fixed height (text scrolls inside if long), above the laptop's Status line and the phone's bottom bars, so End tour / Back / Next never move. The keys (→ ↓ Enter, ← ↑ Backspace, Esc; they already worked) are now shown on the buttons on the laptop. tests/ui/setup.spec.ts checks that Next stays put and the keys.


## 0.45.0 (20 Dec): legibility and less friction

His note, with a screenshot of the app beside Obsidian: "See how Obsidian is much more legible? Not only the text/bg contrast, but also how big the text is, UI and notes as well. Also adding a new note is much simpler, it opens to a screen with multi choice and if new note is selected it simply creates an empty one. Removing friction is the name of the game. Check the app for other unnecessary friction."

### Built
- Text size: `app/fontRoles.ts` now also rewrites every fixed `font-size: Npx` (and the size in a `font:` shorthand, and the `--fs-*` steps) to `calc(Npx * var(--<role>-k, 1))`. App.svelte sets `--ui-k` / `--title-k` = Menu text size (settings.menuText, default 110%) × the font's lift, `--write-k` = the writing font's lift, and multiplies `--text-size` by it. `kit/looks.ts` `fontLift(id)`: x-height brought up to 0.48, at most +18% (EB Garamond, Cormorant, Courier, Spectral, Instrument Serif, Newsreader…); his own fonts get none. Settings › Look › Text and size › Menu text size (85–150%, Usual), in the settings search.
- Contrast: in all five looks (light and dark) `--text` moved 25% to black (light) / 35% to white (dark), `--muted` / `--faint` 30% towards the text, same for the bars' `--cv-ink(2)` / `--cb-ink(2)`. Muted text is now 6.9–8.4:1 on the page (was 5.2–6.3).
- New tab: `views/NewTab.svelte` (choices New note, New quick note, New canvas, New board in columns, Open a note… (`go.openInTab`), five latest notes not open; ↑ ↓, Enter, Esc). `ws.blankTab`: + / Ctrl+T / the phone's New tab set it; the Editor shows the choices instead of the note (also with nothing open, replacing "No note open"); a "New tab" tab on the laptop row with ×; the phone Header says New tab; `openNote` clears it.
- Friction: New note in the Library header (primary; New work… secondary) and in the phone's Note tabs list.
- Tests: tabs.spec.ts (new tab choices on both, phone New note); strip.spec.ts and app.spec.ts follow the changes.

### Friction looked at, not changed
- New note already made an empty Untitled note with the title selected (Enter goes to the text); deleting goes to the trash without a question (only Empty the trash and deleting a version or a submission ask). Left as they are.

### Not done or not tested
- Not tried on his phone or Windows. Inline `style=` sizes in components are not scaled. writing.spec.ts:88 ("All open notes", renamed All note tabs in 0.44.0) and strip.spec.ts:180 already failed before.

## 0.45.1 (21 Dec): bigger controls at the top and bottom

- His note on 0.45.0 (phone screenshot): "the elements at the top and bottom are still too small, especially the controls for new folders/files and the view tab; folders are now fine". Icons had fixed width/height attributes, so 0.45.0's scaling missed them: `kit/icon.ts` now sizes every icon `calc(Npx * var(--icon-k, 1))`; App.svelte sets `--icon-k` = Menu text size × 1.15 on the phone. Files' slim toolbar buttons are 44 px on the phone and View's label uses `--fs-ui`; phone Screen row names 16 px / 42 px high, the views bar's big button 17 px, `.bitem` 14 px on the phone (end of kit/looks.css). His own File Organizer toolbar (`.tb`) resets `--icon-k` to 1 (his picked sizes).

## 0.45.2 (21 Dec): roomier Folders, whole grid names, the toolbar on a side

- His notes on 0.45.1: more space between the screen's left edge and the folders and between a folder and its colour bar; names cut in the grid; and an option to put the New note / New folder row on either side, vertically.
- Files rows (list): `--row-pad` 12 px (16 on the phone), gap 8/10 px, phone margins 8 px (`--lm`), `.ico` width follows `--icon-k`. Grid: `.l1`/`.main` are blocks that never clip; the name clamps at 3 lines (0.88em).
- `settings.filesBar` "top" | "left" | "right" (Settings › Buttons and keys › Buttons › Folders toolbar › Where it sits, shown when his own toolbar is off; in the settings search). Files.svelte `.side-l` / `.side-r`: the slim row becomes an absolute column (48 px × icon-k) beside the list, the rest shifted by `--sidew`; the head's container query is turned off there so the column can escape it.

## 0.47.1 (21 Dec): Back that works on the phone, the logo on the W

- 0.46.2's OnBackPressedCallback never ran: Tauri's app plugin registers its own Back callback later (it wins) and, with no page listener, goes back only if the WebView canGoBack (false: pushState entries without a tap are skippable) and otherwise finishes the activity. Now App.svelte listens with `onBackButtonPress` (@tauri-apps/api/app; capabilities add core:app:allow-register-listener/remove-listener) and runs `appBack()`: close menu/palette/tabs sheet/sync sheet, else `history.back()` with a by-hand step if no popstate comes, else `window.WBApp.leave()` (moveTaskToBack, scripts/android-activity.mjs).
- kit/wbMark.ts: the icon's W and B paths (from scripts/android-icons.mjs) drawn in `.appbtn` and Settings › About.

## 0.47.0 (21 Dec): one app button (his pick B), the note's ⋯, Settings › About

- Mockups https://claude.ai/artifact/B66nBXfjSa6JEfNuqP2cmw; he picked B (one app button), with the sync dot on it, then asked what the ⋮ groups even do: he approved keeping only what has no other home on the phone.
- App.svelte `appButtons` = `.appbtn` (W in the title font, `.adot` in the sync's colour); `appMenu()`: Sync line (opens the Sync sheet), Settings, tools.import, app.tour, Every command… (the palette). `phoneNoteMenu()` from `.nmenu` (⋯) in the phone note header: NOTE_MENU + NOTE_MENU_2 + note.trash. The laptop keeps ⋮ (`noteMenu`) as it was.
- Settings: section `about` (last): version/os/arch + the Updates block (moved from General › App); FIND "Updates" points there; tests/ui/more.ts SECTION has about.
- Tests: `.strip .send .appbtn` replaces the phone's More; `moreItem` falls back to Every command… (palette) on the phone. Tour step and parts (more), NAMES.md updated; Parts pictures retaken.

## 0.46.2 (21 Dec): grid rows, Android Back

- His phone, Poesie in grid: rows squeezed to fit the list's height (the tiles had `min-height: 0 !important`), tiles piled up; also why three-line names ran into the next row in 0.46.1 and were sliced in 0.46.0. `.list.grid` now has `grid-auto-rows: max-content` and tiles `min-height: max-content`. (The demo folders were too few to fill the list, so the tests never saw it: test with a full folder.)
- Back closed the app: scripts/android-activity.mjs adds an OnBackPressedCallback: `webView.goBack()` while it can (the app's pushState history), else `moveTaskToBack(true)`.

## 0.46.1 (21 Dec): his notes on 0.46.0

- Grid names sliced on his phone (third report) while whole in Chromium: Android's font size reached the WebView as text zoom, applied after layout. scripts/android-activity.mjs now sets textZoom 100 and passes the old value as `window.WBFont.scale()`; App.svelte `sysFont` multiplies --ui-k/--title-k/--write-k/--text-size by it (not --icon-k). Grid tiles no longer clip (overflow visible); grid names one size (looks.css).
- Library header: `.lacts` holds New note / New work (book-plus), nowrap, a row of two under the title on the phone; button icons inline-flex centred.
- Folders toolbar: `.tbtn` flex 1 1 auto (same extra room each, so even gaps); sizes only change the icon.
- ⋮: QUICK items only when the note is on screen (`here === noteScreen` / `screen === "note"`); else the Note group reads "Notes ›".

## 0.46.0 (21 Dec): pictures in Buttons and keys

- His note: "the whole section for keys and buttons and toolbars is very confusing as to what changes what and where… add visual cues, like stylized mockups showing the button or buttons you are about to change and the layout you just selected updating".
- New `kit/PlaceMock.svelte`: a stylised phone or laptop drawn from the live settings, the place being arranged lit in the accent (`spot`: files, header, topbar, keyboard, screens), the button being edited ringed (`hl`), the Folders toolbar on top or a side (`side`). ButtonsSettings shows it at the top of every place (the Folders toolbar on the device in use) and every Screens row; the old toolbar `.preview` is gone. Titles "Laptop top bar", "Phone note header"; hints say where the buttons sit.
- Tests: frame.spec Settings › Buttons checks `.mock .tbar.lit`, `.mock .mi.hl` and `.mock .lbar.lit`.

## 0.45.3 (21 Dec): one Folders toolbar; Settings and sync in the Screen row

- His notes on 0.45.2: grid names still cut; the top controls misaligned; Settings and sync don't belong in a toolbar meant for views and new files; "why does the toolbar change?" (the slim row vs his File Organizer toolbar behind a switch, and Where it sits vanishing when the switch was on); Parts' numbers too big.
- One toolbar: core `organizer/toolbar.ts` gained the buttons `grid` (List or grid) and `view` (View); with nothing saved only New note, New folder, List or grid and View are on (`FIRST_ON`); a saved arrangement gets them appended, on. Files.svelte always draws the arranged toolbar (`.tbs` › `.tb` rows; the slim row is only a fallback without the organizer store); Recent drops New folder, the trash and the archive New note and New folder; the filter by name row shows unless the toolbar has Filter by name. ButtonsSettings: the switch is gone; Where it sits (settings.filesBar) always shown; the side column works for `.tbs`.
- Phone: `ScreenStrip` takes an `end` snippet: App.svelte's `appButtons` (SyncDot, Settings, More) end the Screen row; removed from the Files tail, the Library header, a work's header and the note's header. Names 15 px with tight padding when the row has them. Tour steps and kit/parts.ts / docs/NAMES.md updated; Parts pictures retaken (scripts/parts-shots.mjs).
- Grid names: block layout, full wrap (no clamp). `.sbtn > span` inline-flex centred (icons sat 3–4 px high). Parts: `.spot` font-size !important (the phone's button text size swelled the numbers).
- Tests: the More menu is `.strip .send button[aria-label=More]` on the phone; frame/files/phone specs follow the one toolbar.

## 0.47.2 (21 Dec): List or grid in the View menu only

His note: "Grid/list can just live in the view menu". The Folders toolbar's List or grid button is off by default
(`FIRST_ON` = note, folder, view in `packages/core/src/organizer/toolbar.ts`; a saved arrangement no longer gets it
switched on when it is added), and the slim row of Recent, the trash and the archive drops it. View › Show as a grid /
Show as a list does it. Next: his ask for an easier way to arrange the toolbar and the View menu (mockups first).

## 0.48.0 (21 Dec): Toolbar and View, one list in three shelves

His ask: an easier, more intuitive way to arrange what is on the Folders toolbar and what lives in View. Four mockups
(https://claude.ai/artifact/F25DKBwaU2UmZtNQqcmBt8); he picked B. `kit/ArrangeToolbar.svelte` (a Dialog): the toolbar
drawn on top (its rows), then every button under On the toolbar / In the View menu / Hidden. Drag by the grip across a
heading, a tap moves one shelf along, Alt+↑/↓ on the keyboard; View never leaves the toolbar. Opened by a 550 ms hold
(or right click) on the Folders toolbar, View › Arrange the toolbar…, and Settings › Buttons and keys › Folders toolbar.
Model: `ToolbarItem.hide` (core types + parseToolbars) marks a View menu item that is hidden; core `IN_VIEW` lists the
buttons that are also View menu items. Files' View menu leaves out every item whose button is on the toolbar or hidden.
Tests: `tests/ui/arrange.spec.ts`.
