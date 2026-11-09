//! Small three-way rules shared by the story and data merges.

use std::collections::HashSet;
use std::hash::Hash;

/// One value, three ways: the side that changed it wins; when both changed it, `a` (the later edit) wins.
pub fn pick3<'a, T: PartialEq>(o: &'a T, a: &'a T, b: &'a T) -> &'a T {
    if a == b || b == o {
        a
    } else if a == o {
        b
    } else {
        a
    }
}

fn unique<T: Eq + Hash>(v: &[T]) -> bool {
    let mut s = HashSet::new();
    v.iter().all(|x| s.insert(x))
}

/// The items of `x` that are also in `keep`, in `x`'s order.
fn only<'a, T: Eq + Hash>(x: &'a [T], keep: &HashSet<&T>) -> Vec<&'a T> {
    x.iter().filter(|i| keep.contains(i)).collect()
}

/// Did `x` change the order of the items it shares with `o`?
fn reordered<T: Eq + Hash>(o: &[T], x: &[T]) -> bool {
    let so: HashSet<&T> = o.iter().collect();
    let sx: HashSet<&T> = x.iter().collect();
    only(x, &so) != only(o, &sx)
}

/// An ordered list of unique items (a story's block order, a list of ids), three ways. The order comes from the
/// side that changed it (both: `a`, the later edit); items added on either side are kept, next to where they
/// were added; items removed on either side go.
pub fn merge_sequence<T: Eq + Hash + Clone>(o: &[T], a: &[T], b: &[T]) -> Vec<T> {
    if a == b || b == o {
        return a.to_vec();
    }
    if a == o {
        return b.to_vec();
    }
    if !(unique(o) && unique(a) && unique(b)) {
        return a.to_vec();
    }
    let (primary, other) = if reordered(o, b) && !reordered(o, a) {
        (b, a)
    } else {
        (a, b)
    };
    let so: HashSet<&T> = o.iter().collect();
    let sother: HashSet<&T> = other.iter().collect();
    // What the other side removed goes.
    let mut out: Vec<T> = primary
        .iter()
        .filter(|x| !(so.contains(x) && !sother.contains(x)))
        .cloned()
        .collect();
    // What the other side added comes in after the item it follows there.
    for (k, x) in other.iter().enumerate() {
        if so.contains(x) || out.contains(x) {
            continue;
        }
        let before = other[..k]
            .iter()
            .rev()
            .find_map(|p| out.iter().position(|q| q == p));
        let at = match before {
            Some(i) => i + 1,
            None => other[k + 1..]
                .iter()
                .find_map(|n| out.iter().position(|q| q == n))
                .unwrap_or(out.len()),
        };
        out.insert(at, x.clone());
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    fn v(s: &str) -> Vec<char> {
        s.chars().collect()
    }
    fn mg(o: &str, a: &str, b: &str) -> String {
        merge_sequence(&v(o), &v(a), &v(b)).into_iter().collect()
    }

    #[test]
    fn one_side() {
        assert_eq!(mg("abc", "cab", "abc"), "cab");
        assert_eq!(mg("abc", "abc", "acb"), "acb");
    }
    #[test]
    fn order_from_the_side_that_reordered_additions_from_the_other() {
        assert_eq!(mg("abc", "cab", "abxc"), "cabx");
        // b added x after b: it comes after b in the new order.
        assert_eq!(mg("abc", "abxc", "cab"), "cabx");
    }
    #[test]
    fn removed_on_one_side_added_on_the_other() {
        assert_eq!(mg("abc", "ac", "abcd"), "acd");
        assert_eq!(mg("abc", "yabc", "abcz"), "yabcz");
    }
    #[test]
    fn both_reordered_later_wins() {
        assert_eq!(mg("abc", "cba", "bac"), "cba");
    }
    #[test]
    fn pick() {
        assert_eq!(*pick3(&1, &1, &2), 2);
        assert_eq!(*pick3(&1, &3, &1), 3);
        assert_eq!(*pick3(&1, &3, &2), 3);
    }
}
