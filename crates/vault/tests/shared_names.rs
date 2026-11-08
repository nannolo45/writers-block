//! The Rust port must give exactly the plugin's names: 3,000 cases made by the plugin's own TypeScript
//! (tests/fixtures/formats/names.jsonl, from make-names.mjs). PLAN, section 4, rule 7.

use wb_vault::names::{is_safe_path, safe_path, safe_segment};

#[derive(Debug)]
enum V {
    S(String),
    B(bool),
}

/// Reads one line `["…","…",true,"…"]`: JSON strings and booleans only, which is all the fixture holds.
fn parse_line(line: &str) -> Vec<V> {
    let mut out = Vec::new();
    let mut it = line.trim().chars().peekable();
    assert_eq!(it.next(), Some('['));
    loop {
        match it.peek().copied() {
            Some('"') => {
                it.next();
                let mut s = String::new();
                while let Some(c) = it.next() {
                    match c {
                        '"' => break,
                        '\\' => match it.next().unwrap() {
                            'n' => s.push('\n'),
                            't' => s.push('\t'),
                            'r' => s.push('\r'),
                            'b' => s.push('\u{8}'),
                            'f' => s.push('\u{c}'),
                            'u' => {
                                let hex: String = (0..4).map(|_| it.next().unwrap()).collect();
                                s.push(
                                    char::from_u32(u32::from_str_radix(&hex, 16).unwrap()).unwrap(),
                                );
                            }
                            other => s.push(other),
                        },
                        c => s.push(c),
                    }
                }
                out.push(V::S(s));
            }
            Some('t') => {
                for _ in 0..4 {
                    it.next();
                }
                out.push(V::B(true));
            }
            Some('f') => {
                for _ in 0..5 {
                    it.next();
                }
                out.push(V::B(false));
            }
            Some(',') => {
                it.next();
            }
            Some(']') | None => break,
            Some(c) => panic!("unexpected {c:?} in {line}"),
        }
    }
    out
}

#[test]
fn same_names_as_the_plugin() {
    let text = include_str!("../../../tests/fixtures/formats/names.jsonl");
    let mut n = 0;
    for line in text.lines().filter(|l| l.starts_with('[')) {
        let v = parse_line(line);
        let (V::S(path), V::S(safe), V::B(is_safe), V::S(first)) = (&v[0], &v[1], &v[2], &v[3])
        else {
            panic!("bad line {line}")
        };
        assert_eq!(&safe_path(path), safe, "safe_path({path:?})");
        assert_eq!(is_safe_path(path), *is_safe, "is_safe_path({path:?})");
        let seg0 = path.split('/').next().unwrap();
        assert_eq!(&safe_segment(seg0), first, "safe_segment({seg0:?})");
        n += 1;
    }
    assert_eq!(n, 3000);
}
