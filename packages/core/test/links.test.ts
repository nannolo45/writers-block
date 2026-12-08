import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { MemoryPlatform } from "../src/memory";
import { applyChanges, fold, linkMentions, MemoryIndex, maskedText, mdTarget, parseNote, pictureSize, Resolver, termsOf, updateLinks, webAddress } from "../src/links";

const DIR = new URL("../../../tests/fixtures/formats/links/", import.meta.url).pathname;

test("the shared link fixtures read as written (Rust reads the same: crates/index)", () => {
  const notes = readdirSync(DIR).filter((f) => f.endsWith(".md"));
  assert.ok(notes.length >= 4);
  for (const f of notes) {
    const text = readFileSync(DIR + f, "utf8");
    const want = JSON.parse(readFileSync(DIR + f.replace(/\.md$/, ".json"), "utf8"));
    assert.deepEqual({ masked: maskedText(text), ...parseNote(text) }, want, f);
  }
});

test("links, headings and tags are never read from hidden text or code", () => {
  const p = parseNote("`[[a]]` %% [[b]] #x %%\n```\n[[c]]\n# h\n```\n[[d]] #y\n");
  assert.deepEqual(p.links.map((l) => l.target), ["d"]);
  assert.deepEqual(p.tags.map((t) => t.tag), ["y"]);
  assert.deepEqual(p.headings, []);
});

test("folding keeps offsets: accents and case aside", () => {
  assert.equal(fold("Perché È così"), "perche e cosi");
  const s = "Già 😀 qui";
  assert.equal(fold(s).length, s.length);
  assert.deepEqual(termsOf(`il "mare calmo"  faro!`), ["il", "mare calmo", "faro"]);
});

test("links find their notes as Obsidian does", () => {
  const r = new Resolver(["Il faro.md", "Racconti/Il faro.md", "Racconti/La barca.md", "Romanzo/Cap 1.md", "Romanzo/Bible/Annie.md", "img/faro.png"]);
  assert.equal(r.resolve("Il faro", "Racconti/La barca.md"), "Il faro.md");
  assert.equal(r.resolve("La barca", "Romanzo/Cap 1.md"), "Racconti/La barca.md");
  assert.equal(r.resolve("annie", "x.md"), "Romanzo/Bible/Annie.md");
  assert.equal(r.resolve("Bible/Annie", "x.md"), "Romanzo/Bible/Annie.md");
  assert.equal(r.resolve("../Racconti/La barca.md", "Romanzo/Cap 1.md"), "Racconti/La barca.md");
  assert.equal(r.resolve("faro.png", "x.md"), "img/faro.png");
  assert.equal(r.resolve("Nessuno", "x.md"), null);
  assert.equal(r.wikiTarget("Racconti/La barca.md"), "La barca");
  assert.equal(r.wikiTarget("Racconti/Il faro.md"), "Racconti/Il faro", "two notes share the name");
});

test("a rename updates every link to it, keeping headings, shown text and the way it was written", () => {
  const before = ["Racconti/Il faro.md", "Racconti/La barca.md", "Romanzo/Cap 1.md", "img/faro.png", "Altro/Il faro.md"];
  const notes = [
    { path: "Racconti/La barca.md", text: "Vedi [[Il faro#Luce|la luce]] e [[Racconti/Il faro]] e [md](Il%20faro.md).\n" },
    { path: "Romanzo/Cap 1.md", text: "[[Racconti/Il faro|lui]] ![[faro.png]] [rel](../Racconti/Il%20faro.md) [[Altro/Il faro]]\n" },
  ];
  const moves = new Map([["Racconti/Il faro.md", "Racconti/La lanterna.md"]]);
  const out = updateLinks(notes, moves, before);
  assert.equal(out.length, 2);
  assert.equal(out[0].text, "Vedi [[La lanterna#Luce|la luce]] e [[Racconti/La lanterna]] e [md](La%20lanterna.md).\n");
  assert.equal(out[0].links, 3);
  assert.equal(out[1].text, "[[Racconti/La lanterna|lui]] ![[faro.png]] [rel](../Racconti/La%20lanterna.md) [[Altro/Il faro]]\n");

  // A note moved to another folder: links by name still find it; relative links from inside it are fixed.
  const moved = updateLinks(
    [{ path: "Racconti/La barca.md", text: "[[Cap 1]] [su](../Romanzo/Cap%201.md)\n" }],
    new Map([["Racconti/La barca.md", "Archivio/Vecchi/La barca.md"]]),
    before,
  );
  assert.deepEqual(moved, [{ path: "Archivio/Vecchi/La barca.md", text: "[[Cap 1]] [su](../../Romanzo/Cap%201.md)\n", links: 1 }]);

  // A name that becomes ambiguous after the move is written as a path.
  const amb = updateLinks([{ path: "x.md", text: "[[La barca]]" }], new Map([["Racconti/La barca.md", "Altro/Cap 1.md"]]), before);
  assert.equal(amb[0].text, "[[Altro/Cap 1]]");
});

test("the index in memory answers as Rust's does", async () => {
  const p = new MemoryPlatform("t", {
    "Racconti/Il faro.md": "---\naliases: [Il guardiano]\n---\n# Il faro\nPietro sale. Vede [[La barca]] e ![[faro.png]].\nPerché il mare è calmo?\n",
    "Racconti/La barca.md": "La barca torna. Il faro la guida.\nAnnalisa e Anna parlano del faro. [[Il faro|Lui]]\n",
    "Romanzo/Cap 1.md": "Anna guarda il faro da lontano. [[Nessuno]] lo sa.\n%% Anna nascosta %%\n",
    "Romanzo/Bible/Anna.md": "---\naliases: [la sorella, Annie]\n---\nLa sorella di Giovanni.\n",
    "_works/romanzo.md": "Anna [[Il faro]]",
    "faro.png": "",
  });
  const idx = new MemoryIndex(p);
  const s = await idx.refresh();
  assert.equal(s.notes, 4);

  let r = await idx.search({ text: "perche" });
  assert.deepEqual(r.files.map((f) => f.path), ["Racconti/Il faro.md"]);
  assert.deepEqual(r.files[0].hits[0], { line: 5, from: 0, to: 6 });
  r = await idx.search({ text: "FARO il" });
  assert.equal(r.files[0].path, "Racconti/Il faro.md");
  assert.ok(r.files[0].title);
  assert.equal((await idx.search({ text: "nascosta" })).files.length, 0);
  assert.equal((await idx.search({ text: "aro" })).files.length, 0);
  assert.equal((await idx.search({ text: "guardiano" })).files.length, 1);
  assert.equal((await idx.search({ text: "faro", folder: "Romanzo" })).files.length, 1);

  const l = await idx.links("Racconti/Il faro.md");
  assert.deepEqual(l.outgoing.map((o) => o.path), ["Racconti/La barca.md", "faro.png"]);
  assert.deepEqual(l.backlinks.map((b) => b.path), ["Racconti/La barca.md"]);
  assert.deepEqual(l.unlinked.map((b) => b.path), ["Romanzo/Cap 1.md"]);
  assert.equal((await idx.links("Romanzo/Cap 1.md")).outgoing[0].path, null);

  const m = await idx.mentions(["Anna", "la sorella"], "Romanzo");
  assert.deepEqual(m[0].mentions.map((x) => [x.path, x.line, x.from, x.to]), [["Romanzo/Cap 1.md", 0, 0, 4]]);
  assert.equal(m[1].mentions.length, 1);

  // Changes are followed.
  await p.write("Nessuno.md", "Nessuno.");
  await new Promise((r) => setTimeout(r, 10));
  assert.equal((await idx.links("Romanzo/Cap 1.md")).outgoing[0].path, "Nessuno.md");
  await p.write("Racconti/La barca.md", "Niente link.");
  await new Promise((r) => setTimeout(r, 10));
  assert.deepEqual(await idx.linkers(["Racconti/Il faro.md"]), []);
});

test("picture sizes and Markdown addresses, as Obsidian writes them", () => {
  assert.deepEqual(pictureSize("300"), { width: 300, height: null });
  assert.deepEqual(pictureSize("300x200"), { width: 300, height: 200 });
  assert.deepEqual(pictureSize("Il faro, al tramonto|250"), { width: 250, height: null });
  assert.deepEqual(pictureSize("Il faro"), { width: null, height: null });
  assert.deepEqual(pictureSize(null), { width: null, height: null });
  assert.equal(webAddress(`https://example.com/a "Il titolo"`), "https://example.com/a");
  assert.equal(webAddress("<https://example.com/x>"), "https://example.com/x");
  assert.equal(webAddress("www.example.com"), "https://www.example.com");
  assert.equal(webAddress("mailto:a@b.it"), "mailto:a@b.it");
  assert.equal(webAddress("Racconti/Il%20faro.md"), null);
  assert.equal(mdTarget("Racconti/Il%20faro.md#Fine"), "Racconti/Il faro.md#Fine");
  assert.equal(mdTarget("<Il faro.md>"), "Il faro.md");
  assert.equal(mdTarget("#Fine"), null);
});

test("Link it: names without a link become links, keeping what was written; never in links, code or headings", () => {
  const t = "# Annie\n\nAnna guarda [[Annie]] e la sorella ride. `Annie` no.\nAnnie torna; annie.\n%% Annie %%\n";
  const all = linkMentions(t, ["Annie", "Anna", "la sorella"], "Annie");
  assert.equal(
    applyChanges(t, all),
    "# Annie\n\n[[Annie|Anna]] guarda [[Annie]] e [[Annie|la sorella]] ride. `Annie` no.\n[[Annie]] torna; [[Annie|annie]].\n%% Annie %%\n",
  );
  assert.deepEqual(linkMentions(t, ["Annie"], "Annie", { line: 3 }).map((c) => c.insert), ["[[Annie]]", "[[Annie|annie]]"]);
  assert.deepEqual(linkMentions(t, ["Annie", "Anna"], "Annie", { first: true }).map((c) => c.from), [9]);
  // a name that is not unique is linked by its path, the name shown
  assert.deepEqual(linkMentions("Il faro.", ["Il faro"], "Racconti/Il faro").map((c) => c.insert), ["[[Racconti/Il faro|Il faro]]"]);
});

test("fold: the fast path gives what folding each character gives, with the same length", async () => {
  const { fold, foldChar } = await import("../src/links/search");
  const slow = (s: string) => [...s].map(foldChar).join("");
  for (const s of ["Il Faro", "Perché NO, è così", "Straße Ärger ÉCOLE", "ﬁne İstanbul", "emoji 😀 e 𝒜 poi", "Città—«sì»", ""]) {
    assert.equal(fold(s), slow(s), s);
    assert.equal(fold(s).length, s.length, s);
  }
});
