//! Sync with GitHub (PLAN, section 8): the three-way planner, the merges, the ask rules, the engine that runs one
//! sync pass, and the GitHub transport.
//!
//! - `plan`: what to send and receive, from what is here, what is on GitHub, and what both had at the last sync;
//! - `merge`: a note changed on both devices merged by words, a story note block by block, a data file by fields;
//! - `ask`: when a sync waits for an OK ("Never ask" is the default);
//! - `engine`: one sync pass over a `Local` side (the vault) and a `Remote` side (GitHub, or the simulator's);
//! - `state`: the records of the last sync and the settings (device-only, never synced);
//! - `versions`: conflict versions in Note Versions' format;
//! - `github`: the real GitHub, over HTTPS.

pub mod ask;
pub mod backup;
pub mod engine;
#[cfg(feature = "github")]
pub mod github;
pub mod local;
pub mod merge;
pub mod mesh;
pub mod plan;
pub mod remote;
pub mod state;
pub mod time;
pub mod versions;

pub use engine::{run, Approved, Env, Mode, Progress, RunOpts, Stats, SyncError};
pub use local::{Local, VaultLocal};
pub use remote::{Remote, RemoteError};
pub use state::{Settings, State};
