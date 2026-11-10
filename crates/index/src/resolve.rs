//! Which file a link points to: `packages/core/src/links/resolve.ts`, the same rules (as Obsidian decides).

use std::collections::HashMap;

pub fn is_note(p: &str) -> bool {
    p.to_lowercase().ends_with(".md")
}

pub fn folder_of(p: &str) -> &str {
    p.rfind('/').map(|i| &p[..i]).unwrap_or("")
}

pub fn file_name(p: &str) -> &str {
    p.rfind('/').map(|i| &p[i + 1..]).unwrap_or(p)
}

/// "Racconti/Il faro.md" → "Il faro"; a picture keeps its extension.
pub fn link_name(p: &str) -> String {
    let n = file_name(p);
    if is_note(p) {
        n[..n.len() - 3].to_string()
    } else {
        n.to_string()
    }
}

pub fn normalize_path(p: &str) -> Option<String> {
    let mut out: Vec<&str> = vec![];
    for s in p.split('/') {
        match s {
            "" | "." => {}
            ".." => {
                out.pop()?;
            }
            s => out.push(s),
        }
    }
    Some(out.join("/"))
}

#[derive(Default, Clone)]
pub struct Resolver {
    by_path: HashMap<String, String>,
    by_name: HashMap<String, Vec<String>>,
}

impl Resolver {
    pub fn new<'a>(paths: impl IntoIterator<Item = &'a str>) -> Resolver {
        let mut r = Resolver::default();
        for p in paths {
            r.add(p);
        }
        r
    }

    pub fn add(&mut self, p: &str) {
        self.by_path.insert(p.to_lowercase(), p.to_string());
        let list = self.by_name.entry(file_name(p).to_lowercase()).or_default();
        if !list.iter().any(|x| x == p) {
            list.push(p.to_string());
        }
    }

    pub fn remove(&mut self, p: &str) {
        self.by_path.remove(&p.to_lowercase());
        let n = file_name(p).to_lowercase();
        if let Some(list) = self.by_name.get_mut(&n) {
            list.retain(|x| x != p);
            if list.is_empty() {
                self.by_name.remove(&n);
            }
        }
    }

    pub fn has(&self, p: &str) -> bool {
        self.by_path.contains_key(&p.to_lowercase())
    }

    pub fn all(&self) -> impl Iterator<Item = &String> {
        self.by_path.values()
    }

    pub fn resolve(&self, target: &str, from: &str) -> Option<String> {
        let t = target.trim().replace('\\', "/");
        if t.is_empty() {
            return Some(from.to_string());
        }
        let tries: Vec<String> = if t.to_lowercase().ends_with(".md") {
            vec![t.clone()]
        } else {
            vec![t.clone(), format!("{t}.md")]
        };
        for x in &tries {
            if x.starts_with('.') {
                continue;
            }
            if let Some(abs) = normalize_path(x.strip_prefix('/').unwrap_or(x)) {
                if let Some(p) = self.by_path.get(&abs.to_lowercase()) {
                    return Some(p.clone());
                }
            }
        }
        let dir = folder_of(from);
        for x in &tries {
            let joined = if dir.is_empty() {
                x.clone()
            } else {
                format!("{dir}/{x}")
            };
            if let Some(rel) = normalize_path(&joined) {
                if let Some(p) = self.by_path.get(&rel.to_lowercase()) {
                    return Some(p.clone());
                }
            }
        }
        for x in &tries {
            let Some(clean) = normalize_path(x).filter(|c| !c.is_empty()) else {
                continue;
            };
            let lower = clean.to_lowercase();
            let tail = format!("/{lower}");
            let cands: Vec<&String> = self
                .by_name
                .get(file_name(&lower))
                .map(|l| {
                    l.iter()
                        .filter(|p| {
                            let l = p.to_lowercase();
                            l == lower || l.ends_with(&tail)
                        })
                        .collect()
                })
                .unwrap_or_default();
            if !cands.is_empty() {
                return Some(pick(cands, dir));
            }
        }
        None
    }

    /// The keys a link to `path` may be stored under (see `Index`): its file name, and without `.md` for notes.
    pub fn keys_for(path: &str) -> Vec<String> {
        let n = file_name(path).to_lowercase();
        if is_note(path) {
            vec![n.clone(), n[..n.len() - 3].to_string()]
        } else {
            vec![n]
        }
    }
}

/// The key a link is stored under: the last part of what it names, lower case.
pub fn link_key(target: &str) -> String {
    let t = target.trim().replace('\\', "/");
    file_name(&t).to_lowercase()
}

fn pick(mut cands: Vec<&String>, dir: &str) -> String {
    cands.sort_by(|a, b| {
        let sa = (folder_of(a) != dir) as u8;
        let sb = (folder_of(b) != dir) as u8;
        sa.cmp(&sb)
            .then(a.split('/').count().cmp(&b.split('/').count()))
            .then(a.as_str().cmp(b.as_str()))
    });
    cands[0].clone()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn as_obsidian_finds_them() {
        let r = Resolver::new([
            "Il faro.md",
            "Racconti/Il faro.md",
            "Racconti/La barca.md",
            "Romanzo/Cap 1.md",
            "Romanzo/Bible/Annie.md",
            "img/faro.png",
        ]);
        assert_eq!(
            r.resolve("Il faro", "Racconti/La barca.md").as_deref(),
            Some("Il faro.md"),
            "the path from the top comes first"
        );
        assert_eq!(
            r.resolve("La barca", "Romanzo/Cap 1.md").as_deref(),
            Some("Racconti/La barca.md")
        );
        assert_eq!(
            r.resolve("annie", "x.md").as_deref(),
            Some("Romanzo/Bible/Annie.md")
        );
        assert_eq!(
            r.resolve("Bible/Annie", "x.md").as_deref(),
            Some("Romanzo/Bible/Annie.md")
        );
        assert_eq!(
            r.resolve("../Racconti/La barca.md", "Romanzo/Cap 1.md")
                .as_deref(),
            Some("Racconti/La barca.md")
        );
        assert_eq!(
            r.resolve("faro.png", "x.md").as_deref(),
            Some("img/faro.png")
        );
        assert_eq!(r.resolve("Nessuno", "x.md"), None);
        assert_eq!(r.resolve("", "x.md").as_deref(), Some("x.md"));
    }

    #[test]
    fn same_folder_wins_among_names() {
        let r = Resolver::new(["A/Note.md", "B/Note.md", "B/x.md"]);
        assert_eq!(r.resolve("Note", "B/x.md").as_deref(), Some("B/Note.md"));
        assert_eq!(r.resolve("Note", "C/y.md").as_deref(), Some("A/Note.md"));
    }
}
