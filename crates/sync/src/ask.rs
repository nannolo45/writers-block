//! When a sync waits for the author's OK. "Never ask" is the default and means never. The rules he can add are
//! built on screen (the shared rule builder) and matched here.
//!
//! Ported from Simple GitHub Sync 1.13.0, `src/ask.ts`. An automatic run never waits for an answer: what needs a
//! yes is held back and shown in the sync panel with a tick box for each file, and the rest goes ahead.

use crate::plan::SyncPlan;
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum AskMode {
    Always,
    Rules,
    #[default]
    Never,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum Match {
    #[default]
    Any,
    All,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RuleKind {
    Send,
    Receive,
    Delete,
    Count,
    Folder,
    Tag,
    Recent,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Default)]
#[serde(rename_all = "lowercase")]
pub enum RuleDir {
    #[default]
    Any,
    Send,
    Receive,
}

/// The plugin's rule, field for field, so his rules can be read from Obsidian's settings.
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct AskRule {
    pub id: String,
    pub on: bool,
    pub kind: RuleKind,
    #[serde(default)]
    pub not: bool,
    #[serde(default)]
    pub dir: RuleDir,
    #[serde(default)]
    pub value: String,
    #[serde(default)]
    pub values: Vec<String>,
}

/// The plugin's two default rules (off while the mode is "never").
pub fn default_rules() -> Vec<AskRule> {
    vec![
        AskRule {
            id: "delete".into(),
            on: true,
            kind: RuleKind::Delete,
            not: false,
            dir: RuleDir::Any,
            value: String::new(),
            values: vec![],
        },
        AskRule {
            id: "count".into(),
            on: true,
            kind: RuleKind::Count,
            not: false,
            dir: RuleDir::Any,
            value: "25".into(),
            values: vec![],
        },
    ]
}

/// "24h" / "7d" / "24" (hours) in milliseconds; 0 when not understood.
pub fn span_ms(v: &str) -> i64 {
    let t = v.trim();
    let (num, unit) = match t.char_indices().find(|(_, c)| c.is_ascii_alphabetic()) {
        Some((i, _)) => (t[..i].trim(), t[i..].trim().to_ascii_lowercase()),
        None => (t, String::new()),
    };
    let Ok(n) = num.parse::<f64>() else { return 0 };
    let per = match unit.as_str() {
        "" | "h" => 3_600_000.0,
        "d" => 86_400_000.0,
        _ => return 0,
    };
    (n * per) as i64
}

/// Everything about the files a rule may need to look at.
pub struct Facts<'a> {
    /// File Organizer tags a file counts as having.
    pub tags_of: &'a dyn Fn(&str) -> BTreeSet<String>,
    /// Last change here, ms.
    pub mtime_of: &'a dyn Fn(&str) -> Option<i64>,
    /// Sending: not on GitHub yet; receiving: not here yet.
    pub is_new: &'a dyn Fn(&str, bool) -> bool,
    /// The trash: copies there ride along with the deletion that made them.
    pub in_trash: &'a dyn Fn(&str) -> bool,
    /// Renamed or moved: the old name going away is not a deletion.
    pub quiet: &'a BTreeSet<String>,
    pub now: i64,
}

#[derive(Debug, Default)]
pub struct Held {
    pub held: SyncPlan,
    /// Rule ids behind them ("always" when everything is asked).
    pub why: BTreeSet<String>,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum List {
    Pull,
    BackupThenPull,
    Push,
    DeleteRemote,
    DeleteLocal,
}

struct Item<'a> {
    list: List,
    path: &'a str,
    send: bool,
    del: bool,
}

/// Which planned changes need an OK. Does not change the plan.
pub fn what_needs_ok(
    mode: AskMode,
    matching: Match,
    rules: &[AskRule],
    plan: &SyncPlan,
    facts: &Facts,
    do_pull: bool,
    do_push: bool,
) -> Held {
    let mut out = Held::default();
    if mode == AskMode::Never {
        return out;
    }
    let mut items: Vec<Item> = Vec::new();
    if do_pull {
        for (p, _) in &plan.pull {
            if !(facts.in_trash)(p) {
                items.push(Item {
                    list: List::Pull,
                    path: p,
                    send: false,
                    del: false,
                });
            }
        }
        for (p, _) in &plan.backup_then_pull {
            if !(facts.in_trash)(p) {
                items.push(Item {
                    list: List::BackupThenPull,
                    path: p,
                    send: false,
                    del: false,
                });
            }
        }
        for p in &plan.delete_local {
            if !facts.quiet.contains(p) {
                items.push(Item {
                    list: List::DeleteLocal,
                    path: p,
                    send: false,
                    del: true,
                });
            }
        }
    }
    if do_push {
        for p in &plan.push {
            if !(facts.in_trash)(p) {
                items.push(Item {
                    list: List::Push,
                    path: p,
                    send: true,
                    del: false,
                });
            }
        }
        for p in &plan.delete_remote {
            if !facts.quiet.contains(p) {
                items.push(Item {
                    list: List::DeleteRemote,
                    path: p,
                    send: true,
                    del: true,
                });
            }
        }
    }

    let mut hit: Vec<usize> = Vec::new();
    if mode == AskMode::Always {
        hit = (0..items.len()).collect();
        if !hit.is_empty() {
            out.why.insert("always".into());
        }
    } else {
        let active: Vec<&AskRule> = rules.iter().filter(|r| r.on).collect();
        let sent = items.iter().filter(|i| i.send).count();
        let got = items.len() - sent;
        let mut tag_cache: HashMap<String, BTreeSet<String>> = HashMap::new();
        let mut applies = |r: &AskRule, it: &Item| -> bool {
            match r.kind {
                RuleKind::Send => return it.send && !it.del && (facts.is_new)(it.path, true),
                RuleKind::Receive => return !it.send && !it.del && (facts.is_new)(it.path, false),
                RuleKind::Delete => {
                    return it.del && (r.dir == RuleDir::Any || (r.dir == RuleDir::Send) == it.send)
                }
                RuleKind::Count => {
                    let Ok(n) = r.value.trim().parse::<f64>() else {
                        return false;
                    };
                    return (if it.send { sent } else { got }) as f64 > n; // counted per direction
                }
                _ => {}
            }
            let yes = match r.kind {
                RuleKind::Folder => {
                    let fs: Vec<&str> = r.values.iter().map(|f| f.trim_matches('/')).collect();
                    if fs.is_empty() {
                        return false;
                    }
                    fs.iter().any(|f| {
                        f.is_empty() || it.path == *f || it.path.starts_with(&format!("{f}/"))
                    })
                }
                RuleKind::Tag => {
                    if r.values.is_empty() {
                        return false;
                    }
                    let mine = tag_cache
                        .entry(it.path.to_string())
                        .or_insert_with(|| (facts.tags_of)(it.path));
                    r.values.iter().any(|t| mine.contains(t))
                }
                _ => {
                    let span = span_ms(&r.value);
                    if span <= 0 {
                        return false;
                    }
                    matches!((facts.mtime_of)(it.path), Some(m) if facts.now - m <= span)
                }
            };
            if r.not {
                !yes
            } else {
                yes
            }
        };
        if !active.is_empty() {
            for (i, it) in items.iter().enumerate() {
                let ok = match matching {
                    Match::All => active.iter().all(|r| applies(r, it)),
                    Match::Any => active.iter().any(|r| applies(r, it)),
                };
                if !ok {
                    continue;
                }
                hit.push(i);
                for r in &active {
                    if applies(r, it) {
                        out.why.insert(r.id.clone());
                    }
                }
            }
        }
    }
    // Copies going into the trash wait together with the deletions they belong to.
    if hit.iter().any(|&i| items[i].list == List::DeleteRemote) {
        for p in &plan.push {
            if (facts.in_trash)(p) && !out.held.push.contains(p) {
                out.held.push.push(p.clone());
            }
        }
    }
    for i in hit {
        let it = &items[i];
        let p = it.path.to_string();
        match it.list {
            List::Pull => {
                if let Some(x) = plan.pull.iter().find(|x| x.0 == p) {
                    out.held.pull.push(x.clone())
                }
            }
            List::BackupThenPull => {
                if let Some(x) = plan.backup_then_pull.iter().find(|x| x.0 == p) {
                    out.held.backup_then_pull.push(x.clone())
                }
            }
            List::Push => out.held.push.push(p),
            List::DeleteRemote => out.held.delete_remote.push(p),
            List::DeleteLocal => out.held.delete_local.push(p),
        }
    }
    out
}

/// Takes the held changes out of the plan, so the rest can go ahead.
pub fn remove_held(plan: &mut SyncPlan, held: &SyncPlan) {
    let has = |v: &Vec<String>, p: &String| v.contains(p);
    plan.pull.retain(|x| !held.pull.iter().any(|h| h.0 == x.0));
    plan.backup_then_pull
        .retain(|x| !held.backup_then_pull.iter().any(|h| h.0 == x.0));
    plan.push.retain(|p| !has(&held.push, p));
    plan.delete_remote.retain(|p| !has(&held.delete_remote, p));
    plan.delete_local.retain(|p| !has(&held.delete_local, p));
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::plan::{plan_sync, Shas};

    fn m(pairs: &[(&str, &str)]) -> Shas {
        pairs
            .iter()
            .map(|(a, b)| (a.to_string(), b.to_string()))
            .collect()
    }
    fn check(mode: AskMode, rules: &[AskRule], plan: &SyncPlan) -> Held {
        let quiet = BTreeSet::new();
        let facts = Facts {
            tags_of: &|p| {
                if p.starts_with("Racconti/") {
                    ["#bozza".to_string()].into()
                } else {
                    BTreeSet::new()
                }
            },
            mtime_of: &|p| (p == "recent.md").then_some(1_000),
            is_new: &|p, _| p.starts_with("new"),
            in_trash: &|p| p.starts_with("_trash/"),
            quiet: &quiet,
            now: 2_000,
        };
        what_needs_ok(mode, Match::Any, rules, plan, &facts, true, true)
    }
    fn rule(kind: RuleKind, value: &str, values: &[&str]) -> AskRule {
        AskRule {
            id: format!("{kind:?}"),
            on: true,
            kind,
            not: false,
            dir: RuleDir::Any,
            value: value.into(),
            values: values.iter().map(|s| s.to_string()).collect(),
        }
    }

    #[test]
    fn never_means_never() {
        let p = plan_sync(&m(&[("a", "1")]), &m(&[]), &m(&[("a", "1")]));
        assert!(check(AskMode::Never, &default_rules(), &p).held.is_empty());
    }
    #[test]
    fn always_holds_everything_and_trash_copies_wait_with_their_deletion() {
        let p = plan_sync(
            &m(&[("a", "1")]),
            &m(&[("_trash/a", "1"), ("b", "2")]),
            &m(&[("a", "1")]),
        );
        let h = check(AskMode::Always, &[], &p);
        assert_eq!(h.held.delete_remote, vec!["a".to_string()]);
        assert!(
            h.held.push.contains(&"_trash/a".to_string()) && h.held.push.contains(&"b".to_string())
        );
        assert!(h.why.contains("always"));
    }
    #[test]
    fn default_rules_hold_deletions_and_big_batches() {
        let p = plan_sync(&m(&[("a", "1")]), &m(&[("b", "2")]), &m(&[("a", "1")]));
        let h = check(AskMode::Rules, &default_rules(), &p);
        assert_eq!(h.held.delete_remote, vec!["a".to_string()]);
        assert!(h.held.push.is_empty());
        let many: Vec<(String, String)> = (0..30).map(|i| (format!("n{i}"), "x".into())).collect();
        let local: Shas = many.into_iter().collect();
        let p = plan_sync(&Shas::new(), &local, &Shas::new());
        assert_eq!(
            check(AskMode::Rules, &default_rules(), &p).held.push.len(),
            30
        );
    }
    #[test]
    fn folder_tag_recent_new_and_not() {
        let p = plan_sync(
            &Shas::new(),
            &m(&[
                ("Racconti/a.md", "1"),
                ("recent.md", "2"),
                ("new.md", "3"),
                ("x.md", "4"),
            ]),
            &Shas::new(),
        );
        let held = |r: AskRule| check(AskMode::Rules, &[r], &p).held.push;
        assert_eq!(
            held(rule(RuleKind::Folder, "", &["/Racconti/"])),
            vec!["Racconti/a.md"]
        );
        assert_eq!(
            held(rule(RuleKind::Tag, "", &["#bozza"])),
            vec!["Racconti/a.md"]
        );
        assert_eq!(held(rule(RuleKind::Recent, "24h", &[])), vec!["recent.md"]);
        assert_eq!(held(rule(RuleKind::Send, "", &[])), vec!["new.md"]);
        let mut not = rule(RuleKind::Folder, "", &["Racconti"]);
        not.not = true;
        assert_eq!(held(not).len(), 3);
        let mut q = p.clone();
        let h = check(
            AskMode::Rules,
            &[rule(RuleKind::Folder, "", &["Racconti"])],
            &p,
        );
        remove_held(&mut q, &h.held);
        assert_eq!(q.push.len(), 3);
    }
    #[test]
    fn spans() {
        assert_eq!(span_ms("24h"), 86_400_000);
        assert_eq!(span_ms("7d"), 7 * 86_400_000);
        assert_eq!(span_ms("2"), 7_200_000);
        assert_eq!(span_ms("soon"), 0);
    }
}
