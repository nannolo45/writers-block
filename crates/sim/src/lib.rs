//! The sync simulator (PLAN, section 8, point 7): virtual devices and a virtual GitHub, running the real sync
//! engine (`wb_sync::run`). The scenarios are in `tests/`: the plugin's own simulations, the merges, and property
//! tests that throw thousands of random edits, renames, deletions, offline periods and crashes in the middle of a
//! sync at two or three devices, then check that all of them end identical and that no word was lost.

use std::cell::{Cell, RefCell};
use std::collections::{BTreeMap, BTreeSet, HashMap};
use std::rc::Rc;
use wb_sync::local::{Local, LocalFile};
use wb_sync::remote::{git_blob_sha, Addition, RResult, Remote, RemoteError, TreeEntry};
use wb_sync::{Env, RunOpts, Settings, State, Stats, SyncError};

pub mod mesh;

/// One clock for the whole simulation: every event moves it on, so times are distinct and ordered.
#[derive(Clone, Default)]
pub struct Clock(Rc<Cell<i64>>);

impl Clock {
    pub fn tick(&self) -> i64 {
        let t = self.0.get() + 1000;
        self.0.set(t);
        t
    }
    pub fn now(&self) -> i64 {
        self.0.get()
    }
}

// ---------- GitHub ----------

struct Commit {
    parent: Option<String>,
    tree: BTreeMap<String, String>,
    body: String,
    at: i64,
}

pub struct FakeGitHub {
    blobs: RefCell<HashMap<String, Vec<u8>>>,
    commits: RefCell<HashMap<String, Commit>>,
    head: RefCell<String>,
    n: Cell<u32>,
    pub log: RefCell<Vec<String>>,
    clock: Clock,
    /// Calls left before the connection drops (None: never).
    pub fail_after: Cell<Option<u32>>,
    /// The next commit fails (the connection drops while sending).
    pub fail_commit: Cell<bool>,
}

impl FakeGitHub {
    pub fn new(clock: &Clock) -> Self {
        let mut commits = HashMap::new();
        commits.insert(
            "c0".to_string(),
            Commit {
                parent: None,
                tree: BTreeMap::new(),
                body: String::new(),
                at: 0,
            },
        );
        FakeGitHub {
            blobs: RefCell::new(HashMap::new()),
            commits: RefCell::new(commits),
            head: RefCell::new("c0".into()),
            n: Cell::new(0),
            log: RefCell::new(vec![]),
            clock: clock.clone(),
            fail_after: Cell::new(None),
            fail_commit: Cell::new(false),
        }
    }

    fn call(&self) -> RResult<()> {
        if let Some(n) = self.fail_after.get() {
            if n == 0 {
                return Err(RemoteError::Offline("the connection dropped".into()));
            }
            self.fail_after.set(Some(n - 1));
        }
        Ok(())
    }

    pub fn paths(&self) -> Vec<String> {
        self.files().into_keys().collect()
    }

    /// Every file on GitHub now, with its text.
    pub fn files(&self) -> BTreeMap<String, Vec<u8>> {
        let c = self.commits.borrow();
        let blobs = self.blobs.borrow();
        c[&*self.head.borrow()]
            .tree
            .iter()
            .map(|(p, s)| (p.clone(), blobs[s].clone()))
            .collect()
    }

    pub fn text(&self, path: &str) -> Option<String> {
        self.files()
            .get(path)
            .map(|d| String::from_utf8_lossy(d).into_owned())
    }

    /// A commit made by someone else (an older version of the plugin, say).
    pub fn put(&self, files: &[(&str, &str)], dels: &[&str]) {
        let adds: Vec<Addition> = files
            .iter()
            .map(|(p, t)| Addition {
                path: p.to_string(),
                data: t.as_bytes().to_vec(),
            })
            .collect();
        let dels: Vec<String> = dels.iter().map(|s| s.to_string()).collect();
        let h = self.head.borrow().clone();
        self.commit(&h, "outside", "Device: elsewhere", &adds, &dels)
            .expect("commit");
    }
}

impl Remote for FakeGitHub {
    fn head(&self) -> RResult<String> {
        self.call()?;
        Ok(self.head.borrow().clone())
    }
    fn tree(&self, commit: &str) -> RResult<Vec<TreeEntry>> {
        self.call()?;
        let c = self.commits.borrow();
        let blobs = self.blobs.borrow();
        let t = &c
            .get(commit)
            .ok_or_else(|| RemoteError::Other(format!("no commit {commit}")))?
            .tree;
        Ok(t.iter()
            .map(|(p, s)| TreeEntry {
                path: p.clone(),
                sha: s.clone(),
                size: blobs[s].len() as u64,
            })
            .collect())
    }
    fn blob(&self, sha: &str) -> RResult<Vec<u8>> {
        self.call()?;
        self.blobs
            .borrow()
            .get(sha)
            .cloned()
            .ok_or_else(|| RemoteError::Other(format!("no blob {sha}")))
    }
    fn commit(
        &self,
        expected: &str,
        headline: &str,
        body: &str,
        adds: &[Addition],
        dels: &[String],
    ) -> RResult<String> {
        self.call()?;
        if self.fail_commit.replace(false) {
            return Err(RemoteError::Offline(
                "the connection dropped while sending".into(),
            ));
        }
        if *self.head.borrow() != expected {
            return Err(RemoteError::Stale(
                "expected branch to point to another commit".into(),
            ));
        }
        let mut tree = self.commits.borrow()[expected].tree.clone();
        for p in dels {
            if tree.remove(p).is_none() {
                return Err(RemoteError::StaleRecord(format!(
                    "requested for deletion which does not exist: {p}"
                )));
            }
        }
        for a in adds {
            let s = git_blob_sha(&a.data);
            self.blobs.borrow_mut().insert(s.clone(), a.data.clone());
            tree.insert(a.path.clone(), s);
        }
        self.n.set(self.n.get() + 1);
        let id = format!("c{}", self.n.get());
        self.commits.borrow_mut().insert(
            id.clone(),
            Commit {
                parent: Some(expected.to_string()),
                tree,
                body: body.to_string(),
                at: self.clock.tick(),
            },
        );
        *self.head.borrow_mut() = id.clone();
        self.log.borrow_mut().push(headline.to_string());
        Ok(id)
    }
    fn last_edit(&self, path: &str) -> RResult<Option<(i64, String)>> {
        self.call()?;
        let c = self.commits.borrow();
        let mut cur = Some(self.head.borrow().clone());
        while let Some(id) = cur {
            let k = &c[&id];
            let before = k.parent.as_ref().and_then(|p| c[p].tree.get(path));
            if k.tree.get(path) != before {
                let dev = k
                    .body
                    .lines()
                    .find_map(|l| l.strip_prefix("Device: "))
                    .unwrap_or("")
                    .trim()
                    .to_string();
                return Ok(Some((k.at, dev)));
            }
            cur = k.parent.clone();
        }
        Ok(None)
    }
    fn messages_between(&self, from: &str, to: &str) -> RResult<Vec<String>> {
        self.call()?;
        let c = self.commits.borrow();
        let mut out = Vec::new();
        let mut cur = Some(to.to_string());
        while let Some(id) = cur {
            if id == from {
                break;
            }
            let Some(k) = c.get(&id) else { break };
            out.push(k.body.clone());
            cur = k.parent.clone();
        }
        Ok(out)
    }
    fn commit_time(&self, commit: &str) -> RResult<i64> {
        self.call()?;
        Ok(self.commits.borrow().get(commit).map(|c| c.at).unwrap_or(0))
    }
}

// ---------- a device ----------

/// Characters Windows refuses in a name, and a dot or space at the end.
fn windows_refuses(path: &str) -> bool {
    path.split('/').any(|s| {
        s.chars().any(|c| "?:*\"<>|\\".contains(c)) || s.ends_with('.') || s.ends_with(' ')
    })
}

pub struct Device {
    pub name: String,
    pub windows: bool,
    pub files: RefCell<BTreeMap<String, (Vec<u8>, i64)>>,
    /// What went into this device's local history: (path, text, why).
    pub history: RefCell<Vec<(String, Vec<u8>, String)>>,
    pub state: RefCell<State>,
    pub settings: Settings,
    clock: Clock,
}

impl Device {
    pub fn new(name: &str, windows: bool, clock: &Clock) -> Device {
        Device {
            name: name.into(),
            windows,
            files: RefCell::new(BTreeMap::new()),
            history: RefCell::new(vec![]),
            state: RefCell::new(State::default()),
            settings: Settings {
                repo: "me/notes".into(),
                branch: "main".into(),
                device: name.into(),
                ..Settings::default()
            },
            clock: clock.clone(),
        }
    }

    /// The author typing: the whole note replaced, at the current time.
    pub fn type_text(&self, path: &str, text: &str) {
        let t = self.clock.tick();
        self.files
            .borrow_mut()
            .insert(path.into(), (text.as_bytes().to_vec(), t));
    }

    pub fn text(&self, path: &str) -> Option<String> {
        self.files
            .borrow()
            .get(path)
            .map(|f| String::from_utf8_lossy(&f.0).into_owned())
    }

    /// Paths outside the trash.
    pub fn paths(&self) -> Vec<String> {
        self.files
            .borrow()
            .keys()
            .filter(|p| !p.starts_with("_trash/"))
            .cloned()
            .collect()
    }

    pub fn all(&self) -> BTreeMap<String, Vec<u8>> {
        self.files
            .borrow()
            .iter()
            .map(|(k, v)| (k.clone(), v.0.clone()))
            .collect()
    }

    /// Deleted through the app: moved to the trash.
    pub fn delete(&self, path: &str) {
        let _ = Local::remove(self, path, true);
    }

    /// Removed outside the app (a file manager): no copy in the trash.
    pub fn delete_quietly(&self, path: &str) {
        self.files.borrow_mut().remove(path);
    }

    /// Renamed through the app: the sync is told.
    pub fn rename_note(&self, from: &str, to: &str) -> bool {
        match Local::rename(self, from, to) {
            Ok(to) => {
                self.state.borrow_mut().note_rename(from, &to);
                true
            }
            Err(_) => false,
        }
    }

    pub fn sync(&self, gh: &dyn Remote) -> Result<Stats, SyncError> {
        self.sync_with(
            gh,
            &RunOpts {
                recheck: true,
                ..RunOpts::default()
            },
        )
    }

    pub fn sync_with(&self, gh: &dyn Remote, opts: &RunOpts) -> Result<Stats, SyncError> {
        let clock = self.clock.clone();
        let now = move || clock.now();
        let env = Env {
            now: &now,
            offset_min: 60,
            tags_of: &|_| BTreeSet::new(),
            progress: &|_| {},
            save: &|_| {},
            sleep_ms: &|_| {},
        };
        let mut st = self.state.borrow().clone();
        let r = wb_sync::run(self, gh, &self.settings, &mut st, opts, &env);
        *self.state.borrow_mut() = st;
        r
    }

    fn put(&self, path: &str, data: &[u8], mtime: Option<i64>) -> Result<(), String> {
        if self.windows && windows_refuses(path) {
            return Err(format!("ENOENT: no such file or directory, open '{path}'"));
        }
        let mut f = self.files.borrow_mut();
        if f.keys().any(|k| k.starts_with(&format!("{path}/"))) {
            return Err(format!("A folder is already there: {path}"));
        }
        let t = mtime.unwrap_or_else(|| self.clock.tick());
        f.insert(path.into(), (data.to_vec(), t));
        Ok(())
    }

    fn numbered(path: &str, n: u32) -> String {
        let slash = path.rfind('/').map(|i| i + 1).unwrap_or(0);
        match path.rfind('.') {
            Some(d) if d > slash => format!("{} ({n}){}", &path[..d], &path[d..]),
            _ => format!("{path} ({n})"),
        }
    }
}

impl Local for Device {
    fn files(&self) -> Result<Vec<LocalFile>, String> {
        Ok(self
            .files
            .borrow()
            .iter()
            .filter(|(p, _)| !p.split('/').any(|s| s.starts_with('.')))
            .map(|(p, (d, t))| LocalFile {
                path: p.clone(),
                size: d.len() as u64,
                mtime: *t,
            })
            .collect())
    }
    fn read(&self, path: &str) -> Result<Option<Vec<u8>>, String> {
        Ok(self.files.borrow().get(path).map(|f| f.0.clone()))
    }
    fn write(
        &self,
        path: &str,
        data: &[u8],
        reason: &str,
        mtime: Option<i64>,
    ) -> Result<(), String> {
        if let Some(old) = self.files.borrow().get(path) {
            if old.0 == data {
                return Ok(());
            }
            self.history
                .borrow_mut()
                .push((path.into(), old.0.clone(), reason.into()));
        }
        self.put(path, data, mtime)
    }
    fn stat(&self, path: &str) -> Option<(u64, i64)> {
        self.files
            .borrow()
            .get(path)
            .map(|f| (f.0.len() as u64, f.1))
    }
    fn exists(&self, path: &str) -> bool {
        let f = self.files.borrow();
        f.contains_key(path) || f.keys().any(|k| k.starts_with(&format!("{path}/")))
    }
    fn remove(&self, path: &str, to_trash: bool) -> Result<(), String> {
        let Some(data) = self.read(path)? else {
            return Ok(());
        };
        let same = wb_sync::local::in_trash_already(self, path, &data);
        self.files.borrow_mut().remove(path);
        let copy = format!("_trash/{path}");
        if to_trash && !same {
            let mut to = copy.clone();
            let mut n = 2;
            while self.exists(&to) {
                to = Device::numbered(&copy, n);
                n += 1;
            }
            let t = self.clock.tick();
            self.files.borrow_mut().insert(to, (data, t));
        } else {
            self.history
                .borrow_mut()
                .push((path.into(), data, "removed".into()));
        }
        Ok(())
    }
    fn rename(&self, from: &str, to: &str) -> Result<String, String> {
        if self.windows && windows_refuses(to) {
            return Err("refused".into());
        }
        if self.exists(to) {
            return Err(format!("Already exists: {to}"));
        }
        let mut f = self.files.borrow_mut();
        let moving: Vec<String> = f
            .keys()
            .filter(|k| *k == from || k.starts_with(&format!("{from}/")))
            .cloned()
            .collect();
        if moving.is_empty() {
            return Err(format!("No such file or folder: {from}"));
        }
        for k in moving {
            let v = f.remove(&k).unwrap_or_default();
            f.insert(format!("{to}{}", &k[from.len()..]), v);
        }
        Ok(to.into())
    }
    fn keep(&self, path: &str, data: &[u8], reason: &str) {
        self.history
            .borrow_mut()
            .push((path.into(), data.to_vec(), reason.into()));
    }
}
