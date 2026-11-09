// Carried over from Story Planner 2.0.0 (`src/store.ts`) with Obsidian's vault replaced by the core's Platform.
import type { Change, Platform } from "../platform";
import { type Plan, fromFile, planFileName, renamed, toFile } from "./plan";

export const PLANNER = "_planner";

/**
 * Every story's plan, one small file each in the planner folder. Files changed by a sync are read again,
 * so the screen always shows what is in the vault now. Renaming a block's note, the manuscript or the story's folder
 * updates the plan.
 */
export class PlanStore {
  private plans = new Map<string, { path: string; plan: Plan }>(); // by story folder
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private writing = new Map<string, string>(); // file path -> text this device just wrote
  private dirty = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    private p: Platform,
    readonly dir = PLANNER,
  ) {}

  /** Plans are the files right in the folder; versions are kept below it, in "versions/". */
  private inDir(path: string) {
    return path.startsWith(this.dir + "/") && !path.startsWith(this.versionsDir + "/") && !path.slice(this.dir.length + 1).includes("/");
  }
  get versionsDir() {
    return `${this.dir}/versions`;
  }
  /** Called for every file a sync or another device changes under the versions folder. */
  onVersionFile: (path: string) => void = () => {};
  onChange(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit() {
    for (const fn of this.listeners) fn();
  }
  get(folder: string): Plan | null {
    return this.plans.get(folder)?.plan ?? null;
  }
  all(): Plan[] {
    return [...this.plans.values()].map((x) => x.plan);
  }

  async load() {
    this.plans.clear();
    for (const e of await this.p.list(this.dir, false).catch(() => [])) if (e.kind === "file" && e.path.endsWith(".md")) await this.readFile(e.path);
    this.emit();
  }
  private async readFile(path: string) {
    const text = await this.p.read(path);
    if (text === null) return;
    const plan = fromFile(text);
    for (const [k, v] of this.plans) if (v.path === path && (!plan || plan.folder !== k)) this.plans.delete(k);
    if (plan) this.plans.set(plan.folder, { path, plan }); // not a plan (or damaged): left alone, never overwritten
  }

  /** Every change in the vault goes through here (the app's watcher). */
  changed(c: Change) {
    if (c.path.startsWith(this.versionsDir + "/") || (c.type === "renamed" && c.from.startsWith(this.versionsDir + "/"))) {
      this.onVersionFile(c.path);
      if (c.type === "renamed") this.onVersionFile(c.from);
      return;
    }
    if (c.type === "deleted") {
      for (const [k, x] of this.plans)
        if (x.path === c.path) {
          this.plans.delete(k);
          this.emit();
        }
      return;
    }
    if (c.type === "renamed") {
      if (this.inDir(c.from) || this.inDir(c.path)) {
        for (const [k, x] of this.plans) if (x.path === c.from) this.plans.delete(k);
        return this.touch(c.path);
      }
      // a scene note, the manuscript or the story's folder moved: the plan follows
      for (const x of [...this.plans.values()]) {
        const n = renamed(x.plan, c.from, c.path);
        if (n) void this.save(n, x.plan.folder);
      }
      return;
    }
    if (this.inDir(c.path)) this.touch(c.path);
  }
  private touch(path: string) {
    if (!this.inDir(path)) return;
    this.dirty.add(path);
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.reloadDirty(), 250);
  }
  private async reloadDirty() {
    this.timer = null;
    const paths = [...this.dirty];
    this.dirty.clear();
    let changed = false;
    for (const path of paths) {
      const text = await this.p.read(path);
      if (text === null) continue;
      if (this.writing.get(path) === text) {
        this.writing.delete(path);
        continue;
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

  /** Saves a plan. `oldFolder` is given when the story's folder was renamed: the plan's file is renamed with it. */
  save(plan: Plan, oldFolder?: string): Promise<void> {
    const prev = this.plans.get(oldFolder ?? plan.folder);
    const path = `${this.dir}/${planFileName(plan.folder)}`;
    if (oldFolder && oldFolder !== plan.folder) this.plans.delete(oldFolder);
    this.plans.set(plan.folder, { path, plan });
    this.emit();
    const text = toFile(plan);
    return this.enqueue(async () => {
      if (prev && prev.path !== path && (await this.p.stat(prev.path)) && !(await this.p.stat(path))) {
        this.writing.set(path, text);
        await this.p.rename(prev.path, path);
      }
      this.writing.set(path, text);
      await this.p.write(path, text);
    });
  }
}
