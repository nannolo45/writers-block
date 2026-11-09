// Submissions' store, carried over from the plugin 1.2.0 (`src/store.ts`) with Obsidian's vault replaced by the core's
// Platform: one small file per submission in `_submissions/` (two devices never write the same file), plus
// `_magazines.md` with what was set for each magazine. Files changed by a sync, by Obsidian or by hand are read
// again, so the screen always shows what is in the vault now. Files in the folder that are not submissions are
// never overwritten.
import type { Change, Platform } from "../../platform";
import { type MagazineInfo, type Submission, fromFile, renamedPath, toFile, toMagazines, toSubmission, baseName } from "./logic";

export const SUBMISSIONS = "_submissions";
const MAGS_FILE = "_magazines.md";

export class SubmissionStore {
  private subs = new Map<string, Submission>(); // by id
  private files = new Map<string, string>(); // path -> id
  mags: Record<string, MagazineInfo> = {};
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private reloadTimer: ReturnType<typeof setTimeout> | null = null;
  private dirty = new Set<string>();
  private writing = new Map<string, string>(); // path -> text this device just wrote

  constructor(
    private p: Platform,
    readonly dir = SUBMISSIONS,
  ) {}

  private inDir(path: string) {
    return path.startsWith(this.dir + "/");
  }
  private get magsPath() {
    return `${this.dir}/${MAGS_FILE}`;
  }
  list(): Submission[] {
    return [...this.subs.values()];
  }
  get(id: string): Submission | undefined {
    return this.subs.get(id);
  }
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }

  async load() {
    this.subs.clear();
    this.files.clear();
    this.mags = {};
    const entries = await this.p.list(this.dir, false).catch(() => []);
    for (const e of entries) if (e.kind === "file" && e.path.endsWith(".md")) await this.readFile(e.path);
    this.emit();
  }

  private async readFile(path: string) {
    const text = await this.p.read(path);
    if (text === null) return;
    if (path === this.magsPath) {
      this.mags = toMagazines(fromFile(text));
      return;
    }
    const old = this.files.get(path);
    const s = toSubmission(fromFile(text), baseName(path));
    if (old && (!s || s.id !== old)) {
      this.subs.delete(old);
      this.files.delete(path);
    }
    if (!s) return; // not a submission (or damaged): left alone, never overwritten
    this.subs.set(s.id, s);
    this.files.set(path, s.id);
  }

  /** Every change in the vault goes through here (the app's watcher). */
  changed(c: Change) {
    if (c.type === "deleted") {
      if (!this.inDir(c.path)) return;
      const id = this.files.get(c.path);
      if (id) {
        this.subs.delete(id);
        this.files.delete(c.path);
        this.emit();
      }
      if (c.path === this.magsPath) {
        this.mags = {};
        this.emit();
      }
      return;
    }
    if (c.type === "renamed") {
      if (this.inDir(c.from) || this.inDir(c.path)) {
        this.dirty.add(c.path);
        const id = this.files.get(c.from);
        if (id) {
          this.files.delete(c.from);
          this.subs.delete(id);
        }
        this.later();
        return;
      }
      // A piece was renamed or moved: its submissions follow. The other device gets the change through the sync.
      for (const s of this.list()) {
        const to = renamedPath(s.piece, c.from, c.path);
        if (to) void this.save({ ...s, piece: to, title: baseName(to) || s.title });
      }
      return;
    }
    if (!this.inDir(c.path)) return;
    this.dirty.add(c.path);
    this.later();
  }

  private later() {
    if (this.reloadTimer !== null) clearTimeout(this.reloadTimer);
    this.reloadTimer = setTimeout(() => void this.reloadDirty(), 250);
  }
  private async reloadDirty() {
    this.reloadTimer = null;
    const paths = [...this.dirty];
    this.dirty.clear();
    let changed = false;
    for (const path of paths) {
      if (!path.endsWith(".md")) continue;
      const text = await this.p.read(path);
      if (text === null) continue;
      if (this.writing.get(path) === text) {
        this.writing.delete(path);
        continue; // our own write: already in memory
      }
      await this.readFile(path);
      changed = true;
    }
    if (changed) this.emit();
  }

  private enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = this.queue.then(job, job);
    this.queue = run.catch(() => undefined);
    return run;
  }
  private async writeText(path: string, text: string) {
    this.writing.set(path, text);
    await this.p.write(path, text);
  }
  private pathOf(id: string) {
    for (const [path, i] of this.files) if (i === id) return path;
    return `${this.dir}/${id}.md`;
  }

  /** Saves one submission (new or changed). The screen updates at once; the file is written right after. */
  save(s: Submission): Promise<void> {
    const next: Submission = { ...s, modified: new Date().toISOString() };
    const path = this.pathOf(next.id);
    this.subs.set(next.id, next);
    this.files.set(path, next.id);
    this.emit();
    const clean = Object.fromEntries(Object.entries(next).filter(([, v]) => v !== undefined));
    const intro = `Submission of “${next.title}” to ${next.magazine}. Kept by the Submissions plugin: change it there.`;
    return this.enqueue(() => this.writeText(path, toFile(intro, clean)));
  }

  /** Removes a submission: its file goes to the trash (and a sync carries the deletion). */
  remove(id: string): Promise<void> {
    const path = this.pathOf(id);
    this.subs.delete(id);
    this.files.delete(path);
    this.emit();
    return this.enqueue(async () => {
      if (await this.p.stat(path)) await this.p.trash(path);
    });
  }

  saveMagazine(name: string, info: MagazineInfo): Promise<void> {
    const clean = Object.fromEntries(Object.entries(info).filter(([, v]) => v !== undefined)) as MagazineInfo;
    this.mags = { ...this.mags, [name]: clean };
    this.emit();
    const data = { magazines: this.mags };
    return this.enqueue(() => this.writeText(this.magsPath, toFile("What you set for each magazine. Kept by the Submissions plugin: change it there.", data)));
  }

  /** Every magazine sent to or described, by name. */
  magazineNames(): string[] {
    const set = new Set<string>([...Object.keys(this.mags), ...this.list().map((s) => s.magazine)]);
    return [...set].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  }
}
