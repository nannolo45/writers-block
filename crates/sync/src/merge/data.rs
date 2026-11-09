//! The plugins' small data files merged field by field (PLAN, section 8, points 3 and 10).
//!
//! Every data file is a few lines of text and one fenced JSON block (`packages/core/src/formats/datafile.ts` is the
//! owner of the format). When two devices changed the same one (a story plan in `_planner/`, say), the JSON is
//! merged three ways:
//! - objects key by key;
//! - lists of objects with an `id` (blocks, characters, links, stickies, strokes, comments) item by item, in the
//!   order of the side that reordered them; an item deleted on one side but changed on the other is kept;
//! - lists of plain values (`order`, `done`) as an ordered list;
//! - anything else: the side that changed it; both changed it: the later edit.
//!
//! The text around the block comes from the later edit; the block is written back as the plugins write it
//! (same indent, backticks as ```, and `%` as `%` when the block sits inside a `%%` comment).

use super::seq::merge_sequence;
use serde_json::{Map, Value};
use std::collections::{HashMap, HashSet};

pub struct Block<'a> {
    pub before: &'a str,
    pub json: &'a str,
    pub after: &'a str,
}

/// The first ```json block, as `readDataBlock` finds it.
pub fn find_block(text: &str) -> Option<Block<'_>> {
    let start = text.find("```json")?;
    let mut i = start + "```json".len();
    let bytes = text.as_bytes();
    while i < bytes.len() && (bytes[i] == b' ' || bytes[i] == b'\t') {
        i += 1;
    }
    if bytes.get(i) == Some(&b'\r') {
        i += 1;
    }
    if bytes.get(i) != Some(&b'\n') {
        return None;
    }
    let content = i + 1;
    let rel = text[content..].find("\n```")?;
    let mut end = content + rel;
    if end > content && bytes[end - 1] == b'\r' {
        end -= 1;
    }
    Some(Block {
        before: &text[..content],
        json: &text[content..end],
        after: &text[end..],
    })
}

fn parse(text: &str) -> Option<(Block<'_>, Value)> {
    let b = find_block(text)?;
    let v = serde_json::from_str(b.json).ok()?;
    Some((b, v))
}

fn id_of(v: &Value) -> Option<&str> {
    v.as_object()?.get("id")?.as_str()
}

fn by_id(xs: &[Value]) -> Option<(Vec<String>, HashMap<String, &Value>)> {
    let mut ids = Vec::new();
    let mut map = HashMap::new();
    for x in xs {
        let id = id_of(x)?.to_string();
        if map.insert(id.clone(), x).is_some() {
            return None;
        }
        ids.push(id);
    }
    Some((ids, map))
}

fn scalar_key(v: &Value) -> Option<String> {
    match v {
        Value::String(_) | Value::Number(_) | Value::Bool(_) => Some(v.to_string()),
        _ => None,
    }
}

/// Three ways, `a` the later edit. None: not there.
pub fn merge_value(o: Option<&Value>, a: Option<&Value>, b: Option<&Value>) -> Option<Value> {
    if a == b || b == o {
        return a.cloned();
    }
    if a == o {
        return b.cloned();
    }
    match (a, b) {
        (Some(Value::Object(ma)), Some(Value::Object(mb))) => {
            let mo = o.and_then(|v| v.as_object());
            let mut out = Map::new();
            let keys: Vec<&String> = ma
                .keys()
                .chain(mb.keys().filter(|k| !ma.contains_key(*k)))
                .collect();
            for k in keys {
                if let Some(v) = merge_value(mo.and_then(|m| m.get(k)), ma.get(k), mb.get(k)) {
                    out.insert(k.clone(), v);
                }
            }
            Some(Value::Object(out))
        }
        (Some(Value::Array(xa)), Some(Value::Array(xb))) => {
            let empty = Vec::new();
            let xo = o.and_then(|v| v.as_array()).unwrap_or(&empty);
            Some(Value::Array(merge_array(xo, xa, xb)))
        }
        // Deleted on one side, changed on the other: the change stays.
        (None, Some(v)) | (Some(v), None) => Some(v.clone()),
        _ => a.cloned(),
    }
}

fn merge_array(o: &[Value], a: &[Value], b: &[Value]) -> Vec<Value> {
    if let (Some((io, mo)), Some((ia, ma)), Some((ib, mb))) = (by_id(o), by_id(a), by_id(b)) {
        let mut order = merge_sequence(&io, &ia, &ib);
        // An item one side deleted while the other changed it is kept.
        for (ids, mine, theirs) in [(&ia, &ma, &mb), (&ib, &mb, &ma)] {
            for (k, id) in ids.iter().enumerate() {
                let changed = mo.get(id).is_some_and(|x| Some(x) != mine.get(id));
                if order.contains(id) || theirs.contains_key(id) || !changed {
                    continue;
                }
                let at = ids[..k]
                    .iter()
                    .rev()
                    .find_map(|p| order.iter().position(|q| q == p))
                    .map(|i| i + 1)
                    .unwrap_or(0);
                order.insert(at, id.clone());
            }
        }
        return order
            .iter()
            .filter_map(|id| {
                merge_value(
                    mo.get(id).copied(),
                    ma.get(id).copied(),
                    mb.get(id).copied(),
                )
            })
            .collect();
    }
    let keys = |xs: &[Value]| -> Option<Vec<String>> {
        let v: Option<Vec<String>> = xs.iter().map(scalar_key).collect();
        v.filter(|v| v.iter().collect::<HashSet<_>>().len() == v.len())
    };
    if let (Some(ko), Some(ka), Some(kb)) = (keys(o), keys(a), keys(b)) {
        let mut vals: HashMap<String, &Value> = HashMap::new();
        for (k, v) in ko
            .iter()
            .zip(o)
            .chain(ka.iter().zip(a))
            .chain(kb.iter().zip(b))
        {
            vals.insert(k.clone(), v);
        }
        return merge_sequence(&ko, &ka, &kb)
            .iter()
            .map(|k| vals[k].clone())
            .collect();
    }
    a.to_vec()
}

/// The indent the file was written with: 0 for one line.
fn indent_of(json: &str) -> usize {
    json.lines()
        .nth(1)
        .map(|l| l.len() - l.trim_start_matches(' ').len())
        .unwrap_or(0)
}

/// JSON as the plugins write it into a data block.
pub fn write_json(v: &Value, indent: usize, inside_comment: bool) -> String {
    let mut s = if indent == 0 {
        serde_json::to_string(v).unwrap_or_default()
    } else {
        let pad = " ".repeat(indent);
        let mut buf = Vec::new();
        let fmt = serde_json::ser::PrettyFormatter::with_indent(pad.as_bytes());
        let mut ser = serde_json::Serializer::with_formatter(&mut buf, fmt);
        serde::Serialize::serialize(v, &mut ser).ok();
        String::from_utf8(buf).unwrap_or_default()
    };
    s = s.replace('`', "\\u0060");
    if inside_comment {
        s = s.replace('%', "\\u0025");
    }
    s
}

/// Merges two edits of a data file; `first` is the later one. None when a side has no readable data block
/// (the engine then keeps the later edit and saves the other in the local history).
pub fn merge_data(base: &str, first: &str, second: &str) -> Option<String> {
    let (_, vo) = parse(base)?;
    let (ba, va) = parse(first)?;
    let (_, vb) = parse(second)?;
    let merged = merge_value(Some(&vo), Some(&va), Some(&vb))?;
    let inside_comment = ba.before.matches("%%").count() % 2 == 1;
    let json = write_json(&merged, indent_of(ba.json), inside_comment);
    Some(format!("{}{}{}", ba.before, json, ba.after))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn file(v: Value) -> String {
        format!(
            "Story plan for \"Il faro\". Managed by Story Planner.\n\n```json\n{}\n```\n",
            write_json(&v, 1, false)
        )
    }
    fn data(text: &str) -> Value {
        serde_json::from_str(find_block(text).unwrap().json).unwrap()
    }

    #[test]
    fn writes_like_json_stringify_with_indent_one() {
        let v = json!({"b": [1, 2], "a": {"x": "a`b"}, "e": [], "o": {}});
        assert_eq!(
            write_json(&v, 1, false),
            "{\n \"b\": [\n  1,\n  2\n ],\n \"a\": {\n  \"x\": \"a\\u0060b\"\n },\n \"e\": [],\n \"o\": {}\n}"
        );
        assert_eq!(
            write_json(&json!({"p": "50%"}), 0, true),
            "{\"p\":\"50\\u0025\"}"
        );
    }

    #[test]
    fn plan_fields_merged_by_their_items() {
        let base = file(json!({
            "premise": "Un faro.", "framework": "three-acts",
            "blocks": [{"id": "a", "title": "A", "mx": 10}, {"id": "b", "title": "B", "mx": 20}],
            "order": ["a", "b"], "links": [], "revision": {"step": 1, "done": []}
        }));
        // Laptop: moved block a on the map, reordered, added a link, finished a step.
        let laptop = file(json!({
            "premise": "Un faro.", "framework": "three-acts",
            "blocks": [{"id": "a", "title": "A", "mx": 99}, {"id": "b", "title": "B", "mx": 20}],
            "order": ["b", "a"], "links": [{"id": "l1", "a": "a", "b": "b"}], "revision": {"step": 2, "done": ["short:structure"]}
        }));
        // Phone: renamed b, added block c, changed the premise.
        let phone = file(json!({
            "premise": "Un faro nella nebbia.", "framework": "three-acts",
            "blocks": [{"id": "a", "title": "A", "mx": 10}, {"id": "b", "title": "La boa", "mx": 20}, {"id": "c", "title": "C", "mx": 30}],
            "order": ["a", "b", "c"], "links": [], "revision": {"step": 1, "done": []}
        }));
        let m = data(&merge_data(&base, &laptop, &phone).unwrap());
        assert_eq!(m["premise"], "Un faro nella nebbia.");
        assert_eq!(m["order"], json!(["b", "c", "a"]));
        assert_eq!(
            m["blocks"],
            json!([{"id": "a", "title": "A", "mx": 99}, {"id": "b", "title": "La boa", "mx": 20}, {"id": "c", "title": "C", "mx": 30}])
        );
        assert_eq!(m["links"], json!([{"id": "l1", "a": "a", "b": "b"}]));
        assert_eq!(
            m["revision"],
            json!({"step": 2, "done": ["short:structure"]})
        );
    }

    #[test]
    fn deleted_on_one_side_changed_on_the_other_is_kept() {
        let base = file(json!({"comments": [{"id": "1", "text": "x"}, {"id": "2", "text": "y"}]}));
        let a = file(json!({"comments": [{"id": "2", "text": "y"}]}));
        let b =
            file(json!({"comments": [{"id": "1", "text": "x, edited"}, {"id": "2", "text": "y"}]}));
        let m = data(&merge_data(&base, &a, &b).unwrap());
        assert_eq!(
            m["comments"],
            json!([{"id": "1", "text": "x, edited"}, {"id": "2", "text": "y"}])
        );
    }

    #[test]
    fn both_changed_the_same_value_later_wins() {
        let base = file(json!({"status": "waiting"}));
        let m = merge_data(
            &base,
            &file(json!({"status": "accepted"})),
            &file(json!({"status": "declined"})),
        )
        .unwrap();
        assert_eq!(data(&m)["status"], "accepted");
    }

    #[test]
    fn a_block_inside_a_comment_keeps_percent_escaped() {
        let wrap = |v: Value| {
            format!(
                "# v1\n\n%%\n```json\n{}\n```\n%%\n",
                write_json(&v, 1, true)
            )
        };
        let base = wrap(json!({"t": "a", "u": "x"}));
        let m = merge_data(
            &base,
            &wrap(json!({"t": "50% b", "u": "x"})),
            &wrap(json!({"t": "a", "u": "y"})),
        )
        .unwrap();
        assert!(m.contains("50\\u0025 b"), "{m}");
        assert_eq!(data(&m), json!({"t": "50% b", "u": "y"}));
    }

    #[test]
    fn no_block_no_merge() {
        assert!(merge_data("x", "y", "z").is_none());
    }
}
