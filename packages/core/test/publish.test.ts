// Publish (Phase 6): a work's book settings, chapter labels in three languages, front and back matter, styles,
// scene breaks and the cover, in PDF (Typst markup), EPUB, Word and Markdown.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { DEFAULT_BOOK, bookToSave, chapterLabel, numberWords, readBook, roundedWords, stripNumber } from "../src/export/book";
import { bookPieces, bookWords, compileBook, type BookOptions, type Chapter } from "../src/export/compile";
import { readZip } from "../src/import/scrivener/zip";

const CHAPTERS: Chapter[] = [
  { title: "Parte prima", text: "", part: true },
  { title: "Il faro", text: "---\nstatus: done\n---\nAlle sei il guardiano sale.\n\n---\n\nIl mare è calmo.\n" },
  { title: "La barca", text: "# La barca\n\nVerso le sette.\n\n# Una seconda parte del capitolo\n\nAncora.\n" },
  { title: "Parte seconda", text: "", part: true },
  { title: "La tempesta", text: "Piove.\n" },
];
const MATTER = {
  copyright: "© 2026 Tom Breschi\n\nTutti i diritti riservati.",
  dedication: "A G.,\nche c’era.",
  epigraph: "Il mare non ha paese nemmeno lui.",
  epigraphBy: "Giovanni Verga",
  acknowledgements: "Grazie a chi ha letto le prime pagine.",
  about: "Tom vive a Berlino.",
};
const O: BookOptions = { title: "Il faro", subtitle: "Romanzo", author: "Tom Breschi", lang: "it", titlePage: true, toc: true, headings: true, size: "a5", numbering: "words", sceneBreak: "asterism", style: "classic", matter: MATTER };
const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 40, 0, 0, 0, 60, 8, 2, 0, 0, 0]);
const load = async () => null;
const text = (b: Uint8Array) => new TextDecoder().decode(b);
const unzip = async (b: Uint8Array) => readZip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer);

test("publish: book settings read with defaults, unknown fields kept, only changes written back", () => {
  const b = readBook({ size: "us-trade", style: "nonsense", dedication: "A G.", leaveOut: ["a.md", 3], future: { x: 1 } });
  assert.equal(b.size, "us-trade");
  assert.equal(b.style, "classic");
  assert.equal(b.dedication, "A G.");
  assert.deepEqual(b.leaveOut, ["a.md"]);
  assert.deepEqual(b.future, { x: 1 });
  assert.deepEqual(bookToSave(b), { size: "us-trade", dedication: "A G.", leaveOut: ["a.md"], future: { x: 1 } });
  assert.deepEqual(bookToSave(readBook(null)), {});
  assert.equal(readBook(undefined, { size: "a4" }).size, "a4");
  assert.deepEqual(readBook(bookToSave(b)), b);
  assert.equal(DEFAULT_BOOK.titlePage, true);
  assert.equal(stripNumber("01 Il faro"), "Il faro");
});

test("publish: chapter numbers in words, in Italian, English and German", () => {
  const it = (n: number) => numberWords(n, "it");
  assert.deepEqual([1, 3, 17, 21, 23, 28, 30, 33, 99, 100, 101, 108, 180, 200, 323].map(it), ["uno", "tre", "diciassette", "ventuno", "ventitré", "ventotto", "trenta", "trentatré", "novantanove", "cento", "centouno", "centotto", "centottanta", "duecento", "trecentoventitré"]);
  const en = (n: number) => numberWords(n, "en-GB");
  assert.deepEqual([1, 12, 20, 42, 100, 115].map(en), ["one", "twelve", "twenty", "forty-two", "one hundred", "one hundred and fifteen"]);
  const de = (n: number) => numberWords(n, "de");
  assert.deepEqual([1, 11, 21, 30, 37, 100, 101, 121].map(de), ["eins", "elf", "einundzwanzig", "dreißig", "siebenunddreißig", "einhundert", "einhunderteins", "einhunderteinundzwanzig"]);
  assert.equal(numberWords(1000, "it"), "1000");
  assert.equal(chapterLabel(3, "words", "it"), "Capitolo tre");
  assert.equal(chapterLabel(42, "words", "en"), "Chapter Forty-Two");
  assert.equal(chapterLabel(2, "words", "de"), "Kapitel zwei");
  assert.equal(chapterLabel(7, "chapter", "de"), "Kapitel 7");
  assert.equal(chapterLabel(7, "number", "en"), "7");
  assert.equal(chapterLabel(7, "none", "en"), "");
  assert.equal(roundedWords(84_612), 85_000);
  assert.equal(roundedWords(4_349), 4_300);
  assert.equal(roundedWords(12), 100);
});

test("publish: every level-1 heading is known: parts, chapters numbered without the parts, back matter at the end", () => {
  const { text: t, heads, starts } = bookPieces(CHAPTERS, O);
  assert.deepEqual(starts, [0, 1, 2, 4, 5]);
  assert.deepEqual(
    heads.map((h) => [h.part, h.label, h.start]),
    [
      [true, "", true],
      [false, "Capitolo uno", true],
      [false, "Capitolo due", true],
      [false, "", false], // the second heading inside "La barca"
      [true, "", true],
      [false, "Capitolo tre", true],
      [false, "", true], // Ringraziamenti
      [false, "", true], // L’autore
    ],
  );
  assert.match(t, /# Ringraziamenti\n\nGrazie a chi/);
  assert.match(t, /# L’autore\n\nTom vive a Berlino\./);
  assert.equal((t.match(/^# /gm) ?? []).length, heads.length);
  assert.equal(bookWords("# Titolo\n\nAlle sei il guardiano sale l’ultima scala."), 7);
});

test("publish: PDF: styles, labels, scene breaks, front matter, the cover, markers for the preview", async () => {
  const { typst } = await compileBook("pdf", CHAPTERS, { ...O, cover: png }, load);
  const src = typst!.source;
  assert.ok(typst!.files.has("cover.png"));
  assert.match(src, /image\("cover\.png", width: 100%, height: 100%, fit: "cover"\)/);
  assert.match(src, /#wbchapter\("Capitolo uno", \[#"Il faro"\], mark: 1\)/);
  assert.match(src, /#wbchapter\("", \[#"Parte prima"\], part: true, mark: 0\)/);
  assert.match(src, /#wbchapter\("", \[#"Una seconda parte del capitolo"\]\)/); // not a start: no mark
  assert.equal((src.match(/, mark: \d+\)/g) ?? []).length, 7);
  assert.match(src, /"⁂"/);
  assert.match(src, /#"© 2026 Tom Breschi"/);
  assert.match(src, /emph\[#"A G\.,"#linebreak\(\)#"che c’era\."/);
  assert.match(src, /#"— Giovanni Verga"/);
  assert.match(src, /"Indice"/);
  assert.match(src, /#v\(0\.6em\)#text\(size: 13pt, style: "italic"\)\[#"Romanzo"\]/);
  assert.match(src, /upper\(if calc\.even\(n\)/); // running heads in the classic style
  assert.match(src, /<wbbody>/);
  const modern = (await compileBook("pdf", CHAPTERS, { ...O, style: "modern", sceneBreak: "space", size: "pocket" }, load)).typst!.source;
  assert.doesNotMatch(modern, /calc\.even/);
  assert.match(modern, /width: 5in, height: 8in/);
  assert.match(modern, /#v\(1\.4em\)\n/);
  const ms = (await compileBook("pdf", CHAPTERS, { ...O, style: "manuscript", size: "a5" }, load)).typst!.source;
  assert.match(ms, /paper: "a4"/); // a manuscript is never a5
  assert.match(ms, /"Breschi \/ IL FARO \/ "/);
  assert.match(ms, /"about 100 parole"/);
  assert.match(ms, /"di Tom Breschi"/);
  assert.match(ms, /#align\(center, block\(above: 1\.1em, below: 1\.1em, sticky: true, "#"\)\)/);
  assert.doesNotMatch(ms, /Giovanni Verga/); // a manuscript has no front matter
  // for checking by hand with crates/typeset/examples/file.rs (WB_PUBLISH_OUT=folder)
  const dir = process.env.WB_PUBLISH_OUT;
  if (dir) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(`${dir}/classic.typ`, src);
    writeFileSync(`${dir}/cover.png`, png);
    writeFileSync(`${dir}/modern.typ`, modern);
    writeFileSync(`${dir}/manuscript.typ`, ms);
  }
});

test("publish: EPUB: cover, front matter pages, chapter labels, the scene break, back matter in the contents", async () => {
  const { bytes } = await compileBook("epub", CHAPTERS, { ...O, cover: png }, load, "Romanzi/Il faro");
  const files = await unzip(bytes!);
  const f = (n: string) => text(files.get(n)!.data);
  const opf = f("OEBPS/content.opf");
  assert.match(opf, /<item id="cover-image" href="img\/cover\.png" media-type="image\/png" properties="cover-image"\/>/);
  assert.match(opf, /<meta name="cover" content="cover-image"\/>/);
  const spine = [...opf.matchAll(/<itemref idref="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(spine.slice(0, 5), ["cover", "title", "copyright", "dedication", "epigraph"]);
  assert.match(f("OEBPS/title.xhtml"), /<p class="sub">Romanzo<\/p>/);
  assert.match(f("OEBPS/dedication.xhtml"), /A G\.,<br\/>che c’era\./);
  assert.match(f("OEBPS/epigraph.xhtml"), /<p class="by">— Giovanni Verga<\/p>/);
  assert.match(f("OEBPS/chapter-002.xhtml"), /<p class="label">Capitolo uno<\/p>\n<h1>Il faro<\/h1>/);
  assert.match(f("OEBPS/chapter-001.xhtml"), /epub:type="part"[\s\S]*<h1 class="part">Parte prima<\/h1>/);
  assert.match(f("OEBPS/style.css"), /\\2042/);
  const nav = f("OEBPS/nav.xhtml");
  assert.match(nav, /Ringraziamenti/);
  assert.doesNotMatch(nav, /dedication|copyright/);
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
  const modern = await unzip((await compileBook("epub", CHAPTERS, { ...O, style: "modern" }, load)).bytes!);
  assert.match(text(modern.get("OEBPS/style.css")!.data), /border-bottom: 1px solid #888/);
  assert.ok(!modern.has("OEBPS/cover.xhtml"));
});

test("publish: Word and Markdown carry the front matter, labels and scene breaks", async () => {
  const doc = text((await unzip((await compileBook("docx", CHAPTERS, O, load)).bytes!)).get("word/document.xml")!.data);
  assert.match(doc, /CAPITOLO UNO/);
  assert.match(doc, /che c’era\./);
  assert.match(doc, /— Giovanni Verga/);
  assert.match(doc, /⁂/);
  assert.match(doc, /Ringraziamenti/);
  const md = (await compileBook("md", CHAPTERS, O, load)).text!;
  assert.match(md, /^# Il faro\n\n\*Romanzo\*\n\n\*Tom Breschi\*\n\n© 2026/);
  assert.match(md, /> Il mare non ha paese nemmeno lui\.\n>\n> — Giovanni Verga/);
});
