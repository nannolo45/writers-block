//! The three-way planner: for every file, what is here now, what is on GitHub now, and what both had at the last
//! sync. No disk and no network in here, so it is tested alone.
//!
//! Ported from Simple GitHub Sync 1.13.0, `src/plan.ts`, with its 26 test cases (below, one per past bug).
//! The rule stays: a file is only sent or received when one side really changed it, and no rule depends on a file's
//! age. Where both sides changed a note, the engine merges it (`crate::merge`) instead of letting one side win.

use std::collections::{BTreeMap, BTreeSet, HashMap};

/// Path → git blob hash.
pub type Shas = BTreeMap<String, String>;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct SyncPlan {
    /// Download GitHub's version and write it here.
    pub pull: Vec<(String, String)>,
    /// Remove here: deleted on GitHub and not touched here.
    pub delete_local: Vec<String>,
    /// Send this device's version.
    pub push: Vec<String>,
    /// Delete on GitHub: deleted here.
    pub delete_remote: Vec<String>,
    /// The same on both sides: only record it as synced.
    pub adopt: Vec<(String, String)>,
    /// Gone everywhere: drop the record.
    pub forget: Vec<String>,
    /// On both sides with different content, never synced: keep a copy of this device's, then receive GitHub's.
    pub backup_then_pull: Vec<(String, String)>,
}

impl SyncPlan {
    pub fn is_empty(&self) -> bool {
        self.pull.is_empty()
            && self.delete_local.is_empty()
            && self.push.is_empty()
            && self.delete_remote.is_empty()
            && self.backup_then_pull.is_empty()
    }
}

fn all_paths<'a>(maps: &[&'a Shas]) -> BTreeSet<&'a String> {
    maps.iter().flat_map(|m| m.keys()).collect()
}

/// Files changed here and on GitHub since they last agreed, with different results: the ones to merge.
pub fn find_conflicts(base: &Shas, local: &Shas, remote: &Shas) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for (path, l) in local {
        if let (Some(b), Some(r)) = (base.get(path), remote.get(path)) {
            if l != b && r != b && l != r {
                out.push((path.clone(), r.clone()));
            }
        }
    }
    out
}

pub fn plan_sync(base: &Shas, local: &Shas, remote: &Shas) -> SyncPlan {
    let mut plan = SyncPlan::default();
    for path in all_paths(&[base, local, remote]) {
        let (b, l, r) = (base.get(path), local.get(path), remote.get(path));
        let p = path.clone();
        if l == r {
            match l {
                None => {
                    if b.is_some() {
                        plan.forget.push(p)
                    }
                }
                Some(l) => plan.adopt.push((p, l.clone())),
            }
            continue;
        }
        // Never synced before.
        if b.is_none() {
            match (l, r) {
                (Some(_), None) => plan.push.push(p),
                (None, Some(r)) => plan.pull.push((p, r.clone())),
                (_, r) => plan
                    .backup_then_pull
                    .push((p, r.cloned().unwrap_or_default())),
            }
            continue;
        }
        if l == b {
            // Only GitHub changed it.
            match r {
                None => plan.delete_local.push(p),
                Some(r) => plan.pull.push((p, r.clone())),
            }
            continue;
        }
        // Changed here (and maybe on GitHub too: the engine merges those first).
        if l.is_none() {
            plan.delete_remote.push(p)
        } else {
            plan.push.push(p)
        }
    }
    plan
}

// ---------- what a sync is about to do, for the panel ----------

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Change {
    New,
    Changed,
    Copy,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, PartialEq, Eq, serde::Serialize)]
pub struct PlanView {
    /// Sent to GitHub.
    pub send: Vec<(String, Change)>,
    /// Deleted on GitHub.
    pub send_delete: Vec<String>,
    /// Received; `Copy`: different on both sides at the first sync.
    pub receive: Vec<(String, Change)>,
    /// Deleted on this device.
    pub receive_delete: Vec<String>,
}

impl PlanView {
    pub fn is_empty(&self) -> bool {
        self.send.is_empty()
            && self.send_delete.is_empty()
            && self.receive.is_empty()
            && self.receive_delete.is_empty()
    }
    pub fn count(&self) -> usize {
        self.send.len() + self.send_delete.len() + self.receive.len() + self.receive_delete.len()
    }
    pub fn paths(&self) -> BTreeSet<String> {
        let mut s = BTreeSet::new();
        s.extend(self.send.iter().map(|x| x.0.clone()));
        s.extend(self.send_delete.iter().cloned());
        s.extend(self.receive.iter().map(|x| x.0.clone()));
        s.extend(self.receive_delete.iter().cloned());
        s
    }
}

/// Which files go which way. Nothing here touches the network or the disk.
pub fn summarize(
    plan: &SyncPlan,
    local: &Shas,
    remote: &Shas,
    base: &Shas,
    do_pull: bool,
    do_push: bool,
) -> PlanView {
    let mut v = PlanView::default();
    if do_push {
        for p in &plan.push {
            let k = if remote.contains_key(p) || base.contains_key(p) {
                Change::Changed
            } else {
                Change::New
            };
            v.send.push((p.clone(), k));
        }
        v.send_delete = plan.delete_remote.clone();
    }
    if do_pull {
        for (p, _) in &plan.pull {
            let k = if local.contains_key(p) {
                Change::Changed
            } else {
                Change::New
            };
            v.receive.push((p.clone(), k));
        }
        for (p, _) in &plan.backup_then_pull {
            v.receive.push((p.clone(), Change::Copy));
        }
        v.receive_delete = plan.delete_local.clone();
    }
    v.send.sort();
    v.receive.sort();
    v.send_delete.sort();
    v.receive_delete.sort();
    v
}

/// Takes the paths left out (un-ticked) out of a plan. Returns how many entries went.
pub fn exclude_paths(plan: &mut SyncPlan, ex: &BTreeSet<String>) -> usize {
    if ex.is_empty() {
        return 0;
    }
    let before = plan.push.len()
        + plan.delete_remote.len()
        + plan.pull.len()
        + plan.delete_local.len()
        + plan.backup_then_pull.len();
    plan.push.retain(|p| !ex.contains(p));
    plan.delete_remote.retain(|p| !ex.contains(p));
    plan.pull.retain(|p| !ex.contains(&p.0));
    plan.delete_local.retain(|p| !ex.contains(p));
    plan.backup_then_pull.retain(|p| !ex.contains(&p.0));
    let after = plan.push.len()
        + plan.delete_remote.len()
        + plan.pull.len()
        + plan.delete_local.len()
        + plan.backup_then_pull.len();
    before - after
}

/// Keeps only the sending inside `scope` (one file, or a folder).
pub fn limit_push(plan: &mut SyncPlan, scope: impl Fn(&str) -> bool) {
    plan.push.retain(|p| scope(p));
    plan.delete_remote.retain(|p| scope(p));
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Direction {
    Pull,
    Push,
}

/// "Make one side exactly like the other".
/// - `Pull`: this device ends up as GitHub is (files only here are removed);
/// - `Push`: GitHub ends up as this device is.
///
/// `keep_edits`: files edited here since the last sync, which GitHub did not change, are left alone (they are sent next).
pub fn mirror_plan(
    local: &Shas,
    remote: &Shas,
    base: &Shas,
    dir: Direction,
    keep_edits: bool,
) -> SyncPlan {
    let mut plan = SyncPlan::default();
    for path in all_paths(&[local, remote, base]) {
        let (l, r) = (local.get(path), remote.get(path));
        let p = path.clone();
        if l == r {
            match l {
                None => {
                    if base.contains_key(path) {
                        plan.forget.push(p)
                    }
                }
                Some(l) => plan.adopt.push((p, l.clone())),
            }
        } else if dir == Direction::Pull {
            if keep_edits && l.is_some() && r.is_some() && base.get(path) == r {
                continue;
            }
            match r {
                Some(r) => plan.pull.push((p, r.clone())),
                None => plan.delete_local.push(p),
            }
        } else if l.is_some() {
            plan.push.push(p)
        } else {
            plan.delete_remote.push(p)
        }
    }
    plan
}

/// Files moved or renamed, not deleted: the old path is gone and a new one has the same content, or the app saw
/// the rename (`moved`). Returns the OLD paths; they go away quietly, because nothing is lost.
/// `skip`: never a rename target (the trash: moved there means deleted).
pub fn find_renames(
    plan: &SyncPlan,
    base: &Shas,
    local: &Shas,
    remote: &Shas,
    moved: impl Fn(&str) -> Option<String>,
    skip: impl Fn(&str) -> bool,
) -> BTreeSet<String> {
    let mut out = BTreeSet::new();
    let pool = |paths: Vec<&String>, sha_of: &dyn Fn(&str) -> Option<String>| {
        let mut m: HashMap<String, usize> = HashMap::new();
        for p in paths {
            if let Some(s) = sha_of(p) {
                *m.entry(s).or_default() += 1;
            }
        }
        m
    };
    // Deleted here, and a new file here with the same text: moved here.
    let mut added = pool(
        plan.push
            .iter()
            .filter(|p| !base.contains_key(*p) && !remote.contains_key(*p) && !skip(p))
            .collect(),
        &|p| local.get(p).cloned(),
    );
    for p in &plan.delete_remote {
        // Changed on GitHub since: the old name holds an edit the new one lacks, so it is a deletion (into the
        // trash), not a quiet rename. Found by the simulator.
        if remote.contains_key(p) && remote.get(p) != base.get(p) {
            continue;
        }
        let to = moved(p);
        if let Some(to) = to.filter(|t| local.contains_key(t) && !skip(t)) {
            let _ = to;
            out.insert(p.clone());
            continue;
        }
        if let Some(n) = base.get(p).and_then(|s| added.get_mut(s)) {
            if *n > 0 {
                *n -= 1;
                out.insert(p.clone());
            }
        }
    }
    // Deleted on GitHub, and a new file there with the same text: moved there.
    let mut arrived = pool(
        plan.pull
            .iter()
            .map(|x| &x.0)
            .filter(|p| !base.contains_key(*p) && !local.contains_key(*p) && !skip(p))
            .collect(),
        &|p| remote.get(p).cloned(),
    );
    for p in &plan.delete_local {
        if let Some(n) = base.get(p).and_then(|s| arrived.get_mut(s)) {
            if *n > 0 {
                *n -= 1;
                out.insert(p.clone());
            }
        }
    }
    out
}

#[cfg(test)]
mod tests {
    //! The plugin's `test/plan.test.mjs`, case for case.
    use super::*;

    fn m(pairs: &[(&str, &str)]) -> Shas {
        pairs
            .iter()
            .map(|(a, b)| (a.to_string(), b.to_string()))
            .collect()
    }
    fn run(b: &[(&str, &str)], l: &[(&str, &str)], r: &[(&str, &str)]) -> SyncPlan {
        plan_sync(&m(b), &m(l), &m(r))
    }
    fn s(v: &[&str]) -> Vec<String> {
        v.iter().map(|x| x.to_string()).collect()
    }
    fn ps(v: &[(&str, &str)]) -> Vec<(String, String)> {
        v.iter()
            .map(|(a, b)| (a.to_string(), b.to_string()))
            .collect()
    }
    fn set(v: &[&str]) -> BTreeSet<String> {
        v.iter().map(|x| x.to_string()).collect()
    }
    fn none(_: &str) -> Option<String> {
        None
    }
    fn no(_: &str) -> bool {
        false
    }

    #[test]
    fn nothing_changed() {
        let p = run(&[("a", "1")], &[("a", "1")], &[("a", "1")]);
        assert!(p.pull.is_empty() && p.push.is_empty());
        assert!(p.delete_local.is_empty() && p.delete_remote.is_empty());
    }
    #[test]
    fn edited_locally_push() {
        assert_eq!(
            run(&[("a", "1")], &[("a", "2")], &[("a", "1")]).push,
            s(&["a"])
        );
    }
    #[test]
    fn edited_remotely_pull() {
        assert_eq!(
            run(&[("a", "1")], &[("a", "1")], &[("a", "2")]).pull,
            ps(&[("a", "2")])
        );
    }
    #[test]
    fn edited_on_both_this_device_sends() {
        let p = run(&[("a", "1")], &[("a", "2")], &[("a", "3")]);
        assert_eq!(p.push, s(&["a"]));
        assert!(p.pull.is_empty());
    }
    #[test]
    fn conflicts_changed_on_both_sides_with_different_results() {
        let c = find_conflicts(
            &m(&[("a", "1"), ("b", "1"), ("c", "1"), ("d", "1")]),
            &m(&[("a", "2"), ("b", "2"), ("c", "1"), ("d", "2")]),
            &m(&[("a", "3"), ("b", "2"), ("c", "3"), ("d", "1")]),
        );
        assert_eq!(c, ps(&[("a", "3")]));
    }
    #[test]
    fn conflicts_never_synced_is_not_one() {
        assert!(find_conflicts(&m(&[]), &m(&[("a", "2")]), &m(&[("a", "3")])).is_empty());
        assert!(find_conflicts(&m(&[("a", "1")]), &m(&[]), &m(&[("a", "3")])).is_empty());
    }
    #[test]
    fn both_made_the_identical_edit() {
        let p = run(&[("a", "1")], &[("a", "2")], &[("a", "2")]);
        assert!(p.push.is_empty() && p.pull.is_empty());
        assert_eq!(p.adopt, ps(&[("a", "2")]));
    }
    #[test]
    fn new_local_file_push() {
        assert_eq!(run(&[], &[("a", "1")], &[]).push, s(&["a"]));
    }
    #[test]
    fn new_remote_file_pull() {
        assert_eq!(run(&[], &[], &[("a", "1")]).pull, ps(&[("a", "1")]));
    }
    #[test]
    fn deleted_locally_untouched_remotely() {
        assert_eq!(
            run(&[("a", "1")], &[], &[("a", "1")]).delete_remote,
            s(&["a"])
        );
    }
    #[test]
    fn deleted_locally_edited_remotely_this_device_wins() {
        assert_eq!(
            run(&[("a", "1")], &[], &[("a", "2")]).delete_remote,
            s(&["a"])
        );
    }
    #[test]
    fn deleted_remotely_untouched_locally() {
        assert_eq!(
            run(&[("a", "1")], &[("a", "1")], &[]).delete_local,
            s(&["a"])
        );
    }
    #[test]
    fn deleted_remotely_edited_locally_restores() {
        assert_eq!(run(&[("a", "1")], &[("a", "2")], &[]).push, s(&["a"]));
    }
    #[test]
    fn deleted_on_both_forget() {
        assert_eq!(run(&[("a", "1")], &[], &[]).forget, s(&["a"]));
    }
    #[test]
    fn first_sync_differs_keeps_remote_backs_up_local() {
        let p = run(&[], &[("a", "L")], &[("a", "R")]);
        assert_eq!(p.backup_then_pull, ps(&[("a", "R")]));
        assert!(p.push.is_empty());
    }
    #[test]
    fn first_sync_identical_adopt() {
        assert_eq!(
            run(&[], &[("a", "1")], &[("a", "1")]).adopt,
            ps(&[("a", "1")])
        );
    }
    #[test]
    fn mixed() {
        let p = run(
            &[("a", "1"), ("b", "1"), ("c", "1")],
            &[("a", "2"), ("b", "1"), ("d", "9")],
            &[("a", "1"), ("b", "5"), ("c", "1"), ("e", "7")],
        );
        assert_eq!(p.push, s(&["a", "d"]));
        assert_eq!(
            p.pull.iter().map(|x| x.0.as_str()).collect::<Vec<_>>(),
            ["b", "e"]
        );
        assert_eq!(p.delete_remote, s(&["c"]));
    }
    #[test]
    fn summary_says_what_goes_which_way() {
        let b = m(&[("a", "1"), ("c", "1"), ("d", "1"), ("gone", "1")]);
        let l = m(&[("a", "2"), ("c", "1"), ("d", "1"), ("n", "9"), ("x", "5")]);
        let r = m(&[
            ("a", "1"),
            ("c", "3"),
            ("d", "1"),
            ("gone", "1"),
            ("x", "6"),
        ]);
        let p = plan_sync(&b, &l, &r);
        let v = summarize(&p, &l, &r, &b, true, true);
        assert_eq!(
            v.send,
            vec![("a".into(), Change::Changed), ("n".into(), Change::New)]
        );
        assert_eq!(v.send_delete, s(&["gone"]));
        assert_eq!(
            v.receive,
            vec![("c".into(), Change::Changed), ("x".into(), Change::Copy)]
        );
        assert!(summarize(&p, &l, &r, &b, false, true).receive.is_empty());
        assert!(!v.is_empty());
        let e = Shas::new();
        assert!(summarize(&plan_sync(&e, &e, &e), &e, &e, &e, true, true).is_empty());
    }
    #[test]
    fn unticked_files_are_left_out_and_counted() {
        let mut p = run(
            &[("a", "1"), ("b", "1")],
            &[("a", "2"), ("b", "2"), ("n", "1")],
            &[("a", "1"), ("b", "1")],
        );
        assert_eq!(exclude_paths(&mut p, &set(&["b"])), 1);
        assert_eq!(p.push, s(&["a", "n"]));
        assert_eq!(exclude_paths(&mut p, &set(&[])), 0);
    }
    #[test]
    fn push_of_one_folder_or_file_only() {
        let mut p = run(
            &[],
            &[("d/a", "1"), ("d/b", "1"), ("e/c", "1"), ("d2/x", "1")],
            &[],
        );
        limit_push(&mut p, |x| x.starts_with("d/"));
        assert_eq!(p.push, s(&["d/a", "d/b"]));
        let mut q = run(&[("d/z", "1")], &[("e/c", "1")], &[("d/z", "1")]);
        limit_push(&mut q, |x| x == "d/z");
        assert_eq!(q.delete_remote, s(&["d/z"]));
        assert!(q.push.is_empty());
    }
    #[test]
    fn mirror_pull_this_device_becomes_github() {
        let p = mirror_plan(
            &m(&[("a", "1"), ("b", "2"), ("only", "9")]),
            &m(&[("a", "1"), ("b", "3"), ("c", "4")]),
            &m(&[("a", "1"), ("b", "2")]),
            Direction::Pull,
            false,
        );
        assert_eq!(
            p.pull.iter().map(|x| x.0.as_str()).collect::<Vec<_>>(),
            ["b", "c"]
        );
        assert_eq!(p.delete_local, s(&["only"]));
        assert!(p.push.is_empty() && p.delete_remote.is_empty());
    }
    #[test]
    fn mirror_pull_restores_files_deleted_here() {
        let p = mirror_plan(
            &m(&[]),
            &m(&[("a", "1")]),
            &m(&[("a", "1")]),
            Direction::Pull,
            false,
        );
        assert_eq!(p.pull, ps(&[("a", "1")]));
        assert!(p.delete_remote.is_empty());
    }
    #[test]
    fn mirror_push_github_becomes_this_device() {
        let p = mirror_plan(
            &m(&[("a", "1"), ("b", "2"), ("n", "5")]),
            &m(&[("a", "1"), ("b", "3"), ("c", "4")]),
            &m(&[]),
            Direction::Push,
            false,
        );
        assert_eq!(p.push, s(&["b", "n"]));
        assert_eq!(p.delete_remote, s(&["c"]));
        assert!(p.pull.is_empty() && p.delete_local.is_empty());
    }
    #[test]
    fn a_rename_is_not_a_deletion() {
        let (b, l, r) = (
            m(&[("old", "1"), ("keep", "2")]),
            m(&[("nw", "1"), ("keep", "2")]),
            m(&[("old", "1"), ("keep", "2")]),
        );
        let p = plan_sync(&b, &l, &r);
        assert_eq!(find_renames(&p, &b, &l, &r, none, no), set(&["old"]));
    }
    #[test]
    fn a_rename_with_edits_is_known_from_the_apps_event() {
        let (b, l, r) = (m(&[("old", "1")]), m(&[("nw", "9")]), m(&[("old", "1")]));
        let p = plan_sync(&b, &l, &r);
        assert!(find_renames(&p, &b, &l, &r, none, no).is_empty());
        let moved = |x: &str| (x == "old").then(|| "nw".to_string());
        assert_eq!(find_renames(&p, &b, &l, &r, moved, no), set(&["old"]));
    }
    #[test]
    fn renamed_here_but_edited_on_github_is_not_quiet() {
        let (b, l, r) = (m(&[("old", "1")]), m(&[("nw", "1")]), m(&[("old", "2")]));
        let p = plan_sync(&b, &l, &r);
        assert_eq!(p.delete_remote, s(&["old"]));
        assert!(find_renames(&p, &b, &l, &r, |_| Some("nw".into()), no).is_empty());
    }
    #[test]
    fn a_real_deletion_is_still_one_and_a_rename_on_github_is_recognised() {
        let (b, l, r) = (
            m(&[("old", "1"), ("gone", "5")]),
            m(&[("old", "1"), ("gone", "5")]),
            m(&[("nw", "1")]),
        );
        let p = plan_sync(&b, &l, &r);
        assert_eq!(find_renames(&p, &b, &l, &r, none, no), set(&["old"]));
        let (b2, l2, r2) = (m(&[("gone", "5")]), m(&[]), m(&[("gone", "5")]));
        assert!(find_renames(&plan_sync(&b2, &l2, &r2), &b2, &l2, &r2, none, no).is_empty());
    }
}
