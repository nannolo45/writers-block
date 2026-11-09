import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync, readdirSync } from "node:fs";
import { dataJson, oneLine, readDataBlock, writeDataFile } from "../src/formats/datafile";
import { readerText } from "../src/readers";

// Files written by the plugins, kept in tests/fixtures/formats/data/ (shared with Rust from Phase 2).
const DIR = new URL("../../../tests/fixtures/formats/data/", import.meta.url).pathname;
const fixture = (name: string) => readFileSync(DIR + name, "utf8");

test("every plugin's data file is read", () => {
  const names = readdirSync(DIR).filter((n) => n.endsWith(".md"));
  assert.ok(names.length >= 5);
  for (const n of names) assert.ok(readDataBlock(fixture(n)), n);
});

test("Note Versions: a version with backticks in its text", () => {
  const v = readDataBlock(fixture("note-versions · version.md")) as any;
  assert.equal(v.notePath, "Racconti/Il faro.md");
  assert.equal(v.content, "Alle sei il guardiano sale.\n\n```\ncodice\n```\nFine `x`.");
});

test("Story Planner: a story version, with % escaped and the data hidden from readers", () => {
  const text = fixture("story-planner · version.md");
  const v = readDataBlock(text) as any;
  assert.equal(v.kind, "story-planner-version");
  assert.equal(v.snap.texts["Racconti/Il faro.md"], "%% sp:b1k · La luce %%\nAlle sei il 100% del tempo.");
  assert.ok(!readerText(text).includes("story-planner-version"));
  assert.ok(readerText(text).includes("Alle sei il 100% del tempo."));
});

test("written back in the same shape the plugins write", () => {
  const data = { format: 1, notePath: "Racconti/Il faro.md", text: "a `b` c" };
  const file = writeDataFile(`# Comments for ${oneLine("Racconti/Il  faro.md")}`, data, { indent: 2 });
  assert.equal(file, '# Comments for Racconti/Il faro.md\n\n```json\n{\n  "format": 1,\n  "notePath": "Racconti/Il faro.md",\n  "text": "a \\u0060b\\u0060 c"\n}\n```\n');
  assert.deepEqual(readDataBlock(file), data);
  assert.equal(dataJson({ p: "50%" }, { indent: 0, insideComment: true }), '{"p":"50\\u0025"}');
});

test("no block, or a broken one, reads as null", () => {
  assert.equal(readDataBlock("just a note"), null);
  assert.equal(readDataBlock("```json\n{ broken\n```"), null);
});
