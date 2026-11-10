import assert from "node:assert/strict";
import { test } from "node:test";
import { MemoryPlatform } from "../src/memory";
import { MemoryIndex, parseNote, planTagMove, removeTags } from "../src/links";
import { bibleEntries, bibleFolder, entryTemplate, mentionsByEntry, namesOf, withoutEntry } from "../src/works/bible";

test("the bible: entries from the folder, matched with the plan by name or alias; names without an entry", () => {
  assert.equal(bibleFolder({ path: "Romanzo", folder: true }), "Romanzo/Bible");
  assert.equal(bibleFolder({ path: "Racconti/Il faro.md", folder: false }), null);
  assert.equal(bibleFolder({ path: "Romanzo", folder: true, data: { bible: "Personaggi/" } }), "Personaggi");
  const notes = [
    { path: "Romanzo/Bible/People/Anna.md", aliases: ["Annie", "la sorella"] },
    { path: "Romanzo/Bible/Places/Il faro.md", aliases: [] },
    { path: "Romanzo/Bible/Note.md", aliases: [] },
    { path: "Romanzo/Capitolo 1.md", aliases: [] },
  ];
  const plan = [
    { kind: "character" as const, id: "c1", name: "annie" },
    { kind: "character" as const, id: "c2", name: "Giovanni" },
    { kind: "place" as const, id: "p1", name: "Il Faro" },
  ];
  const e = bibleEntries("Romanzo/Bible", notes, plan);
  assert.deepEqual(e.map((x) => [x.group, x.name, x.plan?.id ?? null]), [["", "Note", null], ["People", "Anna", "c1"], ["Places", "Il faro", "p1"]]);
  assert.deepEqual(withoutEntry(e, plan).map((p) => p.name), ["Giovanni"]);
  assert.equal(namesOf(e)[0].name, "la sorella", "longest first");
  assert.match(entryTemplate("Giovanni", { wants: "partire" }), /aliases: \[\]\n---\n# Giovanni\n\n- Wants: partire/);
});

test("the bible: mentions by entry from the index, whole words, the longest name winning", async () => {
  const p = new MemoryPlatform("t", {
    "Romanzo/Bible/Anna.md": "---\naliases: [Anna Rossi, la sorella]\n---\nAnna, la sorella.",
    "Romanzo/Bible/Rossi.md": "I Rossi.",
    "Romanzo/Capitolo 1.md": "Anna Rossi arriva. Annalisa no. Poi la sorella ride.\n%% Anna nascosta %%",
    "Romanzo/Capitolo 2.md": "Il signor Rossi e ANNA.",
    "Altro.md": "Anna fuori dal romanzo.",
  });
  const idx = new MemoryIndex(p);
  await idx.refresh();
  const names = await idx.names();
  const entries = bibleEntries("Romanzo/Bible", names.notes);
  const found = await idx.mentions(namesOf(entries).map((n) => n.name), "Romanzo");
  const by = mentionsByEntry(entries, found);
  const anna = by.get("Romanzo/Bible/Anna.md")!;
  assert.deepEqual(anna.map((m) => [m.path, m.from]), [
    ["Romanzo/Capitolo 1.md", 0],
    ["Romanzo/Capitolo 1.md", 36],
    ["Romanzo/Capitolo 2.md", 18],
  ]);
  // "Rossi" inside "Anna Rossi" belongs to Anna; the one in chapter 2 to the Rossi entry
  assert.deepEqual(by.get("Romanzo/Bible/Rossi.md")!.map((m) => m.path), ["Romanzo/Capitolo 2.md"]);
});

test("#tags into tags: which notes get which tag; the text without them, line by line", () => {
  const a = "Il mare #mare oggi.\n#notte/stelle #Mare\nfine";
  const b = "Solo #mare";
  const plan = planTagMove(
    [
      { path: "a.md", text: a, tags: parseNote(a).tags },
      { path: "b.md", text: b, tags: parseNote(b).tags },
    ],
    true,
  );
  assert.deepEqual(plan.tags, [{ tag: "mare", paths: ["a.md", "b.md"] }, { tag: "notte/stelle", paths: ["a.md"] }]);
  assert.equal(plan.edits[0].text, "Il mare oggi.\n\nfine");
  assert.deepEqual(plan.edits[0].lines, [[0, "Il mare #mare oggi.", "Il mare oggi."], [1, "#notte/stelle #Mare", ""]]);
  assert.equal(plan.edits[1].text, "Solo");
  assert.equal(planTagMove([{ path: "a.md", text: a, tags: parseNote(a).tags }], false).edits.length, 0);
  // a tag changed since the index read it is left alone
  assert.equal(removeTags("x #y", [{ tag: "z", from: 2, to: 4, line: 0 }]), "x #y");
});
