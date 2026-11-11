// JSON Canvas 1.0 as Obsidian reads and writes it (Phase 6B): canvases made in Obsidian come back byte for byte;
// edits keep every field the app does not know; new nodes and arrows in Obsidian's order; groups carry what they hold;
// file nodes follow renames; arrows run between facing sides.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../src/canvas/index";

const DIR = new URL("../../../tests/fixtures/formats/canvas/", import.meta.url).pathname;
const fixture = (f: string) => readFileSync(DIR + f, "utf8");

test("canvas: Obsidian's own canvases come back byte for byte", () => {
  for (const f of ["jsoncanvas-sample.canvas", "il-faro.canvas"]) {
    const text = fixture(f);
    assert.equal(C.writeCanvas(C.parseCanvas(text)), text, f);
  }
});

test("canvas: an empty file is an empty canvas; broken JSON says so", () => {
  const c = C.parseCanvas("");
  assert.deepEqual(c, { nodes: [], edges: [], extra: {} });
  assert.equal(C.writeCanvas(c), '{\n\t"nodes":[],\n\t"edges":[]\n}');
  assert.throws(() => C.parseCanvas("{nodes:"), C.CanvasError);
  assert.throws(() => C.parseCanvas("[]"), C.CanvasError);
});

test("canvas: an edit keeps unknown fields and key order; new nodes are in Obsidian's order", () => {
  const c = C.parseCanvas(fixture("il-faro.canvas"));
  const note = c.nodes.find((n) => n.id === "c0ffee00c0ffee00")!;
  C.setField(note, "text", "Changed");
  C.moveNodes(c, new Set([note.id]), 10.4, -5.6);
  const out = C.writeCanvas(c);
  assert.ok(out.includes('{"id":"c0ffee00c0ffee00","type":"text","text":"Changed","x":-370,"y":294,"width":250,"height":60,"styleAttributes":{"shape":"pill"}}'));
  assert.ok(out.endsWith('\t"metadata":{"version":"1.0-1.0","frontmatter":{}}\n}'));

  let k = 0;
  const rand = () => [0.1, 0.2, 0.3][k++ % 3];
  const t = C.makeNode(c, { type: "text", x: 1.2, y: 2.7, width: 250, height: 60, text: "Nuova" }, rand);
  assert.equal(JSON.stringify(t), `{"id":"${t.id}","type":"text","text":"Nuova","x":1,"y":3,"width":250,"height":60}`);
  assert.equal(t.id.length, 16);
  const f = C.makeNode(c, { type: "file", file: "A.md", subpath: "#B", x: 0, y: 0, width: 400, height: 400 });
  assert.deepEqual(Object.keys(f), ["id", "type", "file", "subpath", "x", "y", "width", "height"]);
  const g = C.makeNode(c, { type: "group", label: "Atto", x: 0, y: 0, width: 400, height: 400 });
  assert.deepEqual(Object.keys(g), ["id", "type", "x", "y", "width", "height", "label"]);
  const e = C.makeEdge(c, { fromNode: t.id, fromSide: "right", toNode: f.id, toSide: "left" });
  assert.deepEqual(Object.keys(e), ["id", "fromNode", "fromSide", "toNode", "toSide"]);
  C.addNode(c, t);
  C.addNode(c, g);
  assert.equal(c.nodes[0], g, "a group goes behind");
  assert.equal(c.nodes.at(-1), t);
  C.setField(note, "color", undefined);
  assert.ok(!("color" in note));
});

test("canvas: a group moves what it holds; removing a node removes its arrows", () => {
  const c = C.parseCanvas(fixture("il-faro.canvas"));
  const moving = C.movingWith(c, ["a0e1c2d3b4f5a6b7"]);
  // inside the group: the text card, the note and its heading; not the link, the picture, or the card below
  assert.deepEqual([...moving].sort(), ["0a1b2c3d4e5f6071", "1f2e3d4c5b6a7980", "9a8b7c6d5e4f3021", "a0e1c2d3b4f5a6b7"]);
  C.moveNodes(c, moving, 100, 50);
  assert.equal(c.nodes.find((n) => n.id === "0a1b2c3d4e5f6071")!.x, 100);
  assert.equal(c.nodes.find((n) => n.id === "77aa88bb99cc00dd")!.x, 600);
  C.removeNodes(c, new Set(["0a1b2c3d4e5f6071"]));
  assert.deepEqual(c.edges.map((e) => e.id), ["e3e3e3e3e3e3e3e3"]);
});

test("canvas: file nodes follow a note or folder renamed", () => {
  const c = C.parseCanvas(fixture("il-faro.canvas"));
  assert.equal(C.renameFile(c, "Racconti/Il faro.md", "Racconti/Il faro bianco.md"), true);
  assert.equal(c.nodes.filter((n) => n.file === "Racconti/Il faro bianco.md").length, 2);
  assert.equal(C.renameFile(c, "Corso", "Lezioni"), true);
  assert.equal(c.nodes.find((n) => n.id === "5e5e5e5e5e5e5e5e")!.file, "Lezioni/mare.png");
  assert.equal(C.renameFile(c, "Nowhere.md", "X.md"), false);
});

test("canvas: arrows run between facing sides unless the file names them; hits prefer cards over groups", () => {
  const c = C.parseCanvas(fixture("il-faro.canvas"));
  const named = C.edgeShape(c, c.edges[0])!;
  assert.deepEqual(named.from, { x: -60, y: -140 });
  assert.deepEqual(named.to, { x: 0, y: -40 });
  const free = C.edgeShape(c, c.edges[2])!; // the heading card (y 0–160) above the card at y 300
  assert.equal(free.fromSide, "bottom");
  assert.equal(free.toSide, "top");
  assert.match(free.d, /^M -220 160 C /);
  assert.equal(C.edgeShape(c, { id: "x", fromNode: "nope", toNode: "1f2e3d4c5b6a7980" }), null);
  assert.equal(C.nodeAt(c, { x: -200, y: -200 })!.id, "1f2e3d4c5b6a7980");
  assert.equal(C.nodeAt(c, { x: 450, y: 200 })!.id, "a0e1c2d3b4f5a6b7");
  assert.equal(C.nodeAt(c, { x: 5000, y: 0 }), null);
  assert.equal(C.sideNear({ x: 0, y: 0, width: 100, height: 50 }, { x: 98, y: 20 }), "right");
  assert.equal(C.colorOf("6"), "#7852ee");
  assert.equal(C.colorOf("#3366ff"), "#3366ff");
  assert.equal(C.colorOf("bogus"), null);
});

test("canvas: a file card naming a heading or a block shows that part of the note", () => {
  const md = "# Il faro\n\nIntro.\n\n## La tempesta\n\nPioggia.\n\n### Dettaglio\n\nVento.\n\n## Dopo\n\nCalma. ^calma\n\nAltro.";
  assert.equal(C.sectionOf(md, "#La tempesta"), "## La tempesta\n\nPioggia.\n\n### Dettaglio\n\nVento.");
  assert.equal(C.sectionOf(md, "#^calma"), "Calma.");
  assert.equal(C.sectionOf(md, "#Nowhere"), md);
  assert.equal(C.sectionOf(md, undefined), md);
});
