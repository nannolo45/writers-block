//! What this device knows about the last sync: for each file, the content both sides had then. Kept in the app's
//! own data folder, never synced (two devices never write it). The same fields as Simple GitHub Sync's state, so
//! the app can take over the plugin's records when the author moves (`from_obsidian`).

use crate::ask::{AskMode, AskRule, Match};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct FileRecord {
    /// Git blob hash of the content at the last sync.
    pub sha: String,
    /// The file's time and size here then: when both are unchanged the file is not read again.
    pub mtime: i64,
    pub size: i64,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct State {
    /// "owner/repo@branch" these records belong to.
    #[serde(default)]
    pub key: String,
    /// The GitHub commit the records describe.
    #[serde(default)]
    pub commit: String,
    /// The records were checked against GitHub's real listing.
    #[serde(default)]
    pub verified: bool,
    /// The exclude list in effect when the records were made.
    #[serde(default)]
    pub exclude: String,
    #[serde(default)]
    pub files: BTreeMap<String, FileRecord>,
    /// Old path → new path, for files renamed here since the last sync.
    #[serde(default)]
    pub renames: BTreeMap<String, String>,
    /// GitHub's real listing was read at least once since the app started (not saved).
    #[serde(skip)]
    pub tree_checked: bool,
}

impl State {
    /// The app renamed a file: remember it until the next sync has seen it, so the old name goes quietly.
    pub fn note_rename(&mut self, from: &str, to: &str) {
        for v in self.renames.values_mut() {
            if v == from {
                *v = to.to_string(); // renamed twice
            }
        }
        if from != to {
            self.renames.insert(from.to_string(), to.to_string());
        }
        self.renames.retain(|k, v| k != v);
        // The file now at `to` (and anything under it) is another file than the record says: read it again next
        // time, even if its size and time happen to match (two notes received in one sync share a time).
        let under = format!("{to}/");
        for (p, r) in self.files.iter_mut() {
            if p == to || p.starts_with(&under) {
                r.mtime = -1;
            }
        }
    }

    /// Where a file renamed here since the last sync is now. The values are kept current by `note_rename`, so
    /// one look is enough: following them further would mix up a note with another that later took its old name.
    pub fn moved_to(&self, path: &str) -> Option<String> {
        self.renames
            .get(path)
            .filter(|t| t.as_str() != path)
            .cloned()
    }
}

/// The sync settings shown in the app's Settings. Where the plugin has the same setting, the same name and value.
#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(default)]
pub struct Settings {
    /// "owner/name".
    pub repo: String,
    pub branch: String,
    /// The name of this device in commit messages and conflict versions ("Laptop", "Phone").
    pub device: String,
    /// Folders and files not synced, one per line.
    pub exclude: String,
    /// Paths synced even inside an excluded folder, one per line.
    pub include: String,
    /// Deleted files are kept in `_trash/`, here and on GitHub.
    pub use_trash: bool,
    pub ask_mode: AskMode,
    pub ask_match: Match,
    pub ask_rules: Vec<AskRule>,
    /// Automatic syncing (the button always works).
    pub paused: bool,
}

impl Default for Settings {
    fn default() -> Self {
        Settings {
            repo: String::new(),
            branch: "main".into(),
            device: String::new(),
            exclude: String::new(),
            include: String::new(),
            use_trash: true,
            ask_mode: AskMode::Never,
            ask_match: Match::Any,
            ask_rules: crate::ask::default_rules(),
            paused: false,
        }
    }
}

fn lines(s: &str) -> Vec<String> {
    s.lines()
        .map(|l| l.trim().trim_matches('/').to_string())
        .filter(|l| !l.is_empty())
        .collect()
}

impl Settings {
    pub fn key(&self) -> String {
        format!("{}@{}", self.repo, self.branch)
    }
    pub fn configured(&self) -> bool {
        let ok = self.repo.split('/').count() == 2
            && self
                .repo
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || "/._-".contains(c));
        ok && !self.branch.is_empty()
    }
    pub fn excludes(&self) -> Vec<String> {
        lines(&self.exclude)
    }
    pub fn includes(&self) -> Vec<String> {
        lines(&self.include)
    }
    /// The exclude and include lists as the plugin keys them, so its records stay valid when they match.
    pub fn exclude_key(&self) -> String {
        format!(
            "{}\n--\n{}",
            self.excludes().join("\n"),
            self.includes().join("\n")
        )
    }
}

/// What the plugin keeps in `.obsidian/plugins/simple-github-sync/data.json`, as far as the app uses it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct FromObsidian {
    pub settings: Settings,
    pub token: String,
    pub state: State,
}

/// Reads Simple GitHub Sync's settings and records, so the app syncs on from where the plugin was.
pub fn from_obsidian(json: &str) -> Option<FromObsidian> {
    let v: serde_json::Value = serde_json::from_str(json).ok()?;
    let s = v.get("settings")?;
    let text = |k: &str| s.get(k).and_then(|x| x.as_str()).unwrap_or("").to_string();
    let mut settings = Settings {
        repo: text("repo"),
        branch: text("branch"),
        device: text("device"),
        exclude: text("exclude"),
        include: text("include"),
        ..Settings::default()
    };
    if settings.branch.is_empty() {
        settings.branch = "main".into();
    }
    if let Some(b) = s.get("useTrash").and_then(|x| x.as_bool()) {
        settings.use_trash = b;
    }
    if let Ok(m) = serde_json::from_value(s.get("askMode").cloned().unwrap_or_default()) {
        settings.ask_mode = m;
    }
    if let Ok(m) = serde_json::from_value(s.get("askMatch").cloned().unwrap_or_default()) {
        settings.ask_match = m;
    }
    if let Ok(r) = serde_json::from_value(s.get("askRules").cloned().unwrap_or_default()) {
        settings.ask_rules = r;
    }
    let state = v
        .get("state")
        .and_then(|x| serde_json::from_value::<State>(x.clone()).ok())
        .unwrap_or_default();
    Some(FromObsidian {
        settings,
        token: text("token"),
        state,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_the_plugins_data() {
        let json = r#"{"settings":{"token":"ghp_x","repo":"tom/notes","branch":"main","device":"phone","exclude":".obsidian\n.trash","include":"","askMode":"never","askMatch":"any","askRules":[{"id":"delete","on":true,"kind":"delete","not":false,"dir":"any","value":"","values":[]}],"useTrash":true,"log":[]},
            "state":{"key":"tom/notes@main","commit":"abc","verified":true,"exclude":".obsidian\n.trash\n--\n","files":{"a.md":{"sha":"1","mtime":5,"size":3}},"renames":{}}}"#;
        let f = from_obsidian(json).unwrap();
        assert_eq!(f.token, "ghp_x");
        assert_eq!(f.settings.key(), "tom/notes@main");
        assert_eq!(f.state.exclude, f.settings.exclude_key());
        assert_eq!(f.state.files["a.md"].sha, "1");
        assert_eq!(f.settings.ask_rules.len(), 1);
    }

    #[test]
    fn renames_follow_each_other() {
        let mut s = State::default();
        s.note_rename("a", "b");
        s.note_rename("b", "c");
        assert_eq!(s.moved_to("a").as_deref(), Some("c"));
        s.note_rename("c", "a");
        assert_eq!(s.moved_to("a"), None);
    }

    #[test]
    fn a_note_taking_a_name_another_note_left_is_another_note() {
        let mut s = State::default();
        s.files.insert(
            "Cinque.md".into(),
            FileRecord {
                sha: "x".into(),
                mtime: 5,
                size: 4,
            },
        );
        s.note_rename("Cinque.md", "Why.md");
        s.note_rename("Uno.md", "Cinque.md");
        assert_eq!(s.moved_to("Uno.md").as_deref(), Some("Cinque.md"));
        assert_eq!(s.moved_to("Cinque.md").as_deref(), Some("Why.md"));
        assert_eq!(
            s.files["Cinque.md"].mtime, -1,
            "read again at the next sync"
        );
    }
}
