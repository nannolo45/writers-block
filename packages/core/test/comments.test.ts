// Comments, carried over from Note Comments 1.2.0: its logic tests and store tests, case for case, now on the core's
// MemoryPlatform instead of a pretend Obsidian vault.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryPlatform, comments as C } from "../src/index";

const { makeAnchor, resolveAnchor, parseNote, serializeNote, parseLabels, serializeLabels, CommentStore } = C;

// ── the plugin's logic tests ──

const DOC = "The quick brown fox jumps over the lazy dog.\nSecond paragraph about a fox and a dog.\nThird line.";

test("comments: range anchor resolves in unchanged text", () => {
  const from = DOC.indexOf("brown fox"),
    to = from + 9;
  assert.deepEqual(resolveAnchor(DOC, makeAnchor(DOC, from, to)), { from, to });
});

test("comments: range follows the text when something is inserted before it", () => {
  const from = DOC.indexOf("lazy dog");
  const a = makeAnchor(DOC, from, from + 8);
  const edited = "INTRO LINE\n" + DOC;
  const r = resolveAnchor(edited, a)!;
  assert.equal(edited.slice(r.from, r.to), "lazy dog");
});

test("comments: repeated text: surrounding words pick the right one", () => {
  const second = DOC.lastIndexOf("fox");
  const a = makeAnchor(DOC, second, second + 3);
  const edited = "x".repeat(500) + DOC;
  assert.equal(resolveAnchor(edited, a)!.from, edited.lastIndexOf("fox"));
});

test("comments: deleted text -> null (orphaned)", () => {
  const from = DOC.indexOf("Third line.");
  const a = makeAnchor(DOC, from, from + 11);
  assert.equal(resolveAnchor(DOC.replace("Third line.", ""), a), null);
});

test("comments: long selection keeps its full length", () => {
  const big = "word ".repeat(1000);
  const doc = "start\n" + big + "\nend";
  const a = makeAnchor(doc, 6, 6 + big.length);
  assert.equal(a.length, big.length);
  assert.equal(a.quote.length, 2000);
  assert.deepEqual(resolveAnchor(doc, a), { from: 6, to: 6 + big.length });
});

test("comments: point comment resolves and follows insertions", () => {
  const p = DOC.indexOf("jumps");
  const a = makeAnchor(DOC, p, p);
  assert.equal(a.length, 0);
  const edited = "New first line\n" + DOC;
  const r = resolveAnchor(edited, a)!;
  assert.equal(r.from, edited.indexOf("jumps"));
  assert.equal(r.from, r.to);
});

test("comments: point comment survives an edit on one side", () => {
  const p = DOC.indexOf("jumps");
  const a = makeAnchor(DOC, p, p);
  const edited = DOC.replace("jumps over the lazy dog.", "leaps over the sleepy cat.");
  const r = resolveAnchor(edited, a);
  assert.ok(r);
  assert.equal(edited.slice(r.from - 10, r.from), "brown fox ");
});

test("comments: point comment in an empty note", () => {
  assert.deepEqual(resolveAnchor("", makeAnchor("", 0, 0)), { from: 0, to: 0 });
});

test("comments: point comment whose surroundings are all gone -> null", () => {
  const p = DOC.indexOf("jumps");
  assert.equal(resolveAnchor("Completely different text with nothing in common at all.", makeAnchor(DOC, p, p)), null);
});

const nc: C.NoteComments = {
  version: 1,
  notePath: "Folder/My note.md",
  threads: [
    {
      id: "a1",
      category: "issue",
      status: "open",
      author: "Tommaso",
      created: "2026-10-21T10:00:00.000Z",
      text: 'Check this ```code``` and `ticks`, plus "quotes" and unicode: è ñ 日本語\nsecond line',
      anchor: makeAnchor(DOC, 4, 9),
      replies: [{ id: "r1", author: "Me", created: "2026-10-21T11:00:00.000Z", text: "```json\n{}\n```" }],
    },
  ],
};

test("comments: file format round-trips, including backticks and unicode", () => {
  const text = serializeNote(nc);
  assert.deepEqual(parseNote(text), nc);
  assert.equal(text.split("```").length, 3);
});

test("comments: garbage and damaged files are rejected, not half-read", () => {
  assert.equal(parseNote("just some text"), null);
  assert.equal(parseNote("```json\n{ not json\n```\n"), null);
  assert.equal(parseNote('```json\n{"notePath": 5}\n```\n'), null);
});

test("comments: missing fields get defaults", () => {
  const text = "```json\n" + JSON.stringify({ notePath: "a.md", threads: [{ id: "x", anchor: { quote: "hi" }, text: "t" }] }) + "\n```\n";
  const back = parseNote(text)!;
  assert.equal(back.threads[0].status, "open");
  assert.deepEqual(back.threads[0].replies, []);
  assert.equal(back.threads[0].anchor.length, 2);
});

test("comments: categories round-trip, and the statuses are always just Open and Resolved (with their colours)", () => {
  const labels = {
    categories: [{ id: "a", name: "Alpha `x`", color: "#112233" }],
    statuses: [
      { id: "open", name: "Open", color: "#aa0000", closed: false },
      { id: "resolved", name: "Resolved", color: "#00aa00", closed: true, hide: true },
    ],
  };
  assert.deepEqual(parseLabels(serializeLabels(labels)), labels);
  assert.equal(parseLabels("nothing"), null);
});

test("comments: older status lists are reduced to Open and Resolved, keeping the colours", () => {
  const old =
    "```json\n" +
    JSON.stringify({
      categories: [],
      statuses: [
        { id: "open", name: "Open", color: "#010101", closed: false },
        { id: "in-progress", name: "In progress", color: "#e8a33d", closed: false },
        { id: "resolved", name: "Resolved", color: "#020202", closed: true },
        { id: "dismissed", name: "Dismissed", color: "#8b8f98", closed: true },
        { id: "custom", name: "Custom", color: "#333333", closed: false },
      ],
    }) +
    "\n```\n";
  assert.deepEqual(
    parseLabels(old)!.statuses.map((s) => [s.id, s.color, s.closed]),
    [
      ["open", "#010101", false],
      ["resolved", "#020202", true],
    ],
  );
});

test("comments: an older file with categories only gets Open and Resolved", () => {
  const old = "```json\n" + JSON.stringify({ version: 1, categories: [{ id: "a", name: "A", color: "#000000" }] }) + "\n```\n";
  const l = parseLabels(old)!;
  assert.equal(l.categories.length, 1);
  assert.deepEqual(
    l.statuses.map((s) => s.id),
    ["open", "resolved"],
  );
});

test("comments: comments with an old status are mapped to open or resolved when read", () => {
  const th = (status: string): C.Thread => ({ id: "x" + status, category: "general", status, author: "A", created: "2026-10-21T10:00:00.000Z", text: "t", anchor: { quote: "q", length: 1, prefix: "", suffix: "", hint: 0 }, replies: [] });
  const text = serializeNote({ version: 1, notePath: "a.md", threads: ["open", "in-progress", "dismissed", "resolved", "weird"].map(th) });
  assert.deepEqual(
    parseNote(text)!.threads.map((x) => x.status),
    ["open", "open", "resolved", "resolved", "open"],
  );
});

// ── the plugin's store tests, on the MemoryPlatform (several devices share one vault) ──

const SDOC = "Alpha beta gamma delta epsilon.";
const A = makeAnchor(SDOC, 6, 10);
const store = (p: MemoryPlatform) => new CommentStore(p);
/** The vault's files outside the trash. */
async function live(p: MemoryPlatform) {
  return (await p.list("", true)).filter((e) => e.kind === "file" && !e.path.startsWith("_trash/")).map((e) => e.path);
}

test("comments store: adding a comment writes a readable file and notifies listeners", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  const seen: (string | null)[] = [];
  s.onChange((x) => seen.push(x));
  const th = await s.addThread("Notes/a.md", A, "issue", "Tommaso", "Check this");
  assert.match((await p.read("_comments/Notes__a.md.md"))!, /Check this/);
  assert.deepEqual(seen, ["Notes/a.md"]);
  assert.equal(th.status, "open");
});

test("comments store: a second device sees the same comments", async () => {
  const p = new MemoryPlatform();
  await store(p).addThread("a.md", A, "general", "T", "hello");
  const back = await store(p).load("a.md");
  assert.equal(back.threads.length, 1);
  assert.equal(back.threads[0].anchor.quote, "beta");
});

test("comments store: replies, edits, status and category changes persist", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  const th = await s.addThread("a.md", A, "general", "T", "first");
  await s.addReply("a.md", th.id, "Me", "reply one");
  await s.addReply("a.md", th.id, "Me", "reply two");
  const other = (await store(p).load("a.md")).threads[0];
  await s.editReply("a.md", th.id, other.replies[0].id, "reply one (fixed)");
  await s.updateThread("a.md", th.id, { status: "resolved", category: "question", text: "first, edited" });
  await s.deleteReply("a.md", th.id, other.replies[1].id);
  const back = (await store(p).load("a.md")).threads[0];
  assert.equal(back.status, "resolved");
  assert.equal(back.category, "question");
  assert.equal(back.text, "first, edited");
  assert.ok(back.edited);
  assert.deepEqual(
    back.replies.map((r) => r.text),
    ["reply one (fixed)"],
  );
});

test("comments store: its own writes are not mistaken for a sync; another device's are picked up", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  await s.addThread("a.md", A, "general", "T", "mine");
  const seen: (string | null)[] = [];
  s.onChange((x) => seen.push(x));
  await s.changed({ type: "modified", path: "_comments/a.md.md" }); // the echo of its own write
  assert.deepEqual(seen, []);
  await store(p).addThread("a.md", makeAnchor(SDOC, 11, 16), "todo", "Other", "from the other device");
  await s.changed({ type: "modified", path: "_comments/a.md.md" });
  assert.deepEqual(seen, ["a.md"]);
  assert.equal((await s.load("a.md")).threads.length, 2);
});

test("comments store: deleting the last comment removes the file", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  const th = await s.addThread("a.md", A, "general", "T", "x");
  await s.deleteThread("a.md", th.id);
  assert.deepEqual(await live(p), []);
});

test("comments store: renaming a note moves its comments", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  await s.addThread("old.md", A, "general", "T", "x");
  await s.noteRenamed("old.md", "Folder/new.md");
  await s.settled();
  assert.deepEqual(await live(p), ["_comments/Folder__new.md.md"]);
  assert.equal((await store(p).load("Folder/new.md")).notePath, "Folder/new.md");
  assert.equal((await s.load("Folder/new.md")).threads.length, 1);
});

test("comments store: anchors are only rewritten when the commented text or its surroundings change", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  const LONG = "x".repeat(100) + SDOC;
  const th = await s.addThread("a.md", makeAnchor(LONG, 106, 110), "general", "T", "x");
  const before = await p.read("_comments/a.md.md");
  await s.syncAnchors("a.md", [{ id: th.id, from: 156, to: 160 }], "z".repeat(50) + LONG);
  assert.equal(await p.read("_comments/a.md.md"), before);
  await s.syncAnchors("a.md", [{ id: th.id, from: 106, to: 111 }], "x".repeat(100) + "Alpha betas gamma delta epsilon.");
  assert.notEqual(await p.read("_comments/a.md.md"), before);
  assert.equal((await s.load("a.md")).threads[0].anchor.quote, "betas");
});

test("comments store: a damaged comment file is never overwritten", async () => {
  const p = new MemoryPlatform("test", { "_comments/a.md.md": "garbage, not a comment file" });
  const s = store(p);
  const said: string[] = [];
  s.say = (t) => said.push(t);
  await s.addThread("a.md", A, "general", "T", "x");
  assert.equal(await p.read("_comments/a.md.md"), "garbage, not a comment file");
  assert.ok(said.length >= 1);
});

test("comments store: categories and statuses save and reload on another device", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  s.categories.splice(0, s.categories.length, { id: "x", name: "Only", color: "#010203" });
  s.statuses.find((x) => x.id === "open")!.color = "#334455";
  await s.saveLabels();
  const other = store(p);
  await other.init();
  assert.deepEqual(other.categories, [{ id: "x", name: "Only", color: "#010203" }]);
  assert.equal(other.statuses.find((x) => x.id === "open")!.color, "#334455");
  assert.deepEqual(
    other.statuses.map((x) => x.id),
    ["open", "resolved"],
  );
});

test("comments store: status helpers: new comments start open, resolve and reopen, unknown ids are not closed", () => {
  const s = store(new MemoryPlatform());
  assert.equal(s.openStatusId(), "open");
  assert.equal(s.closedStatusId(), "resolved");
  assert.equal(s.isClosed("resolved"), true);
  assert.equal(s.isClosed("open"), false);
  assert.equal(s.isClosed("a-status-that-was-deleted"), false);
  assert.equal(s.statusOf("gone").name, "Unknown status");
});

test("comments store: loadAll finds every commented note", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  await s.addThread("a.md", A, "general", "T", "1");
  await s.addThread("b/c.md", A, "general", "T", "2");
  const all = await store(p).loadAll();
  assert.deepEqual(all.map((x) => x.notePath).sort(), ["a.md", "b/c.md"]);
});

// ── new in the app ──

test("comments store: a note renamed by Obsidian's plugin first keeps the comments that arrived for its new name", async () => {
  const p = new MemoryPlatform();
  const s = store(p);
  await s.addThread("old.md", A, "general", "T", "here");
  await store(p).addThread("new.md", A, "general", "T", "arrived by sync");
  await s.noteRenamed("old.md", "new.md");
  await s.settled();
  assert.equal((await s.load("new.md")).threads[0].text, "arrived by sync");
});

test("comments: the plugin's files are read as they are (a file Obsidian wrote)", () => {
  // The exact text Note Comments 1.2.0 writes, header included.
  const text = serializeNote(nc);
  assert.match(text, /^# Comments for Folder\/My note\.md\n\n> Managed by the Note Comments plugin/);
});
