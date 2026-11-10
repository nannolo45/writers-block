//! What a note links to, its headings, #tags and properties: `packages/core/src/links/parse.ts` and
//! `packages/core/src/readers.ts` (`hiddenRanges`), line for line.
//!
//! Both sides read the same fixture files (`tests/fixtures/formats/links/`) and must give the same answer, so the
//! work is done on UTF-16 code units, as JavaScript counts them: every offset here is one the screen can use as it
//! is.

use serde::{Deserialize, Serialize};

pub type U16 = [u16];

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Link {
    pub target: String,
    pub heading: Option<String>,
    pub shown: Option<String>,
    pub embed: bool,
    pub kind: String,
    pub from: usize,
    pub to: usize,
    pub line: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct Heading {
    pub level: usize,
    pub text: String,
    pub line: usize,
    pub from: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "specta", derive(specta::Type))]
pub struct TagUse {
    pub tag: String,
    pub from: usize,
    pub to: usize,
    pub line: usize,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(untagged)]
pub enum PropValue {
    One(String),
    Many(Vec<String>),
}

#[derive(Debug, Clone, PartialEq, Eq, Default, Serialize, Deserialize)]
pub struct Parsed {
    pub links: Vec<Link>,
    pub headings: Vec<Heading>,
    pub tags: Vec<TagUse>,
    pub properties: Vec<(String, PropValue)>,
    pub aliases: Vec<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum HiddenKind {
    Properties,
    Comment,
    Extra,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Hidden {
    pub from: usize,
    pub to: usize,
    pub kind: HiddenKind,
}

pub fn utf16(s: &str) -> Vec<u16> {
    s.encode_utf16().collect()
}

pub fn string(u: &U16) -> String {
    String::from_utf16_lossy(u)
}

fn index_of(h: &U16, n: &[u16], from: usize) -> Option<usize> {
    if n.is_empty() {
        return Some(from.min(h.len()));
    }
    if from > h.len() || h.len() < n.len() {
        return None;
    }
    (from..=h.len() - n.len()).find(|&i| &h[i..i + n.len()] == n)
}

fn last_nl_before(h: &U16, i: usize) -> usize {
    // text.lastIndexOf("\n", i - 1) + 1
    if i == 0 {
        return 0;
    }
    let mut j = (i - 1).min(h.len().saturating_sub(1));
    loop {
        if h.get(j) == Some(&10) {
            return j + 1;
        }
        if j == 0 {
            return 0;
        }
        j -= 1;
    }
}

fn line_end(h: &U16, i: usize) -> Option<usize> {
    index_of(h, &[10], i)
}

const BT: u16 = b'`' as u16;
const TILDE: u16 = b'~' as u16;

/// `^[ \t]{0,3}(`{3,}|~{3,})` on one line: the fence's mark.
fn fence_of(line: &U16) -> Option<&U16> {
    let mut i = 0;
    while i < line.len() && i < 3 && (line[i] == 32 || line[i] == 9) {
        i += 1;
    }
    let c = *line.get(i)?;
    if c != BT && c != TILDE {
        return None;
    }
    let mut j = i;
    while j < line.len() && line[j] == c {
        j += 1;
    }
    (j - i >= 3).then(|| &line[i..j])
}

fn trim16(s: &U16) -> &U16 {
    let ws = |c: &u16| matches!(*c, 32 | 9 | 10 | 13 | 0xa0 | 0xfeff);
    let a = s.iter().position(|c| !ws(c)).unwrap_or(s.len());
    let b = s.iter().rposition(|c| !ws(c)).map(|x| x + 1).unwrap_or(a);
    &s[a..b.max(a)]
}

/// The properties block at the very top, with its last line break (readers.ts `properties`).
fn properties_end(t: &U16) -> usize {
    let s = utf16("---\n");
    let s2 = utf16("---\r\n");
    if !t.starts_with(&s) && !t.starts_with(&s2) {
        return 0;
    }
    // /\r?\n---[ \t]*(?:\r?\n|$)/ searched from 3
    let mut i = 3;
    while i < t.len() {
        let at = i;
        let mut k = i;
        if t[k] == 13 {
            k += 1;
        }
        if k < t.len() && t[k] == 10 && t[k + 1..].starts_with(&[45, 45, 45]) {
            let mut e = k + 4;
            while e < t.len() && (t[e] == 32 || t[e] == 9) {
                e += 1;
            }
            if e == t.len() {
                return e;
            }
            if t[e] == 10 {
                return e + 1;
            }
            if t[e] == 13 && t.get(e + 1) == Some(&10) {
                return e + 2;
            }
        }
        i = at + 1;
    }
    0
}

/// Story Planner's `%% sp:extra … %%` line: /^[ \t]*%%[ \t]*sp:extra\b[^\n]*%%[ \t]*$/m
fn extra_at(t: &U16, from: usize) -> Option<usize> {
    let mut ls = from;
    // a match can start only at a line start (or at `from` if it is one: JS's /m on a slice treats it as a start)
    loop {
        let le = line_end(t, ls).unwrap_or(t.len());
        let line = &t[ls..le];
        if is_extra_line(line) {
            return Some(ls);
        }
        if le >= t.len() {
            return None;
        }
        ls = le + 1;
    }
}

fn is_extra_line(line: &U16) -> bool {
    let mut i = 0;
    while i < line.len() && (line[i] == 32 || line[i] == 9) {
        i += 1;
    }
    if !line[i..].starts_with(&[37, 37]) {
        return false;
    }
    i += 2;
    while i < line.len() && (line[i] == 32 || line[i] == 9) {
        i += 1;
    }
    let w = utf16("sp:extra");
    if !line[i..].starts_with(&w) {
        return false;
    }
    i += w.len();
    // \b: next char is not a word character
    if let Some(&c) = line.get(i) {
        if c < 128 && ((c as u8).is_ascii_alphanumeric() || c == b'_' as u16) {
            return false;
        }
    }
    // [^\n]*%%[ \t]*$ — the line (without \r handling, as in JS) ends with %% then blanks
    let mut e = line.len();
    while e > i && (line[e - 1] == 32 || line[e - 1] == 9) {
        e -= 1;
    }
    e >= i + 2 && line[e - 2] == 37 && line[e - 1] == 37
}

/// readers.ts `hiddenRanges`.
pub fn hidden_ranges(t: &U16) -> Vec<Hidden> {
    let mut out = vec![];
    let mut i = properties_end(t);
    if i > 0 {
        out.push(Hidden {
            from: 0,
            to: i,
            kind: HiddenKind::Properties,
        });
    }
    let mut end = t.len();
    if let Some(x) = extra_at(t, i) {
        end = x;
    }
    let mut line_start = last_nl_before(t, i);
    let mut fence: Option<Vec<u16>> = None;
    while i < end {
        if i == line_start {
            let nl = line_end(t, i);
            let line = &t[i..nl.unwrap_or(t.len())];
            let f = fence_of(line);
            if let Some(fm) = &fence {
                if let Some(f) = f {
                    if f[0] == fm[0] && f.len() >= fm.len() && trim16(line) == f {
                        fence = None;
                    }
                }
                i = nl.map(|n| n + 1).unwrap_or(t.len());
                line_start = i;
                continue;
            }
            if let Some(f) = f {
                fence = Some(f.to_vec());
                i = nl.map(|n| n + 1).unwrap_or(t.len());
                line_start = i;
                continue;
            }
        }
        let c = t[i];
        if c == 10 {
            i += 1;
            line_start = i;
            continue;
        }
        if c == BT {
            let mut n = 1;
            while t.get(i + n) == Some(&BT) {
                n += 1;
            }
            let run = vec![BT; n];
            let nl = line_end(t, i);
            let close = index_of(t, &run, i + n);
            i = match close {
                Some(cl) if nl.is_none_or(|nl| cl < nl) => cl + n,
                _ => i + n,
            };
            continue;
        }
        if c == 37 && t.get(i + 1) == Some(&37) {
            let close = index_of(t, &[37, 37], i + 2);
            let to = close.map(|c| c + 2).unwrap_or(t.len());
            out.push(Hidden {
                from: i,
                to,
                kind: HiddenKind::Comment,
            });
            i = to;
            continue;
        }
        if c == 60 && t[i..].starts_with(&utf16("<!--")) {
            let close = index_of(t, &utf16("-->"), i + 4);
            let to = close.map(|c| c + 3).unwrap_or(t.len());
            out.push(Hidden {
                from: i,
                to,
                kind: HiddenKind::Comment,
            });
            i = to;
            continue;
        }
        i += 1;
    }
    for h in out.iter_mut() {
        if h.to > end && h.kind == HiddenKind::Comment && h.from < end {
            h.to = h.from.max(end);
        }
    }
    if end < t.len() {
        out.push(Hidden {
            from: end,
            to: t.len(),
            kind: HiddenKind::Extra,
        });
    }
    out.retain(|h| h.to > h.from);
    out
}

/// parse.ts `codeRanges`.
pub fn code_ranges(t: &U16, hidden: &[Hidden]) -> Vec<(usize, usize)> {
    let mut out = vec![];
    let mut i = 0;
    let mut h = 0;
    let mut line_start = 0;
    let mut fence: Option<(Vec<u16>, usize)> = None;
    while i < t.len() {
        while h < hidden.len() && hidden[h].to <= i {
            h += 1;
        }
        if fence.is_none() && h < hidden.len() && hidden[h].from <= i {
            i = hidden[h].to;
            line_start = last_nl_before(t, i);
            continue;
        }
        if i == line_start {
            let nl = line_end(t, i);
            let end = nl.unwrap_or(t.len());
            let line = &t[i..end];
            let f = fence_of(line);
            if let Some((fm, from)) = &fence {
                if let Some(f) = f {
                    if f[0] == fm[0] && f.len() >= fm.len() && trim16(line) == f {
                        out.push((*from, end));
                        fence = None;
                    }
                }
                i = nl.map(|n| n + 1).unwrap_or(t.len());
                line_start = i;
                continue;
            }
            if let Some(f) = f {
                fence = Some((f.to_vec(), i));
                i = nl.map(|n| n + 1).unwrap_or(t.len());
                line_start = i;
                continue;
            }
        }
        let c = t[i];
        if c == 10 {
            i += 1;
            line_start = i;
            continue;
        }
        if c == BT {
            let mut n = 1;
            while t.get(i + n) == Some(&BT) {
                n += 1;
            }
            let run = vec![BT; n];
            let nl = line_end(t, i);
            match index_of(t, &run, i + n) {
                Some(cl) if nl.is_none_or(|nl| cl < nl) => {
                    out.push((i, cl + n));
                    i = cl + n;
                }
                _ => i += n,
            }
            continue;
        }
        i += 1;
    }
    if let Some((_, from)) = fence {
        out.push((from, t.len()));
    }
    out
}

/// parse.ts `skipRanges`: hidden text and code, merged.
pub fn skip_ranges(t: &U16) -> Vec<(usize, usize)> {
    let hidden = hidden_ranges(t);
    let mut all: Vec<(usize, usize)> = hidden.iter().map(|h| (h.from, h.to)).collect();
    all.extend(code_ranges(t, &hidden));
    all.sort_by_key(|r| r.0);
    let mut out: Vec<(usize, usize)> = vec![];
    for r in all {
        match out.last_mut() {
            Some(last) if r.0 <= last.1 => last.1 = last.1.max(r.1),
            _ => out.push(r),
        }
    }
    out
}

/// parse.ts `maskedText`: skipped characters become spaces, line breaks stay.
pub fn masked(t: &U16) -> Vec<u16> {
    let mut m = t.to_vec();
    for (a, b) in skip_ranges(t) {
        for c in &mut m[a..b] {
            if *c != 10 {
                *c = 32;
            }
        }
    }
    m
}

fn line_starts(t: &U16) -> Vec<usize> {
    let mut out = vec![0];
    for (i, &c) in t.iter().enumerate() {
        if c == 10 {
            out.push(i + 1);
        }
    }
    out
}

fn line_of(starts: &[usize], at: usize) -> usize {
    starts.partition_point(|&s| s <= at).saturating_sub(1)
}

/// The characters (with their UTF-16 offsets) of a stretch, for the Unicode tests regexes make.
fn char_at(t: &U16, i: usize) -> Option<(char, usize)> {
    let c = *t.get(i)?;
    if (0xd800..0xdc00).contains(&c) {
        if let Some(&d) = t.get(i + 1) {
            if (0xdc00..0xe000).contains(&d) {
                let v = 0x10000 + (((c as u32) - 0xd800) << 10) + ((d as u32) - 0xdc00);
                return Some((char::from_u32(v).unwrap_or('\u{fffd}'), 2));
            }
        }
    }
    Some((char::from_u32(c as u32).unwrap_or('\u{fffd}'), 1))
}

fn decode_uri(s: &str) -> String {
    // decodeURI: %XX sequences forming UTF-8 are decoded, except reserved characters (; / ? : @ & = + $ , #); a
    // malformed sequence leaves the whole path as written (JavaScript throws, parse.ts keeps the text).
    let b = s.as_bytes();
    let mut out: Vec<u8> = vec![];
    let mut i = 0;
    while i < b.len() {
        if b[i] == b'%' {
            let Some(v) = s
                .get(i + 1..i + 3)
                .and_then(|h| u8::from_str_radix(h, 16).ok())
            else {
                return s.to_string();
            };
            if v >= 0x80 || !b";/?:@&=+$,#".contains(&v) {
                out.push(v);
            } else {
                out.extend_from_slice(&b[i..i + 3]);
            }
            i += 3;
            continue;
        }
        out.push(b[i]);
        i += 1;
    }
    String::from_utf8(out).unwrap_or_else(|_| s.to_string())
}

/// parse.ts `mdTarget`.
fn md_target(raw: &str) -> Option<String> {
    let mut t = raw.trim().to_string();
    if !t.starts_with('<') {
        if let Some(sp) = t.find(char::is_whitespace) {
            let rest = t[sp..].trim_start();
            if rest.starts_with('"') || rest.starts_with('\'') || rest.starts_with('(') {
                t = t[..sp].to_string();
            }
        }
    }
    if t.starts_with('<') && t.ends_with('>') && t.len() >= 2 {
        t = t[1..t.len() - 1].to_string();
    }
    if t.is_empty() || t.starts_with('#') {
        return None;
    }
    // a scheme: [a-z][a-z0-9+.-]*:
    let mut chars = t.chars();
    if chars.next().is_some_and(|c| c.is_ascii_alphabetic()) {
        for c in chars {
            if c == ':' {
                return None;
            }
            if !(c.is_ascii_alphanumeric() || "+.-".contains(c)) {
                break;
            }
        }
    }
    Some(decode_uri(&t))
}

const LB: u16 = b'[' as u16;
const RB: u16 = b']' as u16;
const LP: u16 = b'(' as u16;
const RP: u16 = b')' as u16;
const NL: u16 = 10;

pub fn parse_note(text: &str) -> Parsed {
    let t = utf16(text);
    parse_u16(&t)
}

pub fn parse_u16(t: &U16) -> Parsed {
    let m = masked(t);
    let starts = line_starts(t);
    let mut links: Vec<Link> = vec![];
    let mut taken: Vec<(usize, usize)> = vec![];

    // Wikilinks: /(!?)\[\[([^\[\]\n]+?)\]\]/g
    let mut i = 0;
    while i + 1 < m.len() {
        let bang = m[i] == b'!' as u16 && m.get(i + 1) == Some(&LB) && m.get(i + 2) == Some(&LB);
        let open = if bang { i + 1 } else { i };
        if m[open] == LB && m.get(open + 1) == Some(&LB) {
            let mut j = open + 2;
            while j < m.len() && m[j] != LB && m[j] != RB && m[j] != NL {
                j += 1;
            }
            if j > open + 2 && m.get(j) == Some(&RB) && m.get(j + 1) == Some(&RB) {
                let from = i;
                let to = j + 2;
                let inner = string(&t[open + 2..j]);
                let (left, shown) = match inner.find('|') {
                    Some(b) => (inner[..b].to_string(), Some(inner[b + 1..].to_string())),
                    None => (inner.clone(), None),
                };
                let (target, heading) = match left.find('#') {
                    Some(h) => (
                        left[..h].trim().to_string(),
                        Some(left[h + 1..].trim().to_string()),
                    ),
                    None => (left.trim().to_string(), None),
                };
                links.push(Link {
                    target,
                    heading: heading.filter(|h| !h.is_empty()),
                    shown,
                    embed: bang,
                    kind: "wiki".into(),
                    from,
                    to,
                    line: line_of(&starts, from),
                });
                taken.push((from, to));
                i = to;
                continue;
            }
        }
        i += 1;
    }

    // Markdown links: /(!?)\[([^\[\]\n]*)\]\(([^()\n]+?)\)/g
    let mut i = 0;
    while i < m.len() {
        let bang = m[i] == b'!' as u16 && m.get(i + 1) == Some(&LB);
        let open = if bang { i + 1 } else { i };
        if m.get(open) == Some(&LB) {
            let mut j = open + 1;
            while j < m.len() && m[j] != LB && m[j] != RB && m[j] != NL {
                j += 1;
            }
            if m.get(j) == Some(&RB) && m.get(j + 1) == Some(&LP) {
                let mut k = j + 2;
                while k < m.len() && m[k] != LP && m[k] != RP && m[k] != NL {
                    k += 1;
                }
                if k > j + 2 && m.get(k) == Some(&RP) {
                    let from = i;
                    let to = k + 1;
                    let free = !taken.iter().any(|&(a, b)| from < b && to > a);
                    if let Some(raw) = md_target(&string(&t[j + 2..k])).filter(|_| free) {
                        let (target, heading) = match raw.find('#') {
                            Some(h) => (
                                raw[..h].to_string(),
                                Some(raw[h + 1..].to_string()).filter(|x| !x.is_empty()),
                            ),
                            None => (raw.clone(), None),
                        };
                        links.push(Link {
                            target,
                            heading,
                            shown: Some(string(&t[open + 1..j])),
                            embed: bang,
                            kind: "md".into(),
                            from,
                            to,
                            line: line_of(&starts, from),
                        });
                        taken.push((from, to));
                    }
                    // as the regex does: the search goes on after the whole match
                    i = to;
                    continue;
                }
            }
        }
        i += 1;
    }
    links.sort_by_key(|l| l.from);

    // #tags: /(^|[ \t])#([\p{L}\p{N}_\-/]+)/gmu
    let mut tags = vec![];
    let mut i = 0;
    while i < m.len() {
        if m[i] == b'#' as u16 && (i == 0 || matches!(m[i - 1], 10 | 32 | 9)) {
            let mut j = i + 1;
            while let Some((c, w)) = char_at(&m, j) {
                if c.is_alphanumeric() || c == '_' || c == '-' || c == '/' {
                    j += w;
                } else {
                    break;
                }
            }
            if j > i + 1 {
                let raw = string(&t[i + 1..j]);
                let tag = raw.trim_end_matches(['/', '-']).to_string();
                let from = i;
                let ok = !tag.is_empty()
                    && !tag.chars().all(|c| c.is_ascii_digit())
                    && !taken.iter().any(|&(a, b)| from < b && from >= a);
                if ok {
                    let len = tag.encode_utf16().count();
                    tags.push(TagUse {
                        tag,
                        from,
                        to: from + 1 + len,
                        line: line_of(&starts, from),
                    });
                }
                // the regex continues after the whole run it matched
                i = j;
                continue;
            }
        }
        i += 1;
    }

    // Headings: /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*$/gm
    let mut headings = vec![];
    for (n, &ls) in starts.iter().enumerate() {
        let le = starts.get(n + 1).map(|x| x - 1).unwrap_or(m.len()).max(ls);
        let le = if le > ls && m[le - 1] == 13 {
            le - 1
        } else {
            le
        };
        let line = &m[ls..le];
        let mut h = 0;
        while h < line.len() && line[h] == b'#' as u16 {
            h += 1;
        }
        if h == 0 || h > 6 || h >= line.len() || !(line[h] == 32 || line[h] == 9) {
            continue;
        }
        let orig = string(&t[ls + h..le]);
        let mut s = orig.trim_start_matches([' ', '\t']).to_string();
        // (?:[ \t]+#+)?[ \t]*$
        let trimmed = s.trim_end_matches([' ', '\t']).to_string();
        let no_hash = trimmed.trim_end_matches('#');
        if no_hash.len() < trimmed.len() && (no_hash.ends_with(' ') || no_hash.ends_with('\t')) {
            s = no_hash.trim_end_matches([' ', '\t']).to_string();
        } else {
            s = trimmed;
        }
        if s.is_empty() {
            continue;
        }
        headings.push(Heading {
            level: h,
            text: s,
            line: n,
            from: ls,
        });
    }

    let properties = read_properties(t);
    let al = properties
        .iter()
        .find(|(k, _)| k == "aliases")
        .or_else(|| properties.iter().find(|(k, _)| k == "alias"))
        .map(|(_, v)| v.clone());
    let aliases = match al {
        Some(PropValue::Many(v)) => v,
        Some(PropValue::One(s)) if !s.is_empty() => vec![s],
        _ => vec![],
    }
    .into_iter()
    .map(|a| a.trim().to_string())
    .filter(|a| !a.is_empty())
    .collect();
    Parsed {
        links,
        headings,
        tags,
        properties,
        aliases,
    }
}

fn unquote(s: &str) -> String {
    let s = s.trim();
    if s.len() >= 2
        && ((s.starts_with('"') && s.ends_with('"')) || (s.starts_with('\'') && s.ends_with('\'')))
    {
        return s[1..s.len() - 1].to_string();
    }
    s.to_string()
}

/// parse.ts `readProperties`.
pub fn read_properties(t: &U16) -> Vec<(String, PropValue)> {
    let mut out: Vec<(String, PropValue)> = vec![];
    let h = hidden_ranges(t);
    let Some(first) = h.first().filter(|h| h.kind == HiddenKind::Properties) else {
        return out;
    };
    let block = string(&t[..first.to]);
    let all: Vec<&str> = block
        .split('\n')
        .map(|l| l.strip_suffix('\r').unwrap_or(l))
        .collect();
    let close = all
        .iter()
        .enumerate()
        .skip(1)
        .find(|(_, l)| l.starts_with("---") && l[3..].chars().all(|c| c == ' ' || c == '\t'))
        .map(|(i, _)| i)
        .unwrap_or(all.len());
    let mut key: Option<String> = None;
    for line in &all[1..close] {
        let item = {
            let lt = line.trim_start();
            if lt.starts_with('-')
                && (line.starts_with(char::is_whitespace)
                    || lt[1..].starts_with(char::is_whitespace))
            {
                Some(lt[1..].trim_start())
            } else {
                None
            }
        };
        if let (Some(v), Some(k)) = (item, key.as_ref()) {
            let v = unquote(v);
            if !v.is_empty() {
                let slot = out.iter_mut().find(|(x, _)| x == k);
                match slot {
                    Some((_, PropValue::Many(list))) => list.push(v),
                    Some((_, p @ PropValue::One(_))) => {
                        let cur = match p {
                            PropValue::One(s) => s.clone(),
                            _ => unreachable!(),
                        };
                        *p = if cur.is_empty() {
                            PropValue::Many(vec![v])
                        } else {
                            PropValue::Many(vec![cur, v])
                        };
                    }
                    None => out.push((k.clone(), PropValue::Many(vec![v]))),
                }
            }
            continue;
        }
        // /^([^:\s#][^:]*):[ \t]*(.*)$/
        let Some(colon) = line.find(':') else {
            continue;
        };
        let first = line.chars().next().unwrap_or(' ');
        if first == ':' || first.is_whitespace() || first == '#' {
            continue;
        }
        let k = line[..colon].trim().to_string();
        let v = line[colon + 1..].trim();
        let val = if v.starts_with('[') && v.ends_with(']') && v.len() >= 2 {
            PropValue::Many(
                v[1..v.len() - 1]
                    .split(',')
                    .map(unquote)
                    .filter(|x| !x.is_empty())
                    .collect(),
            )
        } else {
            PropValue::One(unquote(v))
        };
        out.retain(|(x, _)| *x != k);
        out.push((k.clone(), val));
        key = Some(k);
    }
    out
}
