//! Device sync (PHASES, Phase 10; the design: "Writer's Block: sync without GitHub"): devices sync with each other
//! directly when they can reach each other, and through a storage folder when they can't. There is no hub: every
//! device keeps a manifest of the vault's files with a version stamp per file, and two manifests are brought
//! together the same way whether the other side is a device or the storage folder.
//!
//! - `stamp`: version stamps (which device changed a file how many times);
//! - `manifest`: a file's versions, by an id that survives renames;
//! - `resolve`: two entries for one file brought together, merging with `crate::merge` when both changed it;
//! - `device`: one device: scanning its vault, pulling a peer's manifest, syncing with the storage folder;
//! - `store`: this device's contents by hash, and the storage folder;
//! - `crypt`: the storage folder encrypted with the sync password;
//! - `webdav`: a storage folder over WebDAV (his NAS).
//!
//! The vault stays plain files: nothing of this is written into it, except what sync always wrote there (the
//! trash, conflict versions).

pub mod crypt;
pub mod device;
pub mod manifest;
pub mod resolve;
pub mod stamp;
pub mod store;
#[cfg(feature = "webdav")]
pub mod webdav;

pub use device::{Mesh, Opts, Pulled, Scanned};
pub use manifest::{hash, Entry, Manifest, Version};
pub use stamp::{Order, Stamp};
pub use store::{Blobs, DirBlobs, DirStore, MemBlobs, MemStore, PeerError, Store};
