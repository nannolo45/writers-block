//! Spelling with Hunspell dictionaries (PLAN, section 6: "Spelling"): English, Italian and German come with the
//! app, built into it, so they work on the phone without a download. The engine is `spellbook`, a Hunspell-
//! compatible checker in Rust; it passed the plugin's test words (tests below) where the plugin's own small port of
//! Hunspell did not know Italian and German compounding as well.
//!
//! The personal dictionary is not here: it is a note in the vault (`_dictionary/personal.md`), read by the
//! TypeScript side, which never asks about a word that is in it.

use spellbook::Dictionary;
use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};

/// A language the app checks: its code and its name in the settings.
pub struct Lang {
    pub code: &'static str,
    pub name: &'static str,
    aff: &'static str,
    dic: &'static str,
}

pub const LANGS: &[Lang] = &[
    Lang {
        code: "en",
        name: "English",
        aff: include_str!("../dict/en.aff"),
        dic: include_str!("../dict/en.dic"),
    },
    Lang {
        code: "it",
        name: "Italiano",
        aff: include_str!("../dict/it.aff"),
        dic: include_str!("../dict/it.dic"),
    },
    Lang {
        code: "de",
        name: "Deutsch",
        aff: include_str!("../dict/de.aff"),
        dic: include_str!("../dict/de.dic"),
    },
];

/// The dictionaries, each read the first time it is needed (Italian takes a moment), then kept.
#[derive(Default)]
pub struct Speller {
    loaded: Mutex<HashMap<&'static str, Arc<OnceLock<Option<Dictionary>>>>>,
}

fn lang(code: &str) -> Option<&'static Lang> {
    LANGS.iter().find(|l| l.code == code)
}

impl Speller {
    pub fn new() -> Self {
        Self::default()
    }

    fn dict(&self, code: &str) -> Option<Arc<OnceLock<Option<Dictionary>>>> {
        let l = lang(code)?;
        let cell = self
            .loaded
            .lock()
            .unwrap()
            .entry(l.code)
            .or_default()
            .clone();
        cell.get_or_init(|| Dictionary::new(l.aff, l.dic).ok());
        Some(cell)
    }

    /// Reads a language now (from a background thread at start, so the first check does not wait).
    pub fn warm(&self, code: &str) -> bool {
        self.dict(code)
            .map(|c| c.get().map(|d| d.is_some()).unwrap_or(false))
            .unwrap_or(false)
    }

    /// Is the word right in at least one of the languages? A language the app does not have counts as no opinion;
    /// with none known, every word is right.
    pub fn check(&self, word: &str, langs: &[String]) -> bool {
        let word = word.replace('’', "'");
        let mut any = false;
        for code in langs {
            let Some(cell) = self.dict(code) else {
                continue;
            };
            let Some(Some(d)) = cell.get() else { continue };
            any = true;
            if d.check(&word) {
                return true;
            }
        }
        !any
    }

    /// Many words at once: one answer per word.
    pub fn check_all(&self, words: &[String], langs: &[String]) -> Vec<bool> {
        words.iter().map(|w| self.check(w, langs)).collect()
    }

    /// Suggestions, a few from each language, best first, without repeats.
    pub fn suggest(&self, word: &str, langs: &[String], max: usize) -> Vec<String> {
        let word = word.replace('’', "'");
        let per = (max / langs.len().max(1)).max(3) + 1;
        let mut out: Vec<String> = Vec::new();
        for code in langs {
            let Some(cell) = self.dict(code) else {
                continue;
            };
            let Some(Some(d)) = cell.get() else { continue };
            let mut s = Vec::new();
            d.suggest(&word, &mut s);
            for x in s.into_iter().take(per) {
                if !out.contains(&x) {
                    out.push(x);
                }
            }
        }
        // From several languages: closest first, a word that differs only in its accents closest of all
        // ("perchè" → "perché" before "perch"), splitting a word in two last.
        out.sort_by_key(|x| rank(&word, x));
        out.truncate(max);
        out
    }
}

fn plain(s: &str) -> String {
    s.chars()
        .flat_map(|c| c.to_lowercase())
        .map(|c| match c {
            'à' | 'á' | 'â' | 'ä' => 'a',
            'è' | 'é' | 'ê' | 'ë' => 'e',
            'ì' | 'í' | 'î' | 'ï' => 'i',
            'ò' | 'ó' | 'ô' | 'ö' => 'o',
            'ù' | 'ú' | 'û' | 'ü' => 'u',
            c => c,
        })
        .collect()
}

fn distance(a: &str, b: &str) -> usize {
    let a: Vec<char> = a.chars().collect();
    let b: Vec<char> = b.chars().collect();
    let mut prev: Vec<usize> = (0..=b.len()).collect();
    let mut prev2: Vec<usize> = prev.clone();
    for i in 1..=a.len() {
        let mut cur = vec![i; b.len() + 1];
        for j in 1..=b.len() {
            let cost = usize::from(a[i - 1] != b[j - 1]);
            cur[j] = (prev[j] + 1).min(cur[j - 1] + 1).min(prev[j - 1] + cost);
            // Two letters swapped ("teh") count as one slip.
            if i > 1 && j > 1 && a[i - 1] == b[j - 2] && a[i - 2] == b[j - 1] {
                cur[j] = cur[j].min(prev2[j - 2] + 1);
            }
        }
        prev2 = std::mem::replace(&mut prev, cur);
    }
    prev[b.len()]
}

/// Sorted by this, the engine's own order kept among equals.
fn rank(word: &str, s: &str) -> (usize, usize) {
    let split = usize::from(
        (s.contains(' ') || s.contains('-')) && !(word.contains(' ') || word.contains('-')),
    );
    let d = if plain(s) == plain(word) {
        0
    } else {
        distance(&word.to_lowercase(), &s.to_lowercase())
    };
    (split, d)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::Instant;

    fn v(x: &[&str]) -> Vec<String> {
        x.iter().map(|s| s.to_string()).collect()
    }

    #[test]
    fn english_like_the_plugins_test() {
        let s = Speller::new();
        let en = v(&["en"]);
        for w in [
            "hello",
            "Hello",
            "HELLO",
            "running",
            "unhappiness",
            "cats",
            "dog's",
            "color",
            "NASA",
            "don't",
            "don’t",
            "well-known",
            "Berlin",
            "internationalization",
        ] {
            assert!(s.check(w, &en), "{w} should be right");
        }
        for w in [
            "teh",
            "recieve",
            "runned",
            "wel",
            "spellling",
            "definately",
            "berlin",
        ] {
            assert!(!s.check(w, &en), "{w} should be wrong");
        }
        assert!(s.suggest("teh", &en, 6).contains(&"the".to_string()));
        assert!(s
            .suggest("recieve", &en, 6)
            .contains(&"receive".to_string()));
        assert!(s
            .suggest("definately", &en, 6)
            .contains(&"definitely".to_string()));
    }

    #[test]
    fn italian_and_german() {
        let s = Speller::new();
        let it = v(&["it"]);
        for w in [
            "perché",
            "città",
            "l'albero",
            "dell'anno",
            "andavano",
            "guardiano",
            "bollettino",
            "gelida",
            "tiepida",
            "un'idea",
            "pioveva",
        ] {
            assert!(s.check(w, &it), "{w} should be right in Italian");
        }
        for w in ["perchè", "cittá", "pioveba"] {
            assert!(!s.check(w, &it), "{w} should be wrong in Italian");
        }
        assert!(s.suggest("perchè", &it, 6).contains(&"perché".to_string()));
        // From two languages, the accent slip comes first.
        assert_eq!(s.suggest("perchè", &v(&["en", "it"]), 6)[0], "perché");
        let de = v(&["de"]);
        for w in [
            "Haus",
            "Häuser",
            "Straße",
            "schön",
            "Donaudampfschiff",
            "ging",
            "kaufte",
        ] {
            assert!(s.check(w, &de), "{w} should be right in German");
        }
        assert!(!s.check("Strase", &de));
        // Two languages: right in either is right.
        let both = v(&["en", "it"]);
        assert!(s.check("the", &both) && s.check("perché", &both));
        assert!(!s.check("xqzt", &both));
        // An unknown language has no opinion.
        assert!(s.check("xqzt", &v(&["fr"])));
    }

    #[test]
    fn speed() {
        let s = Speller::new();
        let t = Instant::now();
        for l in ["en", "it", "de"] {
            assert!(s.warm(l), "{l} loads");
        }
        eprintln!("load en+it+de: {:?}", t.elapsed());
        let words: Vec<String> =
            "La notte era fredda e il guardiano saliva le scale del faro ogni sera alle sei"
                .split(' ')
                .map(String::from)
                .collect();
        let t = Instant::now();
        for _ in 0..200 {
            s.check_all(&words, &v(&["en", "it"]));
        }
        eprintln!("{} checks: {:?}", 200 * words.len(), t.elapsed());
    }
}

#[cfg(test)]
mod speed_of_suggestions {
    use super::*;
    #[test]
    fn suggestions_come_quickly() {
        let s = Speller::new();
        let langs: Vec<String> = vec!["en".into(), "it".into()];
        s.warm("en");
        s.warm("it");
        for w in [
            "teh",
            "perchè",
            "guardianno",
            "internazionalizazione",
            "Donaudampfschif",
        ] {
            let t = std::time::Instant::now();
            let r = s.suggest(w, &langs, 7);
            eprintln!("{w}: {:?} in {:?}", r, t.elapsed());
        }
    }
}
