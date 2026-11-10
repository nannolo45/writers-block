// Export as…: a note with comments as Typst markup for the PDF (new in Phase 6), and Word and Markdown as Note Export
// 1.1.0 made them, from the comments' own store.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { MemoryPlatform, comments as C } from "../src/index";
import { prepare, render, typst } from "../src/export/export";
import { str } from "../src/export/typst";

const NOTE = `# Il faro

Alle sei il guardiano sale le scale. Conta i gradini, *centoquaranta*, e guarda il mare.

Il mare è **calmo**, troppo calmo. Un #tag, un \`codice\`, e [un link](https://example.com) con "virgolette" e \\ barre.

%% una nota nascosta che non si esporta %%

- una luce rossa
- nessun motore
  - nemmeno i remi

> «Chi va per mare di notte» diceva suo padre.

| Chi | Cosa |
| --- | --- |
| Lui | Guarda |

![[faro.png]]
`;

async function source() {
  const p = new MemoryPlatform();
  const store = new C.CommentStore(p);
  const at = NOTE.indexOf("troppo calmo");
  const t = await store.addThread("Il faro.md", C.makeAnchor(NOTE, at, at + 12), "suggestion", "Tom", "Ripetizione voluta?");
  await store.addReply("Il faro.md", t.id, "Tom", "Sì, la lascio.");
  const point = NOTE.indexOf("Conta");
  await store.addThread("Il faro.md", C.makeAnchor(NOTE, point, point), "question", "Tom", "Quanti gradini?");
  const done = await store.addThread("Il faro.md", C.makeAnchor(NOTE, 0, 9), "general", "Tom", "Titolo ok");
  await store.updateThread("Il faro.md", done.id, { status: "resolved" });
  const nc = await store.load("Il faro.md");
  return { title: "Il faro", doc: NOTE, threads: nc.threads, cats: store.categories, statuses: store.statuses };
}

test("export: Typst strings keep every character as text", () => {
  assert.equal(str('a "b" \\ c\nd'), '"a \\"b\\" \\\\ c\\nd"');
  assert.equal(str("#set text(1)"), '"#set text(1)"');
});

test("export: a note with comments becomes Typst markup for the PDF", async () => {
  const p = prepare(await source(), false);
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 40, 0, 0, 0, 20, 8, 2, 0, 0, 0]);
  const { source: t, files } = await typst(p, true, "it", async (src) => (src === "faro.png" ? png : null));
  // The note's text is always inside strings: its # and * are never read as Typst.
  assert.match(t, /Un #tag, un "#raw\("codice"\)/);
  assert.match(t, /#emph\("centoquaranta"\)/);
  assert.match(t, /#strong\("calmo"\)/);
  assert.match(t, /#link\("https:\/\/example.com", "un link"\)/);
  assert.doesNotMatch(t, /nascosta/); // hidden %% text stays out
  assert.match(t, /^= #"Il faro"$/m); // its own first heading, no second title
  assert.match(t, /^- #"una luce rossa"$/m);
  assert.match(t, /^ {2}- #"nemmeno i remi"$/m);
  assert.match(t, /#quote\(block: true\)/);
  assert.match(t, /#table\(columns: 2/);
  assert.match(t, /image\("img\/1\.png", width: 15pt\)/);
  assert.equal(files.get("img/1.png"), png);
  // Open comments: the words tinted, a number after them, the list at the end with the reply. Resolved: left out.
  assert.match(t, /highlight\(fill: rgb\("#f6e7c8"\), "troppo calmo"\)/);
  assert.match(t, /#linebreak\(\)#"Ripetizione voluta\?"/);
  assert.match(t, /Sì, la lascio\./);
  assert.match(t, /Quanti gradini\?/);
  assert.doesNotMatch(t, /Titolo ok/);
  assert.match(t, /lang: "it"/);
  if (process.env.WB_TYPST_OUT) writeFileSync(process.env.WB_TYPST_OUT, t);
});

test("export: without comments, no numbers and no list; resolved ones when asked", async () => {
  const s = await source();
  const plainT = (await typst(prepare(s, false), false, "it", async () => null)).source;
  assert.doesNotMatch(plainT, /Ripetizione/);
  assert.doesNotMatch(plainT, /f6e7c8"\), "troppo/);
  assert.match(plainT, /picture: faro\.png/);
  const all = (await typst(prepare(s, true), true, "it", async () => null)).source;
  assert.match(all, /Titolo ok/);
  assert.match(all, /resolved/);
});

test("export: Markdown and Word from the same note and comments", async () => {
  const p = prepare(await source(), false);
  const md = (await render("md", p, true, async () => null)) as string;
  assert.match(md, /troppo calmo\[\^c\d\]/);
  assert.match(md, /Ripetizione voluta\?/);
  assert.doesNotMatch(md, /nascosta/);
  const docx = (await render("docx", p, true, async () => null)) as Uint8Array;
  assert.equal(String.fromCharCode(docx[0], docx[1]), "PK"); // a Word file is a zip
});
