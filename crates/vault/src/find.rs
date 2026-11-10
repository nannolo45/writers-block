//! Find in the whole vault (PLAN, Phase 3: "find and replace in the note and the vault"). A plain scan of every
//! note, in parallel; the full-text index of Phase 5 will answer faster, with the same results. Data folders (`_…`)
//! are left out: they are the app's, not the writer's.
//!
//! Positions are in UTF-16 code units within the line, as the screen (JavaScript) counts them.

use crate::store::{Kind, Vault};
use serde::Serialize;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Mutex;

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Default, serde::Deserialize)]
#[serde(default)]
pub struct Query {
    pub text: String,
    pub match_case: bool,
    pub whole_word: bool,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Hit {
    /// Line number, from 0.
    pub line: usize,
    pub from: usize,
    pub to: usize,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct FileHits {
    pub path: String,
    pub hits: Vec<Hit>,
    /// The lines of the hits, cut to about 160 characters around the first hit on each.
    pub lines: Vec<(usize, String, usize)>,
}

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Serialize)]
pub struct Found {
    pub files: Vec<FileHits>,
    pub total: usize,
    /// More hits than were returned.
    pub more: bool,
}

const MAX_HITS: usize = 2000;

fn fold(c: char, case: bool) -> char {
    if case {
        c
    } else {
        c.to_lowercase().next().unwrap_or(c)
    }
}

fn is_word(c: char) -> bool {
    c.is_alphanumeric() || c == '_' || c == '\''
}

/// Every hit of the query in one line, as UTF-16 ranges.
pub fn hits_in(line: &str, q: &Query) -> Vec<(usize, usize)> {
    let needle: Vec<char> = q.text.chars().map(|c| fold(c, q.match_case)).collect();
    if needle.is_empty() {
        return vec![];
    }
    let hay: Vec<char> = line.chars().collect();
    // UTF-16 position of each char.
    let mut pos = Vec::with_capacity(hay.len() + 1);
    let mut p = 0;
    for c in &hay {
        pos.push(p);
        p += c.len_utf16();
    }
    pos.push(p);
    let folded: Vec<char> = hay.iter().map(|&c| fold(c, q.match_case)).collect();
    let mut out = Vec::new();
    let mut i = 0;
    while i + needle.len() <= folded.len() {
        if folded[i..i + needle.len()] == needle[..] {
            let j = i + needle.len();
            let ok = !q.whole_word
                || ((i == 0 || !is_word(hay[i - 1])) && (j == hay.len() || !is_word(hay[j])));
            if ok {
                out.push((pos[i], pos[j]));
                i = j;
                continue;
            }
        }
        i += 1;
    }
    out
}

fn snippet(line: &str, at16: usize) -> (String, usize) {
    // Cut long lines (a paragraph is one line) to a window around the hit; return the window and its start.
    let chars: Vec<char> = line.chars().collect();
    let mut u = 0;
    let mut at = 0;
    for (k, c) in chars.iter().enumerate() {
        if u >= at16 {
            at = k;
            break;
        }
        u += c.len_utf16();
        at = k + 1;
    }
    let a = at.saturating_sub(60);
    let b = (at + 100).min(chars.len());
    let start16: usize = chars[..a].iter().map(|c| c.len_utf16()).sum();
    (chars[a..b].iter().collect(), start16)
}

impl Vault {
    /// Every note (`.md`) holding the text, in path order.
    pub fn find(&self, q: &Query) -> Found {
        let notes: Vec<String> = self
            .list("", true)
            .unwrap_or_default()
            .into_iter()
            .filter(|e| {
                e.kind == Kind::File
                    && e.path.ends_with(".md")
                    && !e.path.split('/').any(|s| s.starts_with('_'))
            })
            .map(|e| e.path)
            .collect();
        let total = AtomicUsize::new(0);
        let next = AtomicUsize::new(0);
        let found: Mutex<Vec<FileHits>> = Mutex::new(Vec::new());
        let threads = std::thread::available_parallelism()
            .map(|n| n.get())
            .unwrap_or(4)
            .min(8);
        std::thread::scope(|s| {
            for _ in 0..threads {
                s.spawn(|| loop {
                    let i = next.fetch_add(1, Ordering::Relaxed);
                    if i >= notes.len() || total.load(Ordering::Relaxed) > MAX_HITS {
                        break;
                    }
                    let path = &notes[i];
                    let Ok(Some(text)) = self.read_text(path) else {
                        continue;
                    };
                    let mut hits = Vec::new();
                    let mut lines = Vec::new();
                    for (n, line) in text.split('\n').enumerate() {
                        let h = hits_in(line.trim_end_matches('\r'), q);
                        if h.is_empty() {
                            continue;
                        }
                        let (snip, start) = snippet(line, h[0].0);
                        lines.push((n, snip, start));
                        hits.extend(h.into_iter().map(|(from, to)| Hit { line: n, from, to }));
                    }
                    if !hits.is_empty() {
                        total.fetch_add(hits.len(), Ordering::Relaxed);
                        found.lock().unwrap().push(FileHits {
                            path: path.clone(),
                            hits,
                            lines,
                        });
                    }
                });
            }
        });
        let mut files = found.into_inner().unwrap();
        files.sort_by(|a, b| crate::folders::natural(&a.path, &b.path));
        let total = total.into_inner();
        Found {
            files,
            total,
            more: total > MAX_HITS,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn q(t: &str, case: bool, whole: bool) -> Query {
        Query {
            text: t.into(),
            match_case: case,
            whole_word: whole,
        }
    }

    #[test]
    fn hits_count_like_javascript() {
        assert_eq!(
            hits_in("La notte, la NOTTE", &q("notte", false, false)),
            vec![(3, 8), (13, 18)]
        );
        assert_eq!(
            hits_in("La notte, la NOTTE", &q("notte", true, false)),
            vec![(3, 8)]
        );
        // 𝄞 is two UTF-16 units.
        assert_eq!(hits_in("𝄞 notte", &q("notte", false, false)), vec![(3, 8)]);
        assert_eq!(
            hits_in("nottetempo notte", &q("notte", false, true)),
            vec![(11, 16)]
        );
        assert_eq!(
            hits_in("Perché perché", &q("PERCHÉ", false, false)).len(),
            2
        );
        assert!(hits_in("abc", &q("", false, false)).is_empty());
    }

    #[test]
    fn the_whole_vault_without_data_folders() {
        let dir = std::env::temp_dir().join(format!("wb-find-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(dir.join("Racconti")).unwrap();
        std::fs::create_dir_all(dir.join("_versions")).unwrap();
        std::fs::write(
            dir.join("Racconti/Il faro.md"),
            "Il faro.\n\nLa notte era fredda. Notte.",
        )
        .unwrap();
        std::fs::write(dir.join("Idee.md"), "Niente.").unwrap();
        std::fs::write(dir.join("_versions/x.md"), "notte").unwrap();
        let v = Vault::open(&dir).unwrap();
        let f = v.find(&q("notte", false, true));
        assert_eq!(f.total, 2);
        assert_eq!(f.files.len(), 1);
        assert_eq!(f.files[0].path, "Racconti/Il faro.md");
        assert_eq!(
            f.files[0].hits,
            vec![
                Hit {
                    line: 2,
                    from: 3,
                    to: 8
                },
                Hit {
                    line: 2,
                    from: 21,
                    to: 26
                }
            ]
        );
        let _ = std::fs::remove_dir_all(&dir);
    }
}
