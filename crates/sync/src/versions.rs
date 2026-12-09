//! Conflict versions in Note Versions' format (PLAN, section 4, rule 7: one of the few places Rust writes a data
//! file). When both devices changed the same words of a note, the merge keeps both, marked, and the other device's
//! whole text is also saved as a version "Edit on <device>, <day>", so nothing is lost even if a marking is wrong.
//!
//! The file is exactly what Note Versions 1.8.0 writes (`src/format.ts`, `serializeVersion`; `src/store.ts`, `add`):
//! `_versions/<note path with / as __>/<id>.md`, one file per version with an id made of the time and a random part,
//! so two devices never write the same version file (PLAN, section 8, point 11: checked for Note Versions).

use crate::merge::data::{find_block, write_json};
use serde_json::{json, Value};

pub const FOLDER: &str = "_versions";

pub fn key(note: &str) -> String {
    note.replace('/', "__")
}

pub fn dir(note: &str) -> String {
    format!("{FOLDER}/{}", key(note))
}

fn base36(mut n: u64) -> String {
    const D: &[u8] = b"0123456789abcdefghijklmnopqrstuvwxyz";
    let mut v = Vec::new();
    loop {
        v.push(D[(n % 36) as usize]);
        n /= 36;
        if n == 0 {
            break;
        }
    }
    v.reverse();
    String::from_utf8(v).unwrap_or_default()
}

/// Note Versions' `uid()`: the time in base 36, then five random characters.
pub fn uid(now: i64, seed: &str) -> String {
    use std::hash::{BuildHasher, Hasher};
    let mut h = std::collections::hash_map::RandomState::new().build_hasher();
    h.write(seed.as_bytes());
    h.write_i64(now);
    let r = base36(h.finish());
    let tail: String = r.chars().rev().take(5).collect();
    format!("{}{tail}", base36(now.max(0) as u64))
}

/// Note Versions' `uniqueName`: "Draft" → "Draft (1)" → "Draft (2)" when taken.
pub fn unique_name(name: &str, taken: &[String]) -> String {
    let used: Vec<String> = taken.iter().map(|t| t.trim().to_lowercase()).collect();
    let base = if name.trim().is_empty() {
        "Version".to_string()
    } else {
        name.trim().to_string()
    };
    if !used.contains(&base.to_lowercase()) {
        return base;
    }
    // "Name (3)": go on from 4.
    let (stem, mut n) = match base.strip_suffix(')').and_then(|s| s.rsplit_once('(')) {
        Some((st, num)) if num.parse::<u32>().is_ok() && !st.trim().is_empty() => {
            (st.trim().to_string(), num.parse::<u32>().unwrap_or(0) + 1)
        }
        _ => (base.clone(), 1),
    };
    loop {
        let cand = format!("{stem} ({n})");
        if !used.contains(&cand.to_lowercase()) {
            return cand;
        }
        n += 1;
    }
}

/// The name of an existing version file, if it is one.
pub fn name_of(text: &str) -> Option<String> {
    let v: Value = serde_json::from_str(find_block(text)?.json).ok()?;
    v.get("name")?.as_str().map(|s| s.to_string())
}

pub struct NewVersion<'a> {
    pub note: &'a str,
    pub name: &'a str,
    pub description: &'a str,
    pub content: &'a str,
    pub author: &'a str,
    pub now: i64,
}

/// The path and text of a new version file. `taken`: the names the note's versions already have.
pub fn write(v: &NewVersion, taken: &[String]) -> (String, String, String) {
    write_with_id(v, taken, &uid(v.now, v.note))
}

/// The time part of a version id (`uid` without its random part).
pub fn uid_time(now: i64) -> String {
    base36(now.max(0) as u64)
}

/// `write` with an id given: the same version made on two devices gets the same file.
pub fn write_with_id(v: &NewVersion, taken: &[String], id: &str) -> (String, String, String) {
    let name = unique_name(v.name, taken);
    let at = crate::time::iso(v.now);
    let data = json!({
        "format": 1,
        "notePath": v.note,
        "id": id,
        "name": name,
        "note": v.description,
        "author": v.author,
        "created": at,
        "modified": at,
        "order": v.now,
        "content": v.content,
        "folder": "",
    });
    let title = name.split_whitespace().collect::<Vec<_>>().join(" ");
    let note_one_line = v.note.split_whitespace().collect::<Vec<_>>().join(" ");
    let text = format!(
        "# {title}\n\nA saved version of \"{note_one_line}\". Managed by the Note Versions plugin: edit it from the panel, not by hand.\n\n```json\n{}\n```\n",
        write_json(&data, 1, false)
    );
    (format!("{}/{id}.md", dir(v.note)), name, text)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_version_file_as_note_versions_writes_it() {
        let (path, name, text) = write(
            &NewVersion {
                note: "Racconti/Il faro.md",
                name: "Edit on Phone, 9 Nov",
                description: "Both devices changed this note.",
                content: "Il `faro`.\n",
                author: "Laptop",
                now: 1_794_231_125_120,
            },
            &["Edit on Phone, 9 Nov".to_string()],
        );
        assert!(
            path.starts_with("_versions/Racconti__Il faro.md/mw9avwjk")
                && path.len() == "_versions/Racconti__Il faro.md/".len() + 13 + 3,
            "{path}"
        );
        assert_eq!(name, "Edit on Phone, 9 Nov (1)");
        assert!(text.starts_with(
            "# Edit on Phone, 9 Nov (1)\n\nA saved version of \"Racconti/Il faro.md\"."
        ));
        assert!(text.contains("\"content\": \"Il \\u0060faro\\u0060.\\n\""));
        assert!(text.contains("\"created\": \"2026-11-09T13:32:05.120Z\""));
        assert_eq!(name_of(&text).as_deref(), Some("Edit on Phone, 9 Nov (1)"));
    }

    #[test]
    fn unique_names() {
        let t = |v: &[&str]| v.iter().map(|s| s.to_string()).collect::<Vec<_>>();
        assert_eq!(unique_name("Draft", &t(&[])), "Draft");
        assert_eq!(unique_name("Draft", &t(&["draft"])), "Draft (1)");
        assert_eq!(unique_name("Draft (3)", &t(&["Draft (3)"])), "Draft (4)");
        assert_eq!(unique_name(" ", &t(&[])), "Version");
    }
}
