//! A three-way merge of prose, by paragraphs and then by words (PLAN, section 8, point 3).
//!
//! A paragraph of prose is one long line, so a merge by lines would clash whenever both devices touched the same
//! paragraph. Here the text is first compared line by line (a line is a paragraph, a heading, a list item, a blank
//! line); where both devices changed the same lines, those lines are compared again word by word. Edits in
//! different places are joined. Only when both devices changed the very same words are both kept, marked in the
//! text:
//!
//! ```text
//! ⟦Laptop: la notte era fredda ‖ Phone: la notte era gelida⟧
//! ```
//!
//! The later edit comes first. The engine also keeps the other device's whole text (as a version, and in the local
//! history), so nothing is lost even if a marking lands in an odd place.

use similar::{capture_diff_slices_deadline, Algorithm, DiffOp};
use std::hash::Hash;
use std::time::{Duration, Instant};

/// One side of a merge: its text and a name for the markings ("Laptop", "Phone").
#[derive(Debug, Clone)]
pub struct Side<'a> {
    pub text: &'a str,
    pub name: &'a str,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Merged {
    pub text: String,
    /// Places where both changed the same words and both texts were kept, marked.
    pub conflicts: usize,
}

pub const OPEN: char = '⟦';
pub const SEP: char = '‖';
pub const CLOSE: char = '⟧';

/// A stretch of the merge: the same in all three, or different (base, first, second).
#[derive(Debug, PartialEq, Eq)]
enum Chunk<T> {
    Stable(Vec<T>),
    Unstable(Vec<T>, Vec<T>, Vec<T>),
}

/// For each item of `o`, where it sits in `x`, when the two match there.
fn matching<T: Eq + Hash + Ord + Clone>(o: &[T], x: &[T]) -> Vec<Option<usize>> {
    let mut m = vec![None; o.len()];
    // Long texts: a time limit keeps the screen and the sync from waiting; the result is still a correct diff,
    // only less tidy.
    let deadline = Instant::now() + Duration::from_secs(2);
    for op in capture_diff_slices_deadline(Algorithm::Myers, o, x, Some(deadline)) {
        if let DiffOp::Equal {
            old_index,
            new_index,
            len,
        } = op
        {
            for k in 0..len {
                m[old_index + k] = Some(new_index + k);
            }
        }
    }
    m
}

/// The classic diff3: stretches where base, `a` and `b` agree, and the stretches between them.
fn diff3<T: Eq + Hash + Ord + Clone>(o: &[T], a: &[T], b: &[T]) -> Vec<Chunk<T>> {
    let ma = matching(o, a);
    let mb = matching(o, b);
    let (mut lo, mut la, mut lb) = (0usize, 0usize, 0usize);
    let mut out = Vec::new();
    loop {
        // How far do all three keep matching from here?
        let mut j = 0;
        while lo + j < o.len() && ma[lo + j] == Some(la + j) && mb[lo + j] == Some(lb + j) {
            j += 1;
        }
        if j > 0 {
            out.push(Chunk::Stable(o[lo..lo + j].to_vec()));
            lo += j;
            la += j;
            lb += j;
            continue;
        }
        // The next place where all three meet again.
        let mut next = None;
        for i in lo..o.len() {
            if let (Some(x), Some(y)) = (ma[i], mb[i]) {
                if x >= la && y >= lb {
                    next = Some((i, x, y));
                    break;
                }
            }
        }
        match next {
            Some((i, x, y)) => {
                out.push(Chunk::Unstable(
                    o[lo..i].to_vec(),
                    a[la..x].to_vec(),
                    b[lb..y].to_vec(),
                ));
                lo = i;
                la = x;
                lb = y;
            }
            None => {
                if lo < o.len() || la < a.len() || lb < b.len() {
                    out.push(Chunk::Unstable(
                        o[lo..].to_vec(),
                        a[la..].to_vec(),
                        b[lb..].to_vec(),
                    ));
                }
                break;
            }
        }
    }
    out
}

/// Lines with their line ends, so joining them gives the text back exactly.
fn lines(s: &str) -> Vec<&str> {
    s.split_inclusive('\n').collect()
}

/// Words (letters and digits, with apostrophes inside: "dell'anima", "don’t"), runs of spaces, and single other
/// characters (punctuation, « », dashes, line ends).
pub fn words(s: &str) -> Vec<&str> {
    let mut out = Vec::new();
    let cs: Vec<(usize, char)> = s.char_indices().collect();
    let mut i = 0;
    let end_of = |k: usize| cs.get(k).map(|c| c.0).unwrap_or(s.len());
    while i < cs.len() {
        let (start, c) = cs[i];
        let mut k = i + 1;
        if c.is_alphanumeric() {
            while k < cs.len() {
                let d = cs[k].1;
                let apostrophe =
                    (d == '\'' || d == '’') && cs.get(k + 1).is_some_and(|n| n.1.is_alphanumeric());
                if d.is_alphanumeric() || apostrophe {
                    k += 1;
                } else {
                    break;
                }
            }
        } else if c == ' ' || c == '\t' {
            while k < cs.len() && (cs[k].1 == ' ' || cs[k].1 == '\t') {
                k += 1;
            }
        }
        out.push(&s[start..end_of(k)]);
        i = k;
    }
    out
}

fn cat(v: &[&str]) -> String {
    v.concat()
}

/// Resolves a stretch where the three differ: one side unchanged takes the other; both the same takes it.
fn settle<'a>(o: &[&'a str], a: &[&'a str], b: &[&'a str]) -> Option<Vec<&'a str>> {
    if a == o {
        Some(b.to_vec())
    } else if b == o || a == b {
        Some(a.to_vec())
    } else {
        None
    }
}

fn mark(first: &Side, a: &str, second: &Side, b: &str) -> String {
    let show = |t: &str| {
        if t.trim().is_empty() {
            "(deleted)".to_string()
        } else {
            t.to_string()
        }
    };
    format!(
        "{OPEN}{}: {} {SEP} {}: {}{CLOSE}",
        first.name,
        show(a),
        second.name,
        show(b)
    )
}

/// Merges `first` and `second`, both changed from `base`. `first` is the later edit: where both changed the same
/// words, its words come first in the marking.
pub fn merge3(base: &str, first: &Side, second: &Side) -> Merged {
    if first.text == second.text || second.text == base {
        return Merged {
            text: first.text.to_string(),
            conflicts: 0,
        };
    }
    if first.text == base {
        return Merged {
            text: second.text.to_string(),
            conflicts: 0,
        };
    }
    let (o, a, b) = (lines(base), lines(first.text), lines(second.text));
    let mut text = String::new();
    let mut conflicts = 0;
    for chunk in diff3(&o, &a, &b) {
        match chunk {
            Chunk::Stable(v) => text.push_str(&cat(&v)),
            Chunk::Unstable(co, ca, cb) => {
                if let Some(v) = settle(&co, &ca, &cb) {
                    text.push_str(&cat(&v));
                    continue;
                }
                // Both changed these paragraphs: again, word by word.
                let (so, sa, sb) = (cat(&co), cat(&ca), cat(&cb));
                let (wo, wa, wb) = (words(&so), words(&sa), words(&sb));
                for w in diff3(&wo, &wa, &wb) {
                    match w {
                        Chunk::Stable(v) => text.push_str(&cat(&v)),
                        Chunk::Unstable(xo, xa, xb) => match settle(&xo, &xa, &xb) {
                            Some(v) => text.push_str(&cat(&v)),
                            None => {
                                conflicts += 1;
                                text.push_str(&mark(first, &cat(&xa), second, &cat(&xb)));
                            }
                        },
                    }
                }
            }
        }
    }
    Merged { text, conflicts }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mg(base: &str, a: &str, b: &str) -> Merged {
        merge3(
            base,
            &Side {
                text: a,
                name: "Laptop",
            },
            &Side {
                text: b,
                name: "Phone",
            },
        )
    }

    #[test]
    fn words_keep_apostrophes_and_split_punctuation() {
        assert_eq!(
            words("Dell'anima, «disse» l’uomo  —"),
            vec![
                "Dell'anima",
                ",",
                " ",
                "«",
                "disse",
                "»",
                " ",
                "l’uomo",
                "  ",
                "—"
            ]
        );
        assert_eq!(words("a\nb").concat(), "a\nb");
    }

    #[test]
    fn one_side_only() {
        assert_eq!(mg("a", "a", "b").text, "b");
        assert_eq!(mg("a", "b", "a").text, "b");
        assert_eq!(mg("a", "c", "c").text, "c");
    }

    #[test]
    fn different_paragraphs_are_joined() {
        let base = "Uno.\n\nDue.\n\nTre.\n";
        let a = "Uno, primo.\n\nDue.\n\nTre.\n";
        let b = "Uno.\n\nDue.\n\nTre, ultimo.\n";
        let m = mg(base, a, b);
        assert_eq!(m.text, "Uno, primo.\n\nDue.\n\nTre, ultimo.\n");
        assert_eq!(m.conflicts, 0);
    }

    #[test]
    fn the_same_paragraph_in_different_places_is_joined() {
        let base = "Alle sei il guardiano sale la scala e accende la luce.\n";
        let a = "Alle sei in punto il guardiano sale la scala e accende la luce.\n";
        let b = "Alle sei il guardiano sale la scala stretta e accende la luce.\n";
        let m = mg(base, a, b);
        assert_eq!(
            m.text,
            "Alle sei in punto il guardiano sale la scala stretta e accende la luce.\n"
        );
        assert_eq!(m.conflicts, 0);
    }

    #[test]
    fn the_same_words_keep_both_marked_later_first() {
        let base = "La notte era fredda.\n";
        let m = mg(base, "La notte era gelida.\n", "La notte era tiepida.\n");
        assert_eq!(m.conflicts, 1);
        assert_eq!(m.text, "La notte era ⟦Laptop: gelida ‖ Phone: tiepida⟧.\n");
    }

    #[test]
    fn a_deletion_against_an_edit_is_marked() {
        let base = "Uno due tre.\n";
        let m = mg(base, "Uno tre.\n", "Uno DUE tre.\n");
        assert_eq!(m.conflicts, 1);
        assert!(
            m.text.contains("Laptop: (deleted) ‖ Phone: DUE"),
            "{}",
            m.text
        );
    }

    #[test]
    fn paragraphs_added_on_both_sides_at_the_end_are_both_kept() {
        let base = "Uno.\n";
        let m = mg(base, "Uno.\n\nDue (laptop).\n", "Uno.\n\nDue (phone).\n");
        // Both added text in the same place: nothing is lost.
        assert!(
            m.text.contains("laptop") && m.text.contains("phone"),
            "{}",
            m.text
        );
    }

    #[test]
    fn crlf_and_unicode_survive() {
        let base = "Perché?\r\nCosì.\r\n";
        let m = mg(base, "Perché no?\r\nCosì.\r\n", "Perché?\r\nCosì sia.\r\n");
        assert_eq!(m.text, "Perché no?\r\nCosì sia.\r\n");
    }

    #[test]
    fn a_long_chapter_merges_quickly() {
        let para = "Il vento batteva sulle finestre della casa e nessuno dormiva quella notte. ";
        let base: String = (0..400)
            .map(|i| format!("{i} {}\n\n", para.repeat(3)))
            .collect();
        let a = base.replacen("12 Il vento", "12 Il vento forte", 1);
        let b = base.replacen("377 Il vento", "377 Un vento", 1);
        let t = Instant::now();
        let m = mg(&base, &a, &b);
        assert!(t.elapsed() < Duration::from_secs(2));
        assert!(m.text.contains("12 Il vento forte") && m.text.contains("377 Un vento"));
        assert_eq!(m.conflicts, 0);
    }
}
