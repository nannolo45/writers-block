//! The shared story fixtures (tests/fixtures/formats/story/, written by make-story.ts from the TypeScript core, the
//! owner of Story Planner's format): Rust's story merge must read every note exactly as the core does and write it
//! back unchanged. PLAN, section 4, rule 7.
use std::collections::BTreeMap;
use wb_sync::merge::story::{parse, serialize, ExtraKind};

fn map(v: &serde_json::Value) -> BTreeMap<String, String> {
    v.as_object()
        .unwrap()
        .iter()
        .map(|(k, v)| (k.clone(), v.as_str().unwrap().to_string()))
        .collect()
}
fn list(v: &serde_json::Value) -> Vec<String> {
    v.as_array()
        .unwrap()
        .iter()
        .map(|x| x.as_str().unwrap().to_string())
        .collect()
}

#[test]
fn every_shared_story_note_reads_and_writes_back_as_the_core_does() {
    let dir = concat!(
        env!("CARGO_MANIFEST_DIR"),
        "/../../tests/fixtures/formats/story"
    );
    let mut seen = 0;
    for e in std::fs::read_dir(dir).unwrap() {
        let path = e.unwrap().path();
        if path.extension().and_then(|x| x.to_str()) != Some("md") {
            continue;
        }
        let text = std::fs::read_to_string(&path).unwrap();
        let want: serde_json::Value =
            serde_json::from_str(&std::fs::read_to_string(path.with_extension("json")).unwrap())
                .unwrap();
        let m = parse(&text);
        let name = path.display().to_string();
        assert_eq!(m.front, want["front"].as_str().unwrap(), "{name}: front");
        assert_eq!(m.lead, want["lead"].as_str().unwrap(), "{name}: lead");
        assert_eq!(m.order, list(&want["order"]), "{name}: order");
        assert_eq!(m.crossed, list(&want["crossed"]), "{name}: crossed");
        let extra: Vec<(String, ExtraKind)> = want["extra"]
            .as_array()
            .unwrap()
            .iter()
            .map(|x| {
                (
                    x["id"].as_str().unwrap().to_string(),
                    if x["kind"] == "branch" {
                        ExtraKind::Branch
                    } else {
                        ExtraKind::Aside
                    },
                )
            })
            .collect();
        assert_eq!(m.extra, extra, "{name}: extra");
        assert_eq!(m.body, map(&want["body"]), "{name}: body");
        assert_eq!(m.tail, map(&want["tail"]), "{name}: tail");
        assert_eq!(m.titles, map(&want["titles"]), "{name}: titles");
        assert_eq!(serialize(&m), text, "{name}: written back");
        seen += 1;
    }
    assert!(seen >= 3);
}
