import assert from "node:assert/strict";
import { test } from "node:test";
import { MemoryPlatform } from "../src/memory";
import { checkPath, isHidden, nameOf, parentOf } from "../src/platform";

test("paths: parent, name, hidden", () => {
  assert.equal(parentOf("Racconti/Il faro/La luce.md"), "Racconti/Il faro");
  assert.equal(parentOf("nota.md"), "");
  assert.equal(nameOf("Racconti/Il faro.md"), "Il faro.md");
  assert.ok(isHidden("_versions/Racconti/x.md"));
  assert.ok(isHidden(".obsidian/app.json"));
  assert.ok(!isHidden("Racconti/Il faro.md"));
});

test("paths: only vault paths are accepted", () => {
  for (const bad of ["", "/abs.md", "a//b.md", "../up.md", "a/./b.md", "a\\b.md", "folder/"]) assert.throws(() => checkPath(bad), /Not a vault path/);
  assert.equal(checkPath("Perché sì/È qui？.md"), "Perché sì/È qui？.md");
});

test("write, read and list, with folders made as needed", async () => {
  const v = new MemoryPlatform("laptop");
  await v.write("Racconti/Il faro/La luce.md", "Alle sei il guardiano sale");
  assert.equal(await v.read("Racconti/Il faro/La luce.md"), "Alle sei il guardiano sale");
  assert.equal(await v.read("Racconti/nothing.md"), null);
  const all = await v.list();
  assert.deepEqual(all.map((e) => `${e.kind}:${e.path}`), ["folder:Racconti", "folder:Racconti/Il faro", "file:Racconti/Il faro/La luce.md"]);
  assert.deepEqual((await v.list("Racconti", false)).map((e) => e.path), ["Racconti/Il faro"]);
});

test("every write keeps what was there before (the history)", async () => {
  const v = new MemoryPlatform("phone", { "a.md": "one" });
  await v.write("a.md", "two");
  await v.write("b.md", "new");
  assert.deepEqual(v.history, [
    { path: "a.md", before: "one" },
    { path: "b.md", before: null },
  ]);
});

test("a rename never overwrites", async () => {
  const v = new MemoryPlatform("laptop", { "a.md": "A", "b.md": "B" });
  await assert.rejects(v.rename("a.md", "b.md"), /Already exists/);
  assert.equal(await v.read("b.md"), "B");
  assert.equal(await v.rename("a.md", "c.md"), "c.md");
  assert.equal(await v.read("c.md"), "A");
  assert.equal(await v.read("a.md"), null);
});

test("renaming a folder moves everything inside it", async () => {
  const v = new MemoryPlatform("laptop", { "Romanzo/Cap 1.md": "1", "Romanzo/Parte 2/Cap 2.md": "2" });
  await v.rename("Romanzo", "Il romanzo");
  assert.deepEqual((await v.list()).map((e) => e.path), ["Il romanzo", "Il romanzo/Cap 1.md", "Il romanzo/Parte 2", "Il romanzo/Parte 2/Cap 2.md"]);
  await assert.rejects(v.rename("Il romanzo", "Il romanzo/dentro"), /into itself/);
});

test("deleting goes to the trash, under its own path, never over another trashed file", async () => {
  const v = new MemoryPlatform("phone", { "Racconti/x.md": "first" });
  assert.equal(await v.trash("Racconti/x.md"), "_trash/Racconti/x.md");
  await v.write("Racconti/x.md", "second");
  assert.equal(await v.trash("Racconti/x.md"), "_trash/Racconti/x (2).md");
  assert.equal(await v.read("_trash/Racconti/x.md"), "first");
  assert.equal(await v.read("_trash/Racconti/x (2).md"), "second");
  await assert.rejects(v.trash("_trash/Racconti/x.md"), /Already in the trash/);
});

test("changes are reported, from the app and from outside it", async () => {
  const v = new MemoryPlatform("laptop", { "a.md": "A" });
  const seen: string[] = [];
  const stop = v.watch((c) => seen.push(c.type === "renamed" ? `renamed:${c.from}→${c.path}` : `${c.type}:${c.path}`));
  await v.write("a.md", "A2");
  await v.write("b.md", "B");
  await v.rename("b.md", "c.md");
  await v.outside("d.md", "from Obsidian");
  await v.trash("c.md");
  stop();
  await v.write("e.md", "not seen");
  assert.deepEqual(seen, ["modified:a.md", "created:b.md", "renamed:b.md→c.md", "created:d.md", "renamed:c.md→_trash/c.md", "deleted:c.md"]);
});

test("bytes survive unchanged (images, exports)", async () => {
  const v = new MemoryPlatform();
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 255, 128]);
  await v.writeBytes("img/x.png", png);
  png[0] = 0; // the caller changing its own copy must not change the vault
  assert.deepEqual([...(await v.readBytes("img/x.png"))!], [0x89, 0x50, 0x4e, 0x47, 0, 255, 128]);
});

test("create never overwrites; mkdir makes folders", async () => {
  const v = new MemoryPlatform("laptop", { "Untitled.md": "a" });
  assert.equal(await v.create("Untitled.md", "b"), "Untitled (2).md");
  assert.equal(await v.read("Untitled.md"), "a");
  assert.equal(await v.mkdir("Racconti/Nuovi"), "Racconti/Nuovi");
  assert.deepEqual((await v.list()).map((e) => e.path), ["Racconti", "Racconti/Nuovi", "Untitled (2).md", "Untitled.md"]);
});

test("writing the same text again writes nothing", async () => {
  const v = new MemoryPlatform("laptop", { "a.md": "x" });
  await v.write("a.md", "x");
  assert.deepEqual(v.history, []);
});
