// The Note Board's store (note-board 1.3.11) on the core's MemoryPlatform: the same file as the plugin, so Obsidian's
// Note Board and the app read each other's board; new notes on top; pins; a board changed by a sync read again;
// notes renamed, moved or deleted followed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryPlatform, board as B } from "../src/index";

const PLUGIN_FILE = `# Note Board

> Managed by the Note Board plugin. Add, pin and arrange notes from the board, not in this file.

\`\`\`json
{
  "version": 1,
  "files": [
    "Idee/Faro.md",
    "Idee/Lista.md",
    "Gone.md"
  ],
  "pinned": [
    "Idee/Lista.md",
    "Nowhere.md"
  ]
}
\`\`\`
`;

async function vault() {
  const p = new MemoryPlatform();
  await p.write("Idee/Faro.md", "# Faro\n\nUn faro sul mare.");
  await p.write("Idee/Lista.md", "- pane\n- latte");
  await p.write("Racconti/B.md", "b");
  await p.write("Racconti/A.md", "a");
  await p.write("Racconti/_old/C.md", "c");
  await p.write("Racconti/note.txt", "x");
  return p;
}

test("board: reads the plugin's file, leaves out notes that are gone, writes it back as the plugin does", async () => {
  const p = await vault();
  await p.write(B.BOARD_FILE, PLUGIN_FILE);
  const s = new B.BoardStore(p);
  await s.init();
  assert.deepEqual(s.data, { files: ["Idee/Faro.md", "Idee/Lista.md"], pinned: ["Idee/Lista.md"] });
  assert.equal(await p.read(B.BOARD_FILE), PLUGIN_FILE, "reading changes nothing");
  s.togglePin("Idee/Lista.md");
  s.togglePin("Idee/Lista.md");
  await s.settled();
  assert.equal(await p.read(B.BOARD_FILE), PLUGIN_FILE.replace('    "Idee/Lista.md",\n    "Gone.md"', '    "Idee/Lista.md"').replace('    "Idee/Lista.md",\n    "Nowhere.md"', '    "Idee/Lista.md"'));
  assert.deepEqual(B.parseBoard(B.boardText({ files: ["a`b.md"], pinned: [] })), { files: ["a`b.md"], pinned: [] }, "backticks kept out of the fence");
  assert.ok(!B.boardText({ files: ["a`b.md"], pinned: [] }).includes("a`b"));
  assert.equal(B.parseBoard("# no board here"), null);
  assert.equal(B.parseBoard("```json\n{ broken\n```\n"), null);
});

test("board: a new board; notes added on top, a folder adds its notes in name order, pins and arranging", async () => {
  const p = await vault();
  const s = new B.BoardStore(p);
  await s.init();
  let told = 0;
  s.onChange(() => told++);
  assert.equal(s.add(["Idee/Faro.md"]), 1);
  const notes = B.notesIn(await p.list("", true), ["Racconti", "Idee/Faro.md", "Idee/Lista.md"]);
  assert.deepEqual(notes, ["Racconti/A.md", "Racconti/B.md", "Idee/Faro.md", "Idee/Lista.md"], "hidden folders and other files left out");
  assert.equal(s.add(notes), 3);
  assert.equal(s.add(["Idee/Faro.md"]), 0, "already there");
  assert.deepEqual(s.data.files, ["Racconti/A.md", "Racconti/B.md", "Idee/Lista.md", "Idee/Faro.md"]);
  s.togglePin("Idee/Faro.md");
  assert.ok(s.isPinned("Idee/Faro.md"));
  s.arrange(["Idee/Faro.md", "Racconti/B.md", "Racconti/A.md", "Idee/Lista.md"], ["Idee/Faro.md", "Racconti/B.md"]);
  s.setFiles(["Racconti/B.md", "Idee/Faro.md", "Racconti/C.md"]);
  assert.deepEqual(s.data, { files: ["Racconti/C.md", "Idee/Faro.md", "Racconti/B.md"], pinned: ["Idee/Faro.md", "Racconti/B.md"] });
  await s.settled();
  assert.deepEqual(B.parseBoard((await p.read(B.BOARD_FILE))!), s.data);
  assert.equal(told, 5);
  assert.deepEqual(B.moveIdx(4, [3], 0), [3, 0, 1, 2]);
  assert.deepEqual(B.moveIdx(4, [0, 1], 3), [2, 3, 0, 1]);
  assert.equal(B.moveIdx(4, [], 1), null);
});

test("board: follows renames, moves and deletions, and a board brought by a sync", async () => {
  const p = await vault();
  const s = new B.BoardStore(p);
  await s.init();
  s.add(["Idee/Faro.md", "Idee/Lista.md", "Racconti/A.md"]);
  s.togglePin("Idee/Lista.md");
  await s.changed({ type: "renamed", from: "Idee/Lista.md", path: "Idee/Spesa.md" });
  await s.changed({ type: "renamed", from: "Idee", path: "Ideas" });
  assert.deepEqual(s.data, { files: ["Ideas/Faro.md", "Ideas/Spesa.md", "Racconti/A.md"], pinned: ["Ideas/Spesa.md"] });
  await s.changed({ type: "renamed", from: "Racconti/A.md", path: "_trash/Racconti/A.md" });
  assert.deepEqual(s.data.files, ["Ideas/Faro.md", "Ideas/Spesa.md"], "moved to the trash: off the board");
  s.add(["Racconti/A.md"]);
  s.arrange(["Ideas/Faro.md", "Ideas/Spesa.md", "Racconti/A.md"], ["Ideas/Spesa.md"]);
  await s.changed({ type: "deleted", path: "Racconti" });
  assert.deepEqual(s.data.files, ["Ideas/Faro.md", "Ideas/Spesa.md"]);
  await s.settled();
  // its own write, reported back by the watcher, changes nothing
  let told = 0;
  s.onChange(() => told++);
  await s.changed({ type: "modified", path: B.BOARD_FILE });
  assert.equal(told, 0);
  // another device's board
  await p.write("Ideas/Faro.md", "faro");
  await p.write(B.BOARD_FILE, B.boardText({ files: ["Ideas/Faro.md", "Missing.md"], pinned: ["Ideas/Faro.md"] }));
  await s.changed({ type: "modified", path: B.BOARD_FILE });
  assert.equal(told, 1);
  assert.deepEqual(s.data, { files: ["Ideas/Faro.md"], pinned: ["Ideas/Faro.md"] });
});

test("board: a card's text", () => {
  assert.equal(B.cardText("---\ntags: [a]\n---\n# Il faro\n\nUn faro.\n", "Il faro"), "Un faro.");
  assert.equal(B.cardText("## Altro titolo\ntesto", "Il faro"), "## Altro titolo\ntesto");
  assert.equal(B.cardText("   \n", "x"), "");
  const long = Array.from({ length: 60 }, (_, i) => `Riga numero ${i} del testo.`).join("\n");
  const cut = B.cardText(long, "x");
  assert.ok(cut.length <= 700 && cut.endsWith("del testo."));
});

test("board: a card's blocks, without HTML", () => {
  const md = "## Scena\nLei **entra** nel [[Personaggi/Anna|faro]] e\nguarda il *mare*.\n\n- [ ] pane\n- [x] latte\n  - burro\n1. uno\n> [!note] Una nota\n%%nascosto%%\n![[foto.png]]\n---\n```\ncodice\n```";
  assert.deepEqual(B.cardBlocks(md), [
    { kind: "h", text: "Scena" },
    { kind: "p", text: "Lei entra nel faro e guarda il mare." },
    { kind: "task", text: "pane", done: false, depth: 0 },
    { kind: "task", text: "latte", done: true, depth: 0 },
    { kind: "li", text: "burro", depth: 1 },
    { kind: "li", text: "uno", depth: 0 },
    { kind: "quote", text: "Una nota" },
    { kind: "p", text: "codice" },
  ]);
  assert.equal(B.plainLine("[[Il faro#Inizio]] e [link](http://x) con `code` e snake_case_name"), "Il faro e link con code e snake_case_name");
});
