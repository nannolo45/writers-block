// @ts-nocheck: Scrivener Importer 1.0.0's test/scriv.test.mjs, case for case, on the app's core.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { readProject, plan, walk, scan, importProject, DEFAULT_OPTIONS, locateProject, parseDate, cleanName } from "../src/import/scrivener/scrivener";
import { nodeIO as io } from "./helpers/nodeio";
import { parseVersion } from "../src/versions/format";

const t = (name, fn) => test("scrivener projects: " + name, fn);

const HEAD = String.raw`{\rtf1\ansi\ansicpg1252\cocoartf2639{\fonttbl\f0\fswiss\fcharset0 Helvetica;}\pard\f0\fs24 \cf0 `;
const rtf = (body) => HEAD + body + "}";

// ---- build a small project shaped like the user's: Bozza > Storie sincronizzate > Finite > ... ----
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "scriv-"));
const root = path.join(tmp, "Racconti.scriv");
const data = (uuid, files) => {
  const d = path.join(root, "Files", "Data", uuid); fs.mkdirSync(d, { recursive: true });
  for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), c); }
};
const U = (k) => `${k.padStart(8, "0")}-0000-4000-8000-000000000000`.toUpperCase();
fs.mkdirSync(root, { recursive: true });
fs.writeFileSync(path.join(root, "Racconti.scrivx"), `<?xml version="1.0" encoding="UTF-8"?>
<ScrivenerProject Version="2.0">
 <LabelSettings><Labels><Label ID="1" Color="1 0 0">Bozza avanzata</Label></Labels></LabelSettings>
 <StatusSettings><StatusItems><Status ID="2">Finito</Status></StatusItems></StatusSettings>
 <Keywords><Keyword ID="5"><Title>fantasy storia</Title></Keyword></Keywords>
 <Binder>
  <BinderItem UUID="${U("a1")}" Type="DraftFolder" Created="2023-01-01 10:00:00 +0100" Modified="2023-01-01 10:00:00 +0100">
   <Title>Bozza</Title>
   <Children>
    <BinderItem UUID="${U("a2")}" Type="Text" Created="2023-05-09 14:23:11 +0200" Modified="2023-05-10 09:00:00 +0200">
     <Title>NOTALE</Title><MetaData><LabelID>1</LabelID><StatusID>2</StatusID><Keywords><KeywordID>5</KeywordID></Keywords></MetaData></BinderItem>
    <BinderItem UUID="${U("a3")}" Type="Folder"><Title>Storie sincronizzate</Title><Children>
     <BinderItem UUID="${U("a4")}" Type="Folder"><Title>Finite</Title><Children>
      <BinderItem UUID="${U("a5")}" Type="Folder"><Title>Due Colpetti</Title><Children>
        <BinderItem UUID="${U("a6")}" Type="Text"><Title>Due colpetti</Title></BinderItem>
        <BinderItem UUID="${U("a7")}" Type="Text"><Title>Due colpetti-1</Title></BinderItem>
      </Children></BinderItem>
      <BinderItem UUID="${U("a8")}" Type="Text"><Title>Che orecchi grandi che hai</Title></BinderItem>
      <BinderItem UUID="${U("a9")}" Type="Text"><Title>Che orecchi grandi che hai</Title></BinderItem>
      <BinderItem UUID="${U("b1")}" Type="Text"><Title>Storia: con/caratteri? #strani</Title><Children>
        <BinderItem UUID="${U("b2")}" Type="Text"><Title>Capitolo uno</Title></BinderItem>
      </Children></BinderItem>
     </Children></BinderItem>
    </Children></BinderItem>
   </Children>
  </BinderItem>
  <BinderItem UUID="${U("c1")}" Type="ResearchFolder"><Title>Ricerca</Title><Children>
    <BinderItem UUID="${U("c2")}" Type="Text"><Title>Appunti</Title></BinderItem>
    <BinderItem UUID="${U("c3")}" Type="PDF"><Title>Fonte</Title></BinderItem>
  </Children></BinderItem>
  <BinderItem UUID="${U("d1")}" Type="TrashFolder"><Title>Cestino</Title><Children>
    <BinderItem UUID="${U("d2")}" Type="Text"><Title>Buttato</Title></BinderItem>
  </Children></BinderItem>
 </Binder>
</ScrivenerProject>`);
data(U("a2"), { "content.rtf": rtf(String.raw`Una \b prova\b0  perch\'e9 s\'ec.\
Vedi {\field{\*\fldinst{HYPERLINK "x-scrivener-item://${U("a8")}"}}{\fldrslt la storia}}.`), "synopsis.txt": "Riassunto\nin due righe", "notes.rtf": rtf("Da rivedere.") });
data(U("a6"), { "content.rtf": rtf("Primo colpetto.") });
data(U("a7"), { "content.rtf": rtf("Secondo colpetto.") });
data(U("a8"), {
  "content.rtf": rtf("Che orecchi grandi, nonna!"),
  "snapshots/index.xml": `<?xml version="1.0"?><SnapshotsIndex><Snapshot Title="Prima della revisione" Date="2023-06-01 18:30:00 +0200" File="aaa111.rtf"/><Snapshot Date="2023-07-01 08:00:00 +0200" File="bbb222.rtf"/></SnapshotsIndex>`,
  "snapshots/aaa111.rtf": rtf("Che orecchi enormi, nonna."),
  "snapshots/bbb222.rtf": rtf("Che orecchi grandi, nonna?"),
});
data(U("a9"), { "content.rtf": rtf("Un altro, con lo stesso titolo.") });
data(U("b1"), { "content.rtf": rtf("Testo del gruppo.") });
data(U("b2"), { "content.rtf": rtf("Primo capitolo."), "snapshots/2023-02-03-10-20-30-0500-XYZ.rtf": rtf("Vecchio capitolo.") });
data(U("c2"), { "content.rtf": rtf("Nota di ricerca.") });
data(U("c3"), { "content.pdf": "%PDF-1.4 fake" });
data(U("d2"), { "content.rtf": rtf("Nel cestino.") });

const sink = () => { const files = new Map(), bin = new Map(); return { files, bin,
  exists: (p) => files.has(p) || bin.has(p),
  write: async (p, s) => { files.set(p, s); }, writeBinary: async (p, d) => { bin.set(p, d); } }; };
const run = async (opts = {}) => { const s = sink(); const p = readProject(io, root); const rep = await importProject(io, s, p, { ...DEFAULT_OPTIONS, ...opts }, () => {}); return { s, rep, p }; };
const B = "Scrivener/Racconti/Bozza";

await t("finds the project from the folder, the .scrivx, or the folder around it", async () => {
  assert.ok(locateProject(io, root).scrivx.endsWith("Racconti.scrivx"));
  assert.ok(locateProject(io, path.join(root, "Racconti.scrivx")));
  assert.ok(locateProject(io, tmp));
  assert.ok(locateProject(io, `"${root}"`), "quotes from Copy as path are tolerated");
  assert.equal(locateProject(io, path.join(tmp, "nope")), null);
});

await t("the binder becomes the same folder structure; duplicate and awkward titles are made safe", async () => {
  const { s } = await run();
  const paths = [...s.files.keys()].filter((k) => !k.includes("snapshots") && !k.includes("_versions"));
  assert.ok(paths.includes(`${B}/NOTALE.md`));
  assert.ok(paths.includes(`${B}/Storie sincronizzate/Finite/Due Colpetti/Due colpetti.md`));
  assert.ok(!paths.includes(`${B}/Storie sincronizzate/Finite/Due Colpetti/Due colpetti-1.md`), "doc-1 is a copy of doc, so it is merged");
  assert.ok(paths.includes(`${B}/Storie sincronizzate/Finite/Che orecchi grandi che hai.md`));
  assert.ok(paths.includes(`${B}/Storie sincronizzate/Finite/Che orecchi grandi che hai (2).md`), "same title twice");
  assert.ok(paths.includes(`${B}/Storie sincronizzate/Finite/Storia- con-caratteri- -strani/Capitolo uno.md`));
  assert.ok(paths.includes(`${B}/Storie sincronizzate/Finite/Storia- con-caratteri- -strani/Storia- con-caratteri- -strani.md`), "a document with children keeps its own text inside its folder");
  assert.ok(paths.includes("Scrivener/Racconti/Ricerca/Appunti.md"));
  assert.ok(![...s.files.keys()].some((k) => k.includes("Cestino") || k.includes("Buttato")), "trash skipped");
});

await t("text, formatting, accents, front matter, synopsis, notes and links to other notes", async () => {
  const { s } = await run();
  const note = s.files.get(`${B}/NOTALE.md`);
  assert.match(note, /^---\ncreated: 2023-05-09T12:23:11\.000Z\nmodified: 2023-05-10T07:00:00\.000Z\nlabel: "Bozza avanzata"\nstatus: "Finito"\ntags: \["fantasy-storia"\]\nsynopsis: \|\n  Riassunto\n  in due righe\n---\n\n/);
  assert.match(note, /Una \*\*prova\*\* perché sì\./);
  assert.match(note, /Vedi \[\[Scrivener\/Racconti\/Bozza\/Storie sincronizzate\/Finite\/Che orecchi grandi che hai\|la storia\]\]\./);
  assert.match(note, /\n## Notes\n\nDa rivedere\.\n$/);
});

await t("snapshots as separate notes: dates, titles, and the same front matter as the note", async () => {
  const { s, rep } = await run({ snapshots: "notes" });
  const snaps = [...s.files.keys()].filter((k) => k.includes("(snapshots)"));
  assert.equal(snaps.length, 3);
  assert.equal(rep.snapshots, 3);
  const titled = snaps.find((k) => k.includes("Prima della revisione"));
  assert.ok(titled.startsWith(`${B}/Storie sincronizzate/Finite/Che orecchi grandi che hai (snapshots)/2023-06-01`));
  assert.match(s.files.get(titled), /Che orecchi enormi, nonna\./);
  assert.ok(snaps.some((k) => k.includes("Capitolo uno (snapshots)/2023-02-0")), "a snapshot found without an index, dated from its file name");
});

await t("snapshots as Note Versions files: readable by the plugin, dated, in the plugin's folder", async () => {
  const { s, rep } = await run({ snapshots: "versions", versionsFolder: "_versions" });
  const files = [...s.files.keys()].filter((k) => k.startsWith("_versions/"));
  assert.equal(files.length, 4); /* 3 snapshots + the merged "doc-1" */ assert.equal(rep.snapshots, 3);
  const key = `${B}/Storie sincronizzate/Finite/Che orecchi grandi che hai.md`.replace(/\//g, "__");
  const mine = files.filter((f) => f.startsWith(`_versions/${key}/`)).map((f) => parseVersion(s.files.get(f)));
  assert.equal(mine.length, 2); assert.ok(mine.every(Boolean));
  const first = mine.find((v) => v.name === "Prima della revisione");
  assert.equal(first.created, "2023-06-01T16:30:00.000Z");
  assert.equal(first.author, "Scrivener import");
  assert.match(first.content, /Che orecchi enormi, nonna\./);
  assert.ok(mine.find((v) => v.name.startsWith("Snapshot")), "untitled snapshot gets a name");
  assert.equal([...s.files.keys()].filter((k) => k.includes("(snapshots)")).length, 0);
});

await t("options: skip snapshots, no front matter, numbering, research off, trash on, numbers in order", async () => {
  let r = await run({ snapshots: "skip", frontmatter: false, synopsis: false, notes: false });
  assert.equal(r.rep.snapshots, 0);
  assert.equal(r.s.files.get(`${B}/NOTALE.md`), "Una **prova** perché sì.\n\nVedi [[Scrivener/Racconti/Bozza/Storie sincronizzate/Finite/Che orecchi grandi che hai|la storia]].\n");
  r = await run({ numberFiles: true, includeResearch: false, includeTrash: true });
  const keys = [...r.s.files.keys()];
  assert.ok(keys.includes("Scrivener/Racconti/1 Bozza/1 NOTALE.md"), keys.slice(0, 5).join(" | "));
  assert.ok(!keys.some((k) => k.includes("Ricerca")) && keys.some((k) => k.includes("Buttato")));
});

await t("media is counted, and copied only when asked", async () => {
  let r = await run();
  assert.equal(r.rep.media, 1); assert.equal(r.s.bin.size, 0);
  r = await run({ copyMedia: true });
  assert.ok([...r.s.bin.keys()].includes("Scrivener/Racconti/Ricerca/Fonte.pdf"));
});

await t("running again does not overwrite, unless asked", async () => {
  const s = sink(); const p = readProject(io, root);
  const first = await importProject(io, s, p, DEFAULT_OPTIONS, () => {});
  s.files.set(`${B}/NOTALE.md`, "EDITED");
  const again = await importProject(io, s, p, DEFAULT_OPTIONS, () => {});
  assert.equal(s.files.get(`${B}/NOTALE.md`), "EDITED");
  assert.ok(again.skipped >= first.notes);
  await importProject(io, s, p, { ...DEFAULT_OPTIONS, overwrite: true }, () => {});
  assert.notEqual(s.files.get(`${B}/NOTALE.md`), "EDITED");
});

await t("scan reports counts without writing", async () => {
  const p = readProject(io, root); const sc = scan(io, p, DEFAULT_OPTIONS);
  assert.equal(sc.snapshots, 3); assert.equal(sc.documentsWithSnapshots, 2); assert.equal(sc.media, 1);
  assert.equal(sc.documents, 7); /* "Due colpetti-1" is merged into "Due colpetti" */
  assert.equal(sc.layout, "current");
});

await t("an unfamiliar snapshots folder is reported, not guessed at", async () => {
  const p = readProject(io, root);
  data(U("a6"), { "snapshots/weird.bin": "x" });
  const sc = scan(io, p, DEFAULT_OPTIONS);
  assert.ok(sc.warnings.some((w) => /weird\.bin/.test(w)));
});

await t("dates and names", async () => {
  assert.equal(parseDate("2023-05-09 14:23:11 +0200"), Date.parse("2023-05-09T14:23:11+02:00"));
  assert.equal(parseDate("2023-02-03-10-20-30-0500-XYZ.rtf") !== undefined, true);
  assert.equal(parseDate("garbage"), undefined);
  assert.equal(cleanName('a/b:c*d?"e<f>g|h#i^j[k]l...'), "a-b-c-d--e-f-g-h-i-j-k-l");
  assert.equal(cleanName("   "), "Untitled");
});

fs.rmSync(tmp, { recursive: true, force: true });
