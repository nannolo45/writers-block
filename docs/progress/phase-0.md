# What was built in Phase 0: decisions, skeleton, spikes

Nov 9, 2026 · @Tom

The record of Phase 0: what was built, how it was tested, and what was left. What the phase is for and its exit test are in `PHASES.md`; the plan as a whole is in `PLAN.md`.

## What was done (9 Nov)

### Done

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
