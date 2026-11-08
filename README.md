# Writer's Block

A writing app for novels, short stories and poems, built from the author's Obsidian plugins: a calm editor, versions,
sync between laptop and phone that never loses a word, and tools to plan, write and revise. Windows, Linux and
Android, from one code base. Android id: `com.writers.block`.

**Status: Phase 0** (decisions, skeleton, spikes). What is done and what is not: `docs/PLAN.md`, Phase 0 status.

## How it is built

A Tauri 2 shell, a thin Rust layer, and a TypeScript core carried over from the plugins with their tests
(`docs/PLAN.md`, sections 1–4).

| Folder | What it holds |
| --- | --- |
| `crates/` | Rust: `vault` (files, names Windows cannot store, the folder walk), `history`, `sync`, `index`, `spell`, `typeset`, `sim` (the sync simulator). Only `vault` has code in Phase 0 |
| `packages/core/` | The TypeScript core: no DOM, no Tauri. `platform.ts` is the one door to the device; `memory.ts` is a vault in memory for tests; `export/` is Note Export's Word and Markdown exporter, carried over |
| `app/ui/` | The screen: Svelte 5, CodeMirror 6, the shared look (`kit/look.css`). Phase 0 has the pages for spikes 1 and 2 |
| `app/src-tauri/` | The Tauri app: Rust commands, config (`tauri.conf.json`), capabilities, the placeholder icon |
| `tests/` | Fixtures shared by Rust and TypeScript, the fixture vault, screen and real-app tests (from Phase 1) |
| `spikes/` | Phase 0 experiments; `SPIKES.md` says what to try on the devices |
| `scripts/` | Test runner for the core, spike runner, the Android manifest patch |
| `docs/` | `PLAN.md`, `APP_BRIEF.md`, `HANDOVER.md`, `DESIGN.md`, `STORY_PLANNER_2.md` |
| `.github/workflows/build.yml` | Tests, then Windows, Linux and Android builds; a release with the installers for tags `v*` |

## Running things

```bash
npm install                      # once (needs the npm registry)
node scripts/test-core.mjs       # TypeScript core tests
cargo test --workspace           # Rust tests, including the 3,000 shared name cases
npm run spike:word               # spike 4, Word half: writes spikes/out/Il faro (spike 4).docx
cd app && npx tauri dev          # the app on this computer
cd app && npx tauri android dev  # the app on a connected Android phone
```

## Rules

The working rules are in `docs/HANDOVER.md` ("How the author works") and `docs/PLAN.md` (section 4): every write
through `vault`, typing never crosses to Rust, the core never imports Tauri or the DOM, one owner per file format
with shared fixtures, the same change on laptop and phone, and an honest "tested / not tested" with every delivery.
