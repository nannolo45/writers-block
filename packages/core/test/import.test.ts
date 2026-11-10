// Word import (new in Phase 6): a Word file made by the app's own export (Note Export's docx.ts) read back, as one
// note and as a note per chapter, with its comments; then a hand-made document with lists, a table, tracked changes,
// replies and a resolved comment.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryPlatform, comments as C } from "../src/index";
import { prepare, render } from "../src/export/export";
import { readDocx } from "../src/import/docx";

const NOTE = `# Il faro

Alle sei il guardiano sale le scale, *centoquaranta* gradini.

Il mare è **calmo**, troppo calmo.

# La barca

Verso le sette vede la barca.

- una luce rossa
- nessun motore
`;

async function exported() {
  const p = new MemoryPlatform();
  const store = new C.CommentStore(p);
  const at = NOTE.indexOf("troppo calmo");
  await store.addThread("n.md", C.makeAnchor(NOTE, at, at + 12), "general", "Tom", "Ripetizione voluta?");
  const b = NOTE.indexOf("vede la barca");
  await store.addThread("n.md", C.makeAnchor(NOTE, b, b + 13), "question", "Tom", "Quale barca?");
  const nc = await store.load("n.md");
  const prepared = prepare({ title: "Il faro", doc: NOTE, threads: nc.threads, cats: store.categories, statuses: store.statuses }, false);
  return (await render("docx", prepared, true, async () => null)) as Uint8Array;
}

test("import: a Word file as one note keeps headings, bold, italic, lists and its comments", async () => {
  const d = await readDocx(await exported(), { split: false, name: "Il faro" });
  assert.equal(d.parts.length, 1);
  const t = d.parts[0].text;
  assert.match(t, /^# Il faro$/m);
  assert.match(t, /\*centoquaranta\*/);
  assert.match(t, /\*\*calmo\*\*/);
  assert.match(t, /^- una luce rossa\n- nessun motore$/m);
  const c = d.parts[0].comments;
  assert.equal(c.length, 2);
  assert.ok(c[0].text.includes("Ripetizione voluta?"));
  assert.equal(t.slice(c[0].from, c[0].to), "troppo calmo");
  assert.equal(t.slice(c[1].from, c[1].to), "vede la barca");
});

test("import: a note per chapter, each Heading 1 a note named after it, comments in their chapter", async () => {
  const d = await readDocx(await exported(), { split: true, name: "Il faro" });
  assert.deepEqual(
    d.parts.map((p) => p.title),
    ["Il faro", "La barca"],
  );
  assert.doesNotMatch(d.parts[0].text, /^# /m); // the heading is the note's name
  assert.equal(d.parts[1].text.slice(d.parts[1].comments[0].from, d.parts[1].comments[0].to), "vede la barca");
  assert.equal(d.parts[0].comments.length, 1);
});

// A small hand-made document: what Word itself writes for replies, resolved comments, tracked changes and tables.
function zip(files: Record<string, string>): Uint8Array {
  // stored (uncompressed) entries, enough for readZip
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const crcTable = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });
  const crc = (b: Uint8Array) => {
    let c = 0xffffffff;
    for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  };
  for (const [name, text] of Object.entries(files)) {
    const data = enc.encode(text);
    const nm = enc.encode(name);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true);
    h.setUint16(4, 20, true);
    h.setUint32(14, crc(data), true);
    h.setUint32(18, data.length, true);
    h.setUint32(22, data.length, true);
    h.setUint16(26, nm.length, true);
    const local = new Uint8Array([...new Uint8Array(h.buffer), ...nm, ...data]);
    const cd = new DataView(new ArrayBuffer(46));
    cd.setUint32(0, 0x02014b50, true);
    cd.setUint16(6, 20, true);
    cd.setUint32(16, crc(data), true);
    cd.setUint32(20, data.length, true);
    cd.setUint32(24, data.length, true);
    cd.setUint16(28, nm.length, true);
    cd.setUint32(42, offset, true);
    central.push(new Uint8Array([...new Uint8Array(cd.buffer), ...nm]));
    chunks.push(local);
    offset += local.length;
  }
  const cdSize = central.reduce((n, c) => n + c.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, central.length, true);
  end.setUint16(10, central.length, true);
  end.setUint32(12, cdSize, true);
  end.setUint32(16, offset, true);
  const all = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(all.reduce((n, c) => n + c.length, 0));
  let at = 0;
  for (const c of all) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:w14="http://schemas.microsoft.com/office/word/2010/wordml" xmlns:w15="http://schemas.microsoft.com/office/word/2012/wordml" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const run = (t: string, pr = "") => `<w:r>${pr ? `<w:rPr>${pr}</w:rPr>` : ""}<w:t xml:space="preserve">${t}</w:t></w:r>`;
const HAND = zip({
  "word/document.xml": `<?xml version="1.0"?><w:document ${W}><w:body>
<w:p><w:pPr><w:pStyle w:val="Titolo1"/></w:pPr>${run("Capitolo uno")}</w:p>
<w:p>${run("Era ")}<w:commentRangeStart w:id="0"/>${run("una notte", "<w:i/>")}<w:commentRangeEnd w:id="0"/>${run(" buia e ")}<w:del><w:r><w:delText>tempestosa</w:delText></w:r></w:del><w:ins>${run("calma")}</w:ins>${run(".")}</w:p>
<w:p><w:hyperlink r:id="rId9">${run("il sito")}</w:hyperlink>${run(" e una parola ")}${run("cancellata", "<w:strike/>")}</w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr>${run("primo")}</w:p>
<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="2"/></w:numPr></w:pPr>${run("secondo")}</w:p>
<w:tbl><w:tr><w:tc><w:p>${run("Chi")}</w:p></w:tc><w:tc><w:p>${run("Cosa")}</w:p></w:tc></w:tr><w:tr><w:tc><w:p>${run("Lui")}</w:p></w:tc><w:tc><w:p>${run("Guarda")}</w:p></w:tc></w:tr></w:tbl>
<w:p><w:pPr><w:pStyle w:val="Citazione"/></w:pPr>${run("Chi va per mare")}</w:p>
<w:p><w:pPr><w:pStyle w:val="Titolo1"/></w:pPr>${run("Capitolo due")}</w:p>
<w:p><w:commentRangeStart w:id="2"/>${run("Fine.")}<w:commentRangeEnd w:id="2"/></w:p>
</w:body></w:document>`,
  "word/styles.xml": `<w:styles ${W}><w:style w:styleId="Titolo1"><w:name w:val="heading 1"/></w:style><w:style w:styleId="Citazione"><w:name w:val="Quote"/></w:style></w:styles>`,
  "word/numbering.xml": `<w:numbering ${W}><w:abstractNum w:abstractNumId="7"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl></w:abstractNum><w:num w:numId="2"><w:abstractNumId w:val="7"/></w:num></w:numbering>`,
  "word/_rels/document.xml.rels": `<Relationships><Relationship Id="rId9" Target="https://example.com/a b" TargetMode="External"/></Relationships>`,
  "word/comments.xml": `<w:comments ${W}>
<w:comment w:id="0" w:author="Anna" w:date="2026-11-01T10:00:00Z"><w:p w14:paraId="AA">${run("Troppo vago?")}</w:p></w:comment>
<w:comment w:id="1" w:author="Tom" w:date="2026-11-02T10:00:00Z"><w:p w14:paraId="BB">${run("No, lo tengo.")}</w:p></w:comment>
<w:comment w:id="2" w:author="Anna" w:date="2026-11-03T10:00:00Z"><w:p w14:paraId="CC">${run("Bello.")}</w:p></w:comment>
</w:comments>`,
  "word/commentsExtended.xml": `<w15:commentsEx ${W}><w15:commentEx w15:paraId="AA" w15:done="0"/><w15:commentEx w15:paraId="BB" w15:paraIdParent="AA" w15:done="0"/><w15:commentEx w15:paraId="CC" w15:done="1"/></w15:commentsEx>`,
  "docProps/core.xml": `<cp:coreProperties xmlns:cp="x" xmlns:dc="y"><dc:title>Una notte</dc:title></cp:coreProperties>`,
});

test("import: what Word writes: tracked changes accepted, links, struck text, numbered lists, tables, quotes", async () => {
  const d = await readDocx(HAND, { split: false });
  assert.equal(d.title, "Una notte");
  const t = d.parts[0].text;
  assert.match(t, /^# Capitolo uno$/m);
  assert.match(t, /Era \*una notte\* buia e calma\./);
  assert.match(t, /\[il sito\]\(https:\/\/example\.com\/a%20b\) e una parola ~~cancellata~~/);
  assert.match(t, /^1\. primo\n1\. secondo$/m);
  assert.match(t, /^\| Chi \| Cosa \|\n\| --- \| --- \|\n\| Lui \| Guarda \|$/m);
  assert.match(t, /^> Chi va per mare$/m);
});

test("import: Word's replies stay with their comment, and a resolved comment comes in resolved", async () => {
  const d = await readDocx(HAND, { split: true });
  assert.deepEqual(
    d.parts.map((p) => p.title),
    ["Capitolo uno", "Capitolo due"],
  );
  const [one, two] = d.parts;
  assert.equal(one.comments.length, 1);
  assert.equal(one.text.slice(one.comments[0].from, one.comments[0].to), "*una notte*");
  assert.equal(one.comments[0].author, "Anna");
  assert.deepEqual(
    one.comments[0].replies.map((r) => [r.author, r.text]),
    [["Tom", "No, lo tengo."]],
  );
  assert.equal(two.comments[0].resolved, true);
  assert.equal(two.text.slice(two.comments[0].from, two.comments[0].to), "Fine.");
});

test("import: a file that is not a Word document says so", async () => {
  await assert.rejects(readDocx(zip({ "a.txt": "x" }), { split: false }), /not a Word document/);
});

// ── into the vault ──

import { importer, listVersions } from "../src/index";

test("import: a Word document written into the vault: a folder of numbered chapters, comments with replies and resolved", async () => {
  const p = new MemoryPlatform();
  const store = new C.CommentStore(p);
  const d = await readDocx(HAND, { split: true });
  const w = await importer.writeDocx(p, d, "Romanzi", store, "Me");
  assert.equal(w.path, "Romanzi/Una notte");
  assert.equal(w.folder, true);
  assert.deepEqual(w.notes, ["Romanzi/Una notte/01 Capitolo uno.md", "Romanzi/Una notte/02 Capitolo due.md"]);
  assert.equal(w.comments, 2);
  const one = await new C.CommentStore(p).load("Romanzi/Una notte/01 Capitolo uno.md");
  assert.equal(one.threads[0].anchor.quote, "*una notte*");
  assert.equal(one.threads[0].replies[0].text, "No, lo tengo.");
  const two = await new C.CommentStore(p).load("Romanzi/Una notte/02 Capitolo due.md");
  assert.equal(two.threads[0].status, "resolved");
  // again: nothing is overwritten
  const again = await importer.writeDocx(p, d, "Romanzi", null);
  assert.equal(again.path, "Romanzi/Una notte (2)");
  const single = await importer.writeDocx(p, await readDocx(HAND, { split: false }), "", null);
  assert.equal(single.path, "Una notte.md");
  assert.match((await p.read("Una notte.md"))!, /# Capitolo due/);
});

test("import: a Scrivener project inside the vault, with its snapshots as versions of the app", async () => {
  const p = new MemoryPlatform();
  const enc = new TextEncoder();
  const U = (k: string) => `${k.padStart(8, "0")}-0000-4000-8000-000000000000`.toUpperCase();
  const HEAD = String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl\f0\fswiss Helvetica;}\pard\f0\fs24 `;
  await p.write(
    "Import/Mio.scriv/Mio.scrivx",
    `<?xml version="1.0"?><ScrivenerProject><Binder><BinderItem UUID="${U("a1")}" Type="DraftFolder"><Title>Bozza</Title><Children><BinderItem UUID="${U("a2")}" Type="Text"><Title>Uno</Title></BinderItem><BinderItem UUID="${U("a3")}" Type="Text"><Title>Due</Title></BinderItem></Children></BinderItem></Binder></ScrivenerProject>`,
  );
  await p.writeBytes(`Import/Mio.scriv/Files/Data/${U("a2")}/content.rtf`, enc.encode(HEAD + "Il primo capitolo.}"));
  await p.writeBytes(`Import/Mio.scriv/Files/Data/${U("a3")}/content.rtf`, enc.encode(HEAD + "Il secondo.}"));
  const io = importer.memoryIO(await importer.filesOf(p, "Import/Mio.scriv"));
  const project = importer.scrivener.readProject(io, "Import/Mio.scriv");
  const sink = await importer.vaultSink(p);
  const r = await importer.scrivener.importProject(io, sink, project, { ...importer.scrivener.DEFAULT_OPTIONS, targetFolder: "Romanzi", snapshots: "versions" }, () => {});
  assert.equal(r.notes, 2);
  assert.match((await p.read("Romanzi/Mio/Bozza/Uno.md"))!, /Il primo capitolo\./);
  assert.deepEqual(sink.written.sort(), ["Romanzi/Mio/Bozza/Due.md", "Romanzi/Mio/Bozza/Uno.md"]);
  assert.deepEqual(await listVersions(p, "Romanzi/Mio/Bozza/Uno.md"), []);
});
