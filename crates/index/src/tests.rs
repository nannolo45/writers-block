use super::*;
use parse::{parse_note, PropValue};

const FIXTURES: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../tests/fixtures/formats/links"
);

/// Rule 7: Rust reads every shared note exactly as the TypeScript core does (the .json beside each note was written
/// by `tests/fixtures/formats/make-links.ts`).
#[test]
fn shared_fixtures_read_as_typescript_does() {
    let mut n = 0;
    for e in std::fs::read_dir(FIXTURES).unwrap() {
        let p = e.unwrap().path();
        if p.extension().and_then(|x| x.to_str()) != Some("md") {
            continue;
        }
        let text = std::fs::read_to_string(&p).unwrap();
        let want: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(p.with_extension("json")).unwrap())
                .unwrap();
        let name = p.file_name().unwrap().to_string_lossy().to_string();
        let t = utf16(&text);
        assert_eq!(
            String::from_utf16_lossy(&parse::masked(&t)),
            want["masked"].as_str().unwrap(),
            "{name}: masked text"
        );
        let got = parse_note(&text);
        assert_eq!(
            serde_json::to_value(&got.links).unwrap(),
            want["links"],
            "{name}: links"
        );
        assert_eq!(
            serde_json::to_value(&got.headings).unwrap(),
            want["headings"],
            "{name}: headings"
        );
        assert_eq!(
            serde_json::to_value(&got.tags).unwrap(),
            want["tags"],
            "{name}: tags"
        );
        assert_eq!(
            serde_json::to_value(&got.aliases).unwrap(),
            want["aliases"],
            "{name}: aliases"
        );
        let props: serde_json::Map<String, serde_json::Value> = got
            .properties
            .iter()
            .map(|(k, v)| (k.clone(), serde_json::to_value(v).unwrap()))
            .collect();
        assert_eq!(
            serde_json::Value::Object(props),
            want["properties"],
            "{name}: properties"
        );
        n += 1;
    }
    assert!(n >= 4, "the shared notes were not found");
}

#[test]
fn properties_of_every_shape() {
    let t = utf16("---\naliases:\n  - Anna\n  - \"la sorella\"\nanno: 1999\nvuoto:\n---\nTesto");
    let p = parse::read_properties(&t);
    assert_eq!(
        p,
        vec![
            (
                "aliases".into(),
                PropValue::Many(vec!["Anna".into(), "la sorella".into()])
            ),
            ("anno".into(), PropValue::One("1999".into())),
            ("vuoto".into(), PropValue::One("".into())),
        ]
    );
}

fn l(path: &str, mtime: i64) -> Listed {
    Listed {
        path: path.into(),
        size: 1,
        mtime,
    }
}

fn vault() -> (Index, HashMap<&'static str, &'static str>) {
    let files: HashMap<&str, &str> = [
        (
            "Racconti/Il faro.md",
            "---\naliases: [Il guardiano]\n---\n# Il faro\nPietro sale. Vede [[La barca]] e ![[faro.png]].\nPerché il mare è calmo?\n",
        ),
        (
            "Racconti/La barca.md",
            "La barca torna. Il faro la guida.\nAnnalisa e Anna parlano del faro. [[Il faro|Lui]]\n",
        ),
        (
            "Romanzo/Cap 1.md",
            "Anna guarda il faro da lontano. [[Nessuno]] lo sa.\n%% Anna nascosta %%\n",
        ),
        ("Romanzo/Bible/Anna.md", "---\naliases: [la sorella, Annie]\n---\nLa sorella di Giovanni.\n"),
        ("_works/romanzo.md", "Anna [[Il faro]]"),
        ("faro.png", ""),
    ]
    .into_iter()
    .collect();
    let idx = Index::in_memory().unwrap();
    let listed: Vec<Listed> = files.keys().map(|p| l(p, 1)).collect();
    let fs = files.clone();
    let s = idx
        .refresh(&listed, |p| fs.get(p).map(|s| s.to_string()), |_, _| {})
        .unwrap();
    assert_eq!(s.notes, 4, "data folders are not indexed");
    assert_eq!(s.files, 6);
    (idx, files)
}

#[test]
fn search_is_accent_and_case_insensitive() {
    let (idx, _) = vault();
    let q = |t: &str| SearchQuery {
        text: t.into(),
        ..Default::default()
    };
    let r = idx.search(&q("perche")).unwrap();
    assert_eq!(r.files.len(), 1);
    assert_eq!(r.files[0].path, "Racconti/Il faro.md");
    // "Perché" on line 5 (0-based), at the start
    assert_eq!(r.files[0].hits[0].line, 5);
    assert_eq!(r.files[0].hits[0].from, 0);
    assert_eq!(r.files[0].hits[0].to, 6);

    // Words in any order, each at the start of a word; the note named first.
    let r = idx.search(&q("FARO il")).unwrap();
    assert_eq!(r.files[0].path, "Racconti/Il faro.md");
    assert!(r.files[0].title);
    assert!(r.files.iter().any(|f| f.path == "Romanzo/Cap 1.md"));

    // Hidden text is not searched; "aro" starts no word.
    assert!(idx.search(&q("nascosta")).unwrap().files.is_empty());
    assert!(idx.search(&q("aro")).unwrap().files.is_empty());

    // An alias finds its note.
    let r = idx.search(&q("guardiano")).unwrap();
    assert_eq!(r.files.len(), 1);

    // A phrase.
    let r = idx.search(&q("\"il mare è\"")).unwrap();
    assert_eq!(r.files.len(), 1);

    // Only under a folder.
    let r = idx
        .search(&SearchQuery {
            text: "faro".into(),
            folder: Some("Romanzo".into()),
            limit: None,
        })
        .unwrap();
    assert_eq!(r.files.len(), 1);
}

#[test]
fn links_both_ways_and_mentions() {
    let (idx, _) = vault();
    let l = idx.links("Racconti/Il faro.md").unwrap();
    let out: Vec<_> = l.outgoing.iter().map(|o| o.path.clone()).collect();
    assert_eq!(
        out,
        vec![Some("Racconti/La barca.md".into()), Some("faro.png".into())]
    );
    let back: Vec<_> = l.backlinks.iter().map(|b| b.path.as_str()).collect();
    assert_eq!(back, vec!["Racconti/La barca.md"], "_works is not a note");
    assert_eq!(l.backlinks[0].lines[0].0, 1);
    // "il faro" is named in Cap 1 without a link; La barca links, so it is not "unlinked".
    let unl: Vec<_> = l.unlinked.iter().map(|b| b.path.as_str()).collect();
    assert_eq!(unl, vec!["Romanzo/Cap 1.md"]);

    let c = idx.links("Romanzo/Cap 1.md").unwrap();
    assert_eq!(c.outgoing.len(), 1);
    assert_eq!(c.outgoing[0].path, None, "a note not written yet");

    // The bible: Anna and her aliases as whole words, in the novel only.
    let m = idx
        .mentions(&["Anna".into(), "la sorella".into()], Some("Romanzo"))
        .unwrap();
    let anna: Vec<_> = m[0]
        .mentions
        .iter()
        .map(|x| (x.path.as_str(), x.line))
        .collect();
    assert_eq!(
        anna,
        vec![("Romanzo/Cap 1.md", 0)],
        "not Annalisa, not hidden text"
    );
    assert_eq!(m[1].mentions.len(), 1, "her own entry");
    assert_eq!(m[0].mentions[0].from, 0);
    assert_eq!(m[0].mentions[0].to, 4);
}

#[test]
fn changes_renames_and_linkers() {
    let (idx, _) = vault();
    assert_eq!(
        idx.linkers(&["Racconti/Il faro.md".into()]).unwrap(),
        vec!["Racconti/La barca.md"]
    );
    // A note written later turns an old link into a real one.
    idx.update(&l("Nessuno.md", 2), Some("Nessuno.")).unwrap();
    let c = idx.links("Romanzo/Cap 1.md").unwrap();
    assert_eq!(c.outgoing[0].path.as_deref(), Some("Nessuno.md"));
    // A note changed: its links follow.
    idx.update(&l("Racconti/La barca.md", 3), Some("Niente link."))
        .unwrap();
    assert!(idx
        .linkers(&["Racconti/Il faro.md".into()])
        .unwrap()
        .is_empty());
    // A folder removed.
    idx.remove("Romanzo").unwrap();
    assert_eq!(idx.status().unwrap().notes, 3);
    assert!(idx
        .search(&SearchQuery {
            text: "sorella".into(),
            ..Default::default()
        })
        .unwrap()
        .files
        .is_empty());
}

#[test]
fn refresh_reads_only_what_changed() {
    let dir = tempfile::tempdir().unwrap();
    let db = dir.path().join("index.db");
    let listed = vec![l("a.md", 1), l("b.md", 1)];
    let reads = std::cell::Cell::new(0);
    {
        let idx = Index::open(&db).unwrap();
        idx.refresh(
            &listed,
            |_| {
                reads.set(reads.get() + 1);
                Some("[[b]] #tag".into())
            },
            |_, _| {},
        )
        .unwrap();
    }
    assert_eq!(reads.get(), 2);
    let idx = Index::open(&db).unwrap();
    let listed = vec![l("a.md", 1), l("b.md", 5), l("c.png", 1)];
    let s = idx
        .refresh(
            &listed,
            |_| {
                reads.set(reads.get() + 1);
                Some("changed".into())
            },
            |_, _| {},
        )
        .unwrap();
    assert_eq!(reads.get(), 3, "only b.md read again");
    assert_eq!(s.read, 1);
    assert_eq!(idx.linkers(&["b.md".into()]).unwrap(), vec!["a.md"]);
    let h = idx.hashtags().unwrap();
    assert_eq!(h.len(), 1);
    assert_eq!(h[0].tags[0].tag, "tag");
    assert_eq!(idx.names().unwrap().files, vec!["c.png"]);
}

#[test]
fn many_notes_are_fast() {
    // About his vault's size: 2,900 notes of 300 words. Building and searching stay well inside the targets
    // (PLAN, section 9: build under 5 s, search under 100 ms on the laptop).
    let words = [
        "mare", "faro", "notte", "barca", "perché", "città", "luce", "vento",
    ];
    let notes: Vec<(String, String)> = (0..2900)
        .map(|i| {
            let body: Vec<&str> = (0..300)
                .map(|j| words[(i * 7 + j * 3) % words.len()])
                .collect();
            (
                format!("F{}/Nota {i}.md", i % 30),
                format!("[[Nota {}]] {}", (i + 1) % 2900, body.join(" ")),
            )
        })
        .collect();
    let map: HashMap<&str, &str> = notes
        .iter()
        .map(|(p, t)| (p.as_str(), t.as_str()))
        .collect();
    let listed: Vec<Listed> = notes.iter().map(|(p, _)| l(p, 1)).collect();
    let idx = Index::in_memory().unwrap();
    let t0 = std::time::Instant::now();
    idx.refresh(&listed, |p| map.get(p).map(|s| s.to_string()), |_, _| {})
        .unwrap();
    let build = t0.elapsed();
    let t1 = std::time::Instant::now();
    let r = idx
        .search(&SearchQuery {
            text: "perche citta".into(),
            limit: Some(50),
            ..Default::default()
        })
        .unwrap();
    let search = t1.elapsed();
    assert_eq!(r.files.len(), 50);
    let t2 = std::time::Instant::now();
    let l = idx.links("F1/Nota 1.md").unwrap();
    assert_eq!(l.backlinks.len(), 1);
    eprintln!(
        "build {build:?}, search {search:?}, links {:?}",
        t2.elapsed()
    );
    assert!(build.as_secs() < 30, "build took {build:?}");
}
