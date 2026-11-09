//! The vault: the folder of Markdown notes and the app's `_` data folders.
//!
//! - `store`: every read and write of the app (atomic writes, renames that never overwrite, the trash);
//! - `watch`: changes made outside the app;
//! - `names`: names Windows cannot store (ported from Simple GitHub Sync);
//! - `folders`: the folder chooser; `scan`: the timed walk from spike 1.

pub mod find;
pub mod folders;
pub mod names;
pub mod scan;
pub mod store;
pub mod watch;

pub use store::{check, Entry, Keeper, Kind, Vault, VaultError, Written, TRASH};
