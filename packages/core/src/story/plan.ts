// Carried over from Story Planner 2.0.0 (`src/plan.ts`) as it is (PLAN, section 6, "Story planning and editing").
// The plan of one story, and everything about it that needs no Obsidian (tested in plain Node).
//
// A story is either a folder (a novel: each block is a note of its own) or a single note (a short story or a poem:
// each block is a section of that note, marked by a small hidden line; see manuscript.ts).
// The plan keeps what the text cannot: titles, plotlines, beats, places on the map, links, branches, comments,
// the time line and the revision steps.
import { type Framework, type Kind, defaultFramework, frameworkById, frameworksFor, nearestBeat } from "./frameworks";

export interface Character {
  id: string;
  name: string;
  wants: string;
  because: string;
  but: string;
  change: string;
}
export interface Item {
  id: string;
  text: string;
}
/** A plotline: in Edit the same thing is called a thread, and it gives a block its colour. */
export interface Lane {
  id: string;
  name: string;
  color: string;
}
export interface When {
  pos: number; // 0 = earliest, 100 = latest
  label: string; // "30 years ago", "Day 1, 18:00"…
}
export interface Block {
  id: string;
  title: string;
  lane: string | null;
  at: number; // where in the shape of the story (0..1): gives its beat
  when: When | null; // when it happens, for the time line
  mx: number; // place on the map
  my: number;
  idea: string; // for blocks not written yet, and branches
  branchOf: string | null; // a direction the story could take from that block
  crossed: boolean; // crossed out: kept in its place as a trace, not part of the story
  aside: { x: number; y: number } | null; // set aside: on the table, not in the story
  note: string | null; // folder stories: the note that holds the text
  mode: "scene" | "summary";
  comments: string[];
  /** A section of a chapter (novels, PLAN section 14, question 17): the chapter's block. Its text is a block of the
   *  chapter's note, cut with marks as in a short story, and its order is the note's. The plugin does not know this
   *  field and keeps the chapter as one block. */
  parent?: string | null;
}
export interface Link {
  a: string;
  b: string;
  color: string;
}
export interface Stroke {
  d: string;
  color: string;
}
export interface Sticky {
  id: string;
  text: string;
  x: number;
  y: number;
}
export interface Revision {
  step: string;
  done: string[]; // "short:structure"
  pov: Record<string, number>;
  answers: Record<string, string>;
  theme: string;
  motifs: string[];
  checks: string[];
  passDone: string[]; // "pov:blockId"
}
export interface Plan {
  folder: string; // the story: a folder path, or a note path ending in .md
  manuscript: string; // note stories: the note; folder stories: ""
  kind: Kind;
  /** A kind this version does not know (written by a newer app), kept exactly as written; `kind` acts as a novel. */
  keptKind?: string;
  framework: string;
  premise: string;
  characters: Character[];
  places: Item[];
  themes: Item[];
  ideas: Item[];
  lanes: Lane[];
  blocks: Block[];
  order: string[]; // the story, in order (crossed-out blocks keep their place)
  links: Link[];
  stickies: Sticky[];
  mapStrokes: Stroke[];
  boardStrokes: Stroke[];
  revision: Revision;
}

export const LANE_COLORS = ["#6aa5f5", "#e9a94f", "#ee6fa3", "#4fb0a5", "#a58bf5", "#d9d36a"];
export const LANE_PAPER = ["#f3eee4", "#f6ead2", "#f6e3ea", "#e3f1ee", "#ece6f8", "#f3f1d8"];
export const INKS = ["#e05555", "#e9a94f", "#6aa5f5"];

export const isNoteStory = (key: string) => /\.md$/i.test(key);
export const storyName = (key: string) => (key.split("/").pop() ?? key).replace(/\.md$/i, "");

export function emptyRevision(): Revision {
  return { step: "", done: [], pov: {}, answers: {}, theme: "", motifs: [], checks: [], passDone: [] };
}
export function emptyPlan(folder: string, kind?: Kind): Plan {
  const k: Kind = kind ?? (isNoteStory(folder) ? "short" : "novel");
  return {
    folder,
    manuscript: isNoteStory(folder) ? folder : "",
    kind: k,
    framework: defaultFramework(k),
    premise: "",
    characters: [],
    places: [],
    themes: [],
    ideas: [],
    lanes: [],
    blocks: [],
    order: [],
    links: [],
    stickies: [],
    mapStrokes: [],
    boardStrokes: [],
    revision: emptyRevision(),
  };
}
export function newBlock(id: string, title: string, o: Partial<Block> = {}): Block {
  return { id, title, lane: null, at: 0.5, when: null, mx: 40, my: 40, idea: "", branchOf: null, crossed: false, aside: null, note: null, mode: "scene", comments: [], parent: null, ...o };
}

export function newId(now = Date.now(), rnd = Math.random()): string {
  return `${now.toString(36)}${Math.floor(rnd * 36 ** 4).toString(36).padStart(4, "0")}`;
}
/** A short id for a block, unused in the plan: short because it shows in the manuscript's hidden marks. */
export function blockId(p: Plan, rnd = Math.random): string {
  const taken = new Set(p.blocks.map((b) => b.id));
  for (;;) {
    const id = "b" + Math.floor(rnd() * 36 ** 3).toString(36).padStart(3, "0");
    if (!taken.has(id)) return id;
  }
}

/** The plan's file. A folder: "Romanzi/Giovanni e Annie" -> "Romanzi__Giovanni e Annie.md". A note: "Racconti/Il faro.md" -> "Racconti__Il faro · note.md". */
export const planFileName = (folder: string) => (isNoteStory(folder) ? `${folder.replace(/\.md$/i, "").replace(/\//g, "__")} · note.md` : `${folder.replace(/\//g, "__") || "Vault"}.md`);

// ---------- file: one line of text, then one JSON block (backticks inside the data escaped) ----------

export function toFile(plan: Plan): string {
  const { keptKind, ...rest } = plan;
  const p = keptKind ? { ...rest, kind: keptKind } : rest;
  const json = JSON.stringify(p, null, 1).replace(/`/g, "\\u0060");
  return `The plan of “${storyName(p.folder)}”. Kept by the Story Planner plugin: change it there.\n\n\`\`\`json\n${json}\n\`\`\`\n`;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
const arr = (v: unknown): any[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object") : []);
const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
const clamp01 = (n: number) => Math.min(1, Math.max(0, n));
const isColor = (c: unknown) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

export function fromFile(text: string): Plan | null {
  const m = /```json\s*\n([\s\S]*?)\n```/.exec(text);
  if (!m) return null;
  let raw: any;
  try {
    raw = JSON.parse(m[1]);
  } catch {
    return null;
  }
  return fromData(raw);
}

/** Reads a plan from parsed JSON: tolerant of missing parts, and of plans written by Story Planner 1.x (scenes). */
export function fromData(raw: any): Plan | null {
  if (!raw || typeof raw !== "object" || typeof raw.folder !== "string") return null;
  const kind: Kind = raw.kind === "short" || raw.kind === "poem" ? raw.kind : "novel";
  const items = (v: unknown) => arr(v).filter((x) => typeof x.id === "string").map((x) => ({ id: x.id, text: str(x.text) }));
  const lanes = arr(raw.lanes).filter((x) => typeof x.id === "string").map((x, i) => ({ id: x.id, name: str(x.name) || "Plotline", color: isColor(x.color) ? x.color : LANE_COLORS[i % LANE_COLORS.length] }));
  let blocks: Block[] = arr(raw.blocks)
    .filter((x) => typeof x.id === "string")
    .map((x) =>
      newBlock(x.id, str(x.title) || "Untitled", {
        lane: typeof x.lane === "string" ? x.lane : null,
        at: clamp01(num(x.at, 0.5)),
        when: x.when && typeof x.when === "object" && Number.isFinite(x.when.pos) ? { pos: Math.min(100, Math.max(0, x.when.pos)), label: str(x.when.label) } : null,
        mx: num(x.mx, 40),
        my: num(x.my, 40),
        idea: str(x.idea),
        branchOf: typeof x.branchOf === "string" ? x.branchOf : null,
        crossed: x.crossed === true,
        aside: x.aside && typeof x.aside === "object" ? { x: num(x.aside.x, 40), y: num(x.aside.y, 40) } : null,
        note: typeof x.note === "string" ? x.note : null,
        mode: x.mode === "summary" ? "summary" : "scene",
        comments: strs(x.comments),
        parent: typeof x.parent === "string" ? x.parent : null,
      }),
    );
  let order = strs(raw.order);
  // Story Planner 1.x: scenes were notes placed at a point of the story; each becomes a block of its own note
  if (!blocks.length && Array.isArray(raw.scenes)) {
    const scenes = arr(raw.scenes)
      .filter((x) => typeof x.id === "string" && typeof x.path === "string")
      .map((x) => ({ id: x.id as string, path: x.path as string, at: clamp01(num(x.at, 0)), lane: typeof x.lane === "string" ? x.lane : null }))
      .sort((a, b) => a.at - b.at || a.path.localeCompare(b.path));
    blocks = scenes.map((s, i) => newBlock(s.id, (s.path.split("/").pop() ?? s.path).replace(/\.md$/i, ""), { note: s.path, at: s.at, lane: s.lane, mx: 40 + (i % 6) * 200, my: 40 + Math.floor(i / 6) * 120 }));
    order = scenes.map((s) => s.id);
  }
  const ids = new Set(blocks.map((b) => b.id));
  const sections = new Set(blocks.filter((b) => typeof b.parent === "string" && ids.has(b.parent)).map((b) => b.id));
  order = order.filter((id, i) => ids.has(id) && order.indexOf(id) === i && !sections.has(id));
  // a block is in the story, set aside, or a branch: never lost
  for (const b of blocks) {
    if (b.parent && !ids.has(b.parent)) b.parent = null;
    if (b.parent) {
      // a section lives in its chapter, not in the story's order
      b.branchOf = null;
      continue;
    }
    if (b.branchOf && !ids.has(b.branchOf)) b.branchOf = null;
    const inStory = order.includes(b.id);
    if (inStory) (b.branchOf = null), (b.aside = null);
    else if (!b.branchOf && !b.aside) b.aside = { x: 40, y: 40 };
  }
  const rv = raw.revision && typeof raw.revision === "object" ? raw.revision : {};
  const numMap = (v: any) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([, n]) => typeof n === "number")) as Record<string, number>;
  const strMap = (v: any) => Object.fromEntries(Object.entries(v && typeof v === "object" ? v : {}).filter(([, n]) => typeof n === "string")) as Record<string, string>;
  const fwOk = frameworksFor(kind).some((f) => f.id === raw.framework);
  return {
    folder: raw.folder,
    manuscript: str(raw.manuscript) || (isNoteStory(raw.folder) ? raw.folder : ""),
    kind,
    ...(typeof raw.kind === "string" && raw.kind && raw.kind !== kind ? { keptKind: raw.kind } : {}),
    framework: fwOk ? raw.framework : defaultFramework(kind),
    premise: str(raw.premise),
    characters: arr(raw.characters).filter((x) => typeof x.id === "string").map((x) => ({ id: x.id, name: str(x.name), wants: str(x.wants), because: str(x.because), but: str(x.but), change: str(x.change) })),
    places: items(raw.places),
    themes: items(raw.themes),
    ideas: items(raw.ideas),
    lanes,
    blocks,
    order,
    links: arr(raw.links).filter((l) => ids.has(l.a) && ids.has(l.b) && l.a !== l.b).map((l) => ({ a: l.a, b: l.b, color: isColor(l.color) ? l.color : INKS[1] })),
    stickies: arr(raw.stickies).filter((x) => typeof x.id === "string").map((x) => ({ id: x.id, text: str(x.text), x: num(x.x, 40), y: num(x.y, 40) })),
    mapStrokes: arr(raw.mapStrokes).filter((x) => typeof x.d === "string").map((x) => ({ d: x.d, color: isColor(x.color) ? x.color : INKS[0] })),
    boardStrokes: arr(raw.boardStrokes).filter((x) => typeof x.d === "string").map((x) => ({ d: x.d, color: isColor(x.color) ? x.color : INKS[0] })),
    revision: {
      step: str(rv.step),
      done: strs(rv.done),
      pov: numMap(rv.pov),
      answers: strMap(rv.answers),
      theme: str(rv.theme),
      motifs: strs(rv.motifs),
      checks: strs(rv.checks),
      passDone: strs(rv.passDone),
    },
  };
}

// ---------- reading the plan ----------

export const blockById = (p: Plan, id: string) => p.blocks.find((b) => b.id === id) ?? null;
/** The story, in order: crossed-out blocks included (they keep their place). */
export const storyBlocks = (p: Plan): Block[] => p.order.map((id) => blockById(p, id)).filter((b): b is Block => !!b);
/** The story as it reads: without the crossed-out blocks. */
export const liveBlocks = (p: Plan): Block[] => storyBlocks(p).filter((b) => !b.crossed);
export const asideBlocks = (p: Plan): Block[] => p.blocks.filter((b) => !p.order.includes(b.id) && !b.branchOf && !b.parent);
/** A chapter's sections, as the plan knows them (their order is the chapter note's: see Story.sectionsOf). */
export const sectionsIn = (p: Plan, chapter: string): Block[] => p.blocks.filter((b) => b.parent === chapter);
/** A section's number: its chapter's number and its place in the chapter ("3.2"); "" when not in the story. */
export function sectionNumber(p: Plan, id: string): string {
  const b = blockById(p, id);
  if (!b?.parent) return "";
  const n = numberOf(p, b.parent);
  const live = sectionsIn(p, b.parent).filter((x) => !x.crossed && !x.aside);
  const k = live.findIndex((x) => x.id === id);
  return n === "" || k < 0 ? "" : `${n}.${k + 1}`;
}
export const branchBlocks = (p: Plan): Block[] => p.blocks.filter((b) => !!b.branchOf);
export const branchesOf = (p: Plan, id: string): Block[] => p.blocks.filter((b) => b.branchOf === id);
/** The number a block has in the story ("" for crossed-out, set-aside blocks and branches). */
export function numberOf(p: Plan, id: string): number | "" {
  const k = liveBlocks(p).findIndex((b) => b.id === id);
  return k < 0 ? "" : k + 1;
}

/** For each beat of the framework, its blocks in story order (a block belongs to the nearest beat). */
export function blocksByBeat(p: Plan, fw: Framework = frameworkById(p.framework)): Block[][] {
  const out: Block[][] = fw.beats.map(() => []);
  for (const b of storyBlocks(p)) out[nearestBeat(fw, b.at)].push(b);
  return out;
}
/** Blocks whose beat comes before the beat of a block told earlier: the order and the shape disagree there. */
export function outOfShape(p: Plan, fw: Framework = frameworkById(p.framework)): Block[] {
  const live = liveBlocks(p);
  let maxBeat = -1;
  const out: Block[] = [];
  for (const b of live) {
    const beat = nearestBeat(fw, b.at);
    if (beat < maxBeat) out.push(b);
    maxBeat = Math.max(maxBeat, beat);
  }
  return out;
}
/** Where a new block for a beat goes in the story: after the last block whose point is not later. */
export function orderIndexFor(p: Plan, at: number): number {
  let pos = 0;
  storyBlocks(p).forEach((b, k) => {
    if (b.at <= at) pos = k + 1;
  });
  return pos;
}

/** A free spot on the map near a point, so new blocks never land on top of others. */
export function freeSpot(p: Plan, x: number, y: number, w = 170, h = 64, maxX = 1500, maxY = 900): { x: number; y: number } {
  const hits = (cx: number, cy: number) => p.blocks.some((b) => Math.abs(b.mx - cx) < w + 10 && Math.abs(b.my - cy) < h + 10);
  for (let r = 0; r < 12; r++)
    for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1], [-1, 1], [2, 0], [0, 2], [-1, 0], [0, -1]]) {
      const cx = Math.max(8, Math.min(maxX - w, x + dx * (w + 20) * (r + 1) * (dx || dy ? 1 : 0)));
      const cy = Math.max(8, Math.min(maxY - h, y + dy * (h + 30) * (r + 1)));
      if (!hits(cx, cy)) return { x: Math.round(cx), y: Math.round(cy) };
    }
  return { x: Math.round(x), y: Math.round(y) };
}

// ---------- changes ----------

export const withBlock = (p: Plan, id: string, patch: Partial<Block>): Plan => ({ ...p, blocks: p.blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)) });

/** Moves a block of the story to a new place in the order (crossed-out ones included). */
export function moveInOrder(p: Plan, id: string, to: number): Plan {
  const rest = p.order.filter((x) => x !== id);
  rest.splice(Math.max(0, Math.min(rest.length, to)), 0, id);
  return { ...p, order: rest };
}
export function setAside(p: Plan, id: string, x: number, y: number): Plan {
  return { ...withBlock(p, id, { aside: { x, y }, branchOf: null }), order: p.order.filter((o) => o !== id) };
}
export function putBack(p: Plan, id: string, at = p.order.length): Plan {
  const q = withBlock(p, id, { aside: null, branchOf: null });
  return { ...q, order: [...p.order.slice(0, at), id, ...p.order.slice(at).filter((o) => o !== id)] };
}
/** A branch becomes part of the story, after its block, or instead of it (which crosses that block out). */
export function useBranch(p: Plan, id: string, instead: boolean): Plan {
  const b = blockById(p, id);
  if (!b || !b.branchOf) return p;
  const parent = b.branchOf;
  let q = withBlock(p, id, { branchOf: null, aside: null });
  if (instead) q = withBlock(q, parent, { crossed: true });
  const k = q.order.indexOf(parent);
  const order = q.order.filter((o) => o !== id);
  order.splice(k < 0 ? order.length : k + 1, 0, id);
  return { ...q, order };
}
/** Removes a block from the plan for good, with its links (used only for blocks that hold no text). */
export function dropBlock(p: Plan, id: string): Plan {
  return {
    ...p,
    blocks: p.blocks.filter((b) => b.id !== id).map((b) => (b.branchOf === id ? { ...b, branchOf: null, aside: { x: b.mx, y: b.my } } : b)),
    order: p.order.filter((o) => o !== id),
    links: p.links.filter((l) => l.a !== id && l.b !== id),
  };
}

/** A note or folder was renamed or moved: the paths that follow it. Returns null when nothing changed. */
export function renamed(p: Plan, oldPath: string, newPath: string): Plan | null {
  let changed = false;
  const move = (s: string) => {
    if (s === oldPath) return (changed = true), newPath;
    if (s.startsWith(oldPath + "/")) return (changed = true), newPath + s.slice(oldPath.length);
    return s;
  };
  const blocks = p.blocks.map((b) => (b.note ? { ...b, note: move(b.note) } : b));
  const folder = move(p.folder);
  const manuscript = p.manuscript ? move(p.manuscript) : "";
  return changed ? { ...p, folder, manuscript, blocks } : null;
}

export function countWords(text: string): number {
  const body = text.replace(/^---\n[\s\S]*?\n---\n?/, "").replace(/%%[\s\S]*?%%/g, "").replace(/<!--[\s\S]*?-->/g, "");
  const m = body.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu);
  return m ? m.length : 0;
}

/** A name not used yet in the folder: "New scene", "New scene (1)", … */
export function uniqueName(base: string, taken: string[]): string {
  const set = new Set(taken.map((t) => t.toLowerCase()));
  if (!set.has(base.toLowerCase())) return base;
  for (let i = 1; ; i++) if (!set.has(`${base} (${i})`.toLowerCase())) return `${base} (${i})`;
}
/** A note name made from a text: no characters Windows or links cannot take, and not too long. */
export function noteNameFrom(text: string, max = 60): string {
  const clean = text.replace(/[\\/:*?"<>|#^[\]%«»]/g, " ").replace(/\s+/g, " ").trim();
  return (clean.length > max ? clean.slice(0, max).replace(/\s+\S*$/, "") : clean) || "New scene";
}
/** A title from the first words of a text. */
export function titleFrom(text: string, words = 4): string {
  const w = text.replace(/[«»"“”]/g, "").replace(/^[#>\-*\s]+/, "").split(/\s+/).filter(Boolean);
  const t = w.slice(0, words).join(" ").replace(/[,.:;!?]+$/, "");
  return (t || "Untitled") + (w.length > words ? "…" : "");
}
