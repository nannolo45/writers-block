//! Story notes merged block by block (PLAN, section 8, point 9).
//!
//! A short story or a poem planned with Story Planner is one note cut into blocks by hidden mark lines
//! (`%% sp:id · Title %%`, see `docs/STORY_PLANNER_2.md`, section 3). Reordering on the board rewrites the whole
//! note in the new order, so a plain word merge would see everything deleted and written again. Here the note is
//! split into its blocks by their ids: the order comes from the side that changed it, each block's text is merged
//! on its own by words, and a block crossed out on one side and edited on the other keeps the edit, still crossed out.
//!
//! `parse` and `serialize` are Story Planner 2.0.0's `src/manuscript.ts`, ported line for line (the tests below
//! include the plugin's own round trips). The TypeScript stays the owner of the format; this side only splits and
//! joins notes for the merge.

use super::seq::{merge_sequence, pick3};
use super::text::{merge3, Merged, Side};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ExtraKind {
    Aside,
    Branch,
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Manuscript {
    pub front: String,
    pub lead: String,
    pub order: Vec<String>,
    pub crossed: Vec<String>,
    pub extra: Vec<(String, ExtraKind)>,
    pub body: BTreeMap<String, String>,
    pub tail: BTreeMap<String, String>,
    pub titles: BTreeMap<String, String>,
}

pub struct Mark {
    pub id: String,
    pub flags: Vec<String>,
    pub title: Option<String>,
}

/// The plugin's `MARK` expression, by hand.
pub fn parse_mark(line: &str) -> Option<Mark> {
    let t = line.trim();
    if t.len() < 4 || !t.starts_with("%%") || !t.ends_with("%%") {
        return None;
    }
    let inner = t[2..t.len() - 2].trim();
    let rest = inner.strip_prefix("sp:")?;
    let (id, rest) = if let Some(r) = rest.strip_prefix('/') {
        ("/".to_string(), r)
    } else {
        let n = rest
            .find(|c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '-'))
            .unwrap_or(rest.len());
        if n == 0 {
            return None;
        }
        (rest[..n].to_string(), &rest[n..])
    };
    let (head, title) = match rest.find('·') {
        Some(i) => (&rest[..i], Some(&rest[i + '·'.len_utf8()..])),
        None => (rest, None),
    };
    // Flags: each one after a space.
    let mut flags = Vec::new();
    if !head.trim().is_empty() {
        if !head.starts_with(char::is_whitespace) {
            return None;
        }
        for f in head.split_whitespace() {
            if !matches!(f, "crossed" | "aside" | "branch") {
                return None;
            }
            flags.push(f.to_string());
        }
    }
    let title = match title {
        Some(t) if t.contains('%') => return None,
        Some(t) => {
            let t = t.trim();
            (!t.is_empty()).then(|| t.to_string())
        }
        None => None,
    };
    Some(Mark { id, flags, title })
}

pub fn is_story(text: &str) -> bool {
    text.lines().any(|l| parse_mark(l).is_some())
}

fn trim_blank(lines: &[&str]) -> String {
    let mut a = 0;
    let mut b = lines.len();
    while a < b && lines[a].trim().is_empty() {
        a += 1;
    }
    while b > a && lines[b - 1].trim().is_empty() {
        b -= 1;
    }
    lines[a..b].join("\n")
}

/// The note's properties (`---` … `---`) and the rest.
pub fn split_front(src: &str) -> (String, &str) {
    if let Some(after) = src.strip_prefix("---\n") {
        let mut from = 0;
        while let Some(i) = after[from..].find("\n---") {
            let at = from + i;
            let end = at + 4;
            let rest = &after[end..];
            if rest.is_empty() || rest.starts_with('\n') {
                let take = 4 + end + usize::from(rest.starts_with('\n'));
                let mut f = src[..take].to_string();
                if !f.ends_with('\n') {
                    f.push('\n');
                }
                return (f, &src[take..]);
            }
            from = at + 1;
        }
    }
    (String::new(), src)
}

pub fn parse(text: &str) -> Manuscript {
    let mut m = Manuscript::default();
    let norm = text.replace("\r\n", "\n");
    let (front, src) = split_front(&norm);
    m.front = front;
    let lines: Vec<&str> = src.split('\n').collect();
    let mut buf: BTreeMap<String, Vec<&str>> = BTreeMap::new();
    buf.insert("lead".into(), vec![]);
    let mut target = "lead".to_string();
    let mut in_extra = false;
    let mut last = String::new();
    let mut seen = BTreeSet::new();
    let mut i = 0;
    while i < lines.len() {
        let Some(mk) = parse_mark(lines[i]) else {
            buf.entry(target.clone()).or_default().push(lines[i]);
            i += 1;
            continue;
        };
        let mut id = mk.id;
        if id == "/" {
            if let Some(b) = target.strip_prefix("b:") {
                target = format!("t:{b}");
            }
            i += 1;
            continue;
        }
        if id == "extra" {
            in_extra = true;
            target = if last.is_empty() {
                "lead".into()
            } else {
                format!("t:{last}")
            };
            i += 1;
            continue;
        }
        while seen.contains(&id) {
            id.push('x');
        }
        seen.insert(id.clone());
        if let Some(t) = mk.title {
            m.titles.insert(id.clone(), t);
        }
        let has = |f: &str| mk.flags.iter().any(|x| x == f);
        let extra = if has("branch") {
            Some(ExtraKind::Branch)
        } else if has("aside") || in_extra {
            Some(ExtraKind::Aside)
        } else {
            None
        };
        match extra {
            Some(k) => m.extra.push((id.clone(), k)),
            None => {
                m.order.push(id.clone());
                last = id.clone();
                if has("crossed") {
                    m.crossed.push(id.clone());
                }
            }
        }
        // A hidden body: the next non-empty line opens a comment that closes on a line of its own.
        let mut j = i + 1;
        while j < lines.len() && lines[j].trim().is_empty() {
            j += 1;
        }
        let open = lines.get(j).map(|l| l.trim()).unwrap_or("");
        if (open == "%%" || open == "<!--") && (extra.is_some() || has("crossed")) {
            let close = if open == "%%" { "%%" } else { "-->" };
            let mut k = j + 1;
            while k < lines.len() && lines[k].trim() != close {
                k += 1;
            }
            buf.insert(
                format!("b:{id}"),
                lines[(j + 1).min(lines.len())..k.min(lines.len())].to_vec(),
            );
            i = k + 1;
            target = if extra.is_some() {
                if last.is_empty() {
                    "lead".into()
                } else {
                    format!("t:{last}")
                }
            } else {
                format!("t:{id}")
            };
            continue;
        }
        target = format!("b:{id}");
        buf.entry(target.clone()).or_default();
        i += 1;
    }
    m.lead = trim_blank(buf.get("lead").map(|v| v.as_slice()).unwrap_or(&[]));
    for (k, v) in &buf {
        if let Some(id) = k.strip_prefix("b:") {
            m.body.insert(id.to_string(), trim_blank(v));
        }
        if let Some(id) = k.strip_prefix("t:") {
            let t = trim_blank(v);
            if !t.is_empty() {
                m.tail.insert(id.to_string(), t);
            }
        }
    }
    let ids: Vec<String> = m
        .order
        .iter()
        .cloned()
        .chain(m.extra.iter().map(|e| e.0.clone()))
        .collect();
    for id in ids {
        m.body.entry(id).or_default();
    }
    m
}

fn clean_title(t: &str) -> String {
    t.replace('%', "")
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn mark_line(id: &str, flags: &[&str], title: &str) -> String {
    let f = if flags.is_empty() {
        String::new()
    } else {
        format!(" {}", flags.join(" "))
    };
    let t = if title.is_empty() {
        String::new()
    } else {
        format!(" · {}", clean_title(title))
    };
    format!("%% sp:{id}{f}{t} %%")
}

fn hidden(t: &str) -> String {
    if t.contains("%%") {
        format!("<!--\n{t}\n-->")
    } else {
        format!("%%\n{t}\n%%")
    }
}

pub fn serialize(m: &Manuscript) -> String {
    let title = |id: &str| m.titles.get(id).cloned().unwrap_or_default();
    let mut parts: Vec<String> = Vec::new();
    if !m.lead.trim().is_empty() {
        parts.push(m.lead.trim().to_string());
    }
    for id in &m.order {
        let crossed = m.crossed.contains(id);
        let body = m.body.get(id).map(|b| b.trim()).unwrap_or("");
        let flags: &[&str] = if crossed { &["crossed"] } else { &[] };
        let mut s = mark_line(id, flags, &title(id));
        if !body.is_empty() {
            s.push('\n');
            s.push_str(&if crossed {
                hidden(body)
            } else {
                body.to_string()
            });
        }
        parts.push(s);
        let tail = m.tail.get(id).map(|t| t.trim()).unwrap_or("");
        if !tail.is_empty() {
            parts.push(format!("%% sp:/ %%\n{tail}"));
        }
    }
    let extra: Vec<&(String, ExtraKind)> = m
        .extra
        .iter()
        .filter(|e| m.body.get(&e.0).is_some_and(|b| !b.trim().is_empty()))
        .collect();
    if !extra.is_empty() {
        parts.push("%% sp:extra · Below: set aside and branches, not part of the story %%".into());
        for (id, k) in extra {
            let kind = match k {
                ExtraKind::Aside => "aside",
                ExtraKind::Branch => "branch",
            };
            parts.push(format!(
                "{}\n{}",
                mark_line(id, &[kind], &title(id)),
                hidden(m.body[id].trim())
            ));
        }
    }
    format!("{}{}\n", m.front, parts.join("\n\n"))
}

/// Where a block is: in the story, set aside, a branch, or not in the note.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Place {
    Story,
    Extra(ExtraKind),
    Gone,
}

fn place(m: &Manuscript, id: &str) -> Place {
    if m.order.iter().any(|x| x == id) {
        Place::Story
    } else if let Some(e) = m.extra.iter().find(|e| e.0 == id) {
        Place::Extra(e.1)
    } else {
        Place::Gone
    }
}

/// Merges two edits of a story note. `first` is the later edit.
pub fn merge_story(base: &str, first: &Side, second: &Side) -> Merged {
    let (o, a, b) = (parse(base), parse(first.text), parse(second.text));
    let mut conflicts = 0;
    let mut text3 = |x: &str, y: &str, z: &str| -> String {
        let r = merge3(
            x,
            &Side {
                text: y,
                name: first.name,
            },
            &Side {
                text: z,
                name: second.name,
            },
        );
        conflicts += r.conflicts;
        r.text
    };
    let mut m = Manuscript {
        front: text3(&o.front, &a.front, &b.front),
        lead: text3(&o.lead, &a.lead, &b.lead),
        ..Default::default()
    };
    let mut ids: Vec<String> = Vec::new();
    for x in [&a, &b, &o] {
        for id in x.order.iter().chain(x.extra.iter().map(|e| &e.0)) {
            if !ids.contains(id) {
                ids.push(id.clone());
            }
        }
    }
    let empty = String::new();
    for id in &ids {
        let p = *pick3(&place(&o, id), &place(&a, id), &place(&b, id));
        let get = |x: &Manuscript, which: &str| -> String {
            let map = if which == "b" { &x.body } else { &x.tail };
            map.get(id).cloned().unwrap_or_default()
        };
        let body = text3(&get(&o, "b"), &get(&a, "b"), &get(&b, "b"));
        let tail = text3(&get(&o, "t"), &get(&a, "t"), &get(&b, "t"));
        // A block removed on one side while the other wrote in it stays: nothing written is lost.
        let p = if p == Place::Gone && body.trim() != get(&o, "b").trim() {
            [place(&a, id), place(&b, id)]
                .into_iter()
                .find(|x| *x != Place::Gone)
                .unwrap_or(Place::Gone)
        } else {
            p
        };
        if p == Place::Gone {
            continue;
        }
        if let Place::Extra(k) = p {
            m.extra.push((id.clone(), k));
        }
        m.body.insert(id.clone(), body);
        if !tail.trim().is_empty() {
            m.tail.insert(id.clone(), tail);
        }
        let t = pick3(
            o.titles.get(id).unwrap_or(&empty),
            a.titles.get(id).unwrap_or(&empty),
            b.titles.get(id).unwrap_or(&empty),
        );
        if !t.is_empty() {
            m.titles.insert(id.clone(), t.clone());
        }
        let (co, ca, cb) = (
            o.crossed.contains(id),
            a.crossed.contains(id),
            b.crossed.contains(id),
        );
        if p == Place::Story && *pick3(&co, &ca, &cb) {
            m.crossed.push(id.clone());
        }
    }
    let in_story: BTreeSet<&String> = ids
        .iter()
        .filter(|id| m.body.contains_key(*id) && !m.extra.iter().any(|e| &e.0 == *id))
        .collect();
    let mut order = merge_sequence(&o.order, &a.order, &b.order);
    order.retain(|id| in_story.contains(id));
    for id in &ids {
        if in_story.contains(id) && !order.contains(id) {
            order.push(id.clone());
        }
    }
    m.order = order;
    Merged {
        text: serialize(&m),
        conflicts,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const STORY: &str = "---\ntags: racconto\n---\nUna riga prima.\n\n%% sp:b1k · La luce %%\nAlle sei il guardiano sale.\n\n%% sp:b2x crossed · Il bollettino %%\n%%\nLa radio gracchia.\n%%\n\n%% sp:/ %%\nTesto sciolto dopo.\n\n%% sp:i4 · La boa %%\n\n%% sp:extra · Below: set aside and branches, not part of the story %%\n\n%% sp:x5 aside · Il cane %%\n%%\nIl cane abbaia.\n%%\n";

    fn side<'a>(text: &'a str, name: &'a str) -> Side<'a> {
        Side { text, name }
    }

    #[test]
    fn marks_are_read_as_the_plugin_reads_them() {
        let m = parse_mark("%% sp:b2x crossed · Il bollettino %%").unwrap();
        assert_eq!(
            (m.id.as_str(), m.flags.len(), m.title.as_deref()),
            ("b2x", 1, Some("Il bollettino"))
        );
        assert!(parse_mark("%% sp:/ %%").is_some_and(|m| m.id == "/"));
        assert!(parse_mark("  %%sp:a1%%  ").is_some());
        assert!(parse_mark("%% sp:a1 hidden %%").is_none());
        assert!(parse_mark("%% sp:a1 · 50% off %%").is_none());
        assert!(parse_mark("%% just a comment %%").is_none());
        assert!(parse_mark("text %% sp:a1 %%").is_none());
    }

    #[test]
    fn parse_and_write_back_identically() {
        let m = parse(STORY);
        assert_eq!(m.front, "---\ntags: racconto\n---\n");
        assert_eq!(m.lead, "Una riga prima.");
        assert_eq!(m.order, vec!["b1k", "b2x", "i4"]);
        assert_eq!(m.crossed, vec!["b2x"]);
        assert_eq!(m.extra, vec![("x5".to_string(), ExtraKind::Aside)]);
        assert_eq!(m.body["b2x"], "La radio gracchia.");
        assert_eq!(m.tail["b2x"], "Testo sciolto dopo.");
        assert_eq!(m.body["i4"], "");
        assert_eq!(serialize(&m), STORY);
    }

    #[test]
    fn percent_inside_hidden_text_uses_an_html_comment() {
        let mut m = parse(STORY);
        m.body.insert("b2x".into(), "Uno %% due".into());
        let s = serialize(&m);
        assert!(s.contains("<!--\nUno %% due\n-->"));
        assert_eq!(parse(&s).body["b2x"], "Uno %% due");
    }

    #[test]
    fn reordered_on_one_device_edited_inside_a_block_on_the_other() {
        let base = "%% sp:a · A %%\nPrimo blocco.\n\n%% sp:b · B %%\nSecondo blocco.\n\n%% sp:c · C %%\nTerzo blocco.\n";
        // Laptop: the board moved C first. Phone: wrote inside B.
        let laptop = "%% sp:c · C %%\nTerzo blocco.\n\n%% sp:a · A %%\nPrimo blocco.\n\n%% sp:b · B %%\nSecondo blocco.\n";
        let phone = "%% sp:a · A %%\nPrimo blocco.\n\n%% sp:b · B %%\nSecondo blocco, con una frase in più.\n\n%% sp:c · C %%\nTerzo blocco.\n";
        let m = merge_story(base, &side(laptop, "Laptop"), &side(phone, "Phone"));
        assert_eq!(m.conflicts, 0);
        assert_eq!(
            m.text,
            "%% sp:c · C %%\nTerzo blocco.\n\n%% sp:a · A %%\nPrimo blocco.\n\n%% sp:b · B %%\nSecondo blocco, con una frase in più.\n"
        );
    }

    #[test]
    fn crossed_out_on_one_side_edited_on_the_other_keeps_the_edit_crossed_out() {
        let base = "%% sp:a · A %%\nUno.\n\n%% sp:b · B %%\nDue.\n";
        let laptop = "%% sp:a · A %%\nUno.\n\n%% sp:b crossed · B %%\n%%\nDue.\n%%\n";
        let phone = "%% sp:a · A %%\nUno.\n\n%% sp:b · B %%\nDue, e poi tre.\n";
        let m = merge_story(base, &side(phone, "Phone"), &side(laptop, "Laptop"));
        assert_eq!(
            m.text,
            "%% sp:a · A %%\nUno.\n\n%% sp:b crossed · B %%\n%%\nDue, e poi tre.\n%%\n"
        );
    }

    #[test]
    fn blocks_added_on_both_sides_are_both_kept() {
        let base = "%% sp:a · A %%\nUno.\n";
        let laptop = "%% sp:a · A %%\nUno.\n\n%% sp:l · L %%\nDal laptop.\n";
        let phone = "%% sp:p · P %%\nDal telefono.\n\n%% sp:a · A %%\nUno.\n";
        let m = merge_story(base, &side(laptop, "Laptop"), &side(phone, "Phone"));
        assert_eq!(
            m.text,
            "%% sp:p · P %%\nDal telefono.\n\n%% sp:a · A %%\nUno.\n\n%% sp:l · L %%\nDal laptop.\n"
        );
    }

    #[test]
    fn a_block_removed_on_one_side_but_written_in_on_the_other_stays() {
        let base = "%% sp:a · A %%\nUno.\n\n%% sp:b · B %%\nDue.\n";
        let laptop = "%% sp:a · A %%\nUno.\n";
        let phone = "%% sp:a · A %%\nUno.\n\n%% sp:b · B %%\nDue, riscritto.\n";
        let m = merge_story(base, &side(laptop, "Laptop"), &side(phone, "Phone"));
        assert!(m.text.contains("Due, riscritto."));
    }

    #[test]
    fn set_aside_on_one_side_title_changed_on_the_other() {
        let base = "%% sp:a · A %%\nUno.\n\n%% sp:b · B %%\nDue.\n";
        let laptop = "%% sp:a · A %%\nUno.\n\n%% sp:extra · Below: set aside and branches, not part of the story %%\n\n%% sp:b aside · B %%\n%%\nDue.\n%%\n";
        let phone = "%% sp:a · A %%\nUno.\n\n%% sp:b · Il due %%\nDue.\n";
        let m = merge_story(base, &side(laptop, "Laptop"), &side(phone, "Phone"));
        let r = parse(&m.text);
        assert_eq!(r.order, vec!["a"]);
        assert_eq!(r.extra, vec![("b".to_string(), ExtraKind::Aside)]);
        assert_eq!(r.titles["b"], "Il due");
    }
}
