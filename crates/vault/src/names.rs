//! File names Windows cannot store.
//!
//! A phone allows `? : * " < > | \`, a dot or space at the end of a name, and names like `con`; Windows does not.
//! Such names get look-alike characters Windows accepts, so the title reads the same in the file list
//! ("Why do I write?" becomes "Why do I write？"), never `_`.
//!
//! Ported from Simple GitHub Sync 1.13.0, `src/names.ts`, with its 8 test cases (below). Behaviour is the same:
//! the same input gives the same output, character for character.

/// The look-alike for a character Windows cannot store, if it is one.
fn swap(c: char) -> Option<char> {
    Some(match c {
        '?' => '？',  // U+FF1F
        ':' => '꞉',   // U+A789
        '*' => '＊',  // U+FF0A
        '"' => '＂',  // U+FF02
        '<' => '＜',  // U+FF1C
        '>' => '＞',  // U+FF1E
        '|' => '｜',  // U+FF5C
        '\\' => '＼', // U+FF3C
        _ => return None,
    })
}

fn is_control(c: char) -> bool {
    (c as u32) < 0x20
}

/// `con`, `prn`, `aux`, `nul`, `com1`–`com9`, `lpt1`–`lpt9`, alone or before a dot, any case.
/// Returns the length in bytes of the reserved part when the name is reserved.
fn reserved_stem(seg: &str) -> Option<usize> {
    let stem_end = seg.find('.').unwrap_or(seg.len());
    let stem = seg[..stem_end].to_ascii_lowercase();
    let reserved = matches!(stem.as_str(), "con" | "prn" | "aux" | "nul")
        || ((stem.starts_with("com") || stem.starts_with("lpt"))
            && stem.len() == 4
            && matches!(stem.as_bytes()[3], b'1'..=b'9'));
    reserved.then_some(stem_end)
}

/// One part of a path (a folder or file name) as Windows can store it.
pub fn safe_segment(seg: &str) -> String {
    let mut s: String = seg
        .chars()
        .filter(|c| !is_control(*c))
        .map(|c| swap(c).unwrap_or(c))
        .collect();

    // Windows drops a dot or space at the end of a name, so "Fine." and "Fine" would be the same file there.
    let dots = s.len() - s.trim_end_matches('.').len();
    if dots > 0 {
        s.truncate(s.len() - dots);
        s.push_str(&"．".repeat(dots)); // U+FF0E
    }
    let spaces = s.len() - s.trim_end_matches(' ').len();
    if spaces > 0 {
        s.truncate(s.len() - spaces);
        s.push_str(&"\u{00A0}".repeat(spaces)); // no-break space
    }

    if let Some(end) = reserved_stem(&s) {
        s.insert(end, '_');
    }
    if s.is_empty() {
        "_".to_string()
    } else {
        s
    }
}

pub fn is_safe_segment(seg: &str) -> bool {
    !seg.is_empty()
        && !seg.chars().any(|c| swap(c).is_some() || is_control(c))
        && !seg.ends_with('.')
        && !seg.ends_with(' ')
        && reserved_stem(seg).is_none()
}

/// The path with every part made safe; the same path if nothing needs changing.
pub fn safe_path(path: &str) -> String {
    path.split('/')
        .map(|s| {
            if is_safe_segment(s) {
                s.to_string()
            } else {
                safe_segment(s)
            }
        })
        .collect::<Vec<_>>()
        .join("/")
}

pub fn is_safe_path(path: &str) -> bool {
    path.split('/').all(is_safe_segment)
}

/// A safe name that is not taken yet: "Note？.md", then "Note？ (2).md" and so on.
pub fn free_safe_path(path: &str, taken: impl Fn(&str) -> bool) -> String {
    let want = safe_path(path);
    if !taken(&want) {
        return want;
    }
    let slash = want.rfind('/').map(|i| i as isize).unwrap_or(-1);
    let (stem, ext) = match want.rfind('.') {
        Some(dot) if dot as isize > slash + 1 => (&want[..dot], &want[dot..]),
        _ => (want.as_str(), ""),
    };
    for i in 2..1000 {
        let p = format!("{stem} ({i}){ext}");
        if !taken(&p) {
            return p;
        }
    }
    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("{stem} ({now}){ext}")
}

#[cfg(test)]
mod tests {
    //! The 8 cases of `simple-github-sync/test/names.test.mjs`, one for one.
    use super::*;
    use std::collections::HashSet;

    #[test]
    fn question_mark_becomes_a_look_alike() {
        assert_eq!(
            safe_path("Corso/Esercizio 0 - Why do I write?.md"),
            "Corso/Esercizio 0 - Why do I write？.md"
        );
    }

    #[test]
    fn safe_paths_are_untouched() {
        for p in [
            "a/b.md",
            "Perché sì.md",
            "_versions/x/y.md",
            ".obsidian/app.json",
            "V24 Eng 3+.md",
        ] {
            assert_eq!(safe_path(p), p);
            assert!(is_safe_path(p));
        }
    }

    #[test]
    fn every_forbidden_character() {
        let input = "a:b*c\"d<e>f|g\\h?.md";
        let out = safe_path(input);
        assert!(is_safe_path(&out));
        // The same length in characters (JavaScript's .length counts UTF-16 units; all look-alikes are one unit).
        assert_eq!(out.chars().count(), input.chars().count());
    }

    #[test]
    fn folders_are_fixed_too() {
        assert_eq!(safe_path("Why?/Note.md"), "Why？/Note.md");
    }

    #[test]
    fn trailing_dot_and_space() {
        assert!(is_safe_path(&safe_path("Fine./Note .md")));
        assert!(is_safe_path(&safe_path("Ends with space /x.md")));
        assert!(!is_safe_path("Fine./x.md"));
    }

    #[test]
    fn reserved_names() {
        assert_eq!(safe_segment("con.md"), "con_.md");
        assert_eq!(safe_segment("LPT1"), "LPT1_");
        assert!(is_safe_path("Console.md"));
    }

    #[test]
    fn a_taken_name_gets_a_number() {
        let taken: HashSet<&str> = ["A？.md", "A？ (2).md"].into_iter().collect();
        assert_eq!(free_safe_path("A?.md", |p| taken.contains(p)), "A？ (3).md");
    }

    #[test]
    fn result_is_stable() {
        let once = safe_path("Why?.md");
        assert_eq!(safe_path(&once), once);
    }
}
