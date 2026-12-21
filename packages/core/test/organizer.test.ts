// File Organizer 2.30.1 in the core (Phase 4). The plugin had no automatic tests; these check what he relies on, on
// files shaped exactly as the plugin writes them: his own order, unplaced items after it, per-folder sorting
// (a folder counts as the newest note inside it), tags with a hierarchy, filters, moving items (with the name clash
// and "a folder can't go inside itself" refusals), looks that follow renames, undo and redo, the Recent log of several
// devices, and two devices writing different folders' files.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryPlatform, org, type Entry } from "../src/index";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** A store over a memory vault whose tree is read again after each change, as the app's file list does. */
async function setup(files: Record<string, string>, device = "laptop") {
  const p = new MemoryPlatform(device, files);
  let entries: Entry[] = await p.list();
  let tree = new org.Tree(entries);
  const refresh = async () => {
    entries = await p.list();
    tree = new org.Tree(entries);
  };
  const store = new org.OrganizerStore(p, () => tree, async (from, to) => {
    const r = await p.rename(from, to);
    await refresh();
    return r;
  });
  const said: string[] = [];
  store.say = (t) => said.push(t);
  await store.load();
  return { p, store, said, refresh, tree: () => tree };
}
const names = (s: org.OrganizerStore, t: () => org.Tree, dir: string, sorts?: org.SortSpec[]) => s.ordered(t().get(dir)!, sorts).map((n) => n.name);

const dirFile = (rec: org.DirRec) => org.serializeDir(rec);

test("organizer: the plugin's files are read as written; old versions too", () => {
  const rec: org.DirRec = { path: "Racconti", order: ["Il faro.md", "La boa.md"], items: { "Il faro.md": { tags: ["draft", "sea"], icon: "🌊", bold: true, star: true } }, sort: { key: "modified", desc: true } };
  const back = org.parseDir(dirFile(rec))!;
  assert.deepEqual(back.order, rec.order);
  assert.deepEqual(back.items["Il faro.md"], { tags: ["draft", "sea"], cat: "draft", icon: "🌊", bold: true, star: true });
  assert.deepEqual(back.sort, { key: "modified", desc: true });
  // version 1: one colour did both the name and the bar; one category instead of tags; "bar: false" meant no bar
  const old = "```json\n" + JSON.stringify({ path: "/", order: [], items: { a: { color: "#e5534b", cat: "done" }, b: { bar: false } } }) + "\n```";
  const o = org.parseDir(old)!;
  assert.deepEqual(o.items.a, { color: "#e5534b", tags: ["done"], cat: "done", barColor: "#e5534b" });
  assert.deepEqual(o.items.b, { barColor: "none" });
  assert.equal(org.parseDir("no data here"), null);
  // backticks in a name never break the block
  assert.ok(!org.serializeDir({ path: "/", order: ["a`b.md"], items: {} }).includes("a`b"));
  assert.deepEqual(org.parseDir(org.serializeDir({ path: "/", order: ["a`b.md"], items: {} }))!.order, ["a`b.md"]);
});

test("organizer: his own order first, then what he has not placed (folders first, numbers by value)", async () => {
  const { store, tree } = await setup({
    "Racconti/Il faro.md": "",
    "Racconti/La boa.md": "",
    "Racconti/Capitolo 10.md": "",
    "Racconti/Capitolo 2.md": "",
    "Racconti/Bozze/x.md": "",
    "_organizer/dirs/Racconti.md": dirFile({ path: "Racconti", order: ["La boa.md", "Il faro.md"], items: {} }),
  });
  assert.deepEqual(names(store, tree, "Racconti"), ["La boa.md", "Il faro.md", "Bozze", "Capitolo 2.md", "Capitolo 10.md"]);
  // the data folder is never a row
  assert.deepEqual(names(store, tree, "/"), ["Racconti"]);
});

test("organizer: sorting a folder by name, created, modified (a folder counts as its newest note) and by tag", async () => {
  const { p, store, tree, refresh } = await setup({});
  let t = 1000;
  (p as any).clock = () => t;
  const at = async (path: string, time: number) => {
    t = time;
    await p.write(path, "x");
  };
  await at("V/b.md", 3000);
  await at("V/a.md", 1000);
  await at("V/Sub/new.md", 9000);
  await at("V/c.md", 5000);
  await refresh();
  assert.deepEqual(names(store, tree, "V", [{ key: "name", desc: false }]), ["a.md", "b.md", "c.md", "Sub"]);
  assert.deepEqual(names(store, tree, "V", [{ key: "name", desc: true }]), ["Sub", "c.md", "b.md", "a.md"]);
  assert.deepEqual(names(store, tree, "V", [{ key: "modified", desc: true }]), ["Sub", "c.md", "b.md", "a.md"]);
  assert.deepEqual(names(store, tree, "V", [{ key: "created", desc: false }]), ["a.md", "b.md", "c.md", "Sub"]);
  // "Last modified" follows the rules (the Recent log), not the file's own time, when it is set
  store.editedAt = (path, mtime) => (path === "V/a.md" ? 99999 : mtime);
  store.invalidateDates();
  assert.deepEqual(names(store, tree, "V", [{ key: "modified", desc: true }]), ["a.md", "Sub", "c.md", "b.md"]);
  store.editedAt = undefined;
  // grouped by tag, in the order of the tag list; ties broken by the next level, untagged last
  store.setLook("V/c.md", { tags: ["important"] });
  store.setLook("V/a.md", { tags: ["done"] });
  store.setLook("V/b.md", { tags: ["important"] });
  assert.deepEqual(names(store, tree, "V", [{ key: "tags", desc: false }, { key: "name", desc: true }]), ["c.md", "b.md", "a.md", "Sub"]);
  // a folder set to sort itself keeps doing so; leaving it for Custom keeps the order shown at that moment
  store.setSort("V", { key: "name", desc: true });
  assert.equal(org.badge(store.dirs.get("V")!.sort), "Z–A");
  assert.deepEqual(names(store, tree, "V"), ["Sub", "c.md", "b.md", "a.md"]);
  store.setSort("V", { key: "manual", desc: false });
  assert.deepEqual(store.dirs.get("V")!.order, ["Sub", "c.md", "b.md", "a.md"]);
  assert.equal(store.mode("V"), "custom");
});

test("organizer: moving items: within a folder, into another, refusals, and a sorted folder turning Custom", async () => {
  const { p, store, tree, said } = await setup({ "A/one.md": "1", "A/two.md": "2", "A/three.md": "3", "B/one.md": "b", "B/x.md": "" });
  store.place("three.md", "A", 0);
  assert.deepEqual(names(store, tree, "A"), ["three.md", "one.md", "two.md"]);
  // into another folder at a place, with its look
  store.setLook("A/two.md", { icon: "★", tags: ["active"] });
  assert.ok(await store.moveItem(tree().get("A/two.md")!, "B", 1));
  assert.equal(await p.read("B/two.md"), "2");
  assert.deepEqual(names(store, tree, "B"), ["one.md", "two.md", "x.md"]);
  assert.deepEqual(store.look("B/two.md"), { icon: "★", tags: ["active"], cat: "active" });
  assert.deepEqual(store.look("A/two.md"), {});
  // a name already there: refused, nothing moved
  assert.equal(await store.moveItem(tree().get("A/one.md")!, "B", 0), false);
  assert.match(said.at(-1)!, /already an item named “one.md”/);
  assert.equal(await p.read("A/one.md"), "1");
  // a folder into itself
  assert.equal(await store.moveItem(tree().get("A")!, "A", 0), false);
  assert.equal(said.at(-1), "A folder can't go inside itself.");
  // dragging within a folder that sorts itself switches it to his own order, and says so
  store.setSort("B", { key: "name", desc: false });
  assert.ok(await store.moveItem(tree().get("B/x.md")!, "B", 0));
  assert.equal(store.mode("B"), "custom");
  assert.equal(said.at(-1), "This folder now uses your own (Custom) order.");
  assert.deepEqual(names(store, tree, "B"), ["x.md", "one.md", "two.md"]);
});

test("organizer: several items move together, in the order shown; what is inside a chosen folder goes with it", async () => {
  const { p, store, tree } = await setup({ "A/a.md": "", "A/b.md": "", "A/F/in.md": "", "B/z.md": "" });
  store.place("b.md", "A", 0);
  const pick = ["A/a.md", "A/b.md", "A/F", "A/F/in.md"].map((x) => tree().get(x)!);
  assert.ok(await store.moveItems(pick, "B", 0));
  assert.deepEqual(names(store, tree, "B").slice(0, 3), ["b.md", "F", "a.md"]); // as the list showed them in A
  assert.ok(await p.stat("B/F/in.md"));
  assert.equal(await p.stat("A/a.md"), null);
});

test("organizer: looks follow renames and moves made outside the organizer; a renamed folder's records follow", async () => {
  const { store, said } = await setup({ "Racconti/Il faro.md": "", "Racconti/Bozze/a.md": "" });
  store.setLook("Racconti/Il faro.md", { star: true });
  store.place("Il faro.md", "Racconti", 0);
  store.place("a.md", "Racconti/Bozze", 0);
  store.handleRename("Racconti/Il faro (rivisto).md", "Racconti/Il faro.md", false);
  assert.deepEqual(store.look("Racconti/Il faro (rivisto).md"), { star: true });
  assert.ok(store.dirs.get("Racconti")!.order.includes("Il faro (rivisto).md"));
  store.handleRename("Storie/Bozze", "Racconti/Bozze", true);
  assert.ok(store.dirs.get("Storie/Bozze"));
  assert.equal(store.dirs.get("Racconti/Bozze"), undefined);
  store.handleDelete("Racconti/Il faro (rivisto).md", false);
  assert.deepEqual(store.look("Racconti/Il faro (rivisto).md"), {});
  assert.deepEqual(store.starred(), []);
  assert.deepEqual(said, []);
});

test("organizer: tags: a hierarchy, membership through folders and parents, filters any / all / no tag", async () => {
  const { store } = await setup({ "Racconti/Il faro.md": "", "Racconti/La boa.md": "", "Poesie/Mare.md": "" });
  const draft = store.createTag("Status/Draft")!;
  const status = store.parentOf(draft.id)!;
  assert.equal(status.name, "Status");
  assert.equal(store.tagPath(draft.id), "Status / Draft");
  assert.equal(store.createTag("status/draft")!.id, draft.id, "the same names find the same tag");
  store.setLook("Racconti", { tags: ["done"] });
  store.setLook("Racconti/Il faro.md", { tags: [draft.id] });
  assert.deepEqual([...store.memberTags("Racconti/Il faro.md")].sort(), [draft.id, status.id, "done"].sort());
  const m = (f: Partial<org.ViewFilter>) => org.matcher(store, { tags: [], mode: "any", text: "", ...f });
  assert.equal(m({ tags: [status.id] })("Racconti/Il faro.md"), true);
  assert.equal(m({ tags: [status.id] })("Racconti/La boa.md"), false);
  assert.equal(m({ tags: [status.id, "done"], mode: "all" })("Racconti/Il faro.md"), true);
  assert.equal(m({ tags: [status.id, "done"], mode: "all" })("Racconti/La boa.md"), false);
  assert.equal(m({ tags: [org.NO_TAG] })("Poesie/Mare.md"), true);
  assert.equal(m({ text: "racc faro" })("Racconti/Il faro.md"), true);
  assert.equal(m({ text: "racc boa" })("Racconti/Il faro.md"), false);
  // the item shows its own tag (the first with a colour, or else its first); a folder passes its own down only when set to
  assert.equal(store.effective("Racconti/Il faro.md").cat?.id, draft.id);
  // 0.26.2: the app's default passes a folder's tag to everything inside; the plugin's (nothing) is a setting
  assert.equal(store.effective("Racconti/La boa.md").cat?.id, "done");
  store.defaultExtend = "none";
  assert.equal(store.effective("Racconti/La boa.md").cat, null);
  store.category("done")!.extend = "direct";
  assert.deepEqual([store.effective("Racconti/La boa.md").cat?.id, store.effective("Racconti/La boa.md").inherited], ["done", true]);
  // deleting a tag moves the ones inside it up; a tag cannot go inside itself
  assert.equal(store.moveTag(status.id, draft.id, 0), false);
  store.deleteTag(status.id);
  assert.equal(store.parentOf(draft.id), null);
  assert.deepEqual(store.tagsOf("Racconti/Il faro.md"), [draft.id]);
});

test("organizer: written to the vault in the plugin's files, read back by another device; tags merged, not lost", async () => {
  const a = await setup({ "Racconti/Il faro.md": "", "Racconti/La boa.md": "" }, "laptop");
  a.store.place("La boa.md", "Racconti", 0);
  a.store.setLook("Racconti/Il faro.md", { star: true, color: "#5b8def" });
  a.store.createTag("Seen by the phone");
  await a.store.flush();
  const files = Object.fromEntries(await Promise.all((await a.p.list()).filter((e) => e.kind === "file").map(async (e) => [e.path, (await a.p.read(e.path))!])));
  assert.ok(files["_organizer/dirs/Racconti.md"].startsWith("# Order and looks\n"));
  assert.ok(files["_organizer/_categories.md"].includes("Seen by the phone"));
  const b = await setup(files, "phone");
  assert.deepEqual(names(b.store, b.tree, "Racconti"), ["La boa.md", "Il faro.md"]);
  assert.deepEqual(b.store.look("Racconti/Il faro.md"), { star: true, color: "#5b8def" });
  // the phone adds a tag while the laptop adds another; the laptop's next save keeps the phone's
  b.store.createTag("From the phone");
  await b.store.flush();
  await a.p.write("_organizer/_categories.md", (await b.p.read("_organizer/_categories.md"))!);
  a.store.createTag("From the laptop");
  await a.store.flush();
  const cats = org.parseCats((await a.p.read("_organizer/_categories.md"))!)!.map((c) => c.name);
  assert.ok(cats.includes("From the phone") && cats.includes("From the laptop"), cats.join(", "));
  // an empty record is removed rather than written
  a.store.resetOrder("Racconti");
  a.store.clearLook("Racconti/Il faro.md");
  await a.store.flush();
  await wait(5);
  assert.equal(await a.p.read("_organizer/dirs/Racconti.md"), null);
});

test("organizer: undo and redo, of a look and of a move (the file goes back)", async () => {
  const { p, store, tree } = await setup({ "A/n.md": "n", "B/m.md": "" });
  const h = new org.History(store);
  store.history = h;
  h.reset();
  store.setLook("A/n.md", { bold: true });
  await wait(700);
  assert.ok(h.canUndo());
  await h.undo();
  assert.deepEqual(store.look("A/n.md"), {});
  await h.redo();
  assert.deepEqual(store.look("A/n.md"), { bold: true });
  await store.moveItem(tree().get("A/n.md")!, "B", 0);
  assert.equal(await p.read("B/n.md"), "n");
  await h.undo();
  assert.equal(await p.read("A/n.md"), "n");
  assert.equal(await p.read("B/n.md"), null);
  assert.deepEqual(store.look("A/n.md"), { bold: true });
});

test("organizer: Recent: rules joined by and / or; every device's log read; hidden and gone notes left out", async () => {
  assert.equal(org.matchTime({ e: 5, o: 9 }, [{ kind: "edit", join: "or" }]), 5);
  assert.equal(org.matchTime({ o: 9 }, [{ kind: "edit", join: "or" }]), 0);
  assert.equal(org.matchTime({ o: 9 }, [{ kind: "open", join: "or" }, { kind: "edit", join: "or" }]), 9);
  assert.equal(org.matchTime({ o: 9 }, [{ kind: "open", join: "or" }, { kind: "edit", join: "and" }]), 0);
  assert.deepEqual(org.rulesOf({ mode: "open" }).map((r) => r.kind), ["open", "edit"]);
  assert.deepEqual(org.modifiedRules({}), [{ kind: "edit", join: "or" }]);
  const other = "# Recent notes\n\n```json\n" + JSON.stringify({ format: 1, device: "k3x9", files: { "Poesie/Mare.md": { e: 5000 }, "Gone.md": { e: 9000 }, "_versions/x.md": { e: 9999 } } }) + "\n```\n";
  const p = new MemoryPlatform("phone", { "Poesie/Mare.md": "", "Racconti/Il faro.md": "", "_organizer/recent/k3x9.md": other });
  const log = new org.RecentLog(p, undefined, (path) => path !== "Gone.md");
  await log.load();
  const T = 1_780_000_000_000;
  log.record("Racconti/Il faro.md", "edit", T);
  log.record("Racconti/Il faro.md", "edit", T + 8000); // within 15 s: once is plenty
  const rules = [{ kind: "edit" as const, join: "or" as const }];
  assert.deepEqual(log.list(10, rules), [{ path: "Racconti/Il faro.md", at: T }, { path: "Poesie/Mare.md", at: 5000 }]);
  await log.flush();
  const mine = (await p.read("_organizer/recent/phone.md"))!;
  assert.ok(mine.includes('"Racconti/Il faro.md"') && mine.startsWith("# Recent notes"));
  log.onRename("Storie/Il faro.md", "Racconti/Il faro.md");
  assert.equal(log.atOf("Storie/Il faro.md", "edit"), T);
});

test("organizer: with nothing arranged, the toolbar shows New note, New folder, List or grid and View", () => {
  const t = org.resolveToolbar(undefined);
  assert.deepEqual(org.rowsOf(t).flat().map((b) => b.id), ["note", "folder", "grid", "view"]);
  assert.equal(t.length, org.BUTTONS.length);
});

test("organizer: the toolbar keeps his arrangement and adds new buttons at the end", () => {
  const saved: org.ToolbarItem[] = [{ id: "sort", on: true, size: "l" }, { id: "note", on: false, size: "s" }, { id: "gone", on: true, size: "s" }];
  const t = org.resolveToolbar(saved);
  assert.deepEqual(t.slice(0, 2), [{ id: "sort", on: true, size: "l" }, { id: "note", on: false, size: "s" }]);
  assert.equal(t.length, org.BUTTONS.length);
  assert.equal(t.find((x) => x.id === "undo")!.on, true);
  assert.equal(t.find((x) => x.id === "tags")!.on, false);
  assert.deepEqual(org.rowsOf(org.defaultToolbar()).map((r) => r.length), [10, 2].map((n, i) => (i === 0 ? org.BUTTONS.findIndex((b) => b.id === "undo") : org.BUTTONS.length - org.BUTTONS.findIndex((b) => b.id === "undo"))));
});
