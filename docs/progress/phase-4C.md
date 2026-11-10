# What was built in Phase 4C: the Library and works

Nov 10, 2026 · @Tom

The record of Phase 4C: what was built, how it was tested, and what was left. What the phase is for and its exit test are in `PHASES.md`; how the app is organised is in `APP_DESIGN.md` (sections 3–5, decisions 12 and 13).

**Decision 13, his answer (10 Nov): B, genre tags.** His genre tags say what kind of writing something is (Racconti holds short stories, Poesie poems, Romanzo is a novel). Every other tag stays a plain tag: it sorts and colours his files and never changes the screens.

## 0.10.0 (10 Nov): works, the Library, modes, the phone's rows

### Built

- **Works** (`packages/core/src/works/`). A folder or note is a work from, in this order:
  1. its own file, `_works/<key>.md` (named as `_planner` names plans; a note work ends " · note");
  2. a Story Planner plan, so every story he planned in Obsidian is a work on the first open;
  3. a genre tag on the folder or note itself;
  4. a genre tag for a note kind (Short story, Poem) on the folder above: each note right inside it is a work, and a story kept as a folder with a note of its own name ("Il faro/Il faro.md", Obsidian's folder note) is that note. A folder kind (Novel, Collection, Notes) is not passed down: a novel's notes are its chapters.
  - Nothing is written for 2–4 until he changes something. `{"kind": "none"}` says "not a work", whatever a plan or tag would say.
  - Unknown kinds are kept as written, with Write only. The plan reader keeps a kind it does not know (`keptKind`) instead of turning it into "novel".
  - `_works` files follow renames and moves. Sync merges them by fields, like every `_folder` data file (no Rust change).
- **Genre tags** (`_works/_tags.md`): a tag's name is guessed (Italian, English, German: Racconti, Poesie, Romanzo, Raccolte…) until he sets it. **Settings › Works** lists only the genre tags, each with its kind and **Just a tag**, and **Make a tag a genre tag…** for the others.
- **Words per day**, per device, in `_stats/<device>.md` (all notes and per work), written a few seconds after typing; the week, the streak and the heatmap add every device's files.
- **The Library** (laptop: ⌂ in the top bar, Ctrl/Cmd+0; phone: the first screen of the row, where the app now opens): pick up where you left off, today's words, **New work…**, shelves by kind ("genre Racconti" under each card that came from a tag), out in the world (Submissions' summary and the accepted-elsewhere banner, opening the Submissions tab), this week, everything else.
- **New work…**: kind, name, where; a novel is a folder with a first chapter and a `Bible` folder, a short story or a poem one note; chapter names follow his first language.
- **A work's home and binder**: title, kind, premise, Continue writing, progress (words against the work's goal and date, chapters by their `status` property), revision step, its submissions, this week with **Sprint 15 / 25 min**. The binder lists a novel's notes (chapters in the plan's order) with New chapter; a one-note story shows its text and sections. Laptop: the home in the centre, the binder as the **Work** tab, first on the left. Phone: one Binder screen.
- **Modes** in the laptop's top bar (Library › work › Plan · Write · Edit · Submit, Order for collections; Ctrl/Cmd+1…4). In Plan, a small Plan · Map switch. Story Planner's own header (Story, kinds, Plan ⇄ Map ⇄ Edit) gives way to them inside a work; its Versions button stays. Publish is hidden until Phase 6.
- **The phone**: one row per mode, at most four names (Plan: Binder · Plan · Map · Panels; Write: Binder · Note · Panels; Edit: Binder · Manuscript · Board · Panels, with Board and Revision on one screen; Submit: Binder · Note · Submissions; outside a work: Library · Files · Note · Panels). **Settings › Screens** has a row per mode. The story's versions open over the row, as Settings does. **One header shape**: ‹ inside a work, the title with **the chip** under it ("Just a note · Make it a story…", "Short story · Open its story", "Short story · Write ⌄" with the modes, Kind…, Its home), ⋮.
- **The Plan tab** beside Submissions (Settings › Files and tags can hide or move it): **Plan a story** (this note, another note, a folder, a new story; then its kind) and the works that can be planned.
- **Plan this story…** asks the kind for a plain note; on a note of a work it opens the work. File list menu: **This is a work…** (the kinds), **Kind…**, **Open the work**, **Not a work any more** (only the app's file goes, never the text or the plan).
- **Poem mode** is always on in a poem work, not only in a poem story.
- **Fixed:** the icon action redrew an unchanged icon, and an SVG swapped under a finger ended the touch, so a drag in the file list could stop dead on the phone.
- **Tests run here:** core 105 (Node; 9 new in `test/works.test.ts`: tags to kinds, the folder note, precedence, `none`, unknown kinds, modes, the store and renames, guesses in three languages, words per day and streaks, templates, the plan's kept kind); screen tests 126 in Chromium at laptop and phone size, 6 new (`tests/ui/works.spec.ts`), the older ones moved to the modes and the rows per mode. WebKit runs in CI.

### Not done or not tested

- **Not on his devices.** Above all: his own genre tags (are Racconti, Poesie and Romanzo his names, and does the folder-note rule fit his story folders?), the phone opening on the Library, and the rows per mode.
- **The typed boundary with `tauri-specta`**: not started. 4C added no Rust commands (works, stats and genre tags are vault files through the Platform), so it moves to Phase 5, whose index brings new ones.
- **From the phase still to do:** Publish (Phase 6); the consistency fixes 10 (the sync button stays in the phone's header until the phone has a status line) and 11 (one pill shape per job, only partly); a work's cover; the "Archived" shelf; Import… (Phase 6); the binder's chapter status and synopsis columns (Phase 6).
- The works' word counts on the home are read from the notes when it opens (up to 400 notes); a novel larger than that shows a partial count.
- A collection's pieces opened from the collection do not yet show the collection's modes (decision 9).
