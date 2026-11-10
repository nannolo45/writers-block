# Writer’s Block

A writing app for novels, short stories and poems, built from the author's Obsidian plugins: a calm editor, versions,
sync between laptop and phone that never loses a word, and tools to plan, write and revise. Windows, Linux and
Android, from one code base. Android id: `com.writers.block`.

**Status (10 Nov 2026): release 0.10.0.** Phases 0, 1, 2, 3, 7, 4B and the first delivery of 4C are built (vault and
history, sync with a real merge, writing tools, Submissions and Story Planner 2, the file list and the frame, the Library
and works); next is Phase 5, links, search and the bible. Where each phase stands: `docs/PHASES.md`; what was built and tested in each: `docs/progress/phase-<n>.md`.

## How it is built

A Tauri 2 shell, a thin Rust layer, and a TypeScript core carried over from the plugins with their tests
(`docs/PLAN.md`, sections 1–4).

| Folder | What it holds |
| --- | --- |
| `crates/` | Rust: `vault` (safe writes, the trash, watching, names Windows cannot store, find in all notes), `history` (local history, recovery journal, saved file list), `sync` (planner, merges, engine, GitHub, backup), `sim` (the sync simulator and its property tests), `spell` (spelling), `typeset` (PDF); `index` comes in Phase 5 |
| `packages/core/` | The TypeScript core: no DOM, no Tauri. `platform.ts` is the one door to the device; `memory.ts` a vault in memory for tests; `session.ts` one open note (autosave, journal, outside changes); `readers.ts` what readers see and counts; `formats/` the plugins' data files; `organizer/` File Organizer; `story/` Story Planner 2; `versions/` Note Versions' format; `writing/` grammar, typography, goals, poems; `tools/` Submissions; `export/` Note Export's Word and Markdown exporter |
| `app/ui/` | The screen: Svelte 5, CodeMirror 6 (`editor/`), the frame (`App.svelte`), the views (`views/`), the story screens (`story/`), the app's state and its list of commands (`state/`), the shared look and parts (`kit/`) |
| `app/src-tauri/` | The Tauri app: Rust commands, config (`tauri.conf.json`), capabilities, the placeholder icon |
| `tests/` | Fixtures shared by Rust and TypeScript, the fixture vault, screen and real-app tests (from Phase 1) |
| `spikes/` | Phase 0 experiments; `SPIKES.md` says what to try on the devices |
| `scripts/` | Test runner for the core, spike runner, the Android manifest patch |
| `docs/` | `HANDOVER.md` (start here), `APP_DESIGN.md`, `PLAN.md`, `PHASES.md`, `progress/phase-<n>.md`, `APP_BRIEF.md`, `DESIGN.md`, `STORY_PLANNER_2.md` |
| `.github/workflows/build.yml` | Tests, then Windows, Linux and Android builds; on every push to `main`, the release of the version in `app/src-tauri/tauri.conf.json` with the installers |

## Running things

```bash
npm install                      # once (needs the npm registry)
node scripts/test-core.mjs       # TypeScript core tests
cargo test --workspace           # Rust tests, including the 3,000 shared name cases and 400 simulator runs
PROPTEST_CASES=10000 cargo test -p wb-sim --release --test random   # the sync simulator, harder
npx playwright test              # screens, laptop and phone, Chromium and WebKit
npm run spike:word               # spike 4, Word half: writes spikes/out/Il faro (spike 4).docx
cd app && npx tauri dev          # the app on this computer
cd app && npx tauri android dev  # the app on a connected Android phone
```

## Rules

The working rules are in `docs/HANDOVER.md` ("How the author works") and `docs/PLAN.md` (section 4): every write
through `vault`, typing never crosses to Rust, the core never imports Tauri or the DOM, one owner per file format
with shared fixtures, the same change on laptop and phone, and an honest "tested / not tested" with every delivery.
