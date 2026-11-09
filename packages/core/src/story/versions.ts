// Carried over from Story Planner 2.0.0 (`src/versions.ts`): the pure part as it is, the store on the core's Platform.
// One change (PLAN, section 8, point 11): the plugin named files "<story> · v<n> · <name>.md" with n counted on each
// device, so two devices saving before a sync could both write "v4" (and, with the same step, the same path). The app
// writes "<story> · <date and time> <device> · <name>.md" instead, and works out the number shown ("v4") from the
// dates when it lists them. Both kinds of name are read; the plugin reads the app's files too.
//
// Versions of a whole story: its text, its map, its plan and its revision steps, saved together as one note in
// "<planner folder>/versions/<story>/".
// The note starts with the story as it read then, so it can be opened and read like any note; the data to restore
// it is kept below, hidden in a comment.
import type { Platform } from "../platform";
import { type Plan, fromData, liveBlocks, planFileName, storyName } from "./plan";
import { readable } from "./manuscript";

export interface Snapshot {
  plan: Plan;
  texts: Record<string, string>; // note path -> its text
}
export interface Version {
  id: number;
  name: string;
  when: string; // ISO time
  auto: boolean;
  tags: string[];
  snap: Snapshot;
  path?: string;
  /** The number shown ("v4"): its place among the story's versions by date, worked out when they are listed. */
  n?: number;
  /** Long novels (PLAN, section 14, question 18): the file keeps only the chapters that changed since this earlier
   *  version (its file name, in the same folder); the others are read from it. */
  base?: string;
}
export const TAG_ORDER = ["Text", "Map", "Plan", "Revision", "Comments"];

// ---------- what changed ----------

const J = (o: unknown) => JSON.stringify(o);
const sortById = <T extends { id: string }>(xs: T[]) => [...xs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
/** What a snapshot holds, in parts: the text, the map, the plan, the revision, the comments. */
function parts(s: Snapshot) {
  const p = s.plan;
  const bl = sortById(p.blocks);
  return {
    Text: J([s.texts, p.order, bl.map((b) => [b.id, b.crossed, !!b.aside, b.note])]),
    Map: J([bl.map((b) => [b.id, b.mx, b.my, b.branchOf, b.aside]), p.links, p.mapStrokes, p.boardStrokes, p.stickies]),
    Plan: J([bl.map((b) => [b.id, b.title, b.at, b.idea, b.lane]), p.kind, p.framework, p.premise, p.characters, p.places, p.themes, p.ideas, p.lanes]),
    Revision: J([{ ...p.revision, step: "" }, bl.map((b) => [b.id, b.when, b.mode])]),
    Comments: J(bl.map((b) => [b.id, b.comments])),
  } as Record<string, string>;
}
/** The kinds of change between two snapshots: Text, Map, Plan, Revision, Comments. */
export function tagsFor(a: Snapshot, b: Snapshot): string[] {
  const pa = parts(a),
    pb = parts(b);
  return TAG_ORDER.filter((t) => pa[t] !== pb[t]);
}
export const sameContent = (a: Snapshot, b: Snapshot) => tagsFor(a, b).length === 0;

const wordsIn = (t: string) => (readable(t).match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
/** Words of the story as it reads (crossed-out blocks and comments not counted). */
export function storyWords(s: Snapshot, textOf: (s: Snapshot, id: string) => string): number {
  return liveBlocks(s.plan).reduce((n, b) => n + wordsIn(textOf(s, b.id)), 0);
}
/** A line saying what changed from an older snapshot to a newer one, in the reader's terms. */
export function diffSummary(a: Snapshot, b: Snapshot, textOf: (s: Snapshot, id: string) => string): string {
  const pa = a.plan,
    pb = b.plan;
  const out: string[] = [];
  const common = pb.order.filter((id) => pa.order.includes(id));
  const ao = pa.order.filter((id) => common.includes(id));
  const moved = common.filter((id, i) => ao[i] !== id).length;
  const ida = new Set(pa.blocks.map((x) => x.id));
  const idb = new Set(pb.blocks.map((x) => x.id));
  const crossed = pb.blocks.filter((x) => x.crossed && !pa.blocks.find((y) => y.id === x.id)?.crossed).length;
  const restored = pb.blocks.filter((x) => !x.crossed && pa.blocks.find((y) => y.id === x.id)?.crossed).length;
  const added = pb.blocks.filter((x) => !ida.has(x.id)).length;
  const gone = pa.blocks.filter((x) => !idb.has(x.id)).length;
  const dw = storyWords(b, textOf) - storyWords(a, textOf);
  if (moved) out.push(`${moved} moved`);
  if (crossed) out.push(`${crossed} crossed out`);
  if (restored) out.push(`${restored} restored`);
  if (added) out.push(`${added} new`);
  if (gone) out.push(`${gone} gone`);
  if (dw) out.push(`${dw > 0 ? "+" : ""}${dw} words`);
  const tags = tagsFor(a, b);
  if (!out.length && tags.length) out.push(`changes in ${tags.join(", ").toLowerCase()}`);
  return out.length ? out.join(" · ") : "no changes";
}

// ---------- the file ----------

const normalizePath = (p: string) => p.replace(/\/+/g, "/").replace(/^\/|\/$/g, "");
export const versionsFolder = (dir: string, storyKey: string) => normalizePath(`${dir}/${planFileName(storyKey).replace(/\.md$/i, "")}`);
const safe = (s: string) => s.replace(/[\\/:*?"<>|#^[\]%]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
/** The plugin's file name, kept for reading old versions and for its own tests. */
export const versionFileName = (storyKey: string, id: number, name: string) => `${safe(storyName(storyKey))} · v${id} · ${safe(name) || "version"}.md`;
/** "2026-11-09 17.42.05", in this device's time: sorts as it reads, and Windows can store it. */
export function stamp(iso: string): string {
  const d = new Date(iso);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}.${p(d.getMinutes())}.${p(d.getSeconds())}`;
}
/** The app's file name: unique to the moment and the device, so two devices never write the same version file. */
export const uniqueVersionFileName = (storyKey: string, when: string, device: string, name: string) =>
  `${safe(storyName(storyKey))} · ${stamp(when)} ${safe(device) || "device"} · ${safe(name) || "version"}.md`;
/** Numbers the versions in the order they were saved (their dates), oldest first: v1, v2, … */
export function numbered(list: Version[]): Version[] {
  const sorted = [...list].sort((a, b) => a.when.localeCompare(b.when) || a.id - b.id || (a.path ?? "").localeCompare(b.path ?? ""));
  return sorted.map((v, i) => ({ ...v, n: i + 1 }));
}

/** The story as it read in a snapshot: for the readable part of a version note. */
export function compiled(s: Snapshot, textOf: (s: Snapshot, id: string) => string): string {
  return liveBlocks(s.plan)
    .map((b) => {
      const t = readable(textOf(s, b.id));
      return s.plan.manuscript ? t : `## ${b.title}\n\n${t}`;
    })
    .filter((t) => t.trim())
    .join("\n\n");
}

export function versionToFile(v: Version, textOf: (s: Snapshot, id: string) => string, stored?: Record<string, string>): string {
  const when = v.when.replace("T", " ").slice(0, 16);
  // With a base, only the texts given in `stored` are written; the readable part is still the whole story.
  const snap = v.base && stored ? { plan: v.snap.plan, texts: stored } : v.snap;
  const data = { kind: "story-planner-version", id: v.id, name: v.name, when: v.when, auto: v.auto, tags: v.tags, ...(v.base && stored ? { base: v.base } : {}), snap };
  const json = JSON.stringify(data).replace(/`/g, "\\u0060").replace(/%/g, "\\u0025");
  return (
    `Version ${v.id} of “${storyName(v.snap.plan.folder)}” · ${v.name}\n` +
    `Saved by Story Planner on ${when}${v.auto ? " (by itself)" : ""}. Changed: ${v.tags.join(", ") || "nothing"}.\n` +
    `To go back to it, open Story Planner, Versions, and choose Restore.\n\n---\n\n` +
    `${compiled(v.snap, textOf)}\n\n%%\nstory-planner-version\n\`\`\`json\n${json}\n\`\`\`\n%%\n`
  );
}
export function versionFromFile(text: string): Version | null {
  const m = /```json\s*\n([\s\S]*?)\n```/.exec(text);
  if (!m) return null;
  let raw: any;
  try {
    raw = JSON.parse(m[1]);
  } catch {
    return null;
  }
  if (!raw || raw.kind !== "story-planner-version" || !Number.isFinite(raw.id) || !raw.snap) return null;
  const plan = fromData(raw.snap.plan);
  if (!plan) return null;
  const texts: Record<string, string> = {};
  for (const [k, t] of Object.entries(raw.snap.texts ?? {})) if (typeof t === "string") texts[k] = t;
  return {
    id: raw.id,
    name: typeof raw.name === "string" ? raw.name : `Version ${raw.id}`,
    when: typeof raw.when === "string" ? raw.when : "",
    auto: raw.auto === true,
    tags: Array.isArray(raw.tags) ? raw.tags.filter((t: unknown) => typeof t === "string") : [],
    snap: { plan, texts },
    ...(typeof raw.base === "string" && raw.base ? { base: raw.base } : {}),
  };
}

/** Versions that keep only changed chapters get the others from the versions they point to (a chain, read once). */
export function resolveBases(list: Version[]): Version[] {
  const byName = new Map(list.map((v) => [v.path?.split("/").pop() ?? "", v]));
  const done = new Map<Version, Version>();
  const full = (v: Version, seen: Set<Version>): Version => {
    const had = done.get(v);
    if (had) return had;
    let out = v;
    const base = v.base ? byName.get(v.base) : undefined;
    if (base && !seen.has(base)) {
      seen.add(v);
      const b = full(base, seen);
      out = { ...v, snap: { plan: v.snap.plan, texts: { ...b.snap.texts, ...v.snap.texts } } };
    }
    done.set(v, out);
    return out;
  };
  return list.map((v) => full(v, new Set()));
}

/** "Today, 17:42", "Yesterday, 09:10", "5 Nov, 22:14" */
export function whenText(iso: string, now = new Date()): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  const day = (x: Date) => `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`;
  const y = new Date(now.getTime() - 86400000);
  if (day(d) === day(now)) return `Today, ${hm}`;
  if (day(d) === day(y)) return `Yesterday, ${hm}`;
  return `${d.getDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? " " + d.getFullYear() : ""}, ${hm}`;
}

// ---------- in the vault ----------

/** The versions of each story, read from their folder and kept in memory; files a sync brings are read again. */
export class VersionStore {
  private cache = new Map<string, Version[]>(); // by versions folder
  constructor(
    private p: Platform,
    private dir: () => string,
  ) {}

  folderOf(storyKey: string) {
    return versionsFolder(this.dir(), storyKey);
  }
  /** A file in the versions folder changed (a sync, another device): read the folder again next time. */
  touched(path: string) {
    for (const k of [...this.cache.keys()]) if (path.startsWith(k + "/")) this.cache.delete(k);
  }
  /** The story's versions, oldest first, each with its number by date. */
  async list(storyKey: string): Promise<Version[]> {
    const folder = this.folderOf(storyKey);
    const had = this.cache.get(folder);
    if (had) return had;
    const out: Version[] = [];
    for (const e of await this.p.list(folder, false).catch(() => [])) {
      if (e.kind !== "file" || !e.path.endsWith(".md")) continue;
      const text = await this.p.read(e.path);
      const v = text === null ? null : versionFromFile(text);
      if (v) out.push({ ...v, path: e.path });
    }
    const list = numbered(resolveBases(out));
    this.cache.set(folder, list);
    return list;
  }
  cached(storyKey: string): Version[] | null {
    return this.cache.get(this.folderOf(storyKey)) ?? null;
  }
  /**
   * Saves a version. `changedOnly` (a novel, once he has moved from Obsidian): the file keeps only the chapters
   * whose text changed since the last version, and points to it for the rest. A short story's one note is always
   * kept whole.
   */
  async save(storyKey: string, v: Version, textOf: (s: Snapshot, id: string) => string, changedOnly = false): Promise<Version> {
    const folder = this.folderOf(storyKey);
    const last = changedOnly && !v.snap.plan.manuscript ? (await this.list(storyKey)).at(-1) : undefined;
    let stored: Record<string, string> | undefined;
    if (last?.path) {
      stored = Object.fromEntries(Object.entries(v.snap.texts).filter(([path, t]) => last.snap.texts[path] !== t));
      v = { ...v, base: last.path.split("/").pop() };
    }
    const path = await this.p.create(`${folder}/${uniqueVersionFileName(storyKey, v.when, this.p.device, v.name)}`, versionToFile(v, textOf, stored));
    const saved = { ...v, path };
    const list = (await this.list(storyKey)).filter((x) => x.path !== path);
    const all = numbered([...list, saved]);
    this.cache.set(folder, all);
    return all.find((x) => x.path === path)!;
  }
  /** The id written in a new version's data (the plugin sorts by it): one more than any here. */
  async nextId(storyKey: string) {
    const l = await this.list(storyKey);
    return (l.length ? Math.max(...l.map((v) => v.id)) : 0) + 1;
  }
}

export function isVersionFile(path: string, dir: string) {
  return path.startsWith(normalizePath(dir) + "/");
}
