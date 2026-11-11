// The Board's Columns layout (Phase 6B): blocks in columns by beat, act, plotline and chapter; a card moved to another
// column changes its beat, act or plotline, and its place in the story's order.
import { test } from "node:test";
import assert from "node:assert/strict";
import { story as S } from "../src/index";

function plan() {
  const p = S.emptyPlan("Romanzo", "novel"); // Three acts
  p.lanes = [{ id: "g", name: "Giovanni", color: "#6aa5f5" }, { id: "a", name: "Annie", color: "#e05555" }];
  p.blocks = [
    S.newBlock("h", "Il treno", { at: 0.02, lane: "g" }),
    S.newBlock("i", "La lettera", { at: 0.12, lane: "a" }),
    S.newBlock("m", "Il molo", { at: 0.5 }),
    S.newBlock("x", "Tagliato", { at: 0.5, crossed: true }),
    S.newBlock("c", "La tempesta", { at: 0.88, lane: "g" }),
    S.newBlock("s1", "Mattina", { parent: "m" }),
    S.newBlock("s2", "Sera", { parent: "m" }),
    S.newBlock("z", "Da parte", { aside: { x: 10, y: 10 } }),
  ];
  p.order = ["h", "i", "m", "x", "c"];
  return p;
}
const titles = (cols: S.Column[]) => cols.filter((c) => c.blocks.length).map((c) => `${c.title}: ${c.blocks.map((b) => b.title).join(", ")}`);

test("story columns: by beat, act, plotline and chapter; crossed-out and set-aside blocks left out", () => {
  const p = plan();
  assert.deepEqual(titles(S.columnsOf(p, "beat")), ["Hook: Il treno", "Inciting incident: La lettera", "Midpoint: Il molo", "Climax: La tempesta"]);
  assert.equal(S.columnsOf(p, "beat").length, 8, "every beat is a column, empty ones too");
  assert.deepEqual(titles(S.columnsOf(p, "act")), ["Act I: Il treno, La lettera", "Act II: Il molo", "Act III: La tempesta"]);
  assert.deepEqual(titles(S.columnsOf(p, "plotline")), ["Giovanni: Il treno, La tempesta", "Annie: La lettera", "No plotline: Il molo"]);
  assert.deepEqual(titles(S.columnsOf(p, "chapter")), ["Il molo: Mattina, Sera"]);
  assert.deepEqual(S.groupings(p), ["beat", "act", "plotline", "chapter"]);
  const q = plan();
  q.blocks = q.blocks.filter((b) => !b.parent);
  assert.deepEqual(S.groupings(q), ["beat", "act", "plotline"]);
});

test("story columns: a card moved to a beat takes its place in the shape and in the order", () => {
  const p = plan();
  // La tempesta to the Midpoint, before Il molo
  const a = S.moveToColumn(p, "c", "beat", "4", "m");
  assert.equal(a.blocks.find((b) => b.id === "c")!.at, 0.5);
  assert.deepEqual(a.order, ["h", "i", "c", "m", "x"]);
  // Il treno to the end of an empty beat (Rising action, 0.38): after the last block whose point is not later
  const b = S.moveToColumn(p, "h", "beat", "3", null);
  assert.equal(b.blocks.find((x) => x.id === "h")!.at, 0.38);
  assert.deepEqual(b.order, ["i", "h", "m", "x", "c"]);
  // nothing changes: the same plan back
  assert.equal(S.moveToColumn(p, "m", "beat", "4", "x"), p);
});

test("story columns: acts and plotlines; within a column only the order changes", () => {
  const p = plan();
  const a = S.moveToColumn(p, "m", "act", "3", null);
  assert.equal(a.blocks.find((b) => b.id === "m")!.at, 0.75, "the act's first beat");
  assert.deepEqual(a.order, ["h", "i", "x", "c", "m"]);
  const l = S.moveToColumn(p, "m", "plotline", "a", null);
  assert.equal(l.blocks.find((b) => b.id === "m")!.lane, "a");
  assert.deepEqual(l.order, ["h", "i", "m", "x", "c"]);
  const n = S.moveToColumn(p, "c", "plotline", "", null);
  assert.equal(n.blocks.find((b) => b.id === "c")!.lane, null);
  const r = S.moveToColumn(p, "i", "act", "1", "h");
  assert.equal(r.blocks.find((b) => b.id === "i")!.at, 0.12);
  assert.deepEqual(r.order, ["i", "h", "m", "x", "c"]);
  // a block not in the story is left alone
  assert.equal(S.moveToColumn(p, "z", "act", "1", null), p);
});
