//! Device sync in the simulator (Phase 10): virtual devices that meet each other directly, in any pair, and a
//! virtual storage folder, running the real `wb_sync::mesh` code. Connections can drop after any number of calls,
//! and a sync can be cut off halfway through writing to the vault, as when Android kills the app.

use crate::{Clock, Device};
use std::cell::{Cell, RefCell};
use wb_sync::local::Local;
use wb_sync::mesh::{Blobs, MemBlobs, MemStore, Mesh, Opts, PeerError, Pulled, Store};

pub struct MeshDevice {
    pub dev: Device,
    pub mesh: RefCell<Mesh>,
    pub blobs: MemBlobs,
    clock: Clock,
}

/// A storage folder whose connection can drop.
#[derive(Default)]
pub struct FlakyStore {
    pub inner: MemStore,
    /// Calls left before the connection drops (None: never).
    pub fail_after: Cell<Option<u32>>,
}

impl FlakyStore {
    fn call(&self) -> Result<(), PeerError> {
        if let Some(n) = self.fail_after.get() {
            if n == 0 {
                self.fail_after.set(None);
                return Err(PeerError::Offline("the connection dropped".into()));
            }
            self.fail_after.set(Some(n - 1));
        }
        Ok(())
    }
}

impl Store for FlakyStore {
    fn get(&self, key: &str) -> Result<Option<Vec<u8>>, PeerError> {
        self.call()?;
        self.inner.get(key)
    }
    fn put(&self, key: &str, data: &[u8]) -> Result<(), PeerError> {
        self.call()?;
        self.inner.put(key, data)
    }
    fn list(&self, prefix: &str) -> Result<Vec<String>, PeerError> {
        self.call()?;
        self.inner.list(prefix)
    }
    fn delete(&self, key: &str) -> Result<(), PeerError> {
        self.call()?;
        self.inner.delete(key)
    }
}

impl MeshDevice {
    pub fn new(name: &str, windows: bool, clock: &Clock) -> MeshDevice {
        MeshDevice {
            dev: Device::new(name, windows, clock),
            mesh: RefCell::new(Mesh::new(&format!("id-{}", name.to_lowercase()), name)),
            blobs: MemBlobs::default(),
            clock: clock.clone(),
        }
    }

    pub fn opts(&self, crash_after: Option<usize>) -> Opts<'static> {
        Opts {
            now: self.clock.tick(),
            offset_min: 60,
            save: None,
            crash_after,
        }
    }

    /// Renamed through the app: the sync is told.
    pub fn rename_note(&self, from: &str, to: &str) -> bool {
        match Local::rename(&self.dev, from, to) {
            Ok(to) => {
                self.mesh.borrow_mut().note_rename(from, &to);
                true
            }
            Err(_) => false,
        }
    }

    pub fn scan(&self) {
        let now = self.clock.tick();
        self.mesh
            .borrow_mut()
            .scan(&self.dev, &self.blobs, now)
            .expect("scan");
    }

    /// Takes in `other`'s manifest. Cut off: this device's state stays as it was before (it is saved only at the
    /// end), whatever reached the vault stays.
    pub fn pull_from(
        &self,
        other: &MeshDevice,
        drop_after: Option<u32>,
        crash_after: Option<usize>,
    ) -> Result<Pulled, PeerError> {
        let theirs = other.mesh.borrow().manifest.clone();
        let calls = Cell::new(drop_after);
        let fetch = |h: &str| -> Result<Vec<u8>, PeerError> {
            if let Some(n) = calls.get() {
                if n == 0 {
                    return Err(PeerError::Offline("the connection dropped".into()));
                }
                calls.set(Some(n - 1));
            }
            other
                .blobs
                .get(h)
                .ok_or_else(|| PeerError::Bad(format!("no content {h}")))
        };
        let mut m = self.mesh.borrow().clone();
        let r = m.pull(
            &self.dev,
            &self.blobs,
            &theirs,
            &fetch,
            &self.opts(crash_after),
        );
        match &r {
            Ok(_) => *self.mesh.borrow_mut() = m,
            // What it was about to write was saved before it began.
            Err(_) => self.mesh.borrow_mut().pending = m.pending,
        }
        r
    }

    pub fn sync_store(
        &self,
        store: &dyn Store,
        crash_after: Option<usize>,
    ) -> Result<Pulled, PeerError> {
        // Each pull changes the state only when it finishes, as the app saves it.
        let o = self.opts(crash_after);
        self.mesh
            .borrow_mut()
            .sync_store(&self.dev, &self.blobs, store, &o)
    }
}

/// Two devices meet directly: each scans its vault, then each takes in the other's manifest.
pub fn meet(
    a: &MeshDevice,
    b: &MeshDevice,
    drop_after: Option<u32>,
    crash_after: Option<usize>,
) -> Result<(), PeerError> {
    a.scan();
    b.scan();
    a.pull_from(b, drop_after, crash_after)?;
    b.pull_from(a, drop_after, None)?;
    Ok(())
}
