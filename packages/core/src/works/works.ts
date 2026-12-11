// Works (APP_DESIGN, sections 3 and 4): a folder or one note the app treats as a novel, a short story, a poem, a
// collection or notes. Nothing moves on disk. A work comes from, in this order:
//   1. its own small file, `_works/<key>.md` (only the app writes it; neither plugin knows the folder);
//   2. Story Planner's plan, `_planner/<key>.md`: every story he planned in Obsidian is a work on the first open;
//   3. one of his tags that means a kind (decision 13, B), on the folder or note itself;
//   4. a tag meaning a note kind (Short story, Poem) on the folder above: each note and folder right inside it is a
//      work of that kind ("Racconti" holds short stories; "Poesie" holds poems); a folder with a note of its own name
//      inside ("Il faro/Il faro.md") gives that note. A folder kind (Novel, Collection, Notes) is not passed down: the
//      notes of a novel are its chapters.
// Nothing is written for 2, 3 and 4 until he changes something. A kind the app does not know is kept as written.
import { readDataBlock, writeDataFile } from "../formats/datafile";
import { cleanFlow, KIND_FLOW, type FlowsData } from "./flows";
import type { Change, Platform } from "../platform";
import { guessKind, isKnownKind, kindInfo, type KnownKind, type Mode } from "./kinds";

export const WORKS = "_works";
export const TAG_KINDS = `${WORKS}/_tags.md`;
/** 0.35.0: his own flows and the default one (flows.ts). */
export const FLOWS_FILE = `${WORKS}/_flows.md`;

/** A work's file, named as `_planner` names plans: the path with "/" as "__"; a note work ends " · note". */
export const workKey = (path: string) => (/\.md$/i.test(path) ? `${path.replace(/\.md$/i, "").replace(/\//g, "__")} · note` : path.replace(/\//g, "__") || "Vault");
export const workFile = (path: string) => `${WORKS}/${workKey(path)}.md`;

/** What `_works/<key>.md` holds. Fields the app does not know are kept as they are. */
export interface WorkData {
  /** Whose file this is: the folder or note path (the key alone cannot tell "a__b" from "a/b"). */
  path: string;
  /** novel, short, poem, collection, notes; any other word is kept; "none" says "not a work", whatever tags say. */
  kind: string;
  title?: string;
  subtitle?: string;
  author?: string;
  cover?: string;
  modes?: Mode[];
  goal?: { words: number; date?: string };
  bible?: string;
  book?: Record<string, unknown>;
  shelf?: number;
  /** On the Library's "Archived" shelf, folded away. */
  archived?: boolean;
  [field: string]: unknown;
}

export function readWork(text: string): WorkData | null {
  const d = readDataBlock(text) as WorkData | null;
  if (!d || typeof d !== "object" || typeof d.path !== "string" || typeof d.kind !== "string") return null;
  return d;
}
export function writeWork(d: WorkData): string {
  const name = d.title || d.path.split("/").pop()!.replace(/\.md$/i, "");
  return writeDataFile(`How Writer’s Block treats “${name}”: its kind, title and goal. Kept by the app.`, d);
}

/** One thing in the vault, as the resolver needs it. */
export interface Item {
  path: string;
  folder: boolean;
}
export interface Work {
  path: string;
  folder: boolean;
  /** As written; may be a kind this version does not know. */
  kind: string;
  known: boolean;
  /** Where the kind came from. */
  from: "file" | "plan" | "tag" | "folder-tag";
  /** The tag that gave the kind (from "tag" and "folder-tag"). */
  tag?: string;
  data: WorkData | null;
  title: string;
}

export interface ResolveInput {
  items: Item[];
  files: WorkData[];
  /** The story folder (or note) and kind of each plan. */
  plans: { folder: string; kind: string }[];
  /** His own tags on an item (File Organizer's), not those passed down. */
  tagsOf: (path: string) => string[];
  /** What a tag means: a kind, or null. */
  kindOfTag: (tagId: string) => string | null;
}

const titleOf = (path: string) => path.split("/").pop()!.replace(/\.md$/i, "");
const parent = (path: string) => (path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "");
const hidden = (path: string) => path.split("/").some((p) => p.startsWith("_") || p.startsWith("."));
const isNote = (path: string) => /\.md$/i.test(path);

/** Every work in the vault, outermost first, by path. */
export function resolveWorks(input: ResolveInput): Work[] {
  const items = input.items.filter((i) => !hidden(i.path) && (i.folder || isNote(i.path)));
  const byPath = new Map(items.map((i) => [i.path, i]));
  const out = new Map<string, Work>();
  const none = new Set<string>();
  const add = (w: Omit<Work, "known" | "title">) => {
    if (out.has(w.path) || none.has(w.path)) return;
    out.set(w.path, { ...w, known: isKnownKind(w.kind), title: (w.data?.title as string) || titleOf(w.path) });
  };
  for (const d of input.files) {
    const it = byPath.get(d.path);
    if (!it) continue;
    if (d.kind === "none") none.add(d.path);
    else add({ path: d.path, folder: it.folder, kind: d.kind, from: "file", data: d });
  }
  const fileOf = new Map(input.files.map((d) => [d.path, d]));
  for (const p of input.plans) {
    const it = byPath.get(p.folder);
    if (it) add({ path: p.folder, folder: it.folder, kind: p.kind, from: "plan", data: fileOf.get(p.folder) ?? null });
  }
  const tagKind = (path: string) => {
    for (const id of input.tagsOf(path)) {
      const k = input.kindOfTag(id);
      if (k) return { kind: k, tag: id };
    }
    return null;
  };
  for (const it of items) {
    const t = tagKind(it.path);
    if (!t) continue;
    const info = kindInfo(t.kind);
    // a note kind on a folder is a shelf: what is right inside it is the work, not the folder
    if (it.folder && info && info.is === "note") continue;
    add({ path: it.path, folder: it.folder, kind: t.kind, from: "tag", tag: t.tag, data: fileOf.get(it.path) ?? null });
  }
  for (const it of items) {
    const t = tagKind(parent(it.path));
    if (!t || !parent(it.path)) continue;
    const info = kindInfo(t.kind);
    if (!info || info.is !== "note") continue;
    let path = it.path;
    let folder = it.folder;
    if (folder) {
      // A story kept as a folder with its own note inside ("Il faro/Il faro.md", Obsidian's folder note): the note is
      // the story. A folder already holding a work of its own is left as it is.
      const own = `${path}/${titleOf(path)}.md`;
      if (byPath.has(own)) (path = own), (folder = false);
      else if ([...out.keys()].some((w) => w.startsWith(path + "/"))) continue;
    }
    add({ path, folder, kind: t.kind, from: "folder-tag", tag: t.tag, data: fileOf.get(path) ?? null });
  }
  // A work inside another one belongs to it (a chapter of a novel, a story's notes), unless he made it one himself.
  const all = [...out.values()];
  const folders = all.filter((w) => w.folder);
  return all
    .filter((w) => w.from === "file" || !folders.some((f) => f.path !== w.path && w.path.startsWith(f.path + "/")))
    .sort((a, b) => a.path.localeCompare(b.path));
}

/** The work a note or folder belongs to: the innermost work at or above it. */
export function workOf(works: Work[], path: string): Work | null {
  let best: Work | null = null;
  for (const w of works) if ((path === w.path || (w.folder && path.startsWith(w.path + "/"))) && (!best || w.path.length > best.path.length)) best = w;
  return best;
}

/**
 * The works' files and what his tags mean. Changed by a sync? Read again. Every write goes through the Platform.
 */
export class WorkStore {
  files = new Map<string, WorkData>(); // by work path
  /** What each tag means, as he set it ("none": nothing); tags not here are guessed from their names. */
  tagKinds: Record<string, string> = {};
  /** His own flows and the default one. */
  flows: FlowsData = { mine: [], default: KIND_FLOW };
  private fileOfPath = new Map<string, string>(); // work path -> its file
  private listeners = new Set<() => void>();
  private ownWrites = new Map<string, string>();

  constructor(private p: Platform) {}

  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  async load() {
    this.files.clear();
    this.fileOfPath.clear();
    this.flows = { mine: [], default: KIND_FLOW };
    for (const e of await this.p.list(WORKS, false).catch(() => [])) if (e.kind === "file") await this.readFile(e.path);
    this.emit();
  }
  private async readFile(path: string) {
    const text = await this.p.read(path).catch(() => null);
    if (path === TAG_KINDS) {
      const d = text ? (readDataBlock(text) as { tags?: Record<string, string> } | null) : null;
      this.tagKinds = d?.tags && typeof d.tags === "object" ? { ...d.tags } : {};
      return;
    }
    if (path === FLOWS_FILE) {
      const d = text ? (readDataBlock(text) as Partial<FlowsData> | null) : null;
      const mine = Array.isArray(d?.mine) ? d!.mine.map(cleanFlow).filter((f): f is NonNullable<typeof f> => !!f) : [];
      this.flows = { mine, default: typeof d?.default === "string" && d.default ? d.default : KIND_FLOW };
      return;
    }
    for (const [k, f] of this.fileOfPath) if (f === path) (this.fileOfPath.delete(k), this.files.delete(k));
    const d = text ? readWork(text) : null;
    if (!d) return; // not a work file (or damaged): left alone, never overwritten
    this.files.set(d.path, d);
    this.fileOfPath.set(d.path, path);
  }

  /** Every change in the vault comes through here. Renamed works take their file with them. */
  async changed(c: Change) {
    if (c.path.startsWith(WORKS + "/") || (c.type === "renamed" && c.from.startsWith(WORKS + "/"))) {
      if (this.ownWrites.get(c.path) !== undefined && c.type !== "deleted") {
        const now = await this.p.read(c.path).catch(() => null);
        if (now === this.ownWrites.get(c.path)) return;
      }
      if (c.type === "deleted") {
        for (const [k, f] of this.fileOfPath) if (f === c.path) (this.fileOfPath.delete(k), this.files.delete(k));
        if (c.path === TAG_KINDS) this.tagKinds = {};
        if (c.path === FLOWS_FILE) this.flows = { mine: [], default: KIND_FLOW };
      } else await this.readFile(c.path);
      this.emit();
      return;
    }
    if (c.type === "renamed") await this.followRename(c.from, c.path);
  }

  /** A folder or note renamed or moved: its work file (and those of works inside it) follow. */
  async followRename(from: string, to: string) {
    const moved = [...this.files.values()].filter((d) => d.path === from || d.path.startsWith(from + "/"));
    for (const d of moved) {
      const old = this.fileOfPath.get(d.path);
      const next: WorkData = { ...d, path: to + d.path.slice(from.length) };
      this.files.delete(d.path);
      this.fileOfPath.delete(d.path);
      await this.save(next);
      if (old && old !== workFile(next.path)) await this.p.trash(old).catch(() => {});
    }
    if (moved.length) this.emit();
  }

  private async save(d: WorkData) {
    const path = this.fileOfPath.get(d.path) ?? workFile(d.path);
    const text = writeWork(d);
    this.ownWrites.set(path, text);
    await this.p.write(path, text);
    this.files.set(d.path, d);
    this.fileOfPath.set(d.path, path);
  }

  /** "This is a novel…": marks a folder or note with a kind (keeping the rest of its file). */
  async setKind(path: string, kind: KnownKind | string) {
    const cur = this.files.get(path);
    await this.save({ ...(cur ?? { path }), path, kind });
    this.emit();
  }
  /** Changes a work's own settings (title, goal, modes…), writing its file. */
  async update(path: string, kind: string, patch: Partial<WorkData>) {
    const cur = this.files.get(path) ?? { path, kind };
    const next: WorkData = { ...cur, ...patch, path, kind: cur.kind === "none" ? kind : cur.kind };
    for (const k of Object.keys(patch)) if (patch[k] === undefined) delete next[k];
    await this.save(next);
    this.emit();
  }
  /**
   * "Not a work any more": takes away only the app's file, never the text or the plan. If a plan or a tag would still
   * make it a work, the file stays and says so ("none").
   */
  async unmark(path: string, stillAWork: boolean) {
    const f = this.fileOfPath.get(path);
    if (stillAWork) await this.save({ path, kind: "none" });
    else if (f) {
      await this.p.trash(f).catch(() => {});
      this.files.delete(path);
      this.fileOfPath.delete(path);
    }
    this.emit();
  }

  /** What a tag means: as he set it, else guessed from its name. */
  kindOfTag(id: string, name: string): string | null {
    const set = this.tagKinds[id];
    if (set !== undefined) return set === "none" ? null : set;
    return guessKind(name);
  }
  /**
   * 0.26.2: an earlier version wrote "short" for tags he never set (Poesie and Romanzo showed as Short stories). A
   * stored "short" on a tag whose name says another kind is taken away, so the name decides again. Returns how many.
   */
  async repairTagKinds(nameOf: (id: string) => string): Promise<number> {
    const next = { ...this.tagKinds };
    let n = 0;
    for (const [id, k] of Object.entries(next)) {
      const guess = guessKind(nameOf(id));
      if (k === "short" && guess && guess !== "short") {
        delete next[id];
        n++;
      }
    }
    if (!n) return 0;
    this.tagKinds = next;
    const text = writeDataFile("# What his tags mean\n\nWhich of his tags say what kind of work a folder or note is. Kept by Writer’s Block.", { tags: this.tagKinds });
    this.ownWrites.set(TAG_KINDS, text);
    await this.p.write(TAG_KINDS, text);
    this.emit();
    return n;
  }
  /** His flows and the default one, written to `_works/_flows.md`. */
  async setFlows(next: FlowsData) {
    this.flows = { mine: next.mine.map((f) => ({ ...f })), default: next.default || KIND_FLOW };
    const text = writeDataFile("# His flows\n\nThe stages his stories go through, as he set them in Settings › Flow, and the one used when a story has none of its own. Kept by Writer’s Block.", this.flows);
    this.ownWrites.set(FLOWS_FILE, text);
    await this.p.write(FLOWS_FILE, text);
    this.emit();
  }
  async setTagKind(id: string, kind: string | null) {
    this.tagKinds = { ...this.tagKinds, [id]: kind ?? "none" };
    const text = writeDataFile("# What his tags mean\n\nWhich of his tags say what kind of work a folder or note is. Kept by Writer’s Block.", { tags: this.tagKinds });
    this.ownWrites.set(TAG_KINDS, text);
    await this.p.write(TAG_KINDS, text);
    this.emit();
  }
}
