//! Accent-insensitive, case-insensitive matching, the same as `packages/core/src/links/search.ts` (`fold`).
//!
//! Each character folds to one of the same UTF-16 length (accents removed, lower case), so an offset in the folded
//! text is the same offset in the note: "Perché" finds "perche", "PERCHE" and "perché", and the hit selects the
//! right letters.

use unicode_normalization::char::{decompose_canonical, is_combining_mark};

pub fn fold_char(c: char) -> char {
    let mut base: Option<char> = None;
    let mut extra = false;
    decompose_canonical(c, |d| {
        if is_combining_mark(d) {
            return;
        }
        if base.is_none() {
            base = Some(d);
        } else {
            extra = true;
        }
    });
    let b = match base {
        Some(b) if !extra && b.len_utf16() == c.len_utf16() => b,
        _ => c,
    };
    let mut low = b.to_lowercase();
    match (low.next(), low.next()) {
        (Some(l), None) if l.len_utf16() == b.len_utf16() => l,
        _ => b,
    }
}

/// The text folded, as UTF-16 units of the same length as the text's.
pub fn fold16(t: &[u16]) -> Vec<u16> {
    let mut out = Vec::with_capacity(t.len());
    for r in char::decode_utf16(t.iter().copied()) {
        match r {
            Ok(c) => {
                let mut buf = [0u16; 2];
                out.extend_from_slice(fold_char(c).encode_utf16(&mut buf));
            }
            Err(e) => out.push(e.unpaired_surrogate()),
        }
    }
    out
}

pub fn fold(s: &str) -> String {
    s.chars().map(fold_char).collect()
}

/// A letter or a digit (the edges of a word for search and names).
pub fn is_word16(t: &[u16], i: usize) -> bool {
    let Some(&c) = t.get(i) else { return false };
    if (0xdc00..0xe000).contains(&c) && i > 0 {
        // the second half of a pair: look at the whole character
        return char::decode_utf16([t[i - 1], c])
            .next()
            .and_then(|r| r.ok())
            .is_some_and(|c| c.is_alphanumeric());
    }
    if (0xd800..0xdc00).contains(&c) {
        return t
            .get(i + 1)
            .and_then(|&d| char::decode_utf16([c, d]).next())
            .and_then(|r| r.ok())
            .is_some_and(|c| c.is_alphanumeric());
    }
    char::from_u32(c as u32).is_some_and(|c| c.is_alphanumeric())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn accents_and_case() {
        assert_eq!(fold("Perché È così"), "perche e cosi");
        assert_eq!(fold("Straße"), "straße");
        assert_eq!(fold("Ångström"), "angstrom");
        let t: Vec<u16> = "Già 😀 qui".encode_utf16().collect();
        assert_eq!(fold16(&t).len(), t.len());
    }
}
