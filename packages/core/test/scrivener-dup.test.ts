// @ts-nocheck: Scrivener Importer 1.0.0's test/dup.test.mjs, case for case, on the app's core.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { readProject, scan, importProject, DEFAULT_OPTIONS, duplicateBase, plan, walk } from "../src/import/scrivener/scrivener";
import { nodeIO as io } from "./helpers/nodeio";
import { parseVersion } from "../src/versions/format";

test("scrivener duplicates: copies made in Scrivener become versions", async () => {
const W = DEFAULT_OPTIONS.duplicateWords;
assert.equal(duplicateBase("Chapter 1 Copy", W), "Chapter 1");
assert.equal(duplicateBase("Chapter 1 copy 2", W), "Chapter 1");
assert.equal(duplicateBase("Chapter 1 (Copia)", W), "Chapter 1");
assert.equal(duplicateBase("Copy of Chapter 1", W), "Chapter 1");
assert.equal(duplicateBase("Capitolo 1 - copia", W), "Capitolo 1");
assert.equal(duplicateBase("Chapter 1", W), null);
assert.equal(duplicateBase("Copy", W), null);
assert.equal(duplicateBase("Photocopy machine", W), null);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dup-")); const root = path.join(tmp, "P.scriv");
const U = (k) => `${k.padStart(8, "0")}-0000-4000-8000-000000000000`.toUpperCase();
const HEAD = String.raw`{\rtf1\ansi\deff0{\fonttbl{\f0 Helvetica;}}\f0 `; const rtf = (b) => HEAD + b + "}";
fs.mkdirSync(path.join(root, "Files", "Data"), { recursive: true });
const data = (u, c, extra = {}) => { const d = path.join(root, "Files", "Data", U(u)); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, "content.rtf"), rtf(c)); for (const [f, t] of Object.entries(extra)) fs.writeFileSync(path.join(d, f), t); };
fs.writeFileSync(path.join(root, "P.scrivx"), `<?xml version="1.0"?><ScrivenerProject><Binder>
<BinderItem UUID="${U("1")}" Type="DraftFolder"><Title>Bozza</Title><Children>
 <BinderItem UUID="${U("2")}" Type="Text" Modified="2023-03-01 10:00:00 +0000"><Title>Ch 1</Title></BinderItem>
 <BinderItem UUID="${U("3")}" Type="Text" Modified="2023-04-01 10:00:00 +0000"><Title>Ch 1 Copy</Title></BinderItem>
 <BinderItem UUID="${U("4")}" Type="Text" Modified="2023-05-01 10:00:00 +0000"><Title>Ch 1 Copy 2</Title></BinderItem>
 <BinderItem UUID="${U("5")}" Type="Text"><Title>Other</Title></BinderItem>
 <BinderItem UUID="${U("6")}" Type="Text"><Title>Other</Title></BinderItem>
 <BinderItem UUID="${U("7")}" Type="Text"><Title>Link</Title></BinderItem>
 <BinderItem UUID="${U("8")}" Type="Text" Modified="2023-06-01 10:00:00 +0000"><Title>doc</Title></BinderItem>
 <BinderItem UUID="${U("9")}" Type="Text" Modified="2023-06-02 10:00:00 +0000"><Title>doc-1</Title></BinderItem>
 <BinderItem UUID="${U("a")}" Type="Text" Modified="2023-06-03 10:00:00 +0000"><Title>doc-2</Title></BinderItem>
 <BinderItem UUID="${U("b")}" Type="Text"><Title>Scene-1</Title></BinderItem>
 <BinderItem UUID="${U("c")}" Type="Text"><Title>Scene-2</Title></BinderItem>
</Children></BinderItem></Binder></ScrivenerProject>`);
data("2", "First draft."); data("3", "Second draft."); data("4", "Third draft."); data("5", "Other a."); data("6", "Other b.");
data("8","d0."); data("9","d1."); data("a","d2."); data("b","s1."); data("c","s2.");
data("7", String.raw`See {\field{\*\fldinst{HYPERLINK "x-scrivener-item://${U("3")}"}}{\fldrslt it}}.`);
const p = readProject(io, root);
const sink = () => { const files = new Map(); return { files, exists: (k) => files.has(k), async write(k, t) { files.set(k, t); }, async writeBinary() {} }; };
let o = { ...DEFAULT_OPTIONS, versionsFolder: "_v", snapshots: "versions", frontmatter: true };
const sc = scan(io, p, o);
assert.equal(sc.merged.length, 2); assert.deepEqual(sc.merged[0].copies, ["Ch 1 Copy", "Ch 1 Copy 2"]); assert.deepEqual(sc.merged[1].copies, ["doc-1", "doc-2"]);
let s = sink(); let r = await importProject(io, s, p, o, () => {});
const notes = [...s.files.keys()].filter((k) => !k.startsWith("_v/"));
assert.ok(!notes.some((k) => k.includes("Copy")), "copies are not notes: " + notes.join(","));
assert.ok(notes.some((k) => k.endsWith("Other (2).md")), "same titles stay apart by default");
assert.equal(r.merged, 4);
assert.ok(notes.some((k) => k.endsWith("Scene-1.md")) && notes.some((k) => k.endsWith("Scene-2.md")), "numbered documents without an original stay apart");
assert.ok(!notes.some((k) => k.endsWith("doc-1.md")));
const vs = [...s.files.entries()].filter(([k]) => k.startsWith("_v/")).map(([, t]) => parseVersion(t));
assert.equal(vs.length, 4);
assert.deepEqual(vs.map((v) => v.name).sort(), ["Ch 1 Copy", "Ch 1 Copy 2", "doc-1", "doc-2"]);
assert.ok([...s.files.keys()].some((k) => k.startsWith("_v/Scrivener__P__Bozza__Ch 1.md/")));
const link = s.files.get([...s.files.keys()].find((k) => k.endsWith("Link.md"))); assert.match(link, /\[\[Scrivener\/P\/Bozza\/Ch 1\|it\]\]/, "links to a copy go to the original");
// same-title merge on
o = { ...o, mergeSameTitle: true }; s = sink(); r = await importProject(io, s, p, o, () => {});
assert.equal(r.merged, 5);
// off
o = { ...DEFAULT_OPTIONS, snapshots: "versions", mergeDuplicates: false }; s = sink(); r = await importProject(io, s, p, o, () => {});
assert.ok([...s.files.keys()].some((k) => k.endsWith("Ch 1 Copy.md"))); assert.equal(r.merged, 0);
// properties off: nothing above the text
o = { ...DEFAULT_OPTIONS, frontmatter: false, synopsis: true }; s = sink(); await importProject(io, s, p, o, () => {});
for (const [k, t] of s.files) assert.ok(!t.startsWith("---"), k);
// re-running does not repeat versions
o = { ...DEFAULT_OPTIONS, snapshots: "versions", versionsFolder: "_v" }; s = sink(); await importProject(io, s, p, o, () => {});
const n1 = s.files.size; await importProject(io, s, p, o, () => {}); assert.equal(s.files.size, n1);

});
