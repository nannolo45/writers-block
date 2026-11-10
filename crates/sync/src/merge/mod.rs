//! Merging a file both devices changed since they last synced (PLAN, section 8, points 3, 9 and 10).

pub mod data;
pub mod seq;
pub mod story;
pub mod text;

pub use text::{Merged, Side};

#[cfg_attr(feature = "specta", derive(specta::Type))]
#[derive(Debug, Clone, Copy, PartialEq, Eq, serde::Serialize)]
#[serde(rename_all = "lowercase")]
pub enum How {
    /// Prose: by paragraphs, then by words.
    Words,
    /// A story note: block by block, each block by words.
    Blocks,
    /// A data file: field by field.
    Fields,
}

/// What kind of file this is for merging: notes by words, data files by fields, the rest not merged.
pub fn mergeable(path: &str) -> Option<bool> {
    let lower = path.to_lowercase();
    let text = lower.ends_with(".md") || lower.ends_with(".txt") || lower.ends_with(".markdown");
    if !text {
        return None;
    }
    let data = path.split('/').any(|s| s.starts_with('_')) && lower.ends_with(".md");
    Some(data)
}

#[derive(Debug, Clone)]
pub struct Outcome {
    pub text: String,
    pub conflicts: usize,
    pub how: How,
}

/// Merges `first` (the later edit) and `second`, both changed from `base`. None when this file is not merged
/// (not text, not readable as UTF-8, or a data file whose block does not parse): the engine then keeps the later
/// edit and saves the other in the local history.
pub fn merge_file(
    path: &str,
    base: &[u8],
    first: (&[u8], &str),
    second: (&[u8], &str),
) -> Option<Outcome> {
    let data = mergeable(path)?;
    let o = std::str::from_utf8(base).ok()?;
    let a = std::str::from_utf8(first.0).ok()?;
    let b = std::str::from_utf8(second.0).ok()?;
    if data {
        return data::merge_data(o, a, b).map(|text| Outcome {
            text,
            conflicts: 0,
            how: How::Fields,
        });
    }
    let (sa, sb) = (
        Side {
            text: a,
            name: first.1,
        },
        Side {
            text: b,
            name: second.1,
        },
    );
    let (m, how) = if story::is_story(o) || story::is_story(a) || story::is_story(b) {
        (story::merge_story(o, &sa, &sb), How::Blocks)
    } else {
        (text::merge3(o, &sa, &sb), How::Words)
    };
    Some(Outcome {
        text: m.text,
        conflicts: m.conflicts,
        how,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn which_files_merge_how() {
        assert_eq!(mergeable("Racconti/Il faro.md"), Some(false));
        assert_eq!(
            mergeable("_planner/Racconti__Il faro.md · note.md"),
            Some(true)
        );
        assert_eq!(mergeable("img/foto.png"), None);
        let out = merge_file("a.md", b"x y z", (b"x Y z", "L"), (b"x y Z", "P")).unwrap();
        assert_eq!((out.text.as_str(), out.how), ("x Y Z", How::Words));
        assert!(merge_file("a.md", b"x", (&[0xff], "L"), (b"y", "P")).is_none());
    }
}
