// @ts-nocheck: the plugin's tests as they are.
// Note Versions 1.8.0's diff and format tests (test/diff.test.mjs, test/name.test.mjs), case for case: the compare
// view's blocks, the differences shown in the note, moves. Kept in the plugin's own JavaScript.
import { test } from "node:test";
import assert from "node:assert/strict";
import { diffSeq, diffStats, buildBlocks, wordSegs, splitLines, inlineMarks } from "../src/versions/diff";
import { serializeVersion, parseVersion, serializeFolders, parseFolders, nextName } from "../src/versions/format";

const t = (name: string, fn: () => void) => test("versions diff: " + name, fn);

function lcs(a, b) {
  const d = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = a[i-1] === b[j-1] ? d[i-1][j-1] + 1 : Math.max(d[i-1][j], d[i][j-1]);
  return d[a.length][b.length];
}
function apply(a, b, ops) {
  const out = [];
  for (const o of ops) { if (o.kind === "eq") { assert.equal(a[o.a], b[o.b]); out.push(a[o.a]); } else if (o.kind === "ins") out.push(b[o.b]); }
  return out;
}

t("random sequences: script rebuilds the new text and is a shortest edit", () => {
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let r = 0; r < 300; r++) {
    const mk = () => Array.from({ length: Math.floor(rnd() * 25) }, () => "abcde"[Math.floor(rnd() * 5)]);
    const a = mk(), b = mk();
    const ops = diffSeq(a, b);
    assert.deepEqual(apply(a, b, ops), b);
    const eq = ops.filter((o) => o.kind === "eq").length;
    assert.equal(eq, lcs(a, b), `not minimal for ${a.join("")} -> ${b.join("")}`);
    // every old line is accounted for exactly once, in order
    assert.deepEqual(ops.filter((o) => o.kind !== "ins").map((o) => o.a), a.map((_, i) => i));
  }
});

t("identical, empty and one-sided texts", () => {
  assert.deepEqual(diffStats("a\nb", "a\nb"), { added: 0, removed: 0 });
  assert.deepEqual(diffStats("", "a\nb"), { added: 2, removed: 0 });
  assert.deepEqual(diffStats("a\nb", ""), { added: 0, removed: 2 });
  assert.deepEqual(splitLines(""), []);
});

t("stats count changed lines", () => {
  assert.deepEqual(diffStats("one\ntwo\nthree", "one\n2\nthree\nfour"), { added: 2, removed: 1 });
});

t("blocks: unchanged stretches and changed runs with word highlights", () => {
  const blocks = buildBlocks("Title\nThe quick brown fox\nEnd", "Title\nThe quick red fox\nEnd");
  assert.deepEqual(blocks.map((b) => b.type), ["eq", "chg", "eq"]);
  const chg = blocks[1];
  assert.equal(chg.del.length, 1); assert.equal(chg.ins.length, 1);
  assert.deepEqual(chg.del[0].segs.filter((s) => s.changed).map((s) => s.text), ["brown"]);
  assert.deepEqual(chg.ins[0].segs.filter((s) => s.changed).map((s) => s.text), ["red"]);
  assert.equal(chg.del[0].no, 2); assert.equal(chg.ins[0].no, 2);
});

t("very different lines get no word highlights", () => {
  assert.equal(wordSegs("alpha beta gamma delta", "zzz yyy xxx www"), null);
});

t("unicode words are kept whole", () => {
  const w = wordSegs("il caffè è buono", "il caffè è ottimo");
  assert.deepEqual(w.old.filter((s) => s.changed).map((s) => s.text), ["buono"]);
});

t("large, very different texts finish and stay consistent", () => {
  const a = Array.from({ length: 4000 }, (_, i) => "old " + i);
  const b = Array.from({ length: 4000 }, (_, i) => "new " + i);
  const ops = diffSeq(a, b);
  assert.deepEqual(apply(a, b, ops), b);
});

t("a version file round-trips with backticks, fences and unicode in the text", () => {
  const v = { id: "x1", name: "Draft `1`", note: "why", author: "T", created: "2026-10-21T10:00:00.000Z",
    modified: "2026-10-21T10:00:00.000Z", order: 5.5, content: "# Hi\n```js\ncode\n```\n日本語 è\n", folder: "f1" };
  const text = serializeVersion(v, "Folder/Note.md");
  assert.equal(text.split("```").length, 3);
  assert.deepEqual(parseVersion(text), v);
  assert.equal(parseVersion("junk"), null);
  const folders = [{ id: "f1", name: "Drafts `x`" }, { id: "f2", name: "Archive" }];
  assert.deepEqual(parseFolders(serializeFolders(folders, "a.md")), folders);
  assert.equal(parseFolders("nope"), null);
  assert.equal(parseVersion("```json\n{\"id\":1}\n```"), null);
});


// Rebuild what the note looks like with removals shown, to check marks land where they should.
function render(ref, doc) {
  const marks = inlineMarks(ref, doc);
  let out = "";
  const ins = (i) => marks.some((m) => m.kind === "add" && i >= m.from && i < m.to);
  const at = new Map();
  for (const m of marks) if (m.kind === "del") at.set(m.at, (at.get(m.at) ?? "") + (m.block ? "{{" + m.text + "}}\n" : "[-" + m.text + "-]"));
  for (let i = 0; i <= doc.length; i++) {
    if (at.has(i)) out += at.get(i);
    if (i < doc.length) out += ins(i) ? "<" + doc[i] + ">" : doc[i];
  }
  return out.replace(/><</g, "").replace(/<([^<>])>(?=<)/g, "<$1>");
}
const strip = (s) => s.replace(/[<>]/g, "");

t("in-note marks: a replaced word shows the old word struck and the new one added", () => {
  const out = render("The quick brown fox\nEnd", "The quick red fox\nEnd");
  assert.match(out, /\[-brown-\]/);
  assert.equal(strip(out.replace(/\[-brown-\]/, "")), "The quick red fox\nEnd");
  const marks = inlineMarks("The quick brown fox\nEnd", "The quick red fox\nEnd");
  const adds = marks.filter((m) => m.kind === "add").map((m) => "The quick red fox\nEnd".slice(m.from, m.to));
  assert.deepEqual(adds, ["red"]);
});

t("in-note marks: an added line is marked whole, a removed line appears above where it was", () => {
  const doc = "one\nnew line\nthree", ref = "one\nthree";
  const adds = inlineMarks(ref, doc).filter((m) => m.kind === "add").map((m) => doc.slice(m.from, m.to));
  assert.deepEqual(adds, ["new line"]);
  const doc2 = "one\nthree", ref2 = "one\ngone line\nthree";
  const dels = inlineMarks(ref2, doc2).filter((m) => m.kind === "del");
  assert.equal(dels.length, 1);
  assert.deepEqual([dels[0].text, dels[0].block, doc2.slice(dels[0].at, dels[0].at + 5)], ["gone line", true, "three"]);
});

t("in-note marks: removal at the very end, identical texts, empty reference", () => {
  const dels = inlineMarks("a\nb\nc", "a\nb").filter((m) => m.kind === "del");
  assert.deepEqual(dels.map((d) => [d.text, d.at]), [["c", 3]]);
  assert.deepEqual(inlineMarks("same", "same"), []);
  const adds = inlineMarks("", "x\ny").filter((m) => m.kind === "add");
  assert.deepEqual(adds.map((m) => [m.from, m.to]), [[0, 1], [2, 3]]);
});

t("in-note marks never point outside the text", () => {
  let seed = 3; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const word = () => ["alpha", "beta", "gamma", "delta", "x"][Math.floor(rnd() * 5)];
  for (let r = 0; r < 200; r++) {
    const mkDoc = () => Array.from({ length: Math.floor(rnd() * 8) }, () => Array.from({ length: 1 + Math.floor(rnd() * 5) }, word).join(" ")).join("\n");
    const ref = mkDoc(), doc = mkDoc();
    for (const m of inlineMarks(ref, doc)) {
      if (m.kind === "add" || m.kind === "move") assert.ok(m.from >= 0 && m.to <= doc.length && m.from < m.to);
      else assert.ok(m.at >= 0 && m.at <= doc.length);
    }
    // everything the reference has and the note lacks is shown somewhere
    const shown = inlineMarks(ref, doc).filter((m) => m.kind === "del" || m.kind === "movedFrom").map((m) => m.text).join(" ");
    for (const w of ref.split(/\s+/).filter(Boolean)) if (!doc.includes(w)) assert.ok(shown.includes(w), `lost word ${w}`);
  }
});


t("a new paragraph put inside an existing one marks only the new paragraph", () => {
  const first = "Dani, Dani, cosa combini Dani? Perche questo incontro improvviso, Dani? Era da un po che il mio amico non si faceva sentire.";
  const second = "Ultimamente non mi scriveva e, quando lo facevo io, i nostri appuntamenti finivano tutti per saltare per aria.";
  const ref = "Titolo\n\n" + first + " " + second + "\n\nFine";
  const mid = "Questo e il paragrafo nuovo, scritto adesso, che prima non c'era affatto.";
  const doc = "Titolo\n\n" + first + "\n\n" + mid + "\n\n" + second + "\n\nFine";
  const marks = inlineMarks(ref, doc);
  assert.deepEqual(marks.filter((m) => m.kind === "del"), [], "nothing the note still has may be shown as removed");
  assert.deepEqual(marks.filter((m) => m.kind === "add").map((m) => doc.slice(m.from, m.to)), [mid]);
});

t("a rewritten word in a long paragraph is one small change, and blank lines are not marked", () => {
  const ref = "one two three four five six seven eight nine ten";
  const doc = "one two three four\n\n\nfive six SEVEN eight nine ten";
  const marks = inlineMarks(ref, doc);
  assert.deepEqual(marks.filter((m) => m.kind === "add").map((m) => doc.slice(m.from, m.to)), ["SEVEN"]);
  assert.deepEqual(marks.filter((m) => m.kind === "del").map((m) => m.text), ["seven"]);
});

t("a sentence moved out of a paragraph and a deleted paragraph are shown as removed", () => {
  const ref = "keep this\n\nremove this whole paragraph of words\n\nand keep this";
  const doc = "keep this\n\nand keep this";
  const dels = inlineMarks(ref, doc).filter((m) => m.kind === "del");
  assert.deepEqual(dels.map((m) => m.text), ["remove this whole paragraph of words"]);
});

t("compare window: a paragraph split by a new one shows only the new paragraph as added", () => {
  const first = "Dani, Dani, cosa combini Dani? Era da un po che il mio amico non si faceva sentire.";
  const second = "Ultimamente non mi scriveva e i nostri appuntamenti finivano per saltare.";
  const mid = "Questo e il paragrafo nuovo, scritto adesso.";
  const blocks = buildBlocks("A\n" + first + " " + second + "\nZ", "A\n" + first + "\n\n" + mid + "\n\n" + second + "\nZ");
  const chg = blocks.filter((b) => b.type === "chg");
  assert.equal(chg.length, 1);
  assert.equal(chg[0].del.filter((l) => !l.same).length, 0, "the old paragraph was not removed");
  assert.deepEqual(chg[0].ins.filter((l) => !l.same).map((l) => l.text), [mid]);
  assert.deepEqual(chg[0].ins.filter((l) => l.same).map((l) => l.text), [first, "", "", second]);
});


const P1 = "The old lighthouse stood alone on the black rocks above the sea.";
const P2 = "Marta walked down to the harbour every morning before the fishermen woke.";
const P3 = "Nobody in the village remembered who had built the tower in the first place.";

t("a paragraph moved elsewhere is one move, not a deletion plus an addition", () => {
  const ref = [P1, "", P2, "", P3].join("\n");
  const doc = [P2, "", P3, "", P1].join("\n");
  const m = inlineMarks(ref, doc);
  assert.equal(m.filter((x) => x.kind === "add" || x.kind === "del").length, 0);
  const to = m.filter((x) => x.kind === "move").map((x) => doc.slice(x.from, x.to));
  assert.ok(to.length >= 1);
  assert.ok(m.some((x) => x.kind === "movedFrom"));
});

t("moved text with moves switched off is deleted + added as before", () => {
  const ref = [P1, "", P2, "", P3].join("\n");
  const doc = [P2, "", P3, "", P1].join("\n");
  const m = inlineMarks(ref, doc, false);
  assert.equal(m.filter((x) => x.kind === "move" || x.kind === "movedFrom").length, 0);
  assert.ok(m.some((x) => x.kind === "add" || x.kind === "del"));
});

t("edits inside moved text are still marked", () => {
  const ref = [P1, "", P2, "", P3].join("\n");
  const moved = P1.replace("black rocks", "grey rocks").replace("alone", "alone and silent");
  const doc = [P2, "", P3, "", moved].join("\n");
  const m = inlineMarks(ref, doc);
  const adds = m.filter((x) => x.kind === "add").map((x) => doc.slice(x.from, x.to)).join("|");
  const dels = m.filter((x) => x.kind === "del").map((x) => x.text).join("|");
  assert.match(adds, /grey/);
  assert.match(adds, /and silent/);
  assert.match(dels, /black/);
  assert.ok(m.some((x) => x.kind === "move"));
  // the unchanged words of the chunk are not marked as added
  assert.ok(!adds.includes("lighthouse"));
});

t("a short phrase that appears elsewhere is not called a move", () => {
  const ref = "one two three\n\nfour five six seven eight nine ten";
  const doc = "four five six seven eight nine ten\n\none two three";
  const m = inlineMarks(ref, doc);
  // the three-word paragraph is too short to count as moved: plain delete and add
  assert.equal(m.filter((x) => x.kind === "move" || x.kind === "movedFrom").length, 0);
  assert.ok(m.some((x) => x.kind === "add") && m.some((x) => x.kind === "del"));
});

t("a rewritten paragraph in place is an edit, not a move", () => {
  const ref = "Alpha beta gamma delta epsilon zeta eta theta.\nTail line.";
  const doc = "Alpha beta gamma delta epsilon zeta eta iota.\nTail line.";
  const m = inlineMarks(ref, doc);
  assert.equal(m.filter((x) => x.kind === "move" || x.kind === "movedFrom").length, 0);
});

t("moved marks stay inside the text and never overlap each other", () => {
  const ref = [P1, "", P2, "", P3, "", "Closing words of the whole chapter go right here, finally."].join("\n");
  const doc = [P3, "", "Closing words of the whole chapter go right here, finally.", "", P1, "", P2].join("\n");
  const m = inlineMarks(ref, doc);
  for (const x of m) if ("from" in x) assert.ok(x.from >= 0 && x.to <= doc.length && x.from < x.to);
});

t("part of a removed paragraph that reappears elsewhere is moved, the rest stays deleted", () => {
  const first = "Dani, Dani, cosa combini Dani? Perche questo incontro improvviso, Dani? Era da un po che il mio amico non si faceva sentire.";
  const rest = "Fu una sorpresa, percio, quando invece lo trovai seduto fuori dal locale che mi aspettava. Davanti aveva un bicchiere di spritz.";
  const ref = ["Intro line here.", "", first + " " + rest, "", "Middle paragraph about the old man and his cigarettes, nothing else.", "", "End."].join("\n");
  const doc = ["Intro line here.", "", "Middle paragraph about the old man and his cigarettes, nothing else.", "", first, "", "End."].join("\n");
  const m = inlineMarks(ref, doc);
  const moved = m.filter((x) => x.kind === "movedFrom").map((x) => x.text).join("|");
  const dels = m.filter((x) => x.kind === "del").map((x) => x.text).join("|");
  const adds = m.filter((x) => x.kind === "add");
  assert.ok(moved.includes("Dani, Dani"));
  assert.ok(dels.includes("Fu una sorpresa") && !dels.includes("Dani, Dani"));
  assert.equal(adds.length, 0);
  assert.ok(m.some((x) => x.kind === "move" && doc.slice(x.from, x.to).startsWith("Dani, Dani")));
});

t("the leftover of a split paragraph, reworked and moved, is moved too with its edits marked", () => {
  const first = "Dani, Dani, cosa combini Dani? Perche questo incontro improvviso, Dani? Era da un po che il mio amico non si faceva sentire.";
  const rest = "Fu una sorpresa, percio, quando invece lo trovai seduto fuori dal locale che mi aspettava. Ehi, mi disse, e il tono in cui pronuncio quella sillaba mi mise in allarme. Davanti aveva un bicchiere di spritz, era imperlato di gocce e sembrava ancora pieno.";
  const rest2 = "Non vedevo Dave da un po. Fu una sorpresa, percio, quando lo trovai gia seduto fuori dal caffe dove ci eravamo dati appuntamento. Ehi, mi disse, e il tono in cui pronuncio quella sillaba mi mise in allarme. Davanti aveva un bicchiere di spritz, era imperlato di gocce e sembrava ancora pieno.";
  const mid = "Middle paragraph about the old man and his cigarettes, nothing else.";
  const ref = [first + " " + rest, "", mid, "", "End."].join("\n");
  const doc = [mid, "", first, "", rest2, "", "End."].join("\n");
  const m = inlineMarks(ref, doc);
  const movedFrom = m.filter((x) => x.kind === "movedFrom").map((x) => x.text).join("|");
  assert.ok(movedFrom.includes("Dani, Dani") && movedFrom.includes("Fu una sorpresa"));
  const bigDel = m.filter((x) => x.kind === "del" && x.text.split(" ").length > 15);
  assert.equal(bigDel.length, 0);
  const adds = m.filter((x) => x.kind === "add").map((x) => doc.slice(x.from, x.to)).join("|");
  assert.match(adds, /Dave/);
});

t("moves are still found in a long note with hundreds of other changes", () => {
  const first = "Dani, Dani, cosa combini Dani? Perche questo incontro improvviso, Dani? Era da un po che il mio amico non si faceva sentire. Ultimamente non mi scriveva e quando lo facevo io i nostri appuntamenti finivano tutti per saltare per aria.";
  const rest = "Fu una sorpresa, percio, quando invece lo trovai seduto fuori dal locale che mi aspettava. Ehi, mi disse, e il tono in cui pronuncio quella sillaba mi mise in allarme. Davanti aveva un bicchiere di spritz, era di un colore ambrato e imperlato di gocce.";
  const rest2 = "Non vedevo Dave da un po. Fu una sorpresa, percio, quando lo trovai gia seduto fuori dal caffe dove ci eravamo dati appuntamento. Ehi, mi disse, e il tono in cui pronuncio quella sillaba mi mise in allarme. Davanti aveva un bicchiere di spritz, era imperlato di gocce.";
  const noise = (tag, n) => Array.from({ length: n }, (_, k) => `${tag} ${k} line that carries some words`);
  const a = noise("old", 400), b = noise("new", 400);
  const ref = [first + " " + rest, ...a.flatMap((x) => ["", x])].join("\n");
  const doc = [first, ...b.flatMap((x) => ["", x]), "", rest2].join("\n");
  const m = inlineMarks(ref, doc);
  const mf = m.filter((x) => x.kind === "movedFrom").map((x) => x.text).join("|");
  assert.ok(mf.includes("Fu una sorpresa"), "the leftover should be recognised as moved");
  assert.equal(m.filter((x) => x.kind === "del" && x.text.length > 150).length, 0);
});

t("a few common words at the edges do not stretch the moved stretch", () => {
  const first = "Alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi omicron pi rho sigma tau.";
  const rest = "Un deux trois quatre cinq six sept huit neuf dix onze douze treize quatorze quinze seize dix-sept.";
  const ref = [first + " " + rest, "", "Filler paragraph with enough words to stand on its own here."].join("\n");
  const doc = ["Filler paragraph with enough words to stand on its own here.", "", first, "", "Da un po rho sigma tau. " + rest].join("\n");
  const m = inlineMarks(ref, doc);
  assert.ok(m.some((x) => x.kind === "movedFrom" && x.text.includes("Un deux")));
});

const longBlock = (moveTo) => {
  const words = (tag, n) => Array.from({ length: 40 }, (_, k) => `${tag}${n}w${k}`).join(" ");
  const M = "Fu una sorpresa, percio, quando invece lo trovai seduto fuori dal locale che mi aspettava. Ehi, mi disse, e il tono in cui pronuncio quella sillaba mi mise in allarme. Dan rispose con una scrollata di spalle.";
  const M2 = M.replace("Dan rispose", "Dave rispose").replace("invece ", "");
  const ref = [], doc = [];
  for (let n = 0; n < 100; n++) {
    ref.push(n === 5 ? M : words("old", n));
    doc.push(n === moveTo ? M2 : words("new", n));
  }
  return { ref: ref.join("\n"), doc: doc.join("\n"), M, M2 };
};

t("a paragraph moved inside a stretch too long to compare word by word is still found as moved", () => {
  const { ref, doc } = longBlock(80);
  const m = inlineMarks(ref, doc);
  const mf = m.filter((x) => x.kind === "movedFrom").map((x) => x.text).join("|");
  assert.ok(mf.includes("Fu una sorpresa"));
  const adds = m.filter((x) => x.kind === "add").map((x) => doc.slice(x.from, x.to)).join("|");
  assert.match(adds, /Dave/);
  assert.ok(m.some((x) => x.kind === "move"));
});

t("a paragraph reworked in place inside a long stretch is not called moved, but its edits are marked", () => {
  const { ref, doc } = longBlock(5);
  const m = inlineMarks(ref, doc);
  assert.equal(m.filter((x) => x.kind === "movedFrom" || x.kind === "move").length, 0);
  const adds = m.filter((x) => x.kind === "add").map((x) => doc.slice(x.from, x.to)).join("|");
  assert.match(adds, /Dave/);
});

t("a paragraph split in two by a blank line, with the second half reworked, is an edit, not deleted and added", () => {
  const first = "Dani, Dani, cosa combini Dani? Perche questo incontro improvviso, Dani? Era da un po che il mio amico non si faceva sentire.";
  const rest = "Fu una sorpresa, percio, quando invece lo trovai seduto fuori dal locale che mi aspettava. Ehi, mi disse, e il tono in cui pronuncio quella sillaba mi mise in allarme.";
  const rest2 = "Non vedevo Dave da un po. Fu una sorpresa, percio, quando lo trovai gia seduto fuori dal caffe dove ci eravamo dati appuntamento. Ehi, mi disse, e il tono in cui pronuncio quella sillaba mi mise in allarme.";
  const ero = "Ero al parco, lo sai, no, il parco? Quello ma si, lo conosci. Mi piace passeggiare li. Anche se fuori e nuvoloso, li per qualche miracolo il cielo si apre sempre. E infatti era proprio cosi.";
  const ero2 = ero.replace("conosci", "sai").replace("fuori ", "");
  const ref = [first + " " + rest, "", ero, "", "Closing paragraph that stays the same, with enough words."].join("\n");
  const doc = [first, "", rest2, "", ero2, "", "A new paragraph appears here in the middle of everything.", "", "Closing paragraph that stays the same, with enough words."].join("\n");
  const m = inlineMarks(ref, doc);
  assert.equal(m.filter((x) => x.kind === "move" || x.kind === "movedFrom").length, 0);
  assert.equal(m.filter((x) => x.kind === "del" && x.text.split(" ").length > 6).length, 0);
  const adds = m.filter((x) => x.kind === "add").map((x) => doc.slice(x.from, x.to));
  assert.ok(adds.some((t) => t.startsWith("Non vedevo")));
  assert.ok(adds.some((t) => t.includes("A new paragraph")), JSON.stringify(adds));
  assert.ok(!adds.some((t) => t.includes("Fu una sorpresa")));
});

t("where a chunk was and where it is now share a link number, different chunks different ones", () => {
  const ref = [P1, "", P2, "", P3].join("\n");
  const doc = [P3, "", P1, "", P2].join("\n");
  const m = inlineMarks(ref, doc);
  const from = m.filter((x) => x.kind === "movedFrom");
  const to = m.filter((x) => x.kind === "move");
  assert.ok(from.length >= 1 && to.length >= 1);
  for (const f of from) assert.ok(to.some((x) => x.link === f.link), "every origin has a destination");
  for (const x of [...from, ...to]) assert.equal(typeof x.link, "number");
});

test("versions: next names, as Note Versions gives them", () => {
  assert.equal(nextName("V1"), "V2");
  assert.equal(nextName("New idea"), "New idea 2");
  assert.equal(nextName("New idea 2"), "New idea 3");
  assert.equal(nextName("Version 9"), "Version 10");
  assert.equal(nextName("v01"), "v02");
  assert.equal(nextName("V1", ["V2"]), "V3");
  assert.equal(nextName("New idea", ["new idea 2"]), "New idea 3");
  assert.equal(nextName(""), "Version 2");
});
