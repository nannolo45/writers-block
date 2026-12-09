//! Bringing two devices' entries for the same file together.
//!
//! - One version has seen the other: it is taken as it is.
//! - Neither has seen the other (both changed the file): the path and the content are each decided three ways,
//!   against the last version both had. A rename on one side and an edit on the other are both kept. An edit beats
//!   a deletion. Two edits of a note are merged by words (`crate::merge`), exactly as with GitHub; where both changed
//!   the same words, the other device's whole text is also kept as a version. A file that can't be merged keeps the
//!   later edit, and the other is kept as a copy beside it.
//!
//! The result depends only on the two entries and the contents, never on which device does the merge, so two
//! devices that make the same merge end with the same text.

use super::manifest::{hash, Entry, Version, PAST};
use super::stamp::Order;
use super::store::Blobs;
use crate::merge::{merge_file, How};
use crate::versions;

/// A file a merge adds: a conflict version of a note, or a copy of a file that couldn't be merged.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Extra {
    /// A fixed id, the same on every device that makes the same merge.
    pub id: String,
    pub path: String,
    pub data: Vec<u8>,
}

#[derive(Debug, Clone)]
pub struct Resolved {
    pub entry: Entry,
    pub extras: Vec<Extra>,
    /// Places where both changed the same words (kept both, marked).
    pub conflicts: usize,
    /// How the content was merged, when it was.
    pub how: Option<How>,
}

/// What the device doing the merge needs to say about itself.
pub struct Me<'a> {
    pub id: &'a str,
    pub name: &'a str,
    pub now: i64,
    /// Minutes east of UTC, for the day in a version's name.
    pub offset_min: i32,
}

/// The content of a version this device does not hold: fetch it from the peer and try again.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Missing(pub String);

/// The earlier versions of both, newest first, without `cur`'s stamp.
fn past_of(a: &Entry, b: &Entry, cur: &Version) -> Vec<Version> {
    let mut all: Vec<Version> = a
        .lineage()
        .chain(b.lineage())
        .filter(|v| v.stamp != cur.stamp && cur.stamp.covers(&v.stamp))
        .cloned()
        .collect();
    all.sort_by(|x, y| {
        (y.stamp.total(), y.stamp.key(), &y.hash, &y.path).cmp(&(
            x.stamp.total(),
            x.stamp.key(),
            &x.hash,
            &x.path,
        ))
    });
    all.dedup_by(|x, y| x.stamp == y.stamp && x.same_state(y));
    all.truncate(PAST);
    all
}

/// The latest version both have seen: the base of a three-way merge.
pub fn base_of<'a>(a: &'a Entry, b: &'a Entry) -> Option<&'a Version> {
    a.lineage()
        .chain(b.lineage())
        .filter(|v| a.cur.stamp.covers(&v.stamp) && b.cur.stamp.covers(&v.stamp))
        .max_by(|x, y| {
            (x.stamp.total(), x.stamp.key(), &x.hash, &x.path).cmp(&(
                y.stamp.total(),
                y.stamp.key(),
                &y.hash,
                &y.path,
            ))
        })
}

fn taking(from: &Entry, other: &Entry, version: &Version) -> Resolved {
    let cur = Version {
        stamp: from.cur.stamp.join(&other.cur.stamp),
        ..version.clone()
    };
    Resolved {
        entry: Entry {
            past: past_of(from, other, &cur),
            cur,
        },
        extras: vec![],
        conflicts: 0,
        how: None,
    }
}

/// "a/b.md" + " (Edit on Phone, 9 Dec)" → "a/b (Edit on Phone, 9 Dec).md".
pub fn copy_name(path: &str, label: &str) -> String {
    let slash = path.rfind('/').map(|i| i + 1).unwrap_or(0);
    match path.rfind('.') {
        Some(d) if d > slash => format!("{}{label}{}", &path[..d], &path[d..]),
        _ => format!("{path}{label}"),
    }
}

/// Brings `a` (this device's entry) and `b` (the peer's) for the file `id` together.
pub fn resolve(
    id: &str,
    a: &Entry,
    b: &Entry,
    blobs: &dyn Blobs,
    me: &Me,
) -> Result<Resolved, Missing> {
    match a.cur.stamp.order(&b.cur.stamp) {
        Order::Newer => return Ok(taking(a, b, &a.cur)),
        Order::Older => return Ok(taking(b, a, &b.cur)),
        Order::Same | Order::Concurrent if a.cur.same_state(&b.cur) => {
            let first = if b.cur.later_than(&a.cur) { b } else { a };
            return Ok(taking(a, b, &first.cur));
        }
        Order::Same | Order::Concurrent => {}
    }

    // Both changed it.
    let (first, second) = if b.cur.later_than(&a.cur) {
        (&b.cur, &a.cur)
    } else {
        (&a.cur, &b.cur)
    };
    let base = base_of(a, b);
    let path = if first.path == second.path {
        first.path.clone()
    } else {
        match base {
            Some(o) if o.path == first.path => second.path.clone(),
            _ => first.path.clone(),
        }
    };
    let mut extras = vec![];
    let (mut conflicts, mut how) = (0, None);
    let (hf, hs) = (&first.hash, &second.hash);
    let h0 = base.map(|o| &o.hash);
    let content: Option<String> = if hf == hs || h0 == Some(hs) {
        hf.clone()
    } else if h0 == Some(hf) {
        hs.clone()
    } else {
        match (hf, hs) {
            // Deleted on one side and edited on the other: the edit wins.
            (None, Some(_)) => hs.clone(),
            (Some(_), None) | (None, None) => hf.clone(),
            (Some(x), Some(y)) => {
                let fx = blobs.get(x).ok_or_else(|| Missing(x.clone()))?;
                let fy = blobs.get(y).ok_or_else(|| Missing(y.clone()))?;
                // A base whose text is gone is taken as empty: both texts are then kept whole.
                let fo = base
                    .and_then(|o| o.hash.as_ref())
                    .and_then(|h| blobs.get(h))
                    .unwrap_or_default();
                let day = crate::time::day(second.at, me.offset_min);
                let tag = &hash(format!("{id}\n{x}\n{y}").as_bytes())[..12];
                match merge_file(&path, &fo, (&fx, &first.by), (&fy, &second.by)) {
                    Some(out) => {
                        conflicts = out.conflicts;
                        how = Some(out.how);
                        if out.conflicts > 0 && out.how != How::Fields {
                            extras.push(conflict_version(&path, &fy, second, &first.by, &day, tag));
                        }
                        Some(blobs.put(out.text.as_bytes()))
                    }
                    None => {
                        extras.push(Extra {
                            id: format!("x-{tag}"),
                            path: copy_name(&path, &format!(" (Edit on {}, {day})", second.by)),
                            data: fy,
                        });
                        Some(x.clone())
                    }
                }
            }
        }
    };
    let joined = a.cur.stamp.join(&b.cur.stamp);
    let same_as = [first, second]
        .into_iter()
        .find(|v| v.path == path && v.hash == content);
    let cur = match same_as {
        // The result is one side's version: the same on every device that makes this merge.
        Some(v) => Version {
            stamp: joined,
            ..v.clone()
        },
        None => Version {
            stamp: joined.bumped(me.id),
            path,
            hash: content,
            by: me.name.to_string(),
            at: me.now,
        },
    };
    Ok(Resolved {
        entry: Entry {
            past: past_of(a, b, &cur),
            cur,
        },
        extras,
        conflicts,
        how,
    })
}

/// The other device's whole text, as a Note Versions version "Edit on <device>, <day>".
fn conflict_version(
    path: &str,
    text: &[u8],
    from: &Version,
    other: &str,
    day: &str,
    tag: &str,
) -> Extra {
    let desc = format!(
        "This note was changed on {} and on {other} before they synced. Both edits are in the note; where both changed the same words, both are kept, marked ⟦…⟧. This is the whole text from {}, as it was before the merge.",
        from.by, from.by
    );
    let name = format!("Edit on {}, {day}", from.by);
    let (vpath, _, vtext) = versions::write_with_id(
        &versions::NewVersion {
            note: path,
            name: &name,
            description: &desc,
            content: &String::from_utf8_lossy(text),
            author: other,
            now: from.at,
        },
        &[],
        &format!("{}{}", versions::uid_time(from.at), &tag[..5]),
    );
    Extra {
        id: format!("v-{tag}"),
        path: vpath,
        data: vtext.into_bytes(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::mesh::stamp::Stamp;
    use crate::mesh::store::MemBlobs;

    fn v(stamp: &Stamp, path: &str, h: Option<&str>, by: &str, at: i64) -> Version {
        Version {
            stamp: stamp.clone(),
            path: path.into(),
            hash: h.map(|s| s.to_string()),
            by: by.into(),
            at,
        }
    }
    const ME: Me = Me {
        id: "m",
        name: "Fedora",
        now: 99,
        offset_min: 0,
    };

    #[test]
    fn the_newer_version_is_taken_whole() {
        let b = MemBlobs::default();
        let s1 = Stamp::of("p");
        let old = Entry::new(v(&s1, "a.md", Some("h1"), "Phone", 1));
        let mut new = old.clone();
        new.advance(v(&s1.bumped("l"), "b.md", Some("h2"), "Laptop", 2));
        let r = resolve("x", &old, &new, &b, &ME).unwrap();
        assert_eq!(r.entry, new);
        let r = resolve("x", &new, &old, &b, &ME).unwrap();
        assert_eq!(r.entry, new);
    }

    #[test]
    fn a_rename_and_an_edit_both_stay_and_the_merge_is_the_same_both_ways() {
        let b = MemBlobs::default();
        let h0 = b.put(b"Il faro.\n\nLa radio.\n");
        let h1 = b.put(b"Il faro, di notte.\n\nLa radio.\n");
        let s0 = Stamp::of("p");
        let base = Entry::new(v(&s0, "a.md", Some(&h0), "Phone", 1));
        let mut renamed = base.clone();
        renamed.advance(v(&s0.bumped("l"), "Faro.md", Some(&h0), "Laptop", 2));
        let mut edited = base.clone();
        edited.advance(v(&s0.bumped("p"), "a.md", Some(&h1), "Phone", 3));
        let r = resolve("x", &renamed, &edited, &b, &ME).unwrap();
        assert_eq!(r.entry.cur.path, "Faro.md");
        assert_eq!(r.entry.cur.hash.as_deref(), Some(h1.as_str()));
        // One side's content under the other's name is a new version, made here.
        assert_eq!(r.entry.cur.stamp.get("m"), 1);
        let back = resolve("x", &edited, &renamed, &b, &ME).unwrap();
        assert_eq!(
            (back.entry.cur.path, back.entry.cur.hash),
            (r.entry.cur.path.clone(), r.entry.cur.hash.clone())
        );
        assert!(r.entry.past.iter().any(|p| p.stamp == s0));
    }

    #[test]
    fn an_edit_beats_a_deletion_and_same_words_make_a_version() {
        let b = MemBlobs::default();
        let h0 = b.put(b"La notte era fredda.\n");
        let s0 = Stamp::of("p");
        let base = Entry::new(v(&s0, "a.md", Some(&h0), "Phone", 1));
        let mut gone = base.clone();
        gone.advance(v(&s0.bumped("l"), "a.md", None, "Laptop", 5));
        let h1 = b.put(b"La notte era gelida.\n");
        let mut edited = base.clone();
        edited.advance(v(&s0.bumped("p"), "a.md", Some(&h1), "Phone", 3));
        let r = resolve("x", &gone, &edited, &b, &ME).unwrap();
        assert_eq!(r.entry.cur.hash.as_deref(), Some(h1.as_str()));

        let h2 = b.put(b"La notte era tiepida.\n");
        let mut other = base.clone();
        other.advance(v(&s0.bumped("l"), "a.md", Some(&h2), "Laptop", 4));
        let r = resolve("x", &other, &edited, &b, &ME).unwrap();
        let text = String::from_utf8(b.get(r.entry.cur.hash.as_ref().unwrap()).unwrap()).unwrap();
        assert!(
            text.contains("Laptop: tiepida") || text.contains("Laptop: La notte era tiepida"),
            "{text}"
        );
        assert_eq!(r.conflicts, 1);
        assert_eq!(r.extras.len(), 1);
        assert!(r.extras[0].path.starts_with("_versions/a.md/"));
        // The same merge on another device writes the same version file.
        let again = resolve(
            "x",
            &edited,
            &other,
            &b,
            &Me {
                id: "z",
                name: "Tablet",
                ..ME
            },
        )
        .unwrap();
        assert_eq!(again.extras, r.extras);
    }

    #[test]
    fn a_file_that_cannot_be_merged_keeps_the_later_and_a_copy() {
        let b = MemBlobs::default();
        let h0 = b.put(&[0u8, 1]);
        let (h1, h2) = (b.put(&[0u8, 2]), b.put(&[0u8, 3]));
        let s0 = Stamp::of("p");
        let base = Entry::new(v(&s0, "img/a.png", Some(&h0), "Phone", 1));
        let mut x = base.clone();
        x.advance(v(&s0.bumped("l"), "img/a.png", Some(&h1), "Laptop", 5));
        let mut y = base.clone();
        y.advance(v(&s0.bumped("p"), "img/a.png", Some(&h2), "Phone", 3));
        let r = resolve("x", &x, &y, &b, &ME).unwrap();
        assert_eq!(r.entry.cur.hash.as_deref(), Some(h1.as_str()));
        assert_eq!(r.extras[0].path, "img/a (Edit on Phone, 1 Jan).png");
        assert_eq!(r.extras[0].data, vec![0u8, 3]);
    }
}
