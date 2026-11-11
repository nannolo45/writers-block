// Free boards in the Kanban plugin's Markdown (Phase 6B): boards the plugin wrote come back byte for byte; columns,
// cards on several lines, Complete, the archive and the settings read; cards and columns moved as the plugin does.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { kanban as K } from "../src/index";

const DIR = new URL("../../../tests/fixtures/formats/kanban/", import.meta.url).pathname;
const fixture = (f: string) => readFileSync(DIR + f, "utf8");

test("kanban: boards the plugin wrote come back byte for byte", () => {
  for (const f of ["scene-board.md", "basic.md"]) {
    const t = fixture(f);
    const b = K.parseKanban(t);
    assert.deepEqual(b.loose, [], f);
    assert.equal(K.writeKanban(b), t, f);
  }
});

test("kanban: columns, cards on several lines, Complete, the archive, the settings", () => {
  const t = fixture("scene-board.md");
  assert.equal(K.isKanban(t), true);
  assert.equal(K.isKanban("# A note\n\n## To do\n\n- [ ] x"), false);
  assert.equal(K.isKanban("---\ntags: [a]\n---\n"), false);
  const b = K.parseKanban(t);
  assert.deepEqual(b.lanes.map((l) => [l.title, l.complete, l.cards.length]), [["Idee", false, 3], ["Da scrivere (3)", false, 1], ["Fatto", true, 1]]);
  assert.equal(b.lanes[0].cards[1].text, "Una barca senza luci\na mezzanotte, vista dal faro ^abc123");
  assert.equal(b.indent, "\t");
  assert.deepEqual(b.archive, [{ check: "x", text: "Una vecchia idea" }]);
  assert.match(b.settings, /^%% kanban:settings\n```\n\{"kanban-plugin":"board"/);
  assert.deepEqual(K.cardLinks(b.lanes[0].cards[2].text), ["Il faro", "Romanzo/Capitolo 1"]);
});

test("kanban: moving cards and columns; Complete marks a card done, leaving it unmarks it", () => {
  const b = K.parseKanban(fixture("scene-board.md"));
  K.moveCard(b, { lane: 0, card: 0 }, { lane: 0, card: 3 });
  assert.deepEqual(b.lanes[0].cards.map((c) => c.text.split("\n")[0]), ["Una barca senza luci", "Vedi [[Il faro]] e [[Romanzo/Capitolo 1|il primo capitolo]]", "Il guardiano che non parla"]);
  K.moveCard(b, { lane: 1, card: 0 }, { lane: 2, card: 0 });
  assert.deepEqual(b.lanes[2].cards.map((c) => [c.text, c.check]), [["La tempesta", "x"], ["Il molo", "x"]]);
  K.moveCard(b, { lane: 2, card: 1 }, { lane: 0, card: 0 });
  assert.deepEqual(b.lanes[0].cards[0], { text: "Il molo", check: " " });
  K.moveLane(b, 2, 0);
  assert.deepEqual(b.lanes.map((l) => l.title), ["Fatto", "Idee", "Da scrivere (3)"]);
  const out = K.writeKanban(b);
  assert.ok(out.startsWith("---\n\nkanban-plugin: board\n\n---\n\n## Fatto\n\n**Complete**\n- [x] La tempesta\n\n\n## Idee\n\n- [ ] Il molo\n"));
  assert.ok(out.includes("- [ ] Una barca senza luci\n\ta mezzanotte, vista dal faro ^abc123\n"));
});

test("kanban: a new board as the plugin makes one; lines that are not cards make it read-only", () => {
  const t = K.newKanban([{ title: "To do" }, { title: "Doing" }, { title: "Done", complete: true }]);
  assert.equal(t, '---\n\nkanban-plugin: board\n\n---\n\n## To do\n\n\n\n## Doing\n\n\n\n## Done\n\n**Complete**\n\n\n\n\n%% kanban:settings\n```\n{"kanban-plugin":"board"}\n```\n%%');
  assert.equal(K.isKanban(t), true);
  assert.equal(K.writeKanban(K.parseKanban(t)), t);
  const loose = K.parseKanban("---\nkanban-plugin: board\n---\n\n## A\n\nA paragraph.\n- [ ] card\n");
  assert.deepEqual(loose.loose, ["A paragraph."]);
  assert.equal(loose.lanes[0].cards.length, 1);
  const spaces = K.parseKanban("---\nkanban-plugin: board\n---\n\n## A\n\n- [ ] one\n    two\n");
  assert.equal(spaces.indent, "    ");
  assert.equal(spaces.lanes[0].cards[0].text, "one\ntwo");
});
