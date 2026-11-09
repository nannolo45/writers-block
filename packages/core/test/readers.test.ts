import assert from "node:assert/strict";
import { test } from "node:test";
import { counts, hiddenRanges, readerText, wordCount } from "../src/readers";

// The fixture vault's story note: Story Planner 2 marks, a crossed-out block, a block not written yet,
// set-aside text below "extra".
const STORY = `---
tags: [racconto]
---
%% sp:b1k · La luce %%
Alle sei il guardiano sale le scale.

%% sp:b2x crossed · Il bollettino %%
%%
La radio gracchia un bollettino.
%%

%% sp:/ %%
Il mare è calmo.

%% sp:i4 · La boa %%

%% sp:extra · Below: set aside and branches, not part of the story %%

%% sp:x5 aside · Il cane %%
%%
Il cane abbaia.
%%
`;

test("a story note reads as its story: marks, crossed-out and set-aside text, properties gone", () => {
  assert.equal(readerText(STORY), "Alle sei il guardiano sale le scale.\n\nIl mare è calmo.");
  assert.equal(wordCount(STORY), 11);
});

test("the hidden parts are found in order, with their kinds", () => {
  const h = hiddenRanges(STORY);
  assert.equal(h[0].kind, "properties");
  assert.equal(STORY.slice(h[0].from, h[0].to), "---\ntags: [racconto]\n---\n");
  assert.equal(h.at(-1)!.kind, "extra");
  assert.ok(STORY.slice(h.at(-1)!.from).startsWith("%% sp:extra"));
  for (let i = 1; i < h.length; i++) assert.ok(h[i].from >= h[i - 1].to, "no overlap");
});

test("a <!-- --> body holding %% is hidden whole (Note Export's old rule cut it in two)", () => {
  const t = "Prima.\n\n%% sp:a crossed · X %%\n<!--\nHe wrote 50%% of it.\n-->\n\nDopo.";
  assert.equal(readerText(t), "Prima.\n\nDopo.");
});

test("a comment spanning lines is hidden (spelling's old rule only knew one-line comments)", () => {
  assert.equal(readerText("Uno.\n%%\nnascosto\nsu più righe\n%%\nDue."), "Uno.\n\nDue.");
  assert.equal(readerText("Uno %%inline%% due."), "Uno  due.");
});

test("a comment never closed hides the rest of the note, as in Obsidian", () => {
  assert.equal(readerText("Visibile.\n\n%% non chiuso\nancora nascosto"), "Visibile.");
});

test("%% inside code is text, not a comment", () => {
  const t = "Usa `%%` così.\n\n```\n%% non è un commento\n```\n\nFine %%nascosto%%.";
  assert.equal(readerText(t), "Usa `%%` così.\n\n```\n%% non è un commento\n```\n\nFine .");
});

test("words: Italian elisions, accents, numbers, links and addresses counted as a reader would", () => {
  assert.equal(wordCount("L'acqua è più fredda dell’anno scorso."), 6);
  assert.equal(wordCount("Il 3 novembre, alle 18.30, partì."), 6);
  assert.equal(wordCount("Vedi [[Il faro|il racconto]] e [la nota](Racconti/nota.md)."), 6);
  assert.equal(wordCount("Sito: https://example.com/a/b qui."), 3);
  assert.equal(wordCount("# Titolo\n\n**Grassetto** e *corsivo*.\n\n- uno\n- due"), 6);
  assert.equal(wordCount(""), 0);
});

test("characters and paragraphs", () => {
  const c = counts("# Il faro\n\nAlle sei.\n\n%% nota %%\n\nIl **mare**.");
  assert.equal(c.words, 6);
  assert.equal(c.paragraphs, 3);
  assert.equal(c.characters, "Il faroAlle sei.Il mare.".length);
});

test("a properties block is only the one at the very top", () => {
  assert.equal(readerText("Testo\n---\nnon proprietà\n---"), "Testo\n---\nnon proprietà\n---");
  assert.equal(readerText("---\na: 1\n---"), "");
});
