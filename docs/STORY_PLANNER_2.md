# Story Planner 2: Plan ⇄ Map ⇄ Edit, with versions

8 Nov 2026 · built as the Obsidian plugin `story-planner` 2.0.0 · for the author's own writing app, this is the module "Story planning and editing".

This spec says three things:

- **What he asked for.** His requests, in order, and the decisions taken with him.
- **What was built.** The views, the behaviour, and the formats on disk.
- **How it was checked.** What was tested, and what was not.

The interactive mockups he approved are in `mockups/story-editor/`. Screenshots of the built plugin are in `mockups/story-planner-2-screens/`.

## 1. What he asked for, in order

| # | His request (his words, shortened) | What was decided |
| --- | --- | --- |
| 1 | "A tool to edit my stories in a visual way … take sections and shift them easily around in a sort of canvas, comment on them individually, maybe even manually draw over them. Make a few interactive mockups as proposals" | Three proposals: A free canvas (left to right is the order), B marked-up manuscript, C cut-up table (story on top, set-aside pieces below) |
| 2 | Regarding the story planner: cover his revision list (photo of "Revision Step by Step", steps 1–20, "disregard the publishing aspects"), worked through in order. "Propose a few ways to integrate this flow" | Steps 1–18 kept. Proposed three ways: step by step, a grid, and passes on the board |
| 3 | "I would go with a hybrid, C is the best one", with the story bar on top "or to the side", arrows drawn to all the blocks, blocks rearranged and linked | Board = C, with a story bar Top/Side, links and pen |
| 4 | "How are blocks decided? If from the main text, there should be a split view with the whole manuscript … and an easy shortcut to highlight a section that will become a block" | Manuscript beside the board; select text, then Make block (Ctrl/Cmd+Shift+B) |
| 5 | "Separate it into planner and then editor views. The separation between novel and short story or poem buttons should be more evident" | Big Novel / Short story / Poem buttons; separate views |
| 6 | "Going from one step of the revision to another should create an appropriately named version of the file" | Auto versions named "after N Step" and "N Step, in progress" |
| 7 | "Timeline needs another visual help, like an actual line of time … propose a few options" | Three: Line of time, Tracks, Told vs happened |
| 8 | "A freer mind-map style view … blocks should also be able to have branches go out of them, like possible directions a story could take" | Map view, Branch tool, "Use after" / "Use instead" |
| 9 | "The possibility of sbarrare [crossing out] a block, like deleting it without deleting the trace that it was there, and undeleting it" | Cross out / Restore. The block keeps its place, struck through; its text is kept, hidden |
| 10 | "I meant to have the current plot planner in the same module as the editor. The planner you proposed seems to be part of the editing process" | Plan = the existing plot planner; the revision steps moved into Edit |
| 11 | "A freeflow map view … in the plot planner as well as the editor … its own view common to both, registering changes visually both to and from the planning and the editing panel" | Map is a third view between Plan and Edit (Plan ⇄ Map ⇄ Edit); all three show the same blocks |
| 12 | "The map, and all the planning and editing stages should be versionable as well" | One version holds everything: text, map, plan, revision |
| 13 | "Mock all of this up, with variants where needed … as cohesive as possible" | Canvas "Visual story editor proposals", rows 3–4 |
| 14 | "Great, build it", and a zip with specs, mockups, code and explanations for the standalone app | Story Planner 2.0.0; this package |

**Not decided by him yet** (ask before removing anything):

- Which time line to keep. All three are built behind a switch.
- Which way to show versions. The list and the strip are both built, with a switch.
- The poem steps. Form, Images, Line breaks, Stanzas and Title are a proposal, not his list.
- Whether "The first page" (short story) is right, instead of his "The first 5 pages" (kept for novels).

## 2. The views

Three views share one header:

- the story (with a menu of the other stories);
- the kind: **Novel / Short story / Poem**, three large buttons, the chosen one filled;
- the views: **Plan ⇄ Map ⇄ Edit**;
- **Versions**: shows the latest version's name, with an amber dot when there are changes since then.

On a phone the header takes three rows (story and Versions; kinds; views), and every button is at least 38 px.

### Plan: the plot planner

**Curve.** The framework's tension curve, with its beats as dots.

- Blocks hang above their beat as chips, up to three, then "+n more".
- A beat with no blocks has a dashed amber dot.
- At the top: "The story in one sentence".

**The guide** (right panel; on a phone it opens under the chosen beat) shows:

- the beat's name and where it usually falls;
- what the beat does, and its questions ("Ask yourself");
- its blocks;
- **+ New scene here**: a block not written yet, placed in the story after the blocks of earlier beats;
- **Link a note…** (folder stories);
- **Loose ideas**, each with "Put here";
- the **Protagonist**: Name, Wants, Because, But (the same card as in Revision), with the other characters as pills and "+ Character";
- **Places**.

**Plotlines.** One row per plotline, with the blocks in story order along it. A plotline is what Edit calls a thread: it gives a block its colour. You can rename or remove a plotline, and add one.

**Frameworks:**

- Novels: Three acts, Save the Cat, Hero's journey, Story circle, Seven points.
- Short stories: Kishōtenketsu, Freytag's pyramid, Three acts, Story circle.
- Poems: Volta, Three movements.

A block keeps its place in the shape (0–1). Changing the framework moves it to the nearest beat of the new one.

### Map: shared by Plan and Edit

A free canvas with a dotted background that scrolls in both directions. It shows:

- **Blocks** (170×64): their number, title and plotline dot, and a status line ("Written · 33 words", "Not written yet", "Branch of La barca", "Set aside", "Crossed out · kept").
- **The order line:** a dashed line through the story blocks in order. It can be turned off.
- **Branches:** dotted curves labelled "⑂ what if".
- **Links:** coloured arrows. They follow the blocks.
- **Pen strokes.**
- **Crossed-out blocks:** a red diagonal and struck title. A toggle hides them.

Tools:

- **Move:** drag a block; tap to open its panel.
- **Link:** drag from a block to another. Tap an arrow to remove it.
- **Branch:** drag from a block to empty space to make a new "E se…" branch there.
- **Pen:** with three inks.
- **+ Idea:** a block not written yet, placed in the story.

**The story bar** under the map is the story in order. Drag a chip to reorder. It is the same order as in Edit.

### Edit: manuscript, board, revision

**The manuscript** is a paper-coloured pane showing the story's text in story order. Each block has a head (its number and title, coloured by plotline).

- **Text not in a block yet** is marked with a dashed edge.
- **Crossed-out text** shows struck through, or folded (a switch).
- **Blocks not written yet** show a dashed placeholder with their idea, and "Write it" / "Start writing".
- **Set aside** and **Branches** come below, in sections of their own.
- **Making a block:** select paragraphs inside one block or one loose stretch, then press **Make block** (or Ctrl/Cmd+Shift+B).
- **When there are no blocks:** "Make each paragraph a block".
- **Edit the note** opens the note in the editor (a split on the laptop), at the block.
- On a phone the manuscript and the board/revision take turns.

**The board** (proposal C):

- **The story bar** sits on top, wrapping in rows, or at the side, as a column. Cards are 132×92: number, title, plotline dot, two lines of text, and badges (💬 comments, ⑂ branches, which opens Map).
- **The table** below holds the set-aside blocks wherever they were dropped, and sticky notes.
- **Moving:** drag a card within the bar to reorder (a purple slot shows where it goes). Drag it to the table to set it aside, or from the table to the bar to put it back.
- **Tools:** Move, Link, Note (tap a block to comment on it, or the table for a sticky), Pen.
- **Passes:** POV, Time line, Scenes and summary, Dialogue. Each block gets a badge with its value; tap the badge to tick the block off.

**The revision.**

- **The stepper:** numbered dots in groups (Big picture, Scenes, Line by line, Last look). Done steps show ✓.
- **The step page:** "Step n of N · group", the name, three question cards, and the tool.
- **Done · next step** saves a version named "after n Step" and opens the next step. The note under it says the exact file name.
- **Leaving a step** for another after changes saves "n Step, in progress".

The tools, step by step:

| Step | Tool |
| --- | --- |
| Structure | Beat columns of the current framework (the same beats as in Plan). Tap a block to move it to the next beat. Empty beats are flagged; blocks told after a later beat are flagged too |
| Protagonist and plot | The protagonist's Wants / Because / But / Change (the same card as in Plan), and the plot block by block |
| Character questionnaire | Six questions per character, answers kept |
| Theme | One sentence; motifs, found in the text automatically, with a dot per block |
| POV | One pill per block, cycling through the characters' names and "Omniscient". It warns when there is more than one point of view |
| Time line | Three ways (below). A block's "When" label is set in its panel. Blocks not placed yet are listed with "place" |
| Scenes and summary, Dialogue | A checklist, plus a pass on the board |
| Other steps | A checklist |

The steps for each kind:

- **Short story:** 17 steps (no Chapters; "The first page").
- **Novel:** 18 steps (with Chapters and "The first 5 pages").
- **Poem:** 12 steps: Structure (form), Theme, POV (speaker), Description (images), Beginning and ending, Title, Stanzas, Line breaks, Words, Sound & rhythm, Spelling, Voice.

**The time line, three ways.** "When" is a position from earliest to latest, plus a free label ("30 years ago", "Day 1, 18:00"). In every view you drag a block to change when it happens.

- **Line of time:** an arrow from "Earlier" to "Later". Blocks are pinned above it where they happen, in up to three rows. Below it, arcs follow the order told; red arcs jump back in time.
- **Tracks:** one track per plotline. Blocks are stations, and the story's route runs between them (red dashes go back in time).
- **Told vs happened:** a chart, with the order told across and the time up. A drop is a jump back.

A summary under each names every jump back.

### One panel for a block, everywhere

On the laptop the panel floats; on a phone it is a bottom sheet. It holds:

- the title (editable) and the status;
- the plotline pills (and "+ Plotline");
- Beat (a select);
- When (a label);
- the idea (for blocks not written yet, and branches);
- the actions (below);
- "Open in" the other two views;
- links, with removal;
- comments, which can be added and removed.

The actions:

- **Add a branch.**
- **Set aside** / **Put back in the story.**
- **Cross out** / **Restore.**
- **Open the text**, "Write it" or "Start writing".
- **For a branch:** "Use after <block>" and "Use instead (cross out <block>)".
- **Remove**, only for a block with no text that is in nothing.

### Versions

**The drawer (List)** shows, newest first:

- "Now · not saved yet", with what changed, when there are changes;
- every version: "v4 · after 2 Protagonist and plot", AUTO for automatic ones, the time and file name, tags (Text, Map, Plan, Revision, Comments), and View and Restore.

Above the list:

- **Save version**, with an optional name;
- filter chips: All, Text, Map, Plan, Revision.

**The strip** is a bar along the bottom with one dot per version and "Now". Tapping a dot shows that version; "List" opens the drawer.

**Viewing a version:**

- An amber banner reads "Viewing v1 · …". It says what changed from this version to now (moved, crossed out, restored, new, gone, ± words) and offers **Restore this version** and **Back to now**.
- All three views show the version, and nothing can be changed.

**Restoring:**

1. It saves the current state first, as "Before restoring vN", when there are changes.
2. It writes the version's plan and texts back.
3. It saves "Restored vN · name".

Notes created since that version are left alone.

## 3. What a story is, and the files

**Note story** (short story, poem). The plan's key is the note's path (ending in `.md`). The note is the manuscript. Its blocks are marked by Obsidian comments on lines of their own:

```
%% sp:b1k · La luce %%
Alle sei il guardiano sale …

%% sp:b2x crossed · Il bollettino %%
%%
La radio gracchia …            ← crossed out: kept, hidden
%%

%% sp:/ %%
Text after a block that is not in a block yet (it travels with the block before it)

%% sp:i4 · La boa %%            ← not written yet: the place to write it

%% sp:extra · Below: set aside and branches, not part of the story %%

%% sp:x5 aside · Il cane %%
%%
Il cane abbaia …
%%
```

The rules for these marks:

- **The note decides the order of the story and what is crossed out.** The plan decides everything else.
- **Typing in the note:** text written under a mark joins that block. A mark added by hand (or by the editor command) becomes a block. A mark deleted by hand sets its block aside; nothing is lost.
- **When the order changes** on the board, the strip, or by a crossing, the plugin rewrites the note in the new order. The properties at the top are kept.
- **Hidden bodies** use `%%` lines, or `<!-- -->` when the text itself holds `%%`.
- **What readers see:** reading view and exports never show the marks or the hidden text.

**Folder story** (novel, and every 1.x plan). The plan's key is the folder. Each block has `note`, the path of its note. The order is the plan's `order`. Crossing out and setting aside change the plan only; the notes are untouched.

- Make block cuts the selected paragraphs into a new note, named from its first words, placed after its block.
- "Start writing" makes a note for a block that has none.

**The plan file:** `_planner/<key with / as __>.md`; note stories end in ` · note.md`. It is one line of text, then one JSON block (backticks escaped). The fields, from `src/plan.ts`:

| Field | What it holds |
| --- | --- |
| `folder`, `manuscript` | The story's key; the manuscript note ("" for folder stories) |
| `kind`, `framework` | novel / short / poem; a framework id |
| `premise`, `characters[]` | One sentence; characters with id, name, wants, because, but, change (the first is the protagonist) |
| `places[]`, `themes[]`, `ideas[]` | Items with id and text |
| `lanes[]` | Plotlines: id, name, color |
| `blocks[]` | id, title, lane, at (0–1 in the shape), when {pos 0–100, label} or null, mx/my (map place), idea, branchOf, crossed, aside {x,y} or null, note, mode (scene/summary), comments[] |
| `order[]` | The story in order (crossed-out blocks keep their place) |
| `links[]`, `stickies[]`, `mapStrokes[]`, `boardStrokes[]` | Arrows {a, b, color}; sticky notes; pen strokes {d, color} |
| `revision` | step, done[] ("short:structure"), pov {block: index}, answers {"charId\|i": text}, theme, motifs[], checks[], passDone[] ("pov:blockId") |

A block is always exactly one of: in the story (in `order`), set aside (`aside`), or a branch (`branchOf`). On reading, anything else is set aside, so nothing is lost.

**Story Planner 1.x plans** (with `scenes[]`) are read as folder stories: each scene becomes a block of its note, in the order of its point. They are written back in the new format at the first change.

**Version files.** `_planner/versions/<plan file name without .md>/<story> · v<n> · <name>.md`. The file holds:

- a heading: "Version n of “Il faro” · name", when it was saved, what changed, and how to restore;
- the story as it then read (the marks and hidden text removed; chapter titles for folder stories);
- the data, hidden in a `%%` comment as a JSON block: `{kind: "story-planner-version", id, name, when, auto, tags, snap: {plan, texts: {path: text}}}`. In it, `%` is escaped as `%` and backticks as ```.

Note stories keep the whole manuscript note in `texts`. Folder stories keep every block's note, so for a long novel each version is large; see Open questions.

The versions are kept under `_planner/`, not in `_versions/`, because Note Versions owns `_versions/` and would try to read these files as its own.

## 4. The code

| File | What it does | For the app |
| --- | --- | --- |
| `src/frameworks.ts` | Frameworks, beats, guides, tension curve | Port as it is |
| `src/plan.ts` | The plan: types, reading and writing (with the 1.x upgrade), order, beats, the shape warning, free spots on the map, renames | Port as it is |
| `src/manuscript.ts` | Note stories: parsing and writing the marks, paragraphs, cutting a block (`carve`) | Port as it is |
| `src/revision.ts` | The steps for each kind, version names, the questionnaire, the dialogue share | Port as it is |
| `src/versions.ts` | Version files, what changed (tags, summary), names, the version store | Port the pure part; the store uses the vault |
| `src/story.ts` | One story's plan and text kept in step: reconcile, rewrite the note, make block, add, restore, snapshot | Port (vault calls only) |
| `src/store.ts` | Plan files in `_planner/`, read again after a sync | Port (vault calls only) |
| `src/view.ts` | The view: header, banner, block panel, versions drawer and strip, revision step logic | Rebuild |
| `src/ui-plan.ts`, `ui-map.ts`, `ui-edit.ts`, `ui-revision.ts`, `ui.ts` | Plan, Map, Edit (manuscript, board), Revision and time line, and the shared drawing helpers | Rebuild, keeping the behaviour |
| `src/main.ts` | Commands (Open, Plan the current note's story, Make a block of the selected text with Mod+Shift+B), menus, settings | Rebuild |

## 5. How it was checked

**Node tests: 29.**

- `test/logic.test.mjs` (14): frameworks, the 1.x upgrade, never losing a block, beats and numbers, moving, setting aside, branches, renames, the manuscript format read and written back identically, `%%` inside hidden text, copied marks, cutting blocks, version files read back, tags and summaries, the step lists.
- `test/store.test.mjs` (5): plan files, a sync from another device, renames, versions not read as plans.
- `test/story.test.mjs` (10), a short story in one note from start to end:
  1. one block per paragraph;
  2. reordering rewrites the note;
  3. crossing out hides and restore brings the text back;
  4. set aside and back;
  5. a block not written yet;
  6. text typed under its mark;
  7. a mark added by hand;
  8. make block;
  9. a branch used instead;
  10. a version saved, read by a new store, and restored.

**Headless, in a pretend Obsidian** (`tooling/headless/pretend/sp3_test.py`, `sp3_shots.py`). This runs the plugin's real code at laptop size (1280, mouse) and phone size (390, touch, `body.is-mobile`). Checked at both sizes:

1. moving a block on the map;
2. reordering with the story bar, with the note rewritten;
3. a branch dragged out;
4. a link;
5. Make block from a selection;
6. dragging a card to the table to set it aside;
7. the panel inside the screen;
8. Cross out written to the note;
9. Done saving "v1 · after 2 Protagonist and plot";
10. a change then another step saving "v2 · 3 Character questionnaire, in progress";
11. viewing v1 (banner, nothing can be moved);
12. restoring;
13. dragging on the time line;
14. the strip.

Also:

- 12 screens at both sizes, with no page errors and nothing sticking out of the header or sub-bars;
- a 1.x folder story upgraded, with Make block making a new note and Start writing making a note;
- the built `main.js` loaded the way Obsidian loads plugins.

**Not tested:**

- **Real Obsidian, on either device.** The pretend Obsidian has no real editor, sidebar or icons.
- **The Make block command in the real editor** (Ctrl/Cmd+Shift+B), including whether the shortcut is free in his Obsidian.
- **Opening a note in a split on the laptop** (`getLeaf("split")`).
- **Long-press text selection on Android** in the manuscript pane.
- **Sync of the version files.**
- **Very long novels** (the speed of the board, and version size).
- **The settings tab.**

## 6. Open questions for him, and for the app

1. Keep all three time lines and both version displays, or one of each?
2. The poem steps, and "The first page" for short stories: right, or his own lists?
3. Versions of a long novel copy every chapter each time. For the app: store versions as differences, or only the notes that changed (Note Versions already has a diff engine, `note-versions/src/diff.ts`).
4. Should a block of a folder story be able to hold sections too (a chapter note cut into scenes with marks)? Today a folder story's block is always a whole note.
5. In the app, the manuscript pane should be the real editor with the marks drawn as block heads (a CodeMirror decoration). In the plugin it is a separate reading pane, and editing happens in Obsidian's editor.
