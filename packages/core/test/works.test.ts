// Works and kinds (Phase 4C; APP_DESIGN sections 3 and 4; decision 13, B: a tag can mean a kind).
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryPlatform } from "../src/memory";
import { story, works } from "../src/index";

const items = (paths: string[]) => paths.map((p) => ({ path: p.replace(/\/$/, ""), folder: p.endsWith("/") }));
const VAULT = items([
  "Racconti/",
  "Racconti/La barca.md",
  "Racconti/Il faro/",
  "Racconti/Il faro/Il faro.md",
  "Racconti/Il faro/Appunti.md",
  "Poesie/",
  "Poesie/Mare.md",
  "Romanzo/",
  "Romanzo/Capitolo 1.md",
  "Romanzo/Capitolo 2.md",
  "Idee.md",
  "Corso/",
  "Corso/Lezione 2.md",
  "_works/",
  "_planner/",
]);
const TAGS: Record<string, string[]> = { Racconti: ["t-racc"], Poesie: ["t-poe"], Romanzo: ["t-rom"], Corso: ["t-idee"] };
const NAMES: Record<string, string> = { "t-racc": "Racconti", "t-poe": "Poesie", "t-rom": "Romanzo", "t-idee": "Idee" };
const guessed = (id: string) => works.guessKind(NAMES[id] ?? "");

test("his genre tags mean kinds: Racconti holds short stories, Poesie poems, Romanzo is a novel; Idee means nothing", () => {
  const all = works.resolveWorks({ items: VAULT, files: [], plans: [], tagsOf: (p) => TAGS[p] ?? [], kindOfTag: guessed });
  const seen = Object.fromEntries(all.map((w) => [w.path, `${w.kind} (${w.from})`]));
  assert.deepEqual(seen, {
    "Poesie/Mare.md": "poem (folder-tag)",
    "Racconti/Il faro/Il faro.md": "short (folder-tag)",
    "Racconti/La barca.md": "short (folder-tag)",
    Romanzo: "novel (tag)",
  });
  // a chapter belongs to its novel; a story kept as a folder is its own note (the folder note)
  assert.equal(works.workOf(all, "Romanzo/Capitolo 2.md")?.path, "Romanzo");
  assert.equal(works.workOf(all, "Racconti/Il faro/Il faro.md")?.path, "Racconti/Il faro/Il faro.md");
  assert.equal(works.workOf(all, "Idee.md"), null);
});

test("his own file wins over a plan, a plan over a tag; 'none' takes a work away; unknown kinds are kept", () => {
  const all = works.resolveWorks({
    items: VAULT,
    files: [
      { path: "Racconti/La barca.md", kind: "poem", title: "La barca (in versi)" },
      { path: "Poesie/Mare.md", kind: "none" },
      { path: "Corso", kind: "screenplay" },
    ],
    plans: [{ folder: "Racconti/Il faro/Il faro.md", kind: "short" }, { folder: "Racconti/La barca.md", kind: "short" }],
    tagsOf: (p) => TAGS[p] ?? [],
    kindOfTag: guessed,
  });
  const by = Object.fromEntries(all.map((w) => [w.path, w]));
  assert.equal(by["Racconti/La barca.md"].kind, "poem");
  assert.equal(by["Racconti/La barca.md"].title, "La barca (in versi)");
  assert.equal(by["Poesie/Mare.md"], undefined);
  assert.equal(by.Corso.kind, "screenplay");
  assert.equal(by.Corso.known, false);
  assert.deepEqual(works.modesOf("screenplay"), ["write"]);
  // the planned note inside "Il faro" is the work; its folder is not a second one
  assert.equal(by["Racconti/Il faro/Il faro.md"].from, "plan");
  assert.equal(by["Racconti/Il faro"], undefined);
});

test("a story kept as a folder without a note of its own name is the folder", () => {
  const all = works.resolveWorks({
    items: items(["Racconti/", "Racconti/Notte/", "Racconti/Notte/Prima.md", "Racconti/Notte/Seconda.md"]),
    files: [],
    plans: [],
    tagsOf: (p) => (p === "Racconti" ? ["t-racc"] : []),
    kindOfTag: guessed,
  });
  assert.deepEqual(all.map((w) => [w.path, w.folder]), [["Racconti/Notte", true]]);
});

test("modes per kind, in their usual order; a work's own list wins", () => {
  assert.deepEqual(works.modesOf("novel"), ["plan", "write", "edit", "publish"]);
  assert.deepEqual(works.modesOf("short"), ["plan", "write", "edit", "submit"]);
  assert.deepEqual(works.modesOf("collection"), ["order", "write", "publish"]);
  assert.deepEqual(works.modesOf("notes"), []);
  assert.deepEqual(works.modesOf("poem", ["submit", "write"]), ["write", "submit"]);
});

test("the store: marks a work, follows a rename, unmarks it, remembers what a tag means", async () => {
  const p = new MemoryPlatform();
  const s = new works.WorkStore(p);
  await s.load();
  await s.setKind("Romanzo", "novel");
  assert.equal((await p.read("_works/Romanzo.md"))?.includes('"kind": "novel"'), true);
  await s.update("Romanzo", "novel", { goal: { words: 80000, date: "2027-06-01" } });
  await s.followRename("Romanzo", "Libri/Il mare");
  assert.equal(await p.read("_works/Romanzo.md"), null);
  const moved = works.readWork((await p.read("_works/Libri__Il mare.md"))!);
  assert.deepEqual(moved, { path: "Libri/Il mare", kind: "novel", goal: { words: 80000, date: "2027-06-01" } });
  // read again from disk, as another device would
  const again = new works.WorkStore(p);
  await again.load();
  assert.equal(again.files.get("Libri/Il mare")?.kind, "novel");
  // not a work any more: only the app's file goes
  await again.unmark("Libri/Il mare", false);
  assert.equal(await p.read("_works/Libri__Il mare.md"), null);
  // a tag would still make it a work: the file says so
  await again.unmark("Racconti/La barca.md", true);
  assert.equal(works.readWork((await p.read("_works/Racconti__La barca · note.md"))!)?.kind, "none");
  // tags: guessed from the name until he sets one; "none" when he says it means nothing
  assert.equal(again.kindOfTag("t1", "Poesie"), "poem");
  await again.setTagKind("t1", null);
  assert.equal(again.kindOfTag("t1", "Poesie"), null);
  await again.setTagKind("t2", "collection");
  const third = new works.WorkStore(p);
  await third.load();
  assert.equal(third.kindOfTag("t2", "Whatever"), "collection");
  assert.equal(third.kindOfTag("t1", "Poesie"), null);
});

test("guessing a kind from a tag's name, in Italian, English and German", () => {
  for (const [n, k] of [["Racconti", "short"], ["Short stories", "short"], ["Kurzgeschichten", "short"], ["Poesie", "poem"], ["Gedichte", "poem"], ["Romanzo", "novel"], ["Novels", "novel"], ["Raccolte", "collection"], ["Idee", null], ["In progress", null]] as const)
    assert.equal(works.guessKind(n), k, n);
});

test("words per day per device: totals, the last week, the streak", () => {
  let a: works.DeviceStats = { device: "laptop", days: {} };
  a = works.record(a, "2026-11-08", 300);
  a = works.record(a, "2026-11-09", 500, { Romanzo: 400 });
  const b = works.record({ device: "phone", days: {} }, "2026-11-10", 200, { Romanzo: 150 });
  const all = [works.readStats(works.writeStats(a))!, b];
  const t = works.total(all);
  assert.deepEqual(t, { "2026-11-08": 300, "2026-11-09": 500, "2026-11-10": 200 });
  assert.deepEqual(works.total(all, "Romanzo"), { "2026-11-09": 400, "2026-11-10": 150 });
  assert.equal(works.streak(t, "2026-11-10"), 3);
  assert.equal(works.streak(t, "2026-11-11"), 3, "today not over yet: yesterday's streak still counts");
  assert.equal(works.streak(t, "2026-11-12"), 0);
  assert.deepEqual(works.lastDays(t, "2026-11-10", 3).map((d) => d.words), [300, 500, 200]);
});

test("templates: a novel is a folder with a first chapter and a Bible; a short story one note", () => {
  const n = works.templateFor("novel", "Il mare", "it");
  assert.deepEqual(n, { path: "Il mare", folder: true, folders: ["Bible"], notes: [{ path: "Capitolo 1.md", text: "# Capitolo 1\n\n" }] });
  assert.deepEqual(works.templateFor("short", "La boa"), { path: "La boa.md", folder: false, folders: [], notes: [] });
});

test("the plan reader keeps a kind it does not know (a newer app's), instead of turning it into a novel", () => {
  const plan = story.emptyPlan("Sceneggiatura");
  const text = story.toFile(plan).replace('"kind": "novel"', '"kind": "screenplay"');
  const read = story.fromFile(text)!;
  assert.equal(read.kind, "novel"); // the screens treat it as a novel
  assert.equal(read.keptKind, "screenplay");
  assert.match(story.toFile(read), /"kind": "screenplay"/);
  // a known kind is written as it is
  assert.doesNotMatch(story.toFile(story.fromFile(story.toFile(plan))!), /keptKind/);
});

// ── status and synopsis (Phase 6) ──

import { works as WM } from "../src/index";

test("works: a chapter's status and synopsis, read and written as properties Obsidian keeps", () => {
  const plain = "Il guardiano sale.";
  const a = WM.withProperty(plain, "status", "first draft");
  assert.equal(a, "---\nstatus: first draft\n---\nIl guardiano sale.");
  assert.equal(WM.statusOf(a), "first draft");
  const b = WM.withProperty(a, "synopsis", "Il guardiano vede la barca.\nNessuno risponde.");
  assert.equal(WM.synopsisOf(b), "Il guardiano vede la barca.\nNessuno risponde.");
  assert.match(b, /^synopsis: \|\n {2}Il guardiano vede la barca\.\n {2}Nessuno risponde\.$/m);
  const c = WM.withProperty(b, "status", "done");
  assert.equal(WM.statusOf(c), "done");
  assert.equal(WM.synopsisOf(c), "Il guardiano vede la barca.\nNessuno risponde.");
  assert.ok(c.endsWith("---\nIl guardiano sale."));
  // removing both takes the properties block away
  assert.equal(WM.withProperty(WM.withProperty(c, "synopsis", null), "status", ""), plain);
  // other properties stay, values that need quotes get them
  const d = WM.withProperty("---\naliases: [Faro]\ngoal: 3000\n---\nTesto", "synopsis", "Una notte: la barca");
  assert.equal(d, '---\naliases: [Faro]\ngoal: 3000\nsynopsis: "Una notte: la barca"\n---\nTesto');
  assert.equal(WM.synopsisOf(d), "Una notte: la barca");
  assert.equal(WM.synopsisOf("---\nsynopsis: >\n  piegato\n  su due righe\n---\n"), "piegato su due righe");
  assert.equal(WM.synopsisOf("---\nsynopsis: 'l''alba'\n---\n"), "l'alba");
  assert.equal(WM.statusInfo("Done").name, "Done");
  assert.equal(WM.statusInfo("revisione").name, "revisione"); // his own word, kept
});

test("his flows (0.35.0): kept in _works/_flows.md, read back on another device; broken ones left out; not a work", async () => {
  const p = new MemoryPlatform({});
  const s = new works.WorkStore(p);
  await s.load();
  assert.equal(s.flows.default, works.KIND_FLOW);
  const mine: works.Flow = { id: "mine-1", name: "My pantser", stages: ["write", "edit"], notes: { write: "Keep going" } };
  await s.setFlows({ mine: [mine], default: "mine-1" });
  const t = await p.read(works.FLOWS_FILE);
  assert.ok(t && t.includes("My pantser"));
  const other = new works.WorkStore(p);
  await other.load();
  assert.deepEqual(other.flows, { mine: [mine], default: "mine-1" });
  assert.equal(other.files.size, 0);
  assert.equal(works.cleanFlow({ id: "x", name: "No stages", stages: ["nope"] }), null);
  assert.deepEqual(works.cleanFlow({ id: "y", name: "Y", stages: ["edit", "edit", "write"] })?.stages, ["edit", "write"]);
  assert.equal(works.stagesLine(works.FLOWS.find((f) => f.id === "gardener")!.stages), "Write · Plan · Edit · Submit");
});
