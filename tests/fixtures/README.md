# Test fixtures

- `vault/`: a small vault with the same shapes as the author's: a story note with Story Planner 2 marks (one block
  crossed out, one not written yet), a name with a look-alike `？`, a hidden `.obsidian` folder. It grows each phase
  (`_organizer`, `_versions`, `_comments`, `_planner` files from the plugins' own tests).
- `formats/`: files both Rust and TypeScript must read or produce the same way (PLAN, section 4, rule 7).
  `names.jsonl` holds 3,000 cases made by the plugin's `names.ts` (`make-names.mjs`); the Rust test
  `crates/vault/tests/shared_names.rs` checks the port against every one.
- `formats/canvas/`: JSON Canvas files as Obsidian writes them (Phase 6B). `jsoncanvas-sample.canvas` is the sample
  canvas of the JSON Canvas spec (github.com/obsidianmd/jsoncanvas, MIT), made in Obsidian; `il-faro.canvas` has
  every kind of node, arrows with labels, colours and ends, and fields the app does not know. `core/canvas` must write
  both back byte for byte.
- `formats/kanban/`: notes in the Kanban plugin's Markdown, laid out as its `boardToMd` writes them (Phase 6B):
  columns, cards on two lines, a Complete column, the archive and the settings block. `core/kanban` must write them
  back byte for byte.
