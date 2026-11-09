// Carried over from File Organizer 2.30.1 (`src/recent.ts`) with the vault calls on the Platform.
import type { Platform } from "../platform";
import type { RecentRule } from "./types";

interface Rec {
  o?: number; // last time it was opened
  e?: number; // last time it was edited
  c?: number; // last time a comment was added
  v?: number; // last time a version was saved
}
export type RecentMode = "edit" | "open";
const LETTER = { open: "o", edit: "e", comment: "c", version: "v" } as const;

/** The rules of a view (views made before rules existed have a "mode"). */
export function rulesOf(r: { mode?: RecentMode; rules?: RecentRule[] }): RecentRule[] {
  if (r.rules?.length) return r.rules;
  return r.mode === "open"
    ? [{ kind: "open", join: "or" }, { kind: "edit", join: "or" }]
    : [{ kind: "edit", join: "or" }];
}

/** When a note counts as worked on under the rules (0: it does not). Rules are joined left to right with "and" / "or". */
export function matchTime(rec: Rec | undefined, rules: RecentRule[]): number {
  if (!rec) return 0;
  let ok = false;
  let at = 0;
  rules.forEach((rule, i) => {
    const t = rec[LETTER[rule.kind]] ?? 0;
    const has = t > 0;
    ok = i === 0 ? has : rule.join === "and" ? ok && has : ok || has;
    if (has) at = Math.max(at, t);
  });
  return ok ? at : 0;
}

/**
 * Remembers which notes you worked on, for "recent notes" views and "Last modified" sorting. Each device writes its own
 * small file (`_organizer/recent/<device>.md`), so two devices never write the same file; the views read all of them.
 * Edits come from the editor itself, so a sync bringing in a changed file does not count as you working on it.
 * The plugin's devices are named by a random id; the app's by the Platform's device name, so both read each other.
 */
export class RecentLog {
  private mine: Record<string, Rec> = {};
  private others = new Map<string, Record<string, Rec>>();
  private raw = new Map<string, string>();
  private dirty = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private ping: ReturnType<typeof setTimeout> | null = null;
  /** Called (at most every 1.5 s) when what the log knows changed. */
  onChange: () => void = () => {};

  constructor(
    private p: Platform,
    private folder: () => string = () => "_organizer",
    /** Is this note still a note in the vault (not hidden, not data)? */
    private exists: (path: string) => boolean = () => true,
  ) {}

  private dir() {
    return `${this.folder()}/recent`;
  }
  private path() {
    return `${this.dir()}/${this.p.device.replace(/[\\/:*?"<>|]/g, "-") || "device"}.md`;
  }
  private parse(text: string): Record<string, Rec> | null {
    const m = text.match(/```json\n([\s\S]*?)\n```/);
    if (!m) return null;
    try {
      const d = JSON.parse(m[1]);
      return d && typeof d.files === "object" && d.files ? d.files : null;
    } catch {
      return null;
    }
  }

  /** Read every device's file. */
  async load() {
    const listing = await this.p.list(this.dir(), false).catch(() => []);
    for (const { path, kind } of listing) {
      if (kind !== "file" || !path.endsWith(".md")) continue;
      const text = await this.p.read(path).catch(() => null);
      if (text === null || this.raw.get(path) === text) continue;
      this.raw.set(path, text);
      const rec = this.parse(text);
      if (!rec) continue;
      if (path === this.path()) {
        for (const [p, r] of Object.entries(rec)) {
          const cur = (this.mine[p] ??= {});
          cur.o = Math.max(cur.o ?? 0, r.o ?? 0) || undefined;
          cur.e = Math.max(cur.e ?? 0, r.e ?? 0) || undefined;
          cur.c = Math.max(cur.c ?? 0, r.c ?? 0) || undefined;
          cur.v = Math.max(cur.v ?? 0, r.v ?? 0) || undefined;
        }
      } else this.others.set(path, rec);
    }
    this.notify();
  }

  /** A file under the recent folder changed (a sync brought another device's list). */
  async handleModify(path: string) {
    if (!path.startsWith(this.dir() + "/") || path === this.path()) return;
    const text = await this.p.read(path);
    if (text === null || this.raw.get(path) === text) return;
    this.raw.set(path, text);
    const rec = this.parse(text);
    if (rec) {
      this.others.set(path, rec);
      this.notify();
    }
  }

  record(path: string, kind: "open" | "edit" | "comment" | "version", now = Date.now()) {
    const r = (this.mine[path] ??= {});
    const k = LETTER[kind];
    if ((r[k] ?? 0) > now - 15000) return; // once per few seconds is plenty
    r[k] = now;
    this.dirty = true;
    if (this.timer === null) this.timer = setTimeout(() => void this.flush(), 20000);
    this.notify();
  }

  onRename(path: string, old: string) {
    for (const p of Object.keys(this.mine)) {
      if (p !== old && !p.startsWith(old + "/")) continue;
      this.mine[path + p.slice(old.length)] = this.mine[p];
      delete this.mine[p];
      this.dirty = true;
    }
  }
  onDelete(path: string) {
    if (this.mine[path]) {
      delete this.mine[path];
      this.dirty = true;
    }
  }

  private notify() {
    if (this.ping !== null) return;
    this.ping = setTimeout(() => {
      this.ping = null;
      this.onChange();
    }, 1500);
  }

  async flush() {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    if (!this.dirty) return;
    this.dirty = false;
    const keep = Object.entries(this.mine)
      .sort((a, b) => Math.max(b[1].o ?? 0, b[1].e ?? 0) - Math.max(a[1].o ?? 0, a[1].e ?? 0))
      .slice(0, 400);
    this.mine = Object.fromEntries(keep);
    const text = `# Recent notes\n\nThe notes you last worked on, on one device. Managed by the File Organizer plugin: leave it alone.\n\n\`\`\`json\n${JSON.stringify({ format: 1, device: this.p.device, files: this.mine }, null, 1)}\n\`\`\`\n`;
    this.raw.set(this.path(), text);
    try {
      await this.p.write(this.path(), text);
    } catch {
      this.dirty = true;
    }
  }

  private hidden(path: string): boolean {
    return path.split("/").slice(0, -1).some((s) => s.startsWith(".") || s.startsWith("_"));
  }

  /** Every device's record of a note, put together (the newest time of each kind). */
  private merged(): Map<string, Rec> {
    const out = new Map<string, Rec>();
    const add = (rec: Record<string, Rec>) => {
      for (const [p, r] of Object.entries(rec)) {
        const m = out.get(p) ?? {};
        for (const k of ["o", "e", "c", "v"] as const) if ((r[k] ?? 0) > (m[k] ?? 0)) m[k] = r[k];
        out.set(p, m);
      }
    };
    add(this.mine);
    this.others.forEach(add);
    return out;
  }

  /** The most recently worked-on notes, newest first. */
  list(count: number, rules: RecentRule[], keep: (path: string) => boolean = () => true): { path: string; at: number }[] {
    const best: [string, number][] = [];
    for (const [p, r] of this.merged()) {
      const t = matchTime(r, rules);
      if (t > 0) best.push([p, t]);
    }
    const out: { path: string; at: number }[] = [];
    for (const [p, at] of best.sort((a, b) => b[1] - a[1])) {
      if (p.toLowerCase().endsWith(".md") && this.exists(p) && !this.hidden(p) && keep(p)) out.push({ path: p, at });
      if (out.length >= count) break;
    }
    return out;
  }

  atOf(path: string, rules: RecentRule[] | RecentMode): number {
    const rs: RecentRule[] = typeof rules === "string" ? rulesOf({ mode: rules }) : rules;
    return matchTime(this.merged().get(path), rs);
  }
}

export function ago(t: number): string {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  if (s < 86400 * 14) return `${Math.floor(s / 86400)} d ago`;
  return new Date(t).toLocaleDateString();
}
