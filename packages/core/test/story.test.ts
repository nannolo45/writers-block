// Story Planner 2.0.0's store test (5 steps) and its story test (10 steps), case for case, on the core's
// MemoryPlatform instead of a pretend Obsidian; then what the app changes: version files that two devices can never
// both write, numbered by date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryPlatform, story as P, type Change } from "../src/index";

const M = P;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("story store: plan files, a sync from another device, renames, versions not read as plans", async () => {
  const v = new MemoryPlatform("laptop", { "Romanzi/G/Cap 1.md": "testo", "_planner/readme.md": "My notes." });
  const store = new P.PlanStore(v);
  await store.load();
  v.watch((c) => store.changed(c));

  const plan = { ...P.emptyPlan("Romanzi/G"), premise: "Giovanni resta.", blocks: [P.newBlock("a", "Cap 1", { note: "Romanzi/G/Cap 1.md", at: 0.1 })], order: ["a"] };
  await store.save(plan);
  assert.equal(P.fromFile((await v.read("_planner/Romanzi__G.md"))!)!.premise, "Giovanni resta.");
  assert.equal(await v.read("_planner/readme.md"), "My notes.");

  // the other device changes the plan; the sync writes it here
  await v.outside("_planner/Romanzi__G.md", P.toFile({ ...plan, premise: "Giovanni parte." }));
  await wait(350);
  assert.equal(store.get("Romanzi/G")!.premise, "Giovanni parte.");

  // a block's note renamed here: the plan follows, in memory and in the file
  await v.rename("Romanzi/G/Cap 1.md", "Romanzi/G/La stazione.md");
  await wait(50);
  assert.equal(store.get("Romanzi/G")!.blocks[0].note, "Romanzi/G/La stazione.md");
  assert.equal(P.fromFile((await v.read("_planner/Romanzi__G.md"))!)!.blocks[0].note, "Romanzi/G/La stazione.md");

  // the story's folder renamed: the plan and its file follow, no copy left behind
  await v.rename("Romanzi/G", "Romanzi/Giovanni e Annie");
  await wait(400);
  assert.equal(store.get("Romanzi/G"), null);
  const moved = store.get("Romanzi/Giovanni e Annie")!;
  assert.equal(moved.blocks[0].note, "Romanzi/Giovanni e Annie/La stazione.md");
  assert.ok(await v.read("_planner/Romanzi__Giovanni e Annie.md"));
  assert.equal(await v.read("_planner/Romanzi__G.md"), null);

  // versions below the planner folder are not plans, and are not read as plans; a fresh start reads the same
  await v.write("_planner/versions/Romanzi__G/G · v1 · x.md", '```json\n{"folder":"Romanzi/Elsewhere"}\n```');
  const again = new P.PlanStore(v);
  await again.load();
  assert.equal(again.all().length, 1);
  assert.equal(again.get("Romanzi/Giovanni e Annie")!.premise, "Giovanni parte.");
});

test("a short story in one note: blocks made from the text, moved, crossed out, set aside, branched, versioned, restored", async () => {
  const MS = "Racconti/Il faro.md";
  const v = new MemoryPlatform("laptop", { [MS]: "Alle sei il guardiano sale.\n\nLa radio gracchia.\n\nElena sulla scogliera.\n\nAlle undici la vede.\n" });
  const store = new P.PlanStore(v);
  await store.load();
  const notices: string[] = [];
  await store.save(P.emptyPlan(MS));
  const st = new P.Story(v, store, MS, (m) => notices.push(m));
  // as the app does: every change goes to the store and to the open story
  v.watch((c: Change) => {
    store.changed(c);
    if (c.type !== "deleted") void st.touched(c.path);
  });
  await st.load();
  const plan = () => store.get(MS)!;
  const text = async () => (await v.read(MS))!;

  // 1. no blocks yet: all the text is loose; one block per paragraph
  assert.equal(plan().blocks.length, 0);
  assert.equal(st.lead.split("\n\n").length, 4);
  await st.blocksFromParagraphs();
  assert.equal(plan().order.length, 4);
  assert.equal(M.parse(await text()).order.length, 4);
  assert.equal(M.readable(await text()).replace(/\s+/g, " "), "Alle sei il guardiano sale. La radio gracchia. Elena sulla scogliera. Alle undici la vede.");

  // 2. reorder on the board: the note is rewritten in the new order
  const [, b, c, d] = plan().order;
  await st.change((p) => P.moveInOrder(p, c, 0));
  assert.ok(M.readable(await text()).startsWith("Elena sulla scogliera."));

  // 3. cross out: the text stays in the note, hidden; the story reads without it; restore brings it back
  await st.change((p) => P.withBlock(p, b, { crossed: true }));
  assert.ok(!M.readable(await text()).includes("gracchia"));
  assert.ok((await text()).includes("La radio gracchia."));
  assert.equal(st.textOf(b), "La radio gracchia.");
  await st.change((p) => P.withBlock(p, b, { crossed: false }));
  assert.ok(M.readable(await text()).includes("gracchia"));

  // 4. set aside: it moves below the divider, hidden; put back: it returns
  await st.change((p) => P.setAside(p, d, 40, 40));
  assert.ok(!M.readable(await text()).includes("undici"));
  assert.ok((await text()).includes("aside"));
  await st.change((p) => P.putBack(p, d));
  assert.ok(M.readable(await text()).endsWith("Alle undici la vede."));

  // 5. a planned block (not written yet) has its mark in the note, where it will be written
  const idea = await st.addBlock("La boa", { at: 0.8, idea: "Nuota fino alla boa." }, 2);
  assert.ok((await text()).includes(`%% sp:${idea} · La boa %%`));
  assert.equal(plan().order[2], idea);

  // 6. written by hand in the editor under the mark: the block has text now, and nothing else moved
  await v.outside(MS, (await text()).replace(`%% sp:${idea} · La boa %%`, `%% sp:${idea} · La boa %%\nNuota fino alla boa, come lei.`));
  await wait(30);
  assert.equal(st.textOf(idea), "Nuota fino alla boa, come lei.");
  assert.equal(plan().order.length, 5);

  // 7. a mark added by hand (the editor command does this): a new block in the plan, in its place
  await v.outside(MS, (await text()).replace("Alle undici la vede.", "%% sp:zz9 · La barca %%\nAlle undici la vede."));
  await wait(30);
  assert.ok(plan().order.includes("zz9"));
  assert.equal(P.blockById(plan(), "zz9")!.title, "La barca");

  // 8. make a block from part of a block
  const first = plan().order[0];
  await v.outside(MS, (await text()).replace("Elena sulla scogliera.", "Elena sulla scogliera.\n\nIl vestito blu."));
  await wait(30);
  const nb = (await st.makeBlock({ kind: "body", id: first }, 1, 1))!;
  assert.equal(st.textOf(nb), "Il vestito blu.");
  assert.equal(st.textOf(first), "Elena sulla scogliera.");
  assert.equal(plan().order[1], nb);
  // the whole block cannot be cut from itself: told in words, nothing changes
  assert.equal(await st.makeBlock({ kind: "body", id: nb }, 0, 0), null);
  assert.deepEqual(notices, ["That is already a whole block. Select part of it to make a new one."]);

  // 9. a branch with no text lives in the plan only; used instead of its block, that block is crossed out
  const br = await st.addBlock("E se lei fosse sulla barca?", { branchOf: "zz9" }, null);
  assert.ok(!(await text()).includes(br));
  await st.change((p) => P.useBranch(p, br, true));
  assert.equal(P.blockById(plan(), "zz9")!.crossed, true);
  assert.equal(plan().order[plan().order.indexOf("zz9") + 1], br);
  assert.ok(M.parse(await text()).crossed.includes("zz9"));

  // 10. versions: saved as notes below the planner folder, read back, and restored
  const vs = new P.VersionStore(v, () => store.versionsDir);
  const s1 = st.snapshot();
  const when = new Date(2026, 10, 9, 17, 42, 5).toISOString();
  const saved = await vs.save(MS, { id: 1, name: "after 1 Structure", when, auto: true, tags: ["Text"], snap: s1 }, P.snapText);
  // The app's name: the moment and the device instead of the plugin's "v1" (PLAN, section 8, point 11).
  assert.equal(saved.path, "_planner/versions/Racconti__Il faro · note/Il faro · 2026-11-09 17.42.05 laptop · after 1 Structure.md");
  assert.equal(saved.n, 1);
  await wait(300);
  assert.equal(store.all().length, 1, "a version is not read as a plan");
  await st.change((p) => ({ ...P.moveInOrder(p, plan().order[0], 99), premise: "cambiato" }));
  assert.notEqual(await text(), s1.texts[MS]);
  const fresh = new P.VersionStore(v, () => store.versionsDir);
  const list = await fresh.list(MS);
  assert.equal(list.length, 1);
  await st.restore(list[0].snap);
  assert.equal(await text(), s1.texts[MS]);
  assert.equal(plan().premise, "");
  assert.deepEqual(plan().order, s1.plan.order);
});

test("story versions: two devices saving before a sync never write the same file; numbers come from the dates", async () => {
  const MS = "Racconti/Il faro.md";
  const plan = { ...P.emptyPlan(MS), blocks: [P.newBlock("a", "La luce", {})], order: ["a"] };
  const snap = { plan, texts: { [MS]: "%% sp:a · La luce %%\nAlle sei.\n" } };
  const laptop = new MemoryPlatform("laptop");
  const phone = new MemoryPlatform("phone");
  const dir = () => "_planner/versions";
  // Both devices had v1..v3 and each saves its own "v4" at the same step, before syncing.
  const atLaptop = await new P.VersionStore(laptop, dir).save(MS, { id: 4, name: "after 2 Protagonist and plot", when: "2026-11-09T10:00:00.000Z", auto: true, tags: ["Text"], snap }, P.snapText);
  const atPhone = await new P.VersionStore(phone, dir).save(MS, { id: 4, name: "after 2 Protagonist and plot", when: "2026-11-09T10:05:00.000Z", auto: true, tags: ["Text"], snap }, P.snapText);
  assert.notEqual(atLaptop.path, atPhone.path, "different files: the sync carries both, no conflict");
  // After the sync both files are on each device: shown as v1 and v2 by date, whatever their ids say.
  await laptop.write(atPhone.path!, (await phone.read(atPhone.path!))!);
  const list = await new P.VersionStore(laptop, dir).list(MS);
  assert.deepEqual(
    list.map((x) => [x.n, x.path]),
    [
      [1, atLaptop.path],
      [2, atPhone.path],
    ],
  );
  // The same moment on the same device (two saves in one second) still gets two files.
  const again = await new P.VersionStore(laptop, dir).save(MS, { id: 5, name: "after 2 Protagonist and plot", when: "2026-11-09T10:00:00.000Z", auto: false, tags: [], snap }, P.snapText);
  assert.notEqual(again.path, atLaptop.path);
  // A version written by the plugin, with its old name, is read and numbered with the rest.
  const old = P.versionToFile({ id: 1, name: "after 1 Structure", when: "2026-11-01T09:00:00.000Z", auto: true, tags: ["Text"], snap }, P.snapText);
  await laptop.write(`_planner/versions/Racconti__Il faro · note/${P.versionFileName(MS, 1, "after 1 Structure")}`, old);
  const all = await new P.VersionStore(laptop, dir).list(MS);
  assert.equal(all.length, 4);
  assert.equal(all[0].name, "after 1 Structure");
  assert.deepEqual(
    all.map((x) => x.n),
    [1, 2, 3, 4],
  );
});

test("shared story fixtures: read as recorded and written back unchanged (Rust's story merge checks the same files)", async () => {
  const { readdirSync, readFileSync } = await import("node:fs");
  const DIR = new URL("../../../tests/fixtures/formats/story/", import.meta.url).pathname;
  const names = readdirSync(DIR).filter((f) => f.endsWith(".md"));
  assert.ok(names.length >= 3);
  for (const f of names) {
    const text = readFileSync(DIR + f, "utf8");
    const want = JSON.parse(readFileSync(DIR + f.replace(/\.md$/, ".json"), "utf8"));
    const m = P.parse(text);
    assert.deepEqual(JSON.parse(JSON.stringify(m)), want, f);
    assert.equal(P.serialize(m, (id) => m.titles[id] ?? ""), text, f);
  }
});

test("a novel's chapter cut into sections: marks in the chapter's note, crossed out, moved, read by a version", async () => {
  const CH = "Romanzo/Capitolo 1.md";
  const v = new MemoryPlatform("laptop", {
    [CH]: "# Capitolo 1\n\n%% sp:s1 · La stazione %%\nGiovanni arriva in stazione.\n\n%% sp:s2 · Il treno %%\nIl treno parte senza di lui.\n",
    "Romanzo/Capitolo 2.md": "Annie scrive una lettera.\n",
  });
  const store = new P.PlanStore(v);
  await store.load();
  const plan = {
    ...P.emptyPlan("Romanzo"),
    blocks: [P.newBlock("c1", "Capitolo 1", { note: CH, at: 0.1 }), P.newBlock("c2", "Capitolo 2", { note: "Romanzo/Capitolo 2.md", at: 0.5 })],
    order: ["c1", "c2"],
  };
  await store.save(plan);
  const st = new P.Story(v, store, "Romanzo");
  v.watch((c: Change) => {
    store.changed(c);
    void st.touched(c.path);
  });
  await st.load();
  let p = st.plan();
  // the chapter's marks are its sections, in the note's order; the story's order is still the chapters
  assert.deepEqual(st.sectionsOf("c1").map((b) => b.id), ["s1", "s2"]);
  assert.deepEqual(p.order, ["c1", "c2"]);
  assert.equal(st.textOf("s2"), "Il treno parte senza di lui.");
  assert.equal(P.sectionNumber(p, "s2"), "1.2");
  assert.equal(P.numberOf(p, "c2"), 2);
  assert.deepEqual(P.asideBlocks(p), []);
  // the plan file keeps them, and reads them back
  const back = P.fromFile((await v.read("_planner/Romanzo.md"))!)!;
  assert.equal(back.blocks.find((b) => b.id === "s1")!.parent, "c1");
  assert.deepEqual(back.order, ["c1", "c2"]);

  // crossed out in the plan: the chapter's note follows, the text kept hidden
  await st.change((q) => P.withBlock(q, "s1", { crossed: true }));
  const t1 = (await v.read(CH))!;
  assert.match(t1, /%% sp:s1 crossed · La stazione %%\n%%\nGiovanni arriva in stazione.\n%%/);
  assert.ok(t1.startsWith("# Capitolo 1\n\n"));
  assert.equal(P.sectionNumber(st.plan(), "s2"), "1.1");

  // moved inside the chapter: the note is rewritten in the new order
  await st.moveSection("c1", "s2", 0);
  const t2 = (await v.read(CH))!;
  assert.ok(t2.indexOf("sp:s2") < t2.indexOf("sp:s1"));
  assert.deepEqual(st.sectionsOf("c1").map((b) => b.id), ["s2", "s1"]);

  // a mark added by hand in the other chapter: a new section there
  await v.outside("Romanzo/Capitolo 2.md", "%% sp:n9 · La lettera %%\nAnnie scrive una lettera.\n");
  await wait(50);
  assert.equal(st.plan().blocks.find((b) => b.id === "n9")!.parent, "c2");
  // a mark taken away: the section goes back to the table, set aside
  await v.outside("Romanzo/Capitolo 2.md", "Annie scrive una lettera.\n");
  await wait(50);
  p = st.plan();
  const n9 = p.blocks.find((b) => b.id === "n9")!;
  assert.equal(n9.parent, null);
  assert.ok(n9.aside);
  assert.ok(P.asideBlocks(p).some((b) => b.id === "n9"));

  // a version reads each section's text from its chapter
  const snap = st.snapshot();
  assert.equal(P.snapText(snap, "s2"), "Il treno parte senza di lui.");
  // the plugin's reader (no `parent`) keeps the chapters as they were
  const plugin = JSON.parse(JSON.stringify(st.plan()));
  for (const b of plugin.blocks) delete b.parent;
  const old = P.fromData(plugin)!;
  assert.deepEqual(old.order, ["c1", "c2"]);
});

test("a long novel's versions keep only the chapters that changed, and read the rest from the one before", async () => {
  const v = new MemoryPlatform("laptop", { "N/A.md": "Capitolo uno.\n", "N/B.md": "Capitolo due.\n", "N/C.md": "Capitolo tre.\n" });
  const store = new P.PlanStore(v);
  await store.load();
  await store.save({ ...P.emptyPlan("N"), blocks: ["A", "B", "C"].map((x) => P.newBlock(x, x, { note: `N/${x}.md` })), order: ["A", "B", "C"] });
  const st = new P.Story(v, store, "N");
  await st.load();
  const vs = new P.VersionStore(v, () => store.versionsDir);
  const save = async (name: string, changedOnly: boolean, at: string) => {
    const snap = st.snapshot();
    const id = await vs.nextId("N");
    return vs.save("N", { id, name, when: at, auto: false, tags: [], snap }, P.snapText, changedOnly);
  };
  await save("one", true, "2026-11-09T10:00:00.000Z"); // the first is whole
  await v.write("N/B.md", "Capitolo due, riscritto.\n");
  await st.touched("N/B.md");
  await save("two", true, "2026-11-09T11:00:00.000Z");
  await v.write("N/C.md", "Capitolo tre, riscritto.\n");
  await st.touched("N/C.md");
  await save("three", true, "2026-11-09T12:00:00.000Z");
  const files = async () => (await v.list(vs.folderOf("N"), false)).map((e) => e.path).sort();
  const data = async (name: string) => JSON.parse(/```json\s*\n([\s\S]*?)\n```/.exec((await v.read((await files()).find((f) => f.includes(name))!))!)![1]);
  assert.deepEqual(Object.keys((await data("one")).snap.texts).sort(), ["N/A.md", "N/B.md", "N/C.md"]);
  assert.deepEqual(Object.keys((await data("two")).snap.texts), ["N/B.md"]);
  assert.deepEqual(Object.keys((await data("three")).snap.texts), ["N/C.md"]);
  assert.match((await data("three")).base, /two\.md$/);
  // read back fresh: each version has the whole story
  const again = await new P.VersionStore(v, () => store.versionsDir).list("N");
  assert.deepEqual(again.map((x) => x.name), ["one", "two", "three"]);
  assert.equal(again[2].snap.texts["N/A.md"], "Capitolo uno.\n");
  assert.equal(again[2].snap.texts["N/B.md"], "Capitolo due, riscritto.\n");
  assert.equal(again[1].snap.texts["N/C.md"], "Capitolo tre.\n");
  // restoring the second puts back the third chapter as it was then
  await st.restore(again[1].snap);
  assert.equal(await v.read("N/C.md"), "Capitolo tre.\n");
  assert.equal(await v.read("N/B.md"), "Capitolo due, riscritto.\n");
  // with the switch off, every version is whole (the plugin can read it)
  await save("four", false, "2026-11-09T13:00:00.000Z");
  const f4 = await data("four");
  assert.equal(f4.base, undefined);
  assert.equal(Object.keys(f4.snap.texts).length, 3);
});
