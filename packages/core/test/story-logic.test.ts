// @ts-nocheck: the plugin's own test, case for case (its test/logic.test.mjs), run against the carried-over logic.
// Story Planner 2.0.0 had 14 logic tests; each is one test here.
import { test } from "node:test";
import assert from "node:assert/strict";
import { story } from "../src/index";
const P = story, F = story, M = story, V = story, R = story;
const t = (name, fn) => test("story: " + name, fn);

t("every framework is well formed, poems have their own", () => {
  for (const fw of F.FRAMEWORKS) {
    assert.ok(fw.beats.length >= 3, fw.id);
    fw.beats.forEach((b, i) => {
      assert.ok(b.at >= 0 && b.at <= 1 && b.guide && b.questions.length, fw.id + " " + b.name);
      if (i) assert.ok(b.at > fw.beats[i - 1].at, fw.id + " in order at " + b.name);
    });
    for (let p = 0; p <= 1; p += 0.05) { const v = F.tension(fw, p); assert.ok(v >= 0 && v <= 1, fw.id); }
  }
  assert.deepEqual(F.frameworksFor("poem").map((f) => f.id), ["volta", "moves"]);
  assert.equal(F.defaultFramework("poem"), "volta");
  assert.ok(!F.frameworksFor("short").some((f) => f.kinds.includes("poem")));
});

t("a 1.x plan (scenes) becomes blocks in the same order, nothing lost", () => {
  const raw = { folder: "Romanzi/G", kind: "novel", framework: "three", premise: "x", characters: [{ id: "c", name: "G", wants: "w", because: "b", but: "u" }], places: [], themes: [], ideas: [], lanes: [{ id: "g", name: "Giovanni", color: "#6aa5f5" }],
    scenes: [{ id: "b", path: "Romanzi/G/La lettera.md", at: 0.22, lane: "g" }, { id: "a", path: "Romanzi/G/La stazione.md", at: 0.02, lane: null }] };
  const p = P.fromFile("x\n```json\n" + JSON.stringify(raw) + "\n```\n");
  assert.deepEqual(p.order, ["a", "b"]);
  assert.equal(p.blocks.find((b) => b.id === "b").note, "Romanzi/G/La lettera.md");
  assert.equal(p.blocks.find((b) => b.id === "b").title, "La lettera");
  assert.equal(p.blocks.find((b) => b.id === "b").lane, "g");
  assert.equal(p.characters[0].change, "");
  assert.equal(p.manuscript, "");
  const again = P.fromFile(P.toFile(p));
  assert.deepEqual(again, p);
});

t("a note story keeps its plan in its own file name; blocks are never lost", () => {
  assert.equal(P.planFileName("Racconti/Il faro.md"), "Racconti__Il faro · note.md");
  assert.equal(P.planFileName("Racconti/Il faro"), "Racconti__Il faro.md");
  const p = P.emptyPlan("Racconti/Il faro.md");
  assert.equal(p.kind, "short");
  assert.equal(p.manuscript, "Racconti/Il faro.md");
  // a block that is neither in the story, nor a branch, nor set aside: set aside on reading
  const q = P.fromData({ ...p, blocks: [P.newBlock("x", "Il cane")], order: [] });
  assert.ok(q.blocks[0].aside);
  // a branch of a block that is gone: set aside, not lost
  const r = P.fromData({ ...p, blocks: [P.newBlock("y", "E se", { branchOf: "zz" })], order: [] });
  assert.equal(r.blocks[0].branchOf, null);
  assert.ok(r.blocks[0].aside);
});

const sample = () => {
  const b = (id, at, o = {}) => P.newBlock(id, id.toUpperCase(), { at, ...o });
  return { ...P.emptyPlan("S.md"), framework: "freytag", blocks: [b("a", 0.05), b("b", 0.3), b("c", 0.55), b("d", 0.3), b("e", 0.95), b("br", 0.5, { branchOf: "c" })], order: ["a", "b", "c", "d", "e"] };
};
t("beats, numbers and the shape warning", () => {
  const p = sample();
  assert.deepEqual(P.blocksByBeat(p).map((x) => x.map((b) => b.id).join("")), ["a", "bd", "c", "", "e"]);
  assert.deepEqual(P.outOfShape(p).map((b) => b.id), ["d"]);
  const q = P.withBlock(p, "b", { crossed: true });
  assert.equal(P.numberOf(q, "c"), 2);
  assert.equal(P.numberOf(q, "b"), "");
  assert.equal(P.numberOf(q, "br"), "");
  assert.equal(P.orderIndexFor(p, 0.6), 4);
});

t("moving, setting aside, putting back, branches used after or instead", () => {
  let p = sample();
  p = P.moveInOrder(p, "e", 0);
  assert.deepEqual(p.order, ["e", "a", "b", "c", "d"]);
  p = P.setAside(p, "b", 10, 20);
  assert.deepEqual(p.order, ["e", "a", "c", "d"]);
  assert.deepEqual(P.asideBlocks(p).map((b) => b.id), ["b"]);
  p = P.putBack(p, "b", 1);
  assert.deepEqual(p.order, ["e", "b", "a", "c", "d"]);
  const after = P.useBranch(sample(), "br", false);
  assert.deepEqual(after.order, ["a", "b", "c", "br", "d", "e"]);
  assert.equal(P.blockById(after, "c").crossed, false);
  const instead = P.useBranch(sample(), "br", true);
  assert.equal(P.blockById(instead, "c").crossed, true);
  assert.deepEqual(instead.order, ["a", "b", "c", "br", "d", "e"]);
  assert.equal(P.numberOf(instead, "br"), 3);
});

t("renaming the folder or a block's note: the plan follows", () => {
  const p = { ...P.emptyPlan("R/G"), blocks: [P.newBlock("a", "A", { note: "R/G/A.md" })], order: ["a"] };
  const q = P.renamed(p, "R/G", "R/Giovanni");
  assert.equal(q.folder, "R/Giovanni");
  assert.equal(q.blocks[0].note, "R/Giovanni/A.md");
  const s = P.renamed({ ...P.emptyPlan("R/Il faro.md") }, "R/Il faro.md", "R/Il Faro.md");
  assert.equal(s.manuscript, "R/Il Faro.md");
  assert.equal(P.renamed(p, "X", "Y"), null);
});

t("free spots on the map do not overlap", () => {
  let p = sample();
  p = { ...p, blocks: p.blocks.map((b, i) => ({ ...b, mx: 100, my: 100 + (i ? 1000 : 0) })) };
  const s = P.freeSpot(p, 100, 100);
  assert.ok(Math.abs(s.x - 100) >= 170 || Math.abs(s.y - 100) >= 64);
});

const TEXT = `---
tags: racconto
---
Una riga prima di tutto.

%% sp:a1 · La luce %%
Alle sei il guardiano sale.

Il mare è grigio.

%% sp:b2 crossed · Il bollettino %%
%%
La radio gracchia.
%%

%% sp:/ %%
Testo sciolto dopo il bollettino.

%% sp:c3 · Elena %%
Elena sulla scogliera, «torno dal mare».

%% sp:i4 · La boa %%

%% sp:extra · Below: set aside and branches, not part of the story %%

%% sp:x5 aside · Il cane %%
%%
Il cane abbaia.
%%

%% sp:y6 branch · Un altro finale %%
%%
Il vestito blu, asciutto.
%%
`;
t("a manuscript: blocks, crossed-out text, loose text, set-aside and branches", () => {
  const m = M.parse(TEXT);
  assert.equal(m.front, "---\ntags: racconto\n---\n");
  assert.equal(m.lead, "Una riga prima di tutto.");
  assert.deepEqual(m.order, ["a1", "b2", "c3", "i4"]);
  assert.deepEqual(m.crossed, ["b2"]);
  assert.deepEqual(m.extra, [{ id: "x5", kind: "aside" }, { id: "y6", kind: "branch" }]);
  assert.equal(m.body.a1, "Alle sei il guardiano sale.\n\nIl mare è grigio.");
  assert.equal(m.body.b2, "La radio gracchia.");
  assert.equal(m.tail.b2, "Testo sciolto dopo il bollettino.");
  assert.equal(m.body.i4, "");
  assert.equal(m.body.y6, "Il vestito blu, asciutto.");
  assert.equal(m.titles.c3, "Elena");
  // written back the same
  const titles = { a1: "La luce", b2: "Il bollettino", c3: "Elena", i4: "La boa", x5: "Il cane", y6: "Un altro finale" };
  const out = M.serialize(m, (id) => titles[id]);
  assert.equal(out, TEXT);
  assert.deepEqual(M.parse(out), m);
  // what a reader sees: no marks, no crossed-out text
  const r = M.readable(out);
  assert.ok(!r.includes("sp:") && !r.includes("gracchia") && r.includes("Elena sulla scogliera"));
});

t("a hidden body that itself holds %% is kept in an HTML comment", () => {
  const m = { ...M.emptyManuscript(), order: ["a"], crossed: ["a"], body: { a: "Testo con %% dentro %% qui." } };
  const out = M.serialize(m, () => "A");
  assert.ok(out.includes("<!--"));
  assert.equal(M.parse(out).body.a, "Testo con %% dentro %% qui.");
});

t("a mark copied by hand becomes a block of its own", () => {
  const m = M.parse("%% sp:a %%\nUno.\n\n%% sp:a %%\nDue.\n");
  assert.deepEqual(m.order, ["a", "ax"]);
  assert.equal(m.body.ax, "Due.");
});

t("cutting a block: start, middle, loose text, whole block", () => {
  const m = M.parse("Prima.\n\n%% sp:a %%\nUno.\n\nDue.\n\nTre.\n\n%% sp:b %%\nQuattro.\n");
  const mid = M.carve(m, { kind: "body", id: "a" }, 1, 1, "n");
  assert.deepEqual(mid.m.order, ["a", "n", "b"]);
  assert.equal(mid.m.body.a, "Uno.");
  assert.equal(mid.m.body.n, "Due.");
  assert.equal(mid.m.tail.n, "Tre.");
  const start = M.carve(m, { kind: "body", id: "a" }, 0, 1, "n");
  assert.deepEqual(start.m.order, ["n", "a", "b"]);
  assert.equal(start.m.body.n, "Uno.\n\nDue.");
  assert.equal(start.m.body.a, "Tre.");
  const lead = M.carve(m, { kind: "lead", id: "" }, 0, 0, "n");
  assert.deepEqual(lead.m.order, ["n", "a", "b"]);
  assert.equal(lead.m.lead, "");
  assert.equal(M.carve(m, { kind: "body", id: "b" }, 0, 0, "n"), null);
  // written out and read back: the same story, in the same order
  const out = M.serialize(mid.m, (id) => id);
  assert.equal(M.readable(out).replace(/\s+/g, " "), "Prima. Uno. Due. Tre. Quattro.");
});

t("versions: a readable note with the data hidden below, read back the same", () => {
  const p = { ...P.emptyPlan("R/Il faro.md"), blocks: [P.newBlock("a1", "La luce `x` 100%")], order: ["a1"] };
  const snap = { plan: p, texts: { "R/Il faro.md": "%% sp:a1 · La luce %%\nAlle sei, il 100% del mare. ```\n" } };
  const v = { id: 4, name: "after 2 Protagonist and plot", when: "2026-11-08T17:50:00.000Z", auto: true, tags: ["Text"], snap };
  const textOf = (s, id) => M.parse(s.texts[s.plan.manuscript]).body[id] ?? "";
  const file = V.versionToFile(v, textOf);
  assert.ok(file.startsWith("Version 4 of “Il faro” · after 2 Protagonist and plot"));
  assert.ok(file.includes("Alle sei, il 100% del mare."));
  const back = V.versionFromFile(file);
  assert.equal(back.id, 4);
  assert.equal(back.snap.texts["R/Il faro.md"], snap.texts["R/Il faro.md"]);
  assert.deepEqual(back.snap.plan, P.fromData(p));
  assert.equal(V.versionFileName("R/Il faro.md", 4, "Plan: Freytag beats"), "Il faro · v4 · Plan  Freytag beats.md".replace("  ", " "));
  assert.equal(V.versionsFolder("_planner/versions", "R/Il faro.md"), "_planner/versions/R__Il faro · note");
});

t("versions: what changed is named, and words are counted as the story reads", () => {
  const b = (id, o = {}) => P.newBlock(id, id, o);
  const a = { plan: { ...P.emptyPlan("S"), blocks: [b("x", { note: "S/x.md" }), b("y", { note: "S/y.md" })], order: ["x", "y"] }, texts: { "S/x.md": "uno due", "S/y.md": "tre" } };
  const textOf = (s, id) => s.texts[P.blockById(s.plan, id)?.note ?? ""] ?? "";
  assert.deepEqual(V.tagsFor(a, a), []);
  const moved = { ...a, plan: { ...a.plan, order: ["y", "x"] } };
  assert.deepEqual(V.tagsFor(a, moved), ["Text"]);
  const mapped = { ...a, plan: P.withBlock(a.plan, "x", { mx: 500 }) };
  assert.deepEqual(V.tagsFor(a, mapped), ["Map"]);
  const stepOnly = { ...a, plan: { ...a.plan, revision: { ...a.plan.revision, step: "pov" } } };
  assert.deepEqual(V.tagsFor(a, stepOnly), [], "moving to another step is not a change");
  const crossed = { ...a, plan: P.withBlock(a.plan, "y", { crossed: true }), texts: { ...a.texts, "S/x.md": "uno due tre quattro" } };
  assert.equal(V.diffSummary(a, crossed, textOf), "1 crossed out · +1 words");
  assert.equal(V.whenText("2026-11-08T09:05:00", new Date("2026-11-08T20:00:00")), "Today, 09:05");
});

t("the revision steps: the author's list, without publishing; poems have theirs", () => {
  const short = R.stepIds("short");
  assert.equal(short.length, 17);
  assert.ok(!short.includes("chapters") && short.includes("firstpage"));
  assert.equal(R.stepIds("novel").length, 18);
  assert.ok(R.stepIds("poem").includes("lines"));
  for (const id of [...short, ...R.stepIds("novel"), ...R.stepIds("poem")]) assert.ok(R.STEPS[id], id);
  assert.equal(R.doneName(2, R.STEPS.plot), "after 2 Protagonist and plot");
  assert.equal(R.leftName(5, R.STEPS.pov), "5 POV, in progress");
  assert.equal(R.dialogueShare("«Ciao» disse."), 46);
});

