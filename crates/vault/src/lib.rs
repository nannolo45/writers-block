//! The vault: the folder of Markdown notes and the app's `_` data folders.
//!
//! Phase 0 has the two pieces the spikes and the first tests need: names Windows cannot store
//! (ported from Simple GitHub Sync) and the folder walk used by spike 1. Atomic writes, watching and
//! the trash come in Phase 1 (PLAN, section 12).

pub mod folders;
pub mod names;
pub mod scan;
