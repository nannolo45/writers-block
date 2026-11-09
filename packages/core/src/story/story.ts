// Carried over from Story Planner 2.0.0 (`src/story.ts`) with Obsidian's vault replaced by the core's Platform and
// its Notice by a `say` the screen gives. Everything else is as it was.
//
// One story as the screen sees it: its plan (from the store) and its text (from the vault), kept in step both ways.
// A note story keeps its blocks in one note (manuscript.ts); a folder story keeps each block in a note of its own.
// Every change goes through here, so the plan and the text never disagree.
import type { Platform } from "../platform";
import { type Block, type Plan, blockById, blockId, emptyPlan, freeSpot, newBlock, noteNameFrom, storyName, titleFrom, uniqueName } from "./plan";
import { isMark } from "./manuscript";
import { type Manuscript, carve, emptyManuscript, joinParas, paragraphs, parse, serialize, splitFront } from "./manuscript";
import type { PlanStore } from "./store";
import type { Snapshot } from "./versions";

export type Source = { kind: "body" | "tail" | "lead"; id: string };

/** Reconciles a plan with what its manuscript note says: the note decides the story's order and what is crossed out. */
export function reconcile(p: Plan, m: Manuscript): Plan {
  const known = new Set(p.blocks.map((b) => b.id));
  const inFile = new Set([...m.order, ...m.extra.map((e) => e.id)]);
  let blocks = p.blocks.map((b) => {
    if (m.order.includes(b.id)) return { ...b, aside: null, branchOf: null, crossed: m.crossed.includes(b.id) };
    const ex = m.extra.find((e) => e.id === b.id);
    if (ex) return ex.kind === "branch" && b.branchOf ? { ...b, aside: null } : { ...b, branchOf: ex.kind === "branch" ? b.branchOf : null, aside: b.aside ?? { x: 40, y: 40 } };
    // a story block whose mark is gone from the note: kept, set aside
    if (p.order.includes(b.id)) return { ...b, aside: { x: 40, y: 40 }, crossed: false };
    return b;
  });
  let q: Plan = { ...p, blocks, order: [...m.order] };
  for (const id of inFile) {
    if (known.has(id)) continue;
    const k = m.order.indexOf(id);
    const prev = k > 0 ? blockById(q, m.order[k - 1]) : null;
    const spot = freeSpot(q, (prev?.mx ?? 20) + 40, (prev?.my ?? 20) + 20);
    const b = newBlock(id, m.titles[id] || titleFrom(m.body[id] ?? ""), {
      at: prev ? prev.at : 0.05,
      lane: prev?.lane ?? null,
      mx: spot.x,
      my: spot.y,
      crossed: m.crossed.includes(id),
      aside: k < 0 ? { x: 40, y: 40 } : null,
    });
    blocks = [...q.blocks, b];
    q = { ...q, blocks };
  }
  return q;
}

/** The manuscript a plan asks for: its order, crossed-out blocks, and the set-aside or branch blocks that have text. */
export function manuscriptFor(p: Plan, m: Manuscript): Manuscript {
  const order = p.order.filter((id) => blockById(p, id));
  const tail: Record<string, string> = {};
  let lead = m.lead;
  // loose text stays in the story: when its block leaves, it joins the block before it
  m.order.forEach((id, i) => {
    const t = m.tail[id];
    if (!t) return;
    let host = order.includes(id) ? id : "";
    for (let j = i - 1; !host && j >= 0; j--) if (order.includes(m.order[j])) host = m.order[j];
    if (host) tail[host] = tail[host] ? `${tail[host]}\n\n${t}` : t;
    else lead = lead ? `${lead}\n\n${t}` : t;
  });
  const extra = p.blocks.filter((b) => !order.includes(b.id) && (m.body[b.id] ?? "").trim()).map((b) => ({ id: b.id, kind: (b.branchOf ? "branch" : "aside") as "branch" | "aside" }));
  return { ...m, lead, order, crossed: order.filter((id) => blockById(p, id)?.crossed), extra, tail };
}

export class Story {
  m: Manuscript = emptyManuscript(); // note stories
  private texts = new Map<string, string>(); // folder stories: note path -> text
  private wrote = new Map<string, string>(); // path -> text this device just wrote (not read back as a change)
  private listeners = new Set<() => void>();
  loaded = false;
  missing = false; // the manuscript note is not in the vault

  constructor(
    private p: Platform,
    private store: PlanStore,
    public key: string,
    /** Tells the author something in plain words (the plugin's Notice). */
    private say: (message: string) => void = () => {},
  ) {}

  onChange(fn: () => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }
  plan(): Plan {
    return this.store.get(this.key) ?? emptyPlan(this.key);
  }
  get isNote() {
    return !!this.plan().manuscript;
  }
  /** The names of the notes right inside a folder. */
  private async namesIn(dir: string): Promise<string[]> {
    return (await this.p.list(dir, false).catch(() => []))
      .filter((e) => e.kind === "file")
      .map((e) => (e.path.split("/").pop() ?? e.path).replace(/\.[^.]+$/, ""));
  }
  /** The file's text, or null when it is not in the vault (or is a folder). */
  private async readText(path: string): Promise<string | null> {
    return path ? this.p.read(path).catch(() => null) : null;
  }

  // ---------- reading ----------

  async load() {
    const p = this.plan();
    if (p.manuscript) {
      const t = await this.readText(p.manuscript);
      this.missing = t === null;
      this.m = t !== null ? parse(t) : emptyManuscript();
      if (t !== null) await this.adopt(reconcile(p, this.m));
    } else {
      this.texts.clear();
      for (const b of p.blocks) if (b.note) await this.readNote(b.note);
      await this.adopt(reconcileSections(p, (path) => this.texts.get(path)));
    }
    this.loaded = true;
    this.emit();
  }
  private async readNote(path: string) {
    const t = await this.readText(path);
    if (t !== null) this.texts.set(path, t);
    else this.texts.delete(path);
  }
  /** Saves the plan only when it really changed. */
  private async adopt(q: Plan) {
    if (JSON.stringify(q) !== JSON.stringify(this.store.get(this.key))) await this.store.save(q);
  }
  /** A file changed in the vault: if it is part of this story, read it again. */
  async touched(path: string) {
    if (this.wrote.has(path)) {
      const t = await this.readText(path);
      if (t === this.wrote.get(path)) return void this.wrote.delete(path);
    }
    const p = this.plan();
    if (p.manuscript === path) {
      const t = await this.readText(path);
      if (t === null) return;
      this.m = parse(t);
      this.missing = false;
      await this.adopt(reconcile(this.plan(), this.m));
      this.emit();
    } else if (p.blocks.some((b) => b.note === path)) {
      await this.readNote(path);
      await this.adopt(reconcileSections(this.plan(), (x) => this.texts.get(x)));
      this.emit();
    }
  }

  /** A block's own text (without the loose text after it). */
  textOf(id: string): string {
    const p = this.plan();
    if (p.manuscript) return this.m.body[id] ?? "";
    const b = blockById(p, id);
    const ch = b?.parent ? blockById(p, b.parent) : null;
    if (ch?.note) return parseCached(this.texts.get(ch.note) ?? "").body[id] ?? "";
    return b?.note ? splitFront(this.texts.get(b.note) ?? "").body.trim() : "";
  }
  /** A chapter's note, for its sections: the note of the chapter, or the block's own. */
  chapterNote(id: string): string | null {
    const p = this.plan();
    const b = blockById(p, id);
    const ch = b?.parent ? blockById(p, b.parent) : b;
    return ch?.note ?? null;
  }
  tailOf(id: string): string {
    return this.isNote ? this.m.tail[id] ?? "" : "";
  }
  get lead(): string {
    return this.isNote ? this.m.lead : "";
  }
  /** Whether the block's note is in the vault, as last read. */
  noteExists(id: string): boolean {
    const note = this.chapterNote(id);
    return !!note && this.texts.has(note);
  }

  /** Everything needed to see or restore the story as it is now. */
  snapshot(): Snapshot {
    const p = this.plan();
    const texts: Record<string, string> = {};
    if (p.manuscript) texts[p.manuscript] = this.currentManuscriptText();
    else for (const b of p.blocks) if (b.note && this.texts.has(b.note)) texts[b.note] = this.texts.get(b.note)!;
    return { plan: JSON.parse(JSON.stringify(p)), texts };
  }
  private currentManuscriptText() {
    const p = this.plan();
    return serialize(manuscriptFor(p, this.m), (id) => blockById(p, id)?.title ?? "");
  }

  // ---------- writing ----------

  private async write(path: string, text: string) {
    this.wrote.set(path, text);
    if ((await this.readText(path)) === text) this.wrote.delete(path);
    else await this.p.write(path, text);
  }
  /** Saves a new plan; for a note story, the note is rewritten when the order, crossings or titles changed. */
  async change(fn: (p: Plan) => Plan) {
    const q = fn(this.plan());
    if (q.manuscript && !this.missing) {
      const m = manuscriptFor(q, this.m);
      const text = serialize(m, (id) => blockById(q, id)?.title ?? "");
      this.m = parse(text);
      await this.store.save(q);
      await this.write(q.manuscript, text);
    } else {
      await this.store.save(q);
      await this.writeChapters(q);
    }
    this.emit();
  }

  /** Chapters cut into sections: a section crossed out, restored or renamed in the plan is written into its
   *  chapter's note. A note is written only when that changes it. */
  private async writeChapters(q: Plan) {
    for (const ch of q.blocks) {
      if (!ch.note || ch.parent || !q.blocks.some((b) => b.parent === ch.id)) continue;
      const text = this.texts.get(ch.note);
      if (text === undefined) continue;
      const m = parse(text);
      const order = m.order.filter((id) => blockById(q, id)?.parent === ch.id && !blockById(q, id)?.aside);
      const sub: Plan = { ...q, order, blocks: q.blocks.filter((b) => b.parent === ch.id) };
      const next = serialize(manuscriptFor(sub, m), (id) => blockById(q, id)?.title ?? "");
      if (next === serialize(m, (id) => m.titles[id] ?? "")) continue;
      this.texts.set(ch.note, next);
      await this.write(ch.note, next);
    }
  }

  /** The sections of a chapter, in the note's order (the plan keeps them in that order too). */
  sectionsOf(chapter: string): Block[] {
    return this.plan().blocks.filter((b) => b.parent === chapter);
  }
  /** Moves a section to another place in its chapter: the chapter's note is rewritten in the new order. */
  async moveSection(chapter: string, id: string, to: number) {
    const p = this.plan();
    const ch = blockById(p, chapter);
    if (!ch?.note) return;
    const text = this.texts.get(ch.note);
    if (text === undefined) return;
    const m = parse(text);
    if (!m.order.includes(id)) return;
    const rest = m.order.filter((x) => x !== id);
    rest.splice(Math.max(0, Math.min(rest.length, to)), 0, id);
    const next = serialize({ ...m, order: rest }, (x) => blockById(p, x)?.title ?? m.titles[x] ?? "");
    this.texts.set(ch.note, next);
    await this.write(ch.note, next);
    await this.adopt(reconcileSections(this.plan(), (x) => this.texts.get(x)));
    this.emit();
  }
  /** After Make block in a chapter's note (the marks are already in its text): the note is read again. */
  async chapterChanged(path: string) {
    await this.readNote(path);
    await this.adopt(reconcileSections(this.plan(), (x) => this.texts.get(x)));
    this.emit();
  }

  /** A new block that has no text yet, at a point of the story (or as a branch, or set aside). */
  async addBlock(title: string, o: Partial<Block>, orderAt: number | null): Promise<string> {
    const p = this.plan();
    const id = blockId(p);
    const spot = freeSpot(p, o.mx ?? 60, o.my ?? 60);
    const b = newBlock(id, title, { ...o, mx: spot.x, my: spot.y });
    await this.change((q) => {
      const order = [...q.order];
      if (orderAt !== null) order.splice(Math.max(0, Math.min(order.length, orderAt)), 0, id);
      return { ...q, blocks: [...q.blocks, orderAt === null && !b.branchOf && !b.aside ? { ...b, aside: { x: 40, y: 40 } } : b], order };
    });
    return id;
  }

  /** Text selected in the manuscript (paragraphs a..b of a source) becomes a block of its own. */
  async makeBlock(src: Source, a: number, b: number): Promise<string | null> {
    const p = this.plan();
    if (p.manuscript) {
      const host = src.kind === "lead" ? null : blockById(p, src.id);
      if (host?.crossed && src.kind === "body") return void this.say("This block is crossed out: restore it first."), null;
      if (src.kind === "body" && host && !p.order.includes(host.id)) return void this.say("Put this block back in the story first, then cut it."), null;
      const id = blockId(p);
      const r = carve(this.m, src, a, b, id);
      if (!r) return void this.say("That is already a whole block. Select part of it to make a new one."), null;
      const text = r.m.body[id];
      const spot = freeSpot(p, (host?.mx ?? 20) + 40, (host?.my ?? 20) + 90);
      const nb = newBlock(id, titleFrom(text), { at: host?.at ?? 0.05, lane: host?.lane ?? null, when: host?.when ?? null, mx: spot.x, my: spot.y });
      this.m = r.m;
      await this.change((q) => ({ ...q, blocks: [...q.blocks, nb], order: [...r.m.order] }));
      return id;
    }
    // a folder story: the selection moves into a new note, placed after its block
    const host = blockById(p, src.id);
    if (!host?.note) return null;
    const whole = await this.readText(host.note);
    if (whole === null) return void this.say("This block's note is not in the vault any more."), null;
    const { front, body } = splitFront(whole);
    const ps = paragraphs(body);
    if (a === 0 && b === ps.length - 1) return void this.say("That is the whole note. Select part of it to make a new block."), null;
    const sel = joinParas(ps.slice(a, b + 1));
    const rest = joinParas([...ps.slice(0, a), ...ps.slice(b + 1)]);
    const dir = host.note.split("/").slice(0, -1).join("/");
    const name = uniqueName(noteNameFrom(titleFrom(sel, 6).replace(/…$/, "")), await this.namesIn(dir));
    const path = `${dir ? dir + "/" : ""}${name}.md`;
    await this.write(path, sel + "\n");
    await this.write(host.note, front + rest + "\n");
    this.texts.set(path, sel + "\n");
    this.texts.set(host.note, front + rest + "\n");
    const id = blockId(p);
    const spot = freeSpot(p, host.mx + 40, host.my + 90);
    const nb = newBlock(id, name, { note: path, at: host.at, lane: host.lane, when: host.when, mx: spot.x, my: spot.y });
    await this.change((q) => {
      const order = [...q.order];
      const k = order.indexOf(host.id);
      order.splice(k < 0 ? order.length : k + 1, 0, id);
      return { ...q, blocks: [...q.blocks, nb], order };
    });
    return id;
  }

  /** Every paragraph not in a block becomes a block (a quick start for a note with no blocks yet). */
  async blocksFromParagraphs() {
    const p = this.plan();
    if (!p.manuscript) return;
    const ps = paragraphs(this.m.lead);
    if (!ps.length) return;
    let m: Manuscript = { ...this.m, lead: "", order: [...this.m.order], body: { ...this.m.body } };
    const blocks: Block[] = [];
    let q = p;
    ps.forEach((t, i) => {
      const id = blockId(q);
      m.body[id] = t;
      m.order.splice(i, 0, id);
      const nb = newBlock(id, titleFrom(t), { at: Math.min(0.97, 0.03 + (0.94 * i) / Math.max(1, ps.length - 1)), mx: 40 + (i % 6) * 200, my: 40 + Math.floor(i / 6) * 110 });
      blocks.push(nb);
      q = { ...q, blocks: [...q.blocks, nb] };
    });
    this.m = m;
    await this.change((x) => ({ ...x, blocks: [...x.blocks, ...blocks], order: [...m.order] }));
  }

  /** A block with no text yet gets a place to be written: a note of its own (folder stories). */
  async noteFor(id: string): Promise<string | null> {
    const p = this.plan();
    const b = blockById(p, id);
    if (!b || p.manuscript) return null;
    if (b.note) return b.note;
    const folder = await this.p.stat(p.folder).catch(() => null);
    if (folder?.kind !== "folder") return void this.say(`The folder “${p.folder}” is not in the vault any more.`), null;
    const name = uniqueName(noteNameFrom(b.title), await this.namesIn(p.folder));
    const path = `${p.folder}/${name}.md`;
    await this.write(path, b.idea ? `%% ${b.idea.replace(/%/g, "")} %%\n\n` : "");
    this.texts.set(path, "");
    await this.change((q) => ({ ...q, blocks: q.blocks.map((x) => (x.id === id ? { ...x, note: path } : x)) }));
    return path;
  }
  /** Links a note of the vault as a block (folder stories). */
  async linkNote(path: string, orderAt: number) {
    await this.readNote(path);
    await this.addBlock((path.split("/").pop() ?? path).replace(/\.md$/i, ""), { note: path }, orderAt);
  }

  /** Puts back the story as it was in a version: its plan and its text. Notes that were added since are left alone. */
  async restore(s: Snapshot) {
    // Folders are made as needed by the Platform's write.
    for (const [path, text] of Object.entries(s.texts)) await this.write(path, text);
    const p = { ...s.plan, folder: this.key, revision: { ...s.plan.revision, step: this.plan().revision.step } };
    await this.store.save(p);
    await this.load();
  }

  /** The name a new note story would show: used in messages. */
  get name() {
    return storyName(this.key);
  }
}

/** For a version: a block's text in a snapshot, read the same way as the live story. */
const parsed = new WeakMap<Snapshot, Manuscript>();
export function snapText(s: Snapshot, id: string): string {
  const p = s.plan;
  if (p.manuscript) {
    let m = parsed.get(s);
    if (!m) parsed.set(s, (m = parse(s.texts[p.manuscript] ?? "")));
    return m.body[id] ?? "";
  }
  const b = blockById(p, id);
  const ch = b?.parent ? blockById(p, b.parent) : null;
  if (ch?.note) return parseCached(s.texts[ch.note] ?? "").body[id] ?? "";
  return b?.note ? splitFront(s.texts[b.note] ?? "").body.trim() : "";
}

/** The last few chapter texts read, parsed once. */
const parsedTexts = new Map<string, Manuscript>();
function parseCached(text: string): Manuscript {
  let m = parsedTexts.get(text);
  if (!m) {
    if (parsedTexts.size > 64) parsedTexts.clear();
    parsedTexts.set(text, (m = parse(text)));
  }
  return m;
}

/**
 * Chapters cut into sections (PLAN, section 14, question 17): in a novel, a chapter's note can hold marks of its
 * own. Each marked block becomes a section of that chapter (`parent`), in the note's order; a section whose mark is
 * gone from the note goes back to the story's table, set aside, as in a short story. `textOf(path)` is the chapter
 * note's text as last read (undefined when not read).
 */
export function reconcileSections(p: Plan, textOf: (path: string) => string | undefined): Plan {
  if (p.manuscript) return p;
  let blocks = [...p.blocks];
  let changed = false;
  for (const ch of p.blocks) {
    if (!ch.note || ch.parent) continue;
    const t = textOf(ch.note);
    if (t === undefined) continue;
    const had = blocks.filter((b) => b.parent === ch.id);
    if (!had.length && !t.split("\n").some(isMark)) continue;
    const m = parseCached(t);
    const inNote = [...m.order, ...m.extra.map((e) => e.id)].filter((id) => id !== ch.id && !p.order.includes(id));
    const mine: Block[] = [];
    inNote.forEach((id, k) => {
      const b = blocks.find((x) => x.id === id);
      const crossed = m.crossed.includes(id);
      const aside = m.extra.some((e) => e.id === id);
      if (!b) {
        mine.push(newBlock(id, m.titles[id] || titleFrom(m.body[id] ?? ""), { parent: ch.id, at: ch.at, lane: ch.lane, when: ch.when, mx: ch.mx + 24, my: ch.my + 80 + k * 72, crossed, aside: aside ? { x: 40, y: 40 } : null }));
      } else mine.push({ ...b, parent: ch.id, branchOf: null, crossed, aside: aside ? (b.aside ?? { x: 40, y: 40 }) : null });
    });
    // a section whose mark is gone: back on the story's table
    const gone = had.filter((b) => !inNote.includes(b.id)).map((b) => ({ ...b, parent: null, aside: { x: 40, y: 40 }, crossed: false }));
    const ids = new Set([...mine, ...gone].map((b) => b.id));
    const rest = blocks.filter((b) => !ids.has(b.id));
    const at = rest.findIndex((b) => b.id === ch.id);
    const next = [...rest.slice(0, at + 1), ...mine, ...rest.slice(at + 1), ...gone];
    if (JSON.stringify(next) !== JSON.stringify(blocks)) {
      blocks = next;
      changed = true;
    }
  }
  if (!changed) return p;
  const sections = new Set(blocks.filter((b) => b.parent).map((b) => b.id));
  return { ...p, blocks, order: p.order.filter((id) => !sections.has(id)) };
}
