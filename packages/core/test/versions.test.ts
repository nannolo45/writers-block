// What the app adds to Note Versions' files: changing, removing and moving versions with their note, and automatic
// versions after a break (the note as it was before the author came back to it).
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryPlatform, AutoVersions, addVersion, listVersions, updateVersion, removeVersion, moveVersions, readVersion, spanText, parseVersion, versionDir } from "../src/index";

const DAY = 86_400_000;

test("versions: rename, describe, star and change the text of a version; the file stays the plugin's", async () => {
  const p = new MemoryPlatform();
  const a = await addVersion(p, "a.md", "V1", "", "one");
  await addVersion(p, "a.md", "Draft", "", "two");
  const v = await updateVersion(p, "a.md", a.id, { name: "Draft", note: "the first try", star: true });
  assert.equal(v!.name, "Draft (1)"); // a name no other version has
  const back = await readVersion(p, "a.md", a.id);
  assert.equal(back!.note, "the first try");
  assert.equal(back!.star, true);
  assert.equal(back!.content, "one");
  const raw = await p.read(`${versionDir("a.md")}/${a.id}.md`);
  assert.equal(parseVersion(raw!)!.name, "Draft (1)");
  await updateVersion(p, "a.md", a.id, { star: false });
  assert.equal((await readVersion(p, "a.md", a.id))!.star, undefined);
  assert.equal(await updateVersion(p, "a.md", "gone", { name: "x" }), null);
});

test("versions: a removed version goes to the trash", async () => {
  const p = new MemoryPlatform();
  const a = await addVersion(p, "a.md", "V1", "", "one");
  await removeVersion(p, "a.md", a.id);
  assert.deepEqual(await listVersions(p, "a.md"), []);
  assert.ok((await p.list("_trash", true)).some((e) => e.path.endsWith(`${a.id}.md`)));
});

test("versions: a note's versions follow it when the app renames it, unless the new name has its own", async () => {
  const p = new MemoryPlatform();
  await addVersion(p, "Racconti/Il faro.md", "V1", "", "one");
  assert.equal(await moveVersions(p, "Racconti/Il faro.md", "Racconti/La lanterna.md"), true);
  assert.equal((await listVersions(p, "Racconti/La lanterna.md")).length, 1);
  assert.equal((await listVersions(p, "Racconti/Il faro.md")).length, 0);
  await addVersion(p, "b.md", "V1", "", "b");
  await addVersion(p, "c.md", "V1", "", "c");
  assert.equal(await moveVersions(p, "b.md", "c.md"), false);
  assert.equal(await moveVersions(p, "none.md", "other.md"), false);
});

test("versions: the length of a pause in words", () => {
  assert.equal(spanText(5 * 60_000), "5 minutes");
  assert.equal(spanText(70 * 60_000), "an hour");
  assert.equal(spanText(5 * 3_600_000), "5 hours");
  assert.equal(spanText(DAY), "a day");
  assert.equal(spanText(3 * DAY), "3 days");
});

test("versions: automatic: coming back after a break keeps the text from before; working on writes nothing", async () => {
  const p = new MemoryPlatform();
  let now = 10 * DAY;
  const auto = new AutoVersions(p, () => DAY, () => now);
  auto.opened("a.md", "Old text.", now - 3 * DAY);
  const v = await auto.edited("a.md", "Old text. New");
  assert.equal(v!.name, "V1");
  assert.equal(v!.content, "Old text.");
  assert.match(v!.note, /after 3 days/);
  now += 60_000;
  assert.equal(await auto.edited("a.md", "Old text. Newer"), null); // still working
  now += 2 * DAY;
  const w = await auto.edited("a.md", "Old text. Newer, after two days");
  assert.equal(w!.name, "V2");
  assert.equal(w!.content, "Old text. Newer");
  assert.equal((await listVersions(p, "a.md")).length, 2);
});

test("versions: automatic: nothing when a version already holds that text, when it is off, or for a new note", async () => {
  const p = new MemoryPlatform();
  let now = 10 * DAY;
  await addVersion(p, "a.md", "Draft 3", "", "Kept.");
  const auto = new AutoVersions(p, () => DAY, () => now);
  auto.opened("a.md", "Kept.", now - 5 * DAY);
  assert.equal(await auto.edited("a.md", "Kept. More"), null);
  now += 3 * DAY;
  const v = await auto.edited("a.md", "Kept. More and more");
  assert.equal(v!.name, "Draft 4"); // the next name after the newest
  const off = new AutoVersions(p, () => 0, () => now);
  off.opened("b.md", "B", 0);
  assert.equal(await off.edited("b.md", "B2"), null);
  const fresh = new AutoVersions(p, () => DAY, () => now);
  fresh.opened("c.md", "", 0);
  assert.equal(await fresh.edited("c.md", "first words"), null); // an empty note is not worth keeping
});

test("versions: automatic: a renamed note keeps its place", async () => {
  const p = new MemoryPlatform();
  const now = 10 * DAY;
  const auto = new AutoVersions(p, () => DAY, () => now);
  auto.opened("a.md", "Before.", now - 2 * DAY);
  auto.moved("a.md", "Folder/b.md");
  assert.equal((await auto.edited("Folder/b.md", "Before. After"))!.content, "Before.");
});
