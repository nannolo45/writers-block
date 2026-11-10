# What was built in Phase 3: writing tools

Nov 9, 2026 · @Tom

The record of Phase 3: what was built, how it was tested, and what was left. What the phase is for and its exit test are in `PHASES.md`; the plan as a whole is in `PLAN.md`.

## 0.3.0 (9 Nov): the screen strip

### Built

- **`kit/ScreenStrip.svelte`**: a row of screens, all kept built (the note keeps its text, cursor and scroll while hidden). A sideways move of more than 10 px, more across than down, within 350 ms of touching, becomes a swipe: the screen follows the finger, a quarter of the width or a flick moves one screen, the ends stretch and come back. Not a swipe: a start within 28 px of either edge (Android's back gesture), anything with `touch-action: none` or `data-no-swipe` (the Map and the board in Phase 7), text fields, something that scrolls sideways, selected text, a long press. The row of names on top (small uppercase, the current one filled) always swipes, and a tap jumps. At rest no screen has a transform, so menus and the toolbar above the keyboard stay where they belong.
- **The phone**: Files · Note · Panels. Panels has History and Sync as tabs. Settings opens over the row. Back walks back along the screens visited; swiping back to a screen already visited goes back to it, so Back never repeats one.
- **The laptop**: History and Sync open in a panel beside the note (they used to replace it); the ⟳ button opens and closes it at Sync; Ctrl/Cmd+Alt+← / → move between the file list, the note and the panel.
- **Tests run here** (Chromium, laptop and phone): 38 screen tests, 6 of them new (`tests/ui/strip.spec.ts`), with real touches sent through Chromium's own gesture handling: swiping each way and at the ends, Back after swiping, tapping names, the note's text and cursor kept, and what is not a swipe (up and down, the edge, a long press, selected text, the title, a `touch-action: none` area, which the row of names still swipes past); the laptop's columns and shortcuts. WebKit could not be downloaded here; CI ran all four (Chromium and WebKit, laptop and phone): 76 passed, WebKit's swipes sent as pointer events instead of real touches.

### Not done or not tested

- **Not on his phone yet**: how the swipe feels, and whether Android's WebView ever takes a sideways move for itself (it should not: the screens allow only up and down to the browser).
- The order of the rows in Settings and the story's row: both in Phase 7 (his answers of 9 Nov).

## 0.3.1 (9 Nov): his notes on 0.3.0

He tried 0.3.0 on the laptop and passed all the sync tests in `RELEASE.md` on his devices (both edits kept, the same words marked with a version, a story block moved against an edit, deletion to `_trash`, Repair). His notes, all done: a click opens a note in the same tab (Ctrl/Cmd+click, a middle click or "Open in a new tab" for a new tab; new notes get their own tab); tabs shrink, then scroll with the wheel, the open one always in sight, ⌄ lists them all (the × had slipped to the middle of each tab); the keyboard works in the file list (↑ ↓ → ← Enter F2) and on the panel's tabs (← →); **focus mode** (Ctrl/Cmd+Shift+Enter, Esc or Back to leave: only the text, the paragraph or sentence being written bright) and **typewriter mode** (`editor/tools.ts`); and the places sync could not merge are drawn with each device's name in its own colour (Laptop blue, Phone orange; never two alike in one place) and **Keep** on each side, "n to choose" jumping to the next. The file still holds the plain `⟦…⟧`, so Obsidian shows it as before.

## 0.4.0 (9 Nov): the writing tools

### Built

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

### Not done or not tested

- **Not on his devices**: above all the spelling with his real notes (false alarms on names and Italian forms), typography with Gboard on the phone (it may send quotes in ways the editor does not see as typing), and paste from his Word.
- **Spelling runs on the screen's side** asking Rust for the visible lines only; "Check my note" on a long novel chapter has not been timed (section 9 says to move it to a Web Worker if it is slow).
- **Find in all notes** is a plain scan; the index of Phase 5 makes it instant and accent-insensitive.
- **Phase 3's exit test** is his: his spelling and grammar cases pass, and he writes a chapter in the app.
