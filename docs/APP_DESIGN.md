# Writer’s Block: how the app is organised

Nov 10, 2026 · @Tom · **Agreed 10 Nov; Phase 4B built the same day (0.9.0, 0.9.1), Phase 4C's first delivery too (0.10.0).** His answers to the decisions are in section 11, and the sections below follow them. **Revised the same day** after his 0.9.0 phone screenshots: the strip's title line and planning's way in (decisions 11 and 12), the consistency fixes (section 9.4), and decision 13 (genre tags say the kind; other tags stay plain tags).

This doc decides **where every feature lives and how the features fit together**: the model (Library, works, notes), the screen and its regions, the modes of each kind of work, what stays in sight and what moves to menus and shortcuts, the comfier look, and the order of the remaining work. It comes from three rounds of mockups (the canvas "Writer’s Block — layouts", 9–10 Nov) and his notes on them:

- He wants his Obsidian setup, cleaned up.
- He liked the chapters and story elements, the book preview and the rooms.
- Publish should be a phase after Plan, Write and Edit.
- Chapters and a story bible only make sense for a novel.
- He wants Scrivener's clear kinds of project without juggling folders: one place for everything.
- He wants a comfier, less techy look.
- He wants a canvas, and he likes the board of cards in columns.

How it relates to the other docs:

- **`DESIGN.md`** stays the reference for **what each module does** (File Organizer, sync, versions, comments, export…) and for the UI rules learned from the plugins. Where it says where something sits on screen, this doc wins.
- **`PLAN.md`** stays the plan of work, with its phases in **`PHASES.md`**. The remaining phases are rewritten from this doc (section 10).
- **`APP_BRIEF.md`** and **`specs/STORY_PLANNER_2.md`** are unchanged. Story Planner's screens move into the modes described here; their behaviour stays as specified.

## 1. In one page

- **Three levels, one question each.**
  - **Library:** which work? Every work and every file stays in one vault, with one search.
  - **Work:** which part, and what am I doing with it (Plan, Write, Edit, Publish)?
  - **Note:** the text, with what belongs to it (versions, comments, links).
- **A work is a folder or one note with a kind:** Novel, Short story, Poem, Collection or Notes. The kind comes from his genre tags or from the app's own small file. The app adapts to the kind. Nothing moves on disk, and Obsidian still sees plain folders and notes.
- **The screen has four regions, each with one job:**
  - left: where you are (Work, Files, Search);
  - centre: what you work on;
  - right: what belongs to the open note;
  - a thin status line: how things stand (words, goal, version, sync).
- **Few buttons in sight. Every action is a named command.** Menus, the buttons he chooses, the toolbar, the command palette (Ctrl/Cmd+K) and the shortcuts he sets all come from one list of commands. Hiding a button never hides a feature.
- **Overlaps are joined, not added to.**
  - Story bible = Story Planner's characters and places, with a note for each.
  - The scene board in columns is a layout of Story Planner's Board.
  - One drawing engine serves the Map and the new Canvas.
  - Versions and History share one panel.
  - Story Planner's own header gives way to the app's modes.
- **The comfier look:** warm Paper (light) and Evening (dark) themes, a soft serif for titles, rounder cards, more room, fewer lines.
- **Remaining work, in order:**
  1. The frame: bugs, commands, look, Files cleaned up, settings (built, 0.9.0; consistency fixes in 0.9.1).
  2. The Library and works (first delivery, 0.10.0).
  3. Links, search and the bible.
  4. Long works, with Publish.
  5. Canvas and boards.
  6. The phone.
  7. The long tail.

## 2. Principles for the layout

Added to `DESIGN.md`'s UI rules, which all still hold (his exact names, one look everywhere, phone and laptop changed together, no stale state, set and forget).

1. **One home per feature.** Each feature has exactly one place where it lives. Other places may offer a way in (a menu item, a button he adds), never a second copy of the feature.
2. **Nothing lost, only moved.** A button that leaves sight stays in a menu, the palette and the shortcuts. Settings he made in the plugins keep working: his toolbar, views, tags, the screen rows.
3. **The kind decides what shows.** A short story never shows chapters, a bible or Publish's book settings unless he turns them on. A plain note shows no modes at all.
4. **Plain files, Obsidian-compatible.** Every new piece of data is a file in the vault, in a format Obsidian or its plugins already read where one exists (JSON Canvas, the Kanban plugin's Markdown, note properties). The app writes nothing Obsidian would break.
5. **Two devices never write the same small file**, unless sync merges it by fields.
6. **Comfy, not techy.** Words before icons in menus, sentence case, rounded shapes, room to breathe. No code-like labels ("sp:", "JSON", file paths) on screen unless he asks for them.
7. **The phone gets fewer screens per row.** A row shows what the current mode needs, not everything at once.
8. **Say a thing once** (added 10 Nov). An icon, a name or a filter is shown in one place on screen, not twice (the title line under the strip, a tag pill equal to its folder's name).
9. **Every way in is visible** (added 10 Nov). A feature reached only from a menu also gets a visible entry where you would look for it: the chip under a note's title and the Plan tab for planning, as Submissions has its tab.

## 3. The model

| Thing | What it is | On disk |
| --- | --- | --- |
| **Library** | The vault, seen as works on shelves | The vault folder |
| **Work** | A folder or one note with a kind | The folder or note as it is; its kind from a genre tag, Story Planner's `_planner/<key>.md`, or `_works/<key>.md` (section 4) |
| **Kind** | Novel, Short story, Poem, Collection, Notes | A genre tag (decision 13), or `_works/<key>.md`; for kinds Story Planner knows, also its `kind` (`novel`, `short`, `poem`) |
| **Note** | A Markdown file | `*.md` anywhere |
| **Block / section** | A part of a story: a scene, a chapter, a section of a chapter, a poem in a collection | Story Planner's marks in the note, and its plan file |
| **Bible entry** | A person, place or thing of a work | A note in the work's `Bible` folder, with Obsidian's `aliases` property (section 5.4) |
| **Version** | A named copy of a note or of a whole story | `_versions/` (Note Versions) and `_planner/versions/` (Story Planner), shown in one place |
| **History** | Every save, on this device only | SQLite in the app's data folder |
| **Canvas** | A free board of cards, notes, images and arrows | `*.canvas` (JSON Canvas, Obsidian's own format) |
| **Board in columns** | Cards in columns | For a work: the plan's blocks. Free boards: a note in the Kanban plugin's format |
| **Submission, magazine** | A piece sent out, and where | `_submissions/` |
| **Goal** | Words a day; words for a note, a work or a deadline | Settings (daily), the note's `goal` property, `_works/` (work); words written per day in `_stats/<device>.md` |
| **Tag** | **One kind of tag only** (his answer, decision 7): File Organizer's tags, which go on notes and folders and carry colours and looks. **A few are genre tags** (decision 13): they say a kind. All the others are plain tags and never change the screens | `_organizer/`; which tags are genre tags: `_works/_tags.md` |
| **View, star** | File Organizer's saved lists and favourites | `_organizer/` |

**Kinds, and what each starts with.** Any mode can be switched on or off per work (Work ⋯ › Modes…). The table gives the starting set.

| Kind | Is a | Starts with modes | Its binder (left, Work tab) | Ends in |
| --- | --- | --- | --- | --- |
| **Novel** | Folder | Plan · Write · Edit · Publish | Manuscript (chapters, their sections), Bible, Boards, Notes | A book: PDF, EPUB, Word |
| **Short story** | One note (or a folder, if he prefers) | Plan · Write · Edit · Submit | Sections, Boards, Notes | Submissions |
| **Poem** | One note | Write · Edit · Submit | Stanzas (when marked) | Submissions |
| **Collection** | Folder of poems or stories | Order · Write · Publish | The pieces in book order | A book; each piece can also be submitted |
| **Notes** | Folder | None | The folder's tree | Export of a note |
| **Not set, or a kind the app doesn't know** | Folder or note | Write only | The folder's tree | Export of a note |

Publish shows since 0.15.0 (Phase 6).

**Notes outside any work** are reached through Files, Search and the quick switcher, as in Obsidian. The Library shows them as "Everything else", one tap away.

**A kind the app doesn't know stays unknown** (his answer, decision 1). A newer version of the app, or he himself, may write a kind this version doesn't have (a screenplay, say).

- The app keeps that kind exactly as written and never changes it into another.
- The work gets **the minimal UI**:
  - Write mode only;
  - the binder is the folder's tree;
  - the right panel has Versions, Comments and Links;
  - the home says in one line that this version of the app doesn't know the kind, with **Choose a kind…** beside it.
- A folder he has not marked at all gets the same minimal UI if he opens it as a work.

**A piece inside a collection** (a poem in "Poesie") is both an item of the collection and, if he marks it, a work of its own. Opening it from the collection shows the collection's modes. Opening it on its own shows its own modes, if it is a work (decision 9).

## 4. Where a work's kind and settings live

**The problem.** The mockups proposed keeping the kind in Story Planner's plan file. The plan reader carried over from the plugin turns any kind it doesn't know into "novel" (`packages/core/src/story/plan.ts`). Story Planner in Obsidian would then rewrite "collection" or "notes" as "novel" the first time it saves. A notes folder would also need a plan file it has no use for.

**The answer (decided 10 Nov).** Each work the app marks gets its own small file, `_works/<key>.md`. The key is the folder or note path with `/` as `__` (a note work ends " · note"), as `_planner` does. The file has the usual shape: one line of text, then one JSON block. Only the app writes it; neither plugin knows the folder.

| Field | Holds |
| --- | --- |
| `path` | The folder or note it is for |
| `kind` | novel, short, poem, collection, notes; `none` says "not a work", whatever a tag or a plan says |
| `title`, `subtitle`, `author` | For the Library and the book |
| `cover` | An image in the vault (needs attachments, Phase 5) |
| `modes` | Which modes are on, if not the kind's usual set |
| `goal` | Words for the whole work, and an optional date |
| `bible` | The Bible folder, if not `<work>/Bible` |
| `book` | Publish's settings: size, style, scene break, front and back matter |
| `shelf` | Its place on its shelf |

**Genre tags (decision 13, his answer: B).** His genre tags say the kind; nothing else about tags changes.

- A genre tag for **short stories or poems** on a folder ("Racconti", "Poesie") makes each note right inside it a work of that kind. A story kept as a folder with a note of its own name inside ("Il faro/Il faro.md", Obsidian's folder note) is that note; a folder without one is the work itself.
- A genre tag for **a novel, a collection or notes** ("Romanzo") makes the tagged folder that work. It is not passed down: a novel's notes are its chapters.
- **Every other tag is a plain tag**: it sorts and colours his files and never changes the screens.
- A tag whose name says a genre (Racconti, Poesie, Romanzo, Raccolte, Short stories, Gedichte…) starts as a genre tag until he says otherwise. **Settings › Works** lists only the genre tags, each with its kind and **Just a tag**, and **Make a tag a genre tag…** for the others. His choices are kept in `_works/_tags.md`, so every device agrees.

Rules:

- **Where a kind comes from, first match wins:** the work's own `_works` file; a Story Planner plan; a genre tag on the folder or note; a genre tag on the folder above. A work inside another one belongs to it, unless he marked it himself.
- **Nothing is written** for a work that comes from a plan or a genre tag until he changes something. Every story he planned in Obsidian appears in the Library on the first open.
- **For Novel, Short story and Poem, the plan's `kind` stays in step with `_works`.** A collection's plan uses `poem` or `short` for its pieces. Story Planner in Obsidian therefore keeps working.
- **`_works` files follow renames and moves**, as File Organizer's looks and Story Planner's plans already do.
- **Two devices editing one work's settings** are merged by fields, as sync already does for data files.
- **Unknown kinds are kept** (section 3).
  - `_works` stores any kind as written.
  - The app's own plan reader (`core/story`, carried over from the plugin) keeps a kind it doesn't know instead of turning it into "novel" (built 0.10.0, with a test).
  - Only Story Planner in Obsidian still does that. This is why the kind lives in `_works`, which that plugin never touches.

**Making a work.**

- **Library › New work…** asks the kind, the name and where it goes, then makes the folder or note.
- **A folder or note's menu › "This is a work…"** (This is a novel, This is a short story…) marks something that already exists.
- **The chip under a note's title** ("Just a note · Make it a story…") and the **Plan tab's "Plan a story"** button ask the same question (decision 12).
- **"Not a work any more"** removes only the `_works` file (or writes `none` when a plan or a genre tag would still make it a work). Never the text, and never the plan.

## 5. The screen

### 5.1 Laptop

```
┌─ top bar ───────────────────────────────────────────────────────────────────────────┐
│ ☰  ⌂ Library › Giovanni e Annie    ( Plan · Write · Edit · Publish )    tabs …   ⋯ │
├─ left: where you are ─┬─ centre: what you work on ─────────────┬─ right: the note ───┤
│ Work · Files · Search │ the note, or the work's home, a board, │ Versions · Comments │
│ (+ his views as tabs) │ the map, a canvas, the book page       │ · Links · Bible     │
│                       │                                        │ (· Check in Edit)   │
├───────────────────────┴────────────────────────────────────────┴─────────────────────┤
│ 684 / 1,500 today · 48,210 words · V20 · 2 comments · 3 to choose · Live · ● Synced │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

- **Top bar.** The sidebar switch, the way back to the Library, where you are, the modes (only inside a work; in Plan, a small Plan · Map switch beside them), the note tabs, and ⋯. The note header buttons he chooses (up to 8, as in File Organizer) sit before ⋯.
- **Left: where you are.** Tabs in his order, large, icons only, the open one outlined (his File Organizer sidebar rules). **Under the tabs, the title line names the open tab in words, with no icon**: the outlined icon just above already shows it (decision 11).
  - **Work:** the open work's binder, first while a work is open. Collapsible sections per kind (section 3): chapters with their status and words, the bible, boards and canvases, other notes. "Rooms": Alt+1…5 jump to the binder's sections; Ctrl/Cmd+1…4 switch modes.
  - **Files:** the File Organizer list, his views as tabs, Recent, Trash, Archive.
  - **Search:** in all notes, with Replace. It moves here from the right panel because it searches the whole vault.
  - **Plan** (decision 12): the works that can be planned, each with its kind and **Open**, and a **Plan a story** button on top that asks which note (or a new story) and its kind. Empty: "Nothing planned yet", as Submissions says "Nothing sent yet".
  - **Submissions** (decision 12): its tab stays, as in the plugin, with its own New submission button. The Library shows its summary.
  - Any other view he wants as a tab (the Note Board), as the plugin allowed.
- **Centre.** Whatever is being worked on: a note, the work's home, the Map, the board, a canvas, the book page, the Library.
- **Right: what belongs to the open note.** Text tabs, one at a time (round 2, board A):
  - **Versions:** saved versions of the note and its story. "Every save on this device" (today's History) is a collapsed section at the end.
  - **Comments**.
  - **Links:** links to, linked from, and mentions.
  - **Outline:** the note's headings, only when it has some.
  - **Bible:** cards for the names in this chapter; novels only.
  - **Check:** only in Edit.
  - **Sync** and **Submissions** are no longer panel tabs. Sync is a status line item that opens a small sheet; Submissions lives in its left tab and in Submit mode.
- **Status line.** Words today against the daily goal; the note's words or its goal gauge; the open version (tap: Versions); open comments (tap: Comments); "n to choose" after a sync merge; Live preview / Source; the sync dot with its word ("Synced", "Sending…", "Needs you").

### 5.2 Phone

The screen strip stays: one screen at a time, swipe between them, a row of names on top. What changes is what each row holds. The app opens on the Library.

| Where you are | Row (swipe left and right) |
| --- | --- |
| Outside any work | Library · Files · Note · Panels, with the chip "Just a note · Make it a story…" on a note |
| A work, Plan | Binder · Plan · Map · Panels; Bible in the place of Panels when the work has one (0.11.1, keeping four names) |
| A work, Write | Binder · Note · Panels |
| A work, Edit | Binder · Manuscript · Board · Panels (Revision shares the Board's screen) |
| A work, Publish | Binder · Book · Book settings |
| A work, Submit | Binder · Note · Submissions |
| A work, Order | Binder · Order · Panels |

The Binder screen is the work's home with its binder. The story's versions open over the row, as Settings does.

- **The chip under the title** (decisions 2 and 12) is the one way between modes, always in the same place.
  - On a note outside any work it reads **"Just a note · Make it a story…"** and asks the kind (Short story, Poem, Novel, Just a note).
  - On a note that belongs to a work, opened from Files, it reads **"Short story · Open its story"** and goes into the work.
  - Inside a work it reads **"Short story · Write"** and opens the modes (Plan, Write, Edit, Submit, each with its row shown), **Kind…**, its home, and Leave the work.
  - Inside a work, **‹** at the left of the header goes back to Files.
- No row needs more than four names, so every name is in sight at 390 px. He chose a single row of eight names on 9 Nov (question 20). This replaces it with rows per mode (decision 2).
- **Settings › Screens** keeps working, one row per mode, with the same preview at phone width.
- **The header has one shape everywhere**: ‹ (inside a work), the title with its chip under it, ⋮. At most 4 buttons, his choice, as in File Organizer. Make block and the formatting buttons move to the toolbar above the keyboard (Phase 8). "n to choose" shows only when there is something to choose. The sync button leaves the header once the sync dot is on the phone's screen (section 9.4).

### 5.3 What stays in sight

| Place | In sight by default | Everything else |
| --- | --- | --- |
| Top bar (laptop) | ☰, Library, modes, tabs, ⋯; up to 8 note buttons of his choice | ⋯ and the palette |
| Files | One row of tabs (icons) and the title line (name only); New note, New folder, the filter box, **View** (sort, filter by tags, tags as chips, select several, open or close all, save as a view, undo and redo, toolbar and shortcuts) | His toolbar can still have any rows and sizes (Settings › Buttons) |
| Work binder | New chapter (or section, poem…), filter | Section menus |
| Right panel | Its tabs | Each tab's own ⋯ |
| Status line | Section 5.1 | – |
| Phone header | Up to 4 | ⋮ and the palette (a search field at the top of ⋮) |

**⋯ is grouped**, with a thin line between groups and the shortcut beside each item:

- **Note:** Rename, Move to…, History of this note, Export as…, Submit to a magazine…, Move to the trash.
- **View:** Live preview/Source, Focus, Typewriter, Full screen, Poem mode, Open beside.
- **Work:** New work…, Kind…, Goal…, Plan this story… (or Open its story), The work's home, Leave the work.
- **Tools:** Check my note, Find, Make block.

### 5.4 Story bible

- **An entry is a note** in the work's `Bible` folder, with optional subfolders (People, Places, Things). It has Obsidian's own `aliases` property, so "Annie", "Anna" and "la sorella" are one person, and an optional picture.
- **Story Planner's characters and places are the same entries, matched by name.** The plan keeps what the plan needs (Wants, Because, But, Change), and the entry note holds everything else. No new field is added to the plan, so Story Planner in Obsidian loses nothing.
- **Mentioned in.** The index (Phase 5) finds every name and alias in the work's notes: whole words, accents ignored, plus `[[links]]`. Each entry lists its mentions by chapter, the first marked.
- **In the text,** names can be underlined faintly, with a card on hover or tap. This is off by default: Settings › Works › "Mark names from the bible".
- **Where it shows:** a binder section (novel), the right panel's Bible tab (the names in this chapter), and the Plan row on the phone. For short stories and poems it is off unless he turns it on.

### 5.5 Boards: one engine, four kinds

| Board | What is on it | Data | Where |
| --- | --- | --- | --- |
| **Map** (Story Planner) | The story's blocks: order line, branches, links, pen, crossed-out traces | The plan | Plan |
| **Board** (Story Planner) | The story bar (**Line**), or **Columns** by act, beat, chapter, plotline or status; the table of set-aside blocks; passes | The plan | Edit (and Order, for collections) |
| **Canvas** (new) | Anything: notes shown live, text cards, images, links, groups, arrows | `.canvas` files (JSON Canvas 1.0), so his Obsidian canvases open as they are | Inside a work: the binder's Boards. Elsewhere: a file in Files |
| **Free board in columns** (new) | Cards in columns, each card text or a `[[link]]` | A note in the Kanban plugin's Markdown (`## Column`, `- [ ] card`) | A note like any other; it opens as columns |

- **The scene board from his screenshot is the Board's Columns layout.** Columns by act come from the framework's beats. A card is a block, so moving it between columns moves the block to that act's beat. Loose ideas stay on the table. A board of chapters in columns is the same Board, grouped by chapter.
- **Map, Canvas and the Board's table share one drawing engine** (`kit/board`): pan, zoom, select, drag with mouse and touch, arrows, pen, and the speed targets. They don't share data.
- **The corkboard and the outliner** (DESIGN, "later") are covered by the Board (cards) and by the binder's table (synopsis, status and words per chapter). Phase 9 drops them.

### 5.6 A work's home

A work opens on its home (board C of round 2). It shows:

- the cover and title;
- one line from the plan's premise;
- **Continue writing** (the last note and place, from the Recent log);
- **progress**: words against the work's goal, and chapters by status;
- **this week**: words a day, the streak, a sprint button;
- **revision**: the current step and the last version;
- **out in the world**: this work's submissions.

The home is also the first screen of the Binder on the phone.

### 5.7 The Library

The vault's front page (round 3, boards E and G):

- **Pick up where you left off:** the Recent log, last device, and today's words.
- **Shelves by kind**, in his order. Archived works go on a collapsed "Archived" shelf.
- **Out in the world:** the Submissions summary, including the banner when a piece accepted elsewhere is still waiting. It opens the Submissions tab.
- **This week:** words a day, and the heatmap.
- **Everything else** (opens Files) and **Inbox** (quick capture, Phase 8).
- **New work…** and **Import…** (Scrivener, Word).

## 6. Commands, menus and shortcuts

Until 0.8.0 the menus were built by hand in `App.svelte` and `Files.svelte`. That is fine for a few, but not for "few buttons in sight, everything reachable, shortcuts he can change". The frame (Phase 4B, built in 0.9.0: `app/ui/src/state/commands.svelte.ts`) adds **one list of commands**.

- **A command** has an id, his name for it ("Make block", "Export as…"), a group, when it applies (a note is open, the note is part of a story, a work of kind X, Edit mode…), a default shortcut, and what it does.
- **Built from that one list:**
  - every menu (⋯, the file list's menus, the binder's menus);
  - the note header buttons he chooses;
  - the file list toolbar;
  - the phone's keyboard toolbar;
  - the **palette** (Ctrl/Cmd+K, or Ctrl/Cmd+P as in Obsidian: type part of a name, see the shortcut);
  - **Settings › Shortcuts**: press the new keys, with a warning when a shortcut is already taken.
- **One editor for his arrangements: Settings › Buttons.**
  - It covers the file list toolbar (File Organizer's editor, with its live preview at Desktop, Tablet and Phone width), the note header (Shown and Hidden, at most 4 on the phone and 8 on the laptop), the keyboard toolbar, and the screen rows (today's Settings › Screens, one row per mode).
  - It is one component with drag by mouse and touch: `kit/RowOrder` grown up.
  - These choices sync, in `_app/interface.md`. The plugin kept the note header in `data.json`, which synced only if `.obsidian` was ticked, a known weak spot.

## 7. The look

The comfier look of round 3, as tokens in `kit/look.css`, so the editor, tags and boards agree.

| Token | Paper (light) | Evening (dark) |
| --- | --- | --- |
| Page | #f6f0e6 | #1f1b18 |
| Panel | #eee5d6 | #27221e |
| Raised card | #fffaf2 | #2f2924 |
| Line | #e0d4c2 | #3d352e |
| Text | #2f2822 | #efe6d9 |
| Muted | #6a5e52 | #bcae9c |
| Faint | #7a6d60 | #a09280 |
| Accent | #b8743a | #d9a066 |

- **Fonts:** Fraunces for titles, Nunito Sans for the interface, Literata for the text (the text font stays his choice in Settings › Look). All three are under the SIL Open Font License and are **bundled with the app**, never loaded from the web, so the app looks the same offline.
- **Shapes:** 10–16 px corners, cards with a soft shadow, sections separated by space more than by lines. Small uppercase section titles become sentence case in a soft weight; so do the names of the screen strip's row. Chevrons and collapsible sections stay.
- **One shape, one job** (added 10 Nov, section 9.4): the outlined pill is a place you are in (a screen name, a tab); a soft pill is a tag; a chip with × is a filter you set yourself; the filled accent button is a place's one main action (New submission, Plan a story, New work).
- **Themes:** Same as the device, Paper, Evening, and Night, a neutral dark close to his Obsidian. Sepia folds into Paper (decision 8, agreed). More themes may come later.
- **Tag colours** are kept as he chose them. Each theme checks them for contrast and only lightens or darkens the text where it would be hard to read.

## 8. Every feature, placed

**Status:** a version number means built; "Ph n" means planned for that phase (section 10). "→" means it moves from where it is today.

### Library level

| Feature | Lives in | Reached by | Status |
| --- | --- | --- | --- |
| Library: shelves, pick up, New work, Import | Centre page | ⌂ in the top bar, Ctrl/Cmd+0; phone row Library | 0.10.0 (Import Ph 6) |
| Kinds, genre tags and `_works` files; "This is a novel…" | Library, file menus, the chip under a note's title; Settings › Works | New work, file menu, the chip | 0.10.0 |
| Files (File Organizer): order, sort per folder, tags and looks, stars, select, Move to, Archive, Trash, Recent, views, filters, saved view, undo | Left › Files | Tab; View menu | 0.8.0 (cleaned up 0.9.0; fixes 0.9.1) |
| File Organizer settings: tags tree, views editor, what counts as modified, global sorting | Settings › Files and tags | Settings | 0.9.0 |
| Toolbar editor, note header, screen rows, shortcuts | Settings › Buttons, Settings › Shortcuts | Settings | Screens 0.6.0 (per mode 0.10.0); toolbar, note header, shortcuts 0.9.0; keyboard toolbar Ph 8 |
| Search in all notes, Replace | → Left › Search | Ctrl/Cmd+Shift+F | 0.4.0 (moved 0.9.0) |
| Quick switcher (notes and works) | Over the screen | Ctrl/Cmd+O | Ph 5 |
| Command palette | Over the screen | Ctrl/Cmd+K | 0.9.0 |
| Submissions: Pieces, Magazines, waits, word limits, version sent, banner | Left › Submissions (laptop and phone); Submit mode; the Library's summary | Tab; Library; ⋯ › Submit to a magazine… | 0.5.0 (tab 0.9.0; summary and Submit 0.10.0) |
| Goals: daily goal, streak, heatmap, sprints | Status line; Library and home "This week" | Tap the words | Daily 0.4.0; the rest 0.10.0 |
| Note Board (pinned notes as cards) | Library section "Note Board" | Note menu › Add to Note Board; Files | 0.16.0 |
| Sync: status, merge choices, repair, ask rules, backup | Status line dot → small sheet; Settings › Sync and backup | Tap the dot | 0.2.0–0.3.1; backup, restore, the rules screen and tag rules 0.9.0; backups on a timer not yet |
| Trash, Empty the trash | Files › Trash | Tab | View 0.8.0; emptying 0.9.0 |
| Settings | Over the screen; grouped (section 9.3) | ⚙, Ctrl/Cmd+, | 0.1.0 and up (regrouped 0.9.0) |
| Housekeeping: Tidy Archive, Tag Sorter | Library ⋯ › Tools | Palette | Ph 9 |
| Import: Scrivener, Word | Library › Import… (makes a work) | Library | Ph 6 |
| Quick capture, share sheet | → Library › Inbox | Home-screen shortcut, Share | Ph 8 |
| Vault folder, first run | Settings › Vault; first screen | – | 0.0.3 |

### Work level

| Feature | Lives in | Reached by | Status |
| --- | --- | --- | --- |
| Plan tab: works to plan, Plan a story | Left › Plan, beside Submissions (decision 12) | Tab; the chip; ⋯ › Plan this story… | 0.10.0 |
| Modes bar (per kind) | Top bar; phone: the chip under the title (also on plain notes: "Make it a story…") | Click; Ctrl/Cmd+1…4 | 0.10.0 |
| Binder (Work tab) | Left › Work | Tab | 0.10.0 |
| Work home | Centre, first screen of a work | Click the work's name | 0.10.0 |
| Plan: Curve, guide, premise, protagonist, ideas, Plotlines, frameworks | Plan mode | Mode | 0.6.0 (moved into Plan 0.10.0) |
| Map | Plan mode (binder › Boards) | Mode, Plan · Map | 0.6.0 |
| Story bible | Binder › Bible; right › Bible; Plan row on the phone | Binder, names in the text | Ph 5 |
| Manuscript with block heads, Make block | Write mode | Ctrl/Cmd+Shift+B, keyboard toolbar | 0.6.0 |
| Chapters cut into sections | Write, Edit, binder | Make block in a chapter | 0.7.0 |
| Board: Line, Columns (new), table, passes | Edit mode (Order for collections) | Mode | Line 0.6.0; Columns Ph 6B |
| Revision: steps, three time lines | Edit mode | Mode | 0.6.0 |
| Story versions, Versions List and Strip | Right › Versions | Status line version | 0.6.0 |
| Poem tools (line numbers, syllables, rhymes, counts) | Write mode for poems; ⋯ › Poem mode elsewhere | Automatic | 0.7.0 (every poem work 0.10.0) |
| Collection order | Order mode | Mode | 0.7.0 (as a poem folder story; Order mode 0.10.0) |
| Publish: book page, styles, size, front and back matter, PDF, EPUB, Word | Publish mode (laptop: Book and Book settings beside the text; phone: Binder · Book · Book settings) | Mode | 0.15.0 |
| Status and synopsis of chapters | Binder (and its table view) | Binder | 0.13.0 (table 0.16.0) |
| Work goal and deadline | Home; Work ⋯ › Goal… | Home | 0.10.0 |
| Canvas | Binder › Boards, or any `.canvas` file | Binder, Files | Ph 6B |
| Free boards in columns | Any note in the Kanban format | Files | Ph 6B |
| Long novels: versions keep only changed chapters | Settings › Works | Settings | 0.7.0 |

### Note level

| Feature | Lives in | Reached by | Status |
| --- | --- | --- | --- |
| Writing view, live preview, Source | Centre | Ctrl/Cmd+E; status line | 0.1.0 |
| Tabs (laptop), open notes (phone) | Top bar; phone ⋮ › Open notes | Click | 0.3.1 |
| Autosave, recovery after a crash | Invisible | – | 0.1.0 |
| Spelling, suggestions, personal dictionary | In the text | Right-click, long-press | 0.4.0 |
| Check my note, Correct my spelling, Correct my grammar | Right › Check (Edit) | ⋯ › Tools; palette | 0.4.0 (tab shown in Edit: later) |
| Typography while typing, paste cleaning | Invisible | Ctrl/Cmd+Shift+V pastes plain | 0.4.0 |
| Find and replace in the note | Over the text | Ctrl/Cmd+F | 0.4.0 |
| Focus mode, typewriter mode | View group of ⋯ | Ctrl/Cmd+Shift+Enter | 0.3.1 |
| Word count, note goal | Status line | Tap: Goal… | 0.4.0 |
| Note versions: save, name, compare, restore, automatic after a break | Right › Versions | Status line version; ⋯ | Shown 0.6.0; save, read and put back in the right panel 0.9.0; compare and automatic versions Ph 6 |
| History (every save on this device) | → Right › Versions, last section | ⋯ › History of this note | 0.1.0 (moved 0.9.0) |
| Comments in the margin | Right › Comments; marks in the text | Status line count; select text › Comment | Ph 6 |
| Links: to, from, mentions | Right › Links | Tab | Ph 5 |
| Wikilinks with autocomplete; renames update links | In the text | `[[` | Ph 5 |
| Properties | A folded strip at the top of the note | Click | Ph 5 |
| Attachments and pictures | In the text; Files | Paste, drop | Ph 5 |
| Notes side by side (tiling), Tiles on the phone | Centre, split | ⋯ › Open a note beside…; Files › Open beside | 0.16.0 |
| Export as… (Word, PDF, Markdown, with comments) | Dialog | ⋯ › Export as… | Ph 6 |
| Places sync could not merge (Keep, n to choose) | In the text; status line | Status line | 0.3.1 |
| Outline of the note's headings | Right › Outline (shown only when the note has headings); in a work, the binder | Tab | 0.9.0 (the binder's: later) |
| Back and forward | Top bar (laptop); Back (phone) | Alt+← / Alt+→ | Back on the phone 0.1.0; laptop 0.9.0 (also Ctrl/Cmd+[ and ]) |
| Full screen | View group of ⋯ | F11 | 0.9.0 |
| Definitions, thesaurus | Right-click on a word | Right-click | Ph 9 |
| Read aloud; PDFs shown inside the app | ⋯ › View; Files | ⋯ | Ph 9 |

## 9. Overlaps, gaps and changes to what exists

### 9.1 Overlaps, and how they are joined

| These overlap | Joined as |
| --- | --- |
| Story bible / Story Planner's characters and places / notes in a Characters folder | One entry per person: a note in Bible, matched by name with the plan's character (section 5.4) |
| Bible "Mentioned in" / Links panel's backlinks | Both from the index; the Links tab shows mentions too, the Bible card shows them by chapter |
| Kanban scene board / Story Planner's Board / the corkboard (DESIGN, later) | One Board with two layouts, Line and Columns; free boards use the Kanban plugin's format; the corkboard is dropped |
| Canvas / Story Planner's Map / Note Board | One drawing engine for Map and Canvas, separate data; the Note Board stays a board of whole notes |
| Story Planner's header (Novel / Short story / Poem, Plan ⇄ Map ⇄ Edit, Versions) / the app's modes | The app's modes bar replaces it inside a work (0.10.0); on the phone, the chip under the title; the kind moves to Work ⋯ › Kind… (and the chip's Kind…); its Versions button stays |
| Note versions / story versions / History / sync's "Edit on <device>" versions | One Versions tab: named versions of the note and its story, sync's versions marked as such, then "Every save on this device" |
| Note Export / Publish | One export engine (`core/export` and Rust's Typst). Export as… for a note, Publish for a work |
| Recent view / Library's "Pick up where you left off" / the home's "Continue writing" | All read File Organizer's Recent log |
| Stars / Note Board pins | Both kept (decision 4, agreed): **Star** marks favourites in Files; **Pin to the board** puts a note on the Library's board |
| File Organizer tags / `#tags` in notes | **One kind only** (his answer, decision 7): File Organizer's tags.<br>Why two existed: Obsidian's `#tags` can't go on folders and have no colours, so File Organizer made its own.<br>In the app, `#tags` written in notes are plain text that search still finds.<br>**Tools › Turn #tags into tags** moves them once (Phase 5).<br>Tag Sorter and Tidy Archive's language tags change to File Organizer's tags (Phase 9). In Obsidian, its own Tags pane keeps showing `#tags` meanwhile. |
| His genre tags on folders (Racconti, Poesie, Romanzo) / kinds | **Decision 13, his answer: B.** The genre tags are the kinds; every other tag stays a plain tag that never changes the screens (section 4) |
| Rooms (round 1) / the binder's sections and modes | No separate rooms. Alt+1…5 jump to the binder's sections, Ctrl/Cmd+1…4 to the modes |
| Three arrangers (toolbar, note header, screen rows) | One Settings › Buttons with one component |
| Find in all notes as a right-panel tab / navigation | It moves to the left, as Search |
| Submissions as a panel / a sidebar tab (plugin) / per piece | Its home is its left tab, as in the plugin (decision 12); Submit mode shows a piece's own submissions; the Library shows the summary |
| Planning reached only from ⋯ / Submissions with its own tab | Planning gets the same: a Plan tab beside Submissions, and the chip under a note's title (decision 12); ⋯ › Plan this story… stays |
| Chapter status (DESIGN) / Story Planner's "Written · Not written" / the home's progress | Status is a note property `status` (DESIGN's to do, first draft, to edit, done), which Obsidian sees; Story Planner's own states stay as they are |

### 9.2 Gaps: missing from the plan today

| Gap | Why it matters | Goes in |
| --- | --- | --- |
| One list of commands, palette, shortcuts he sets | Without it, "few buttons in sight" hides features | Done 0.9.0 |
| Backup and restore (`_sync-backup`), the ask-rules screen, tag rules in sync | Left undone in Phase 2 and never rescheduled; tags now exist (0.8.0) | Done 0.9.0 (backups on a timer: not yet) |
| A delete command on the Platform | Needed for Empty the trash | Done 0.9.0 (`Platform.erase`, only inside `_trash`) |
| The rule builder as a screen | Needed by "what counts as modified", sync asks and Check my note's checks | Done 0.9.0 (`kit/RuleBuilder`; used by what counts as modified; sync's ask rules have their own screen) |
| Words written per day, kept per device in a synced file | The streak and heatmap need history from both devices; today's count lives in one device's settings | Done 0.10.0 (`_stats/<device>.md`, one file per device) |
| Attachments before covers, canvas images and bible pictures | All three need pictures | Ph 5, before Ph 6B |
| Fonts bundled with the app | The comfier look must not depend on the web | Done 0.9.0 |
| Accessibility (DESIGN "must"): scalable text, screen-reader labels, high contrast | Never scheduled | 0.9.0 (labels on the new controls, contrast of tag colours); Ph 8 (the full pass) |
| The typed boundary generated with `tauri-specta` | Open since Phase 1; more commands are coming | Moved to the start of Ph 5 (4C needed no Rust commands) |
| Templates for new works (folders, a Bible, a first chapter) and for bible entries | New work needs a starting shape | Works 0.10.0; Ph 9 (his own) |
| The two old sync issues (`_versions` from the phone, views to the laptop) | Not reproduced yet; need his file lists | When he sends them |
| A daily or journal note | In DESIGN's "later", in no phase | Ph 9 |
| Beta readers' reading link | Needs a place on the web the app does not have | **Saved for later** (decision 10): a good idea, not now |
| Tag Sorter reads `#tags` in notes | With one kind of tags it must read File Organizer's | Ph 9; the one-time conversion in Ph 5 |

### 9.3 Settings, regrouped

Today's sections are Vault, Sync, Writing, Look, Editor, Stories, Screens, History and About. With what is coming:

- **General:** Vault, About.
- **Look:** Theme, fonts, text size and width.
- **Writing:** Editor; spelling, languages, typography, goals, focus and typewriter.
- **Works:** Genre tags, Stories, long novels, "Mark names from the bible", Publish defaults.
- **Files and tags:** File Organizer's pages.
- **Buttons:** Toolbar, note header, keyboard toolbar, Screens.
- **Shortcuts**.
- **Sync and backup:** Sync, backup, Repair, ask rules.
- **History**.

The sections stay collapsible, and each control is explained in one sentence, as now.

### 9.4 Consistency fixes (10 Nov)

From his four phone screenshots of 0.9.0 and the canvas "Writer’s Block — consistency fixes". Those that need no new feature went in **0.9.1**; the rest came with Phase 4C.

| # | What he saw | The fix | Goes in |
| --- | --- | --- | --- |
| 1 | The title line under the strip repeats the open tab's icon ("Racconti" with the book again) | The title line names the open tab in words only (decision 11) | 0.9.1 |
| 2 | A folder's tag doesn't reach what's inside: his Racconti and Poesie views say "Nothing matches the filter" | A view made from a tag, with no folders chosen, looks through the whole vault, as File Organizer does (the bug: it looked nowhere) | 0.9.1 |
| 3 | A tag pill repeats its folder's name ("Racconti · Racconti") | No pill when the tag's name is the folder's name; the folder's colour and bar still show it | 0.9.1 |
| 4 | A view's own rule shows as a chip with × ("Poesie ×"), and View lights up as if he had filtered | The view's rule is not a chip; View lights up only for a filter he set himself | 0.9.1 |
| 5 | The row of screens is in capitals (FILES, NOTE, PANELS) | Sentence case, as the rest of the look (section 7) | 0.9.1 |
| 6 | "Canvas di prova.canvas" shows its extension and is greyed out | Its name without extension and a canvas icon; until Canvas comes (Ph 6B) a tap says it opens in Obsidian for now | 0.9.1 |
| 7 | Map, Board and Manuscript appear only after ⋯ › Plan this story, and the row grows to eight names, half off screen | The chip under the title and rows per mode, at most four names (decision 12, section 5.2) | 0.10.0 |
| 8 | Submissions has a tab, planning doesn't | A Plan tab beside Submissions (decision 12) | 0.10.0 |
| 9 | The header changes shape: the vault's name alone, or with "Amicieparenti ›" beside it | One header: ‹ inside a work, the title with its chip, ⋮ (section 5.2) | 0.10.0 (the Files screen keeps the vault's name) |
| 10 | Sync is a button in the phone's header and also the status line's dot | The dot only, once the phone shows it; until then the button stays | 0.18.0 (the dot in the headers, with its word under the note's title) |
| 11 | One pill shape for screen names, tabs, filters, tags and removable chips | One shape, one job (section 7) | Partly 0.10.0 |
| 12 | A place's main action looks different everywhere: a big button for New submission, small icons for New note | The filled accent button for a place's one main action (New submission, Plan a story, New work); New note and New folder stay small in the file list, where his toolbar decides | 0.10.0 |

**Kept as he has it:** lists and tools share the one strip (Files, his views, Recent, Trash, Archive beside Search, Plan and Submissions), in his order.

## 10. The remaining phases, revised

The phase numbers that exist stay, so references in other docs still hold.

**The order of work becomes: 4B, 4C, 5, 6, 6B, 8, 9.** It replaces "the rest of 4, then 5, 6, 8, 9".

**Phase 4B. The frame** (replaces the rest of Phase 4). **Built 10 Nov (0.8.1, 0.9.0, 0.9.1)**, except the typed boundary, moved to Phase 5 (`progress/phase-4B.md`).

1. His 0.8.0 bugs first, from his screenshot of 9 Nov (the file list at sidebar width, compared with his Obsidian): his toolbar, the tabs above the list, folder and note icons, tag chips, long names that wrap, the sort badges, a thin scrollbar.
2. Then the frame: the list of commands, the palette and Settings › Shortcuts; the four regions; the comfier look; Files cleaned up; Settings regrouped, with File Organizer's settings pages and Settings › Buttons; the rule builder; sync's leftovers; Empty the trash.
3. 0.9.1: the consistency fixes 1–6 of section 9.4.

*Exit:* every 0.8.0 feature can be reached in at most two taps or one shortcut, on the laptop and the phone. His `_organizer` data looks as in Obsidian. Nothing he set is lost.

**Phase 4C. The Library and works. First delivery 10 Nov (0.10.0)** (`progress/phase-4C.md`).

- `_works`, the kinds and genre tags (decision 13);
- the Library page;
- New work and "This is a novel…";
- the modes bar, with Story Planner's screens moved into Plan, Write, Edit, Order and Submit, and its own header retired;
- **on the phone, the chip under the title** on every note and work, and **‹** out of a work (decision 12);
- **the Plan tab** beside Submissions, with Plan a story (decision 12);
- the binder;
- the work's home;
- the phone's rows per mode, at most four names each;
- goals: the work's goal and date, words per day in `_stats`, the streak and heatmap, sprints;
- Submissions' summary in the Library, its tab kept;
- templates for new works;
- the minimal UI for works whose kind isn't set or isn't known;
- the consistency fixes 7–12 of section 9.4.

*Exit:* his planned stories appear as works on the first open. A short story and a novel each go from Plan to Edit on both devices. Obsidian's Story Planner still opens the same stories.

**Phase 5. Links, search and the bible.** First the typed boundary generated with `tauri-specta`. Then as planned (the Rust index, wikilinks, renames that update links, the Links panel, quick switcher, properties, attachments), plus the story bible: entries, aliases, mentions, the right panel's Bible tab and the names marked in the text. Tags are File Organizer's only; the index builds no second tag tree, and **Tools › Turn #tags into tags** moves the `#tags` in his notes over once, with a preview.

**Phase 6. Long works and Publish.** As planned:

- versions (the full panel, compare, automatic versions after a break);
- comments;
- tiling and Tiles;
- the Note Board;
- Export as…;
- Scrivener and Word import, both making works;
- chapter status and synopses.

**Publish mode** joins it:

- the book page beside the text;
- styles, sizes, and front and back matter;
- compile in the plan's order;
- PDF and EPUB through Typst, Word through `core/export`.

**Phase 6B. Canvas and boards** (new):

- `kit/board`, the shared drawing engine, with the Map moved onto it only if that keeps its tests passing;
- Canvas on JSON Canvas 1.0, read and written exactly as Obsidian does, tested with canvases made in Obsidian;
- the Board's Columns layout;
- free boards in the Kanban plugin's format.

**Phase 8. The phone.** As planned (the keyboard toolbar with Make block and the formatting buttons, the share sheet and quick capture into the Inbox, backgrounding, battery, speed with the large vault), plus the phone's accessibility pass and the sync dot on the phone's screen (fix 10).

**Phase 9. The long tail.**

- Tidy Archive and Tag Sorter, under Tools;
- optional MEGA;
- definitions and the thesaurus;
- his own templates;
- the daily note;
- encryption and an app lock;
- Tag Sorter and Tidy Archive on File Organizer's tags.

**Saved for later, not planned yet:**

- a reading link for beta readers (decision 10);
- more themes.

The corkboard and the outliner are dropped (section 5.5).

## 11. Decisions (his answers, 10 Nov)

| # | Question | His answer |
| --- | --- | --- |
| 1 | Where a work's kind lives | **`_works/<key>.md`.** He asked that kinds the app doesn't know stay unknown, with a minimal UI for them: done (sections 3 and 4) |
| 2 | Phone rows | **One row per mode**, with the mode chip (replaces the row of eight, question 20) |
| 3 | The scene board | **Board with a Columns layout for works; the Kanban plugin's format for free boards** |
| 4 | Stars and the Note Board | **Keep both:** Star in Files, Pin to the board in the Library |
| 5 | The file list toolbar | **One slim row and a View menu for new setups; his three rows kept, editable in Settings › Buttons** |
| 6 | Bible entries | **Notes in the work's `Bible` folder, with `aliases`** |
| 7 | Two kinds of tags | **One kind only: File Organizer's tags.** `#tags` in notes are moved over once (section 9.1) |
| 8 | Themes | **Same as the device, Paper, Evening, Night**; more may come later |
| 9 | A piece inside a collection | **The collection's modes when opened from it; its own when opened alone** |
| 10 | Beta readers' reading link | **A good idea, not now: saved for later** (Phase 9's list) |
| 11 | The strip and its title line (10 Nov, after 0.9.0) | **The strip as before (icons, the open one outlined), with the title line under it naming the open place in words, no icon.** He turned down a pill that names itself, names under every icon, and one switcher instead of the strip |
| 12 | Planning: when its screens show, and the way in (10 Nov) | **The kind decides the screens, with a chip under the title** (the way in on a plain note, the way between modes in a work), **plus a Plan tab beside Submissions** with Plan a story. He turned down the story screens always there with an empty page |
| 13 | What kind of writing a folder holds: his genre tags (Racconti, Poesie, Romanzo) or kinds | **B: the genre tags say the kind.** "I'd just have those as genre tags, and leave the other kinds of tags as just that, tags that don't change the interface." The options were: A, kinds replace the genre tags; B, a tag can mean a kind; C, kind and tags side by side. Built in 0.10.0 (section 4) |

## 12. Sources

- The mockups: the canvas "Writer’s Block — layouts" (rounds 1–3: boards A–I), on claude.ai, private to him.
- The consistency mockups of 10 Nov: the canvas "Writer’s Block — consistency fixes" (the findings, the strip, kinds and tags, planning), https://claude.ai/artifact/BWjTL4x68WTipXX1fLCH46, private to him.
- Tools looked at for round 2: the legendfiction review of 23 writing tools, Chapterly, Speare, Novlr, Talers, Motif; for round 1: Scrivener, LivingWriter, bibisco, Vellum.
- JSON Canvas 1.0, the open format of Obsidian's canvases: https://jsoncanvas.org/
- The code as of 0.10.0: `packages/core/src/works/` (works, genre tags, stats, templates), `app/ui/src/state/works.svelte.ts`, `views/Library.svelte`, `views/WorkHome.svelte`, `views/PlanTab.svelte`, `App.svelte` (modes, rows per mode, the chip).
