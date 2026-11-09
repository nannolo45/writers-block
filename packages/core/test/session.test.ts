import assert from "node:assert/strict";
import { test } from "node:test";
import { MemoryPlatform } from "../src/memory";
import { NoteSession, type SessionEvent, type Timers } from "../src/session";

/** A clock the test moves by hand. */
class Clock implements Timers {
  t = 1_000_000;
  private jobs: { at: number; fn: () => void; id: number }[] = [];
  private n = 0;
  set(fn: () => void, ms: number) {
    const id = ++this.n;
    this.jobs.push({ at: this.t + ms, fn, id });
    return id;
  }
  clear(h: unknown) {
    this.jobs = this.jobs.filter((j) => j.id !== h);
  }
  now() {
    return this.t;
  }
  /** Moves time forward, running what falls due, and lets promises settle. */
  async advance(ms: number) {
    const end = this.t + ms;
    for (;;) {
      this.jobs.sort((a, b) => a.at - b.at);
      const j = this.jobs[0];
      if (!j || j.at > end) break;
      this.jobs.shift();
      this.t = j.at;
      j.fn();
      await settle();
    }
    this.t = end;
    await settle();
  }
}
const settle = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

async function setup(files: Record<string, string> = { "Il faro.md": "Alle sei" }) {
  const clock = new Clock();
  const p = new MemoryPlatform("laptop", files, () => clock.t);
  const events: SessionEvent[] = [];
  const s = await NoteSession.open(p, "Il faro.md", { timers: clock, on: (e) => events.push(e) });
  return { clock, p, s, events };
}

test("saves one second after typing stops, not while typing", async () => {
  const { clock, p, s } = await setup();
  s.edit("Alle sei il");
  await clock.advance(600);
  s.edit("Alle sei il guardiano");
  await clock.advance(900);
  assert.equal(await p.read("Il faro.md"), "Alle sei");
  assert.equal(s.saveState, "unsaved");
  await clock.advance(200);
  assert.equal(await p.read("Il faro.md"), "Alle sei il guardiano");
  assert.equal(s.saveState, "saved");
  // One save, the old text kept once.
  assert.deepEqual(p.history, [{ path: "Il faro.md", before: "Alle sei" }]);
});

test("long typing without a pause is still saved every 10 seconds", async () => {
  const { clock, p, s } = await setup();
  let text = "Alle sei";
  for (let i = 0; i < 40; i++) {
    text += " parola";
    s.edit(text);
    await clock.advance(300);
  }
  // 12 seconds of typing: at least one save happened along the way.
  assert.notEqual(await p.read("Il faro.md"), "Alle sei");
});

test("the journal gets the text while typing, and forgets it once saved", async () => {
  const { clock, p, s } = await setup();
  s.edit("Alle sei il");
  await clock.advance(350);
  assert.equal(p.journaled.get("Il faro.md"), "Alle sei il");
  await clock.advance(1000);
  assert.equal(await p.read("Il faro.md"), "Alle sei il");
  assert.equal(p.journaled.has("Il faro.md"), false);
});

test("a journal message arriving after the save cannot bring back older text", async () => {
  const p = new MemoryPlatform("laptop", { "a.md": "x" });
  p.journal("a.md", "old", 5);
  p.journal("a.md", null, 7); // saved up to edit 7
  p.journal("a.md", "older, late", 6); // arrives late
  assert.equal(p.journaled.has("a.md"), false);
  p.journal("a.md", "newer", 8);
  assert.equal(p.journaled.get("a.md"), "newer");
});

test("flush saves at once (closing the note, leaving the app)", async () => {
  const { p, s } = await setup();
  s.edit("Alle sei il guardiano");
  await s.flush();
  assert.equal(await p.read("Il faro.md"), "Alle sei il guardiano");
  await s.close();
  s.edit("after close");
  assert.equal(s.text, "Alle sei il guardiano");
});

test("typing during a save is saved next", async () => {
  const { clock, p, s } = await setup();
  s.edit("uno");
  const first = s.flush();
  s.edit("uno due");
  await first;
  await clock.advance(1100);
  assert.equal(await p.read("Il faro.md"), "uno due");
  assert.equal(s.saveState, "saved");
});

test("a change from outside, with nothing unsaved here, is shown", async () => {
  const { p, s, events } = await setup();
  p.watch((c) => void s.onChange(c));
  await p.outside("Il faro.md", "Alle sette, dal telefono");
  await settle();
  assert.equal(s.text, "Alle sette, dal telefono");
  assert.deepEqual(events.at(-1), { type: "reloaded", text: "Alle sette, dal telefono" });
});

test("our own save reported back by the watcher changes nothing", async () => {
  const { p, s, events } = await setup();
  p.watch((c) => void s.onChange(c));
  s.edit("Alle sei e un quarto");
  await s.flush();
  await settle();
  assert.ok(!events.some((e) => e.type === "reloaded" || e.type === "both-changed"));
});

test("a change from outside while typing here: the typing is kept, the other text goes to the history", async () => {
  const { p, s, events } = await setup();
  s.edit("Alle sei, scritto qui");
  await p.outside("Il faro.md", "Alle sette, dal telefono");
  await s.onChange({ type: "modified", path: "Il faro.md" });
  assert.equal(await p.read("Il faro.md"), "Alle sei, scritto qui");
  assert.deepEqual(p.history.at(-1), { path: "Il faro.md", before: "Alle sette, dal telefono" });
  assert.ok(events.some((e) => e.type === "both-changed"));
});

test("deleted outside: closed if nothing unsaved, written back if there was typing", async () => {
  const a = await setup();
  await a.p.outside("Il faro.md", null);
  await a.s.onChange({ type: "deleted", path: "Il faro.md" });
  assert.deepEqual(a.events.at(-1), { type: "deleted" });

  const b = await setup();
  b.s.edit("Alle sei, non salvato");
  await b.p.outside("Il faro.md", null);
  await b.s.onChange({ type: "deleted", path: "Il faro.md" });
  assert.equal(await b.p.read("Il faro.md"), "Alle sei, non salvato");
});

test("renames follow the note, also when its folder is renamed", async () => {
  const clock = new Clock();
  const p = new MemoryPlatform("laptop", { "Racconti/Il faro.md": "x" }, () => clock.t);
  const s = await NoteSession.open(p, "Racconti/Il faro.md", { timers: clock });
  p.watch((c) => void s.onChange(c));
  await p.rename("Racconti", "Storie");
  await settle();
  assert.equal(s.path, "Storie/Il faro.md");
  s.edit("y");
  await s.flush();
  assert.equal(await p.read("Storie/Il faro.md"), "y");
  assert.equal(await p.read("Racconti/Il faro.md"), null);
});

test("a note that does not exist yet is made at the first save", async () => {
  const clock = new Clock();
  const p = new MemoryPlatform("phone", {}, () => clock.t);
  const s = await NoteSession.open(p, "Nuova.md", { timers: clock });
  assert.equal(s.text, "");
  s.edit("Prima riga");
  await clock.advance(1100);
  assert.equal(await p.read("Nuova.md"), "Prima riga");
});

test("a failed save keeps the text, says so, and tries again on the next edit", async () => {
  const { clock, p, s, events } = await setup();
  const write = p.write.bind(p);
  let fail = true;
  p.write = async (path, text) => {
    if (fail) throw new Error("Not allowed to change Il faro.md.");
    return write(path, text);
  };
  s.edit("uno");
  await clock.advance(1100);
  assert.equal(s.saveState, "failed");
  assert.ok(events.some((e) => e.type === "state" && e.error === "Not allowed to change Il faro.md."));
  assert.equal(p.journaled.get("Il faro.md"), "uno");
  fail = false;
  s.edit("uno due");
  await clock.advance(1100);
  assert.equal(await p.read("Il faro.md"), "uno due");
});
