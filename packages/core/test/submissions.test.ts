// Submissions, carried over from the plugin 1.2.0: its 10 logic tests and 9 store steps, case for case, now on the
// core's MemoryPlatform instead of a pretend Obsidian; then what is new in the app (word limits, the text as sent kept
// as a Note Versions version).
import { test } from "node:test";
import assert from "node:assert/strict";
import { MemoryPlatform, subs as L, addVersion, listVersions, parseVersion, serializeVersion, uniqueName, nextName, versionDir } from "../src/index";

const sub = (o: Partial<L.Submission>): L.Submission => ({
  id: "x",
  piece: "Racconti/Il faro.md",
  title: "Il faro",
  magazine: "Granta",
  sent: "2026-08-12",
  status: "waiting",
  modified: "2026-08-12T10:00:00Z",
  ...o,
});
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ── the plugin's logic tests ──────────────────────────────────────────────────────────────────────────────────

test("submissions: dates", () => {
  assert.equal(L.fmtDate("2026-08-12"), "12 Aug 2026");
  assert.equal(L.fmtDate("2026-02-30"), "—");
  assert.equal(L.fmtDate(undefined), "—");
  assert.equal(L.daysBetween("2026-08-12", "2026-11-08"), 88);
  assert.equal(L.daysBetween("2026-03-28", "2026-03-30"), 2); // across the change to summer time
  assert.equal(L.today(new Date(2026, 10, 8, 23, 59)), "2026-11-08");
  assert.ok(L.isDate("2024-02-29") && !L.isDate("2026-13-01") && !L.isDate("12/08/2026"));
});

test("submissions: row note: waiting, late, answered, withdrawn", () => {
  const mags = { "Nuovi Argomenti": { usual: 90 } };
  assert.deepEqual(L.rowNote(sub({}), {}, "2026-11-08"), { text: "88 days", late: false });
  assert.deepEqual(L.rowNote(sub({ magazine: "Nuovi Argomenti", sent: "2026-07-20" }), mags, "2026-11-08"), { text: "111 days · past the usual 90", late: true });
  assert.equal(L.rowNote(sub({ sent: "2026-11-07" }), {}, "2026-11-08").text, "1 day");
  assert.equal(L.rowNote(sub({ status: "declined", personal: true, answered: "2026-09-15", sent: "2026-06-03" }), {}, "2026-11-08").text, "after 104 days · with a note");
  assert.equal(L.rowNote(sub({ status: "withdrawn", answered: "2026-06-21" }), {}, "2026-11-08").text, "21 Jun 2026");
  assert.equal(L.answerText(sub({ status: "declined", personal: true, answered: "2026-07-02" })), "Declined with a note, 2 Jul 2026");
  assert.equal(L.answerText(sub({})), "Not yet");
});

test("submissions: accepted elsewhere: only waiting, same piece, not dismissed", () => {
  const list = [
    sub({ id: "a", status: "accepted", answered: "2026-10-01" }),
    sub({ id: "b", magazine: "Nuovi Argomenti" }),
    sub({ id: "c", magazine: "Ploughshares", dismissed: true }),
    sub({ id: "d", piece: "Poesie/Mare.md", title: "Mare" }),
  ];
  assert.deepEqual(
    L.acceptedElsewhere(list).map((o) => [o.waiting.id, o.accepted.id]),
    [["b", "a"]],
  );
});

test("submissions: pieces and magazines", () => {
  const list = [
    sub({ id: "1", sent: "2026-08-12" }),
    sub({ id: "2", magazine: "Narrative", status: "accepted", sent: "2026-05-01", answered: "2026-06-20" }),
    sub({ id: "3", piece: "Poesie/Inverno.md", title: "Inverno", magazine: "Poesia", status: "declined", sent: "2026-06-03", answered: "2026-09-15" }),
  ];
  const g = L.pieceGroups(list);
  assert.equal(g.length, 2);
  assert.equal(g[0].title, "Il faro");
  assert.equal(g[0].accepted?.id, "2");
  assert.equal(g[0].waiting, 1);
  const rows = L.magazineRows(list, { Zeta: { usual: 30, simultaneous: false } });
  assert.deepEqual(
    rows.map((r) => r.name),
    ["Granta", "Narrative", "Poesia", "Zeta"],
  );
  const narrative = rows.find((r) => r.name === "Narrative")!;
  assert.equal(narrative.avg, 50);
  assert.equal(L.avgText(narrative), "50 days (1 answer)");
  assert.equal(L.avgText(rows.find((r) => r.name === "Granta")!), "No answers yet");
  assert.equal(rows.find((r) => r.name === "Zeta")!.usual, 30);
});

test("submissions: newest first", () => {
  const list = L.sortNewest([sub({ id: "old", sent: "2026-01-01" }), sub({ id: "new", sent: "2026-10-01" }), sub({ id: "new2", sent: "2026-10-01", modified: "2026-10-02T00:00:00Z" })]);
  assert.deepEqual(
    list.map((s) => s.id),
    ["new2", "new", "old"],
  );
});

test("submissions: file round trip, with backticks and odd text kept", () => {
  const s = sub({ said: "Thanks — we loved it. ```code``` and “quotes”\nSecond line", notes: "`tick`" });
  const text = L.toFile("Submission of “Il faro” to Granta.", s);
  assert.ok(!text.slice(text.indexOf("```json") + 7).replace(/\n```\n$/, "").includes("```"), "no fence inside the data");
  const back = L.toSubmission(L.fromFile(text), "x")!;
  assert.equal(back.said, s.said);
  assert.equal(back.notes, s.notes);
  assert.equal(back.title, "Il faro");
});

test("submissions: damaged or foreign files are not submissions", () => {
  assert.equal(L.fromFile("just text"), null);
  assert.equal(L.fromFile("```json\n{nope\n```"), null);
  assert.equal(L.toSubmission({ piece: "a.md", magazine: "M", sent: "2026-01-01", status: "maybe" }, "f"), null);
  assert.equal(L.toSubmission({ piece: "a.md", magazine: "M", sent: "yesterday", status: "waiting" }, "f"), null);
  const ok = L.toSubmission({ piece: "Folder/a.md", magazine: "M", sent: "2026-01-01", status: "waiting" }, "fromname")!;
  assert.equal(ok.id, "fromname");
  assert.equal(ok.title, "a");
});

test("submissions: magazines file", () => {
  const m = L.toMagazines({ magazines: { Granta: { usual: 120.4, simultaneous: true }, "": { usual: 3 }, Bad: 4, Poesia: { usual: -2 } } });
  // The plugin's case; `words` is new in the app and absent here.
  assert.deepEqual(m, { Granta: { usual: 120, simultaneous: true, words: undefined }, Poesia: { usual: undefined, simultaneous: undefined, words: undefined } });
  assert.equal(L.usualOf(m, "Poesia"), L.DEFAULT_USUAL);
});

test("submissions: renames follow the note and moved folders", () => {
  assert.equal(L.renamedPath("Racconti/Il faro.md", "Racconti/Il faro.md", "Racconti/Il faro (rev).md"), "Racconti/Il faro (rev).md");
  assert.equal(L.renamedPath("Racconti/Il faro.md", "Racconti", "Storie"), "Storie/Il faro.md");
  assert.equal(L.renamedPath("Racconti2/x.md", "Racconti", "Storie"), null);
});

test("submissions: ids and version names", () => {
  assert.match(L.newId(1794136413000, 0.5), /^[0-9a-z]+-[0-9a-z]{4}$/);
  assert.notEqual(L.newId(1, 0.1), L.newId(1, 0.2));
  assert.equal(L.versionName("Granta", "2026-08-12"), "Sent to Granta, 12 Aug 2026");
});

// ── the plugin's store test, step by step ─────────────────────────────────────────────────────────────────────

test("submissions: the store, on the core's Platform", async () => {
  // a note, and a file in the folder that is not a submission (must be left alone)
  const v = new MemoryPlatform("laptop", { "Racconti/Il faro.md": "Il testo.", "_submissions/readme.md": "My own notes about magazines." });
  const store = new L.SubmissionStore(v);
  await store.load();
  v.watch((c) => store.changed(c));
  let changes = 0;
  store.onChange(() => changes++);
  assert.equal(store.list().length, 0);

  // a new submission: one file of its own, readable back
  const s: L.Submission = { id: L.newId(), piece: "Racconti/Il faro.md", title: "Il faro", magazine: "Granta", sent: "2026-08-12", status: "waiting", modified: "" };
  await store.save(s);
  const path = `_submissions/${s.id}.md`;
  const written = (await v.read(path))!;
  assert.ok(written.startsWith("Submission of “Il faro” to Granta."));
  assert.equal(L.toSubmission(L.fromFile(written), s.id)!.magazine, "Granta");
  assert.equal(await v.read("_submissions/readme.md"), "My own notes about magazines.", "other files untouched");

  // our own write does not make the screen redraw again
  await wait(300);
  const before = changes;
  await wait(300);
  assert.equal(changes, before);

  // the other device records the answer; the sync writes the file here: the screen shows it
  const other = { ...store.get(s.id)!, status: "declined", answered: "2026-09-15", said: "Not for us.", modified: "2026-09-15T08:00:00Z" };
  await v.outside(path, L.toFile("Submission", other));
  await wait(350);
  assert.equal(store.get(s.id)!.status, "declined");
  assert.equal(store.get(s.id)!.said, "Not for us.");

  // a second submission made on the other device arrives
  await v.outside("_submissions/abc-0001.md", L.toFile("Submission", { id: "abc-0001", piece: "Racconti/Il faro.md", title: "Il faro", magazine: "Nuovi Argomenti", sent: "2026-07-20", status: "waiting" }));
  await wait(350);
  assert.equal(store.list().length, 2);

  // the note is renamed here: its submissions follow, in memory and in their files
  await v.rename("Racconti/Il faro.md", "Racconti/Il faro (rev).md");
  await wait(50);
  assert.ok(store.list().every((x) => x.piece === "Racconti/Il faro (rev).md" && x.title === "Il faro (rev)"));
  await wait(50);
  assert.equal(L.toSubmission(L.fromFile((await v.read("_submissions/abc-0001.md"))!), "abc-0001")!.piece, "Racconti/Il faro (rev).md", "written to the file too");

  // deleted on the other device: gone here too
  await v.outside("_submissions/abc-0001.md", null);
  assert.equal(store.list().length, 1);

  // removing here sends the file to the trash
  await store.remove(s.id);
  assert.equal(await v.read(path), null);
  assert.ok((await v.read(`_trash/${path}`)) !== null, "kept in the trash");
  assert.equal(store.list().length, 0);

  // the magazines file, read by a new store
  await store.saveMagazine("Granta", { usual: 120, simultaneous: true });
  assert.deepEqual(L.toMagazines(L.fromFile((await v.read("_submissions/_magazines.md"))!)), { Granta: { usual: 120, simultaneous: true, words: undefined } });
  const again = new L.SubmissionStore(v);
  await again.load();
  assert.equal(again.mags.Granta.usual, 120);
});

// ── new in the app ────────────────────────────────────────────────────────────────────────────────────────────

test("submissions: a magazine's word limit is kept, and a piece's words are told against it", async () => {
  const v = new MemoryPlatform("laptop");
  const store = new L.SubmissionStore(v);
  await store.saveMagazine("Granta", { usual: 120, words: 3000.4 });
  const again = new L.SubmissionStore(v);
  await again.load();
  assert.equal(again.mags.Granta.words, 3000);
  assert.equal(L.magazineRows([], again.mags)[0].words, 3000);
  assert.equal(L.limitText(3000), "3,000 words");
  assert.equal(L.limitText(undefined), "No limit set");
  assert.deepEqual(L.wordsAgainst(1240, 3000), { text: "1,240 words · limit 3,000", over: false });
  assert.deepEqual(L.wordsAgainst(3412, 3000, 3500), { text: "3,412 words · goal 3,500 · 412 over the limit of 3,000", over: true });
  assert.deepEqual(L.wordsAgainst(1, undefined), { text: "1 word", over: false });
  // the plugin's own magazines file (no `words`) still reads
  assert.equal(L.toMagazines({ magazines: { Poesia: { usual: 60 } } }).Poesia.words, undefined);
});

test("versions: the text as sent, kept as Note Versions keeps it", async () => {
  const v = new MemoryPlatform("laptop", { "Racconti/Il faro.md": "Il testo come inviato." });
  const a = await addVersion(v, "Racconti/Il faro.md", L.versionName("Granta", "2026-08-12"), "The text sent to Granta.", "Il testo come inviato.");
  const b = await addVersion(v, "Racconti/Il faro.md", L.versionName("Granta", "2026-08-12"), "Again.", "Altro testo.");
  assert.equal(a.name, "Sent to Granta, 12 Aug 2026");
  assert.equal(b.name, "Sent to Granta, 12 Aug 2026 (1)", "a name no other version has");
  assert.ok(b.order > a.order);
  const file = (await v.read(`${versionDir("Racconti/Il faro.md")}/${a.id}.md`))!;
  assert.equal(versionDir("Racconti/Il faro.md"), "_versions/Racconti__Il faro.md");
  assert.ok(file.startsWith("# Sent to Granta, 12 Aug 2026\n\nA saved version of \"Racconti/Il faro.md\"."));
  const back = parseVersion(file)!;
  assert.equal(back.content, "Il testo come inviato.");
  assert.equal((await listVersions(v, "Racconti/Il faro.md")).length, 2);
  // the plugin's naming cases
  assert.equal(uniqueName("Draft", ["Draft", "Draft (1)"]), "Draft (2)");
  assert.equal(nextName("V1"), "V2");
  assert.equal(nextName("v01"), "v02");
  assert.equal(nextName("New idea", ["new idea 2"]), "New idea 3");
  // backticks and fences in the text survive
  const odd = { ...back, content: "```js\nx = `a`\n```" };
  assert.equal(parseVersion(serializeVersion(odd, "a.md"))!.content, odd.content);
});
