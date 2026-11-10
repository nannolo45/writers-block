// Compile… (Phase 6): a work's chapters as one book, in Markdown, Word, EPUB and the PDF's Typst markup.
import { test } from "node:test";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { bookText, compileBook, type Chapter, type BookOptions } from "../src/export/compile";
import { readZip } from "../src/import/scrivener/zip";
import { crc32 } from "../src/export/zipw";

const CHAPTERS: Chapter[] = [
  { title: "Parte prima", text: "", part: true },
  { title: "01 Il faro", text: "---\nstatus: done\nsynopsis: Il guardiano.\n---\nAlle sei il guardiano sale. %%nascosto%% Conta i *gradini*.\n\nIl mare è calmo.\n" },
  { title: "02 La barca", text: "# La barca\n\nVerso le sette:\n\n- una luce\n  - rossa\n- nessun motore\n\n> «Chi va per mare.»\n\n![[faro.png]]\n" },
  { title: "03 Vuoto", text: "" },
];
const O: BookOptions = { title: "Il faro & la barca", author: "Tom", lang: "it", titlePage: true, toc: true, headings: true, size: "a5" };
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 40, 0, 0, 0, 20, 8, 2, 0, 0, 0]);
const load = async (src: string) => (src === "faro.png" ? png : null);

test("compile: the chapters as one text: properties and hidden text out, a heading per chapter unless it has its own", () => {
  const t = bookText(CHAPTERS, O);
  assert.equal(t.split("\n")[0], "# Parte prima");
  assert.match(t, /# 01 Il faro\n\nAlle sei/);
  assert.doesNotMatch(t, /status: done/);
  assert.match(t, /^# La barca$/m);
  assert.doesNotMatch(t, /# 02 La barca/); // its own heading is the chapter's
  assert.match(t, /^# 03 Vuoto$/m); // an empty chapter keeps its place
  assert.doesNotMatch(bookText(CHAPTERS, { headings: false }), /# 01 Il faro/);
});

const text = (b: Uint8Array) => new TextDecoder().decode(b);

test("compile: EPUB 3: mimetype first and stored, the package, a file per chapter, the contents, pictures", async () => {
  const { bytes } = await compileBook("epub", CHAPTERS, O, load, "Romanzi/Il faro");
  const raw = bytes!;
  assert.equal(text(raw.slice(30, 38)), "mimetype");
  assert.equal(text(raw.slice(38, 58)), "application/epub+zip");
  const files = await readZip(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer);
  const f = (n: string) => text(files.get(n)!.data);
  assert.match(f("META-INF/container.xml"), /OEBPS\/content\.opf/);
  const opf = f("OEBPS/content.opf");
  assert.match(opf, /<dc:title>Il faro &amp; la barca<\/dc:title>/);
  assert.match(opf, /<dc:creator>Tom<\/dc:creator>/);
  assert.match(opf, /<dc:language>it<\/dc:language>/);
  assert.match(opf, /urn:writers-block:Romanzi\/Il faro/);
  assert.match(opf, /properties="nav"/);
  assert.match(opf, /media-type="image\/png"/);
  assert.equal((opf.match(/<itemref /g) ?? []).length, 5); // title page + part + 3 chapters
  const c2 = f("OEBPS/chapter-002.xhtml");
  assert.match(c2, /<h1>01 Il faro<\/h1>/);
  assert.match(c2, /Conta i <em>gradini<\/em>\./);
  assert.doesNotMatch(c2, /nascosto/);
  const c3 = f("OEBPS/chapter-003.xhtml");
  assert.match(c3, /<ul>\s*<li>una luce\s*<ul>\s*<li>rossa\s*<\/li><\/ul>\s*<\/li>\s*<li>nessun motore\s*<\/li><\/ul>/);
  assert.match(c3, /<blockquote><p>«Chi va per mare\.»<\/p><\/blockquote>/);
  assert.match(c3, /<img src="img\/1\.png"/);
  // every page is well-formed: tags open and close in order
  for (const [name, file] of files) {
    if (!name.endsWith(".xhtml")) continue;
    const stack: string[] = [];
    for (const m of text(file.data).matchAll(/<(\/?)([a-z0-9]+)[^>]*?(\/?)>/g)) {
      if (m[3]) continue;
      if (m[1]) assert.equal(stack.pop(), m[2], `${name}: </${m[2]}>`);
      else stack.push(m[2]);
    }
    assert.deepEqual(stack, [], name);
  }
  assert.match(f("OEBPS/nav.xhtml"), /<li><a href="chapter-002\.xhtml">01 Il faro<\/a><\/li>/);
  assert.match(f("OEBPS/title.xhtml"), /<h1>Il faro &amp; la barca<\/h1><p>Tom<\/p>/);
  assert.equal(crc32(new TextEncoder().encode("abc")), 0x352441c2);
});

test("compile: Word with a title page and each chapter on a new page", async () => {
  const { bytes } = await compileBook("docx", CHAPTERS, O, load);
  const files = await readZip(bytes!.buffer.slice(bytes!.byteOffset, bytes!.byteOffset + bytes!.byteLength) as ArrayBuffer);
  const doc = text(files.get("word/document.xml")!.data);
  assert.match(doc, /Il faro &amp; la barca/);
  assert.ok((doc.match(/<w:pageBreakBefore\/>/g) ?? []).length >= 3);
  assert.doesNotMatch(doc, /nascosto/);
});

test("compile: PDF markup with the book's page, title page, contents, chapters on new pages", async () => {
  const { typst } = await compileBook("pdf", CHAPTERS, O, load);
  const t = typst!.source;
  assert.match(t, /paper: "a5"/);
  assert.match(t, /author: "Tom"/);
  assert.match(t, /#page\(header: none, footer: none\)\[#v\(28%\)#align\(center\)\[#text\(size: 24pt\)\[#"Il faro & la barca"\]/);
  assert.match(t, /#outline\(title: none, depth: 1/);
  assert.match(t, /pagebreak\(weak: true\)/);
  assert.match(t, /^#wbchapter\("", \[#"01 Il faro"\], mark: 1\)$/m);
  assert.equal(typst!.files.size, 1);
  if (process.env.WB_TYPST_OUT) writeFileSync(process.env.WB_TYPST_OUT, t);
});

test("compile: Markdown with the title and author on top", async () => {
  const { text: md } = await compileBook("md", CHAPTERS, O, load);
  assert.match(md!, /^# Il faro & la barca\n\n\*Tom\*\n\n# Parte prima/);
});
