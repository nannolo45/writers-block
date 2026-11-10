// Note Comments' store, carried over from the plugin 1.2.0 (`src/store.ts`) with Obsidian's vault replaced by the
// core's Platform. Each note with comments has one small file `_comments/<note path with / as __>.md`, and the
// categories and statuses are in `_comments/_categories.md`, so Obsidian's plugin and the app read each other's
// comments and the same sync carries them. Files changed by a sync, by Obsidian or by hand are read again; a file
// that cannot be read is never overwritten.
import type { Change, Platform } from "../platform";
import { makeAnchor } from "./anchor";
import { parseLabels, parseNote, serializeLabels, serializeNote } from "./format";
import { type Anchor, type Category, DEFAULT_CATEGORIES, DEFAULT_STATUSES, type NoteComments, type Reply, type Status, type StatusDef, type Thread } from "./types";

export const COMMENTS = "_comments";

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** null = something global (categories, many files). */
type Listener = (notePath: string | null) => void;

export class CommentStore {
  categories: Category[] = structuredClone(DEFAULT_CATEGORIES);
  statuses: StatusDef[] = structuredClone(DEFAULT_STATUSES);

  private cache = new Map<string, NoteComments>();
  private raw = new Map<string, string>(); // last text of each file written or read here: spots our own writes
  private broken = new Set<string>(); // files that could not be read: never overwritten
  private allLoaded = false;
  private listeners = new Set<Listener>();
  private queue: Promise<void> = Promise.resolve();
  /** Messages for the author (the plugin's Notices). */
  say: (text: string) => void = () => {};

  constructor(
    private p: Platform,
    readonly dir = COMMENTS,
  ) {}

  // ── paths ──

  folder(): string {
    return this.dir;
  }
  inFolder(path: string): boolean {
    return path.startsWith(this.dir + "/");
  }
  sidecarPath(notePath: string): string {
    return `${this.dir}/${notePath.replace(/\//g, "__")}.md`;
  }
  private categoriesPath(): string {
    return `${this.dir}/_categories.md`;
  }

  onChange(cb: Listener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  private emit(notePath: string | null) {
    for (const l of this.listeners) l(notePath);
  }

  // ── statuses ──

  statusOf(id: string): StatusDef {
    return this.statuses.find((s) => s.id === id) ?? { id, name: "Unknown status", color: "#888888", closed: false };
  }
  isClosed(id: string): boolean {
    return this.statusOf(id).closed;
  }
  /** Closed and set to be hidden (rather than faded). */
  isHidden(id: string): boolean {
    const s = this.statusOf(id);
    return s.closed && !!s.hide;
  }
  /** The status new comments start with, and what "Reopen" returns to: the first one that isn't closed. */
  openStatusId(): string {
    return (this.statuses.find((s) => !s.closed) ?? this.statuses[0]).id;
  }
  /** What "Resolve" sets: the first closed status, or null if none is defined. */
  closedStatusId(): string | null {
    return this.statuses.find((s) => s.closed)?.id ?? null;
  }
  categoryOf(id: string): Category {
    return this.categories.find((c) => c.id === id) ?? this.categories[0] ?? DEFAULT_CATEGORIES[0];
  }

  // ── reading ──

  async init() {
    const path = this.categoriesPath();
    const text = await this.p.read(path).catch(() => null);
    if (text === null) return;
    this.raw.set(path, text);
    const labels = parseLabels(text);
    if (labels) {
      this.categories = labels.categories;
      this.statuses = labels.statuses;
    }
  }

  /** Comments already loaded for a note. */
  cachedFor(notePath: string): NoteComments | undefined {
    return this.cache.get(notePath);
  }

  async load(notePath: string): Promise<NoteComments> {
    const cached = this.cache.get(notePath);
    if (cached) return cached;
    const path = this.sidecarPath(notePath);
    let nc: NoteComments = { version: 1, notePath, threads: [] };
    const text = await this.p.read(path).catch(() => null);
    if (text !== null) {
      const parsed = parseNote(text);
      if (parsed) {
        nc = parsed;
        nc.notePath = notePath;
        this.raw.set(path, text);
      } else {
        this.broken.add(path);
        this.say(`The comments file ${path} could not be read. It is left as it is.`);
      }
    }
    // Another load may have finished meanwhile: keep the one already shown.
    const again = this.cache.get(notePath);
    if (again) return again;
    this.cache.set(notePath, nc);
    return nc;
  }

  async loadAll(): Promise<NoteComments[]> {
    if (!this.allLoaded) {
      for (const e of await this.p.list(this.dir, false).catch(() => [])) {
        if (e.kind !== "file" || !e.path.endsWith(".md") || e.path === this.categoriesPath()) continue;
        const text = await this.p.read(e.path);
        const nc = text === null ? null : parseNote(text);
        if (!nc) {
          this.broken.add(e.path);
          continue;
        }
        this.raw.set(e.path, text!);
        this.cache.set(nc.notePath, nc);
      }
      this.allLoaded = true;
    }
    return [...this.cache.values()].filter((nc) => nc.threads.length);
  }

  // ── files changed on disk (a sync, Obsidian, by hand) ──

  /** Every change in the vault goes through here (the app's watcher). */
  async changed(c: Change) {
    if (c.type === "deleted") return this.handleDelete(c.path);
    if (c.type === "renamed") {
      this.handleDelete(c.from);
      if (this.inFolder(c.path)) await this.handleModify(c.path);
      return;
    }
    await this.handleModify(c.path);
  }

  async handleModify(path: string) {
    if (!this.inFolder(path) || !path.endsWith(".md")) return;
    const text = await this.p.read(path).catch(() => null);
    if (text === null || this.raw.get(path) === text) return; // our own write
    this.raw.set(path, text);

    if (path === this.categoriesPath()) {
      const labels = parseLabels(text);
      if (labels) {
        this.categories = labels.categories;
        this.statuses = labels.statuses;
        this.emit(null);
      }
      return;
    }
    const nc = parseNote(text);
    if (!nc) {
      this.broken.add(path);
      this.say(`The comments file ${path} could not be read.`);
      return;
    }
    this.broken.delete(path);
    // The file's own name decides the note (a file copied by hand keeps the old notePath inside).
    for (const k of [...this.cache.keys()]) if (this.sidecarPath(k) === path) nc.notePath = k;
    this.cache.set(nc.notePath, nc);
    this.allLoaded = false;
    this.emit(nc.notePath);
  }

  handleDelete(path: string) {
    if (!this.inFolder(path)) return;
    this.raw.delete(path);
    this.broken.delete(path);
    this.allLoaded = false;
    for (const notePath of [...this.cache.keys()]) {
      if (this.sidecarPath(notePath) === path) {
        this.cache.delete(notePath);
        this.emit(notePath);
      }
    }
  }

  /** A note was renamed or moved by the app: its comments go with it. */
  async noteRenamed(oldPath: string, newPath: string) {
    if (this.inFolder(oldPath) || this.inFolder(newPath) || oldPath === newPath) return;
    const nc = await this.load(oldPath);
    this.cache.delete(oldPath);
    if (!nc.threads.length) return;
    if (await this.p.stat(this.sidecarPath(newPath))) {
      this.emit(oldPath);
      return; // comments for the new name already arrived by sync
    }
    const from = this.sidecarPath(oldPath);
    const to = this.sidecarPath(newPath);
    nc.notePath = newPath;
    this.cache.set(newPath, nc);
    await this.enqueue(async () => {
      this.raw.delete(from);
      if (this.broken.has(from)) {
        this.broken.delete(from);
        this.broken.add(to);
        await this.p.rename(from, to).catch(() => {});
        return;
      }
      await this.p.trash(from).catch(() => {});
      await this.save(nc);
    });
    this.emit(oldPath);
    this.emit(newPath);
  }

  // ── changing comments ──

  private async mutate(notePath: string, fn: (nc: NoteComments) => boolean | void): Promise<void> {
    const nc = await this.load(notePath);
    if (fn(nc) === false) return;
    this.emit(notePath);
    await this.enqueue(() => this.save(nc));
  }

  async addThread(notePath: string, anchor: Anchor, category: string, author: string, text: string): Promise<Thread> {
    const thread: Thread = {
      id: uid(),
      category,
      status: this.openStatusId(),
      author,
      created: new Date().toISOString(),
      text,
      anchor,
      replies: [],
    };
    await this.mutate(notePath, (nc) => void nc.threads.push(thread));
    return thread;
  }

  async updateThread(notePath: string, id: string, patch: { text?: string; category?: string; status?: Status; pinned?: boolean }) {
    await this.mutate(notePath, (nc) => {
      const t = nc.threads.find((x) => x.id === id);
      if (!t) return false;
      if (patch.text !== undefined && patch.text !== t.text) {
        t.text = patch.text;
        t.edited = new Date().toISOString();
      }
      if (patch.category !== undefined) t.category = patch.category;
      if (patch.status !== undefined) t.status = patch.status;
      if (patch.pinned !== undefined) {
        if (patch.pinned) t.pinned = true;
        else delete t.pinned;
      }
      return true;
    });
  }

  async deleteThread(notePath: string, id: string) {
    await this.mutate(notePath, (nc) => {
      nc.threads = nc.threads.filter((t) => t.id !== id);
    });
  }

  async addReply(notePath: string, threadId: string, author: string, text: string) {
    const reply: Reply = { id: uid(), author, created: new Date().toISOString(), text };
    await this.mutate(notePath, (nc) => {
      const t = nc.threads.find((x) => x.id === threadId);
      if (!t) return false;
      t.replies.push(reply);
      return true;
    });
  }

  async editReply(notePath: string, threadId: string, replyId: string, text: string) {
    await this.mutate(notePath, (nc) => {
      const r = nc.threads.find((x) => x.id === threadId)?.replies.find((x) => x.id === replyId);
      if (!r || r.text === text) return false;
      r.text = text;
      r.edited = new Date().toISOString();
      return true;
    });
  }

  async deleteReply(notePath: string, threadId: string, replyId: string) {
    await this.mutate(notePath, (nc) => {
      const t = nc.threads.find((x) => x.id === threadId);
      if (!t) return false;
      t.replies = t.replies.filter((r) => r.id !== replyId);
      return true;
    });
  }

  /**
   * After an edit, records where the comments ended up. Only written when the commented text or its surroundings
   * actually changed, so ordinary typing elsewhere writes nothing.
   */
  async syncAnchors(notePath: string, marks: { id: string; from: number; to: number }[], doc: string) {
    await this.mutate(notePath, (nc) => {
      let changed = false;
      for (const m of marks) {
        const t = nc.threads.find((x) => x.id === m.id);
        if (!t) continue;
        const a = makeAnchor(doc, m.from, m.to);
        const o = t.anchor;
        if (a.quote !== o.quote || a.length !== o.length || a.prefix !== o.prefix || a.suffix !== o.suffix) {
          t.anchor = a;
          changed = true;
        } else {
          o.hint = a.hint; // remembered in memory only
        }
      }
      return changed;
    });
  }

  /** Saves the category and status lists (after they were changed in place in `categories` / `statuses`). */
  async saveLabels() {
    this.emit(null);
    await this.enqueue(async () => {
      const path = this.categoriesPath();
      const text = serializeLabels({ categories: this.categories, statuses: this.statuses });
      this.raw.set(path, text);
      await this.p.write(path, text);
    });
  }

  /** Waits for every write asked for so far. */
  settled(): Promise<void> {
    return this.queue;
  }

  // ── writing files ──

  private enqueue(fn: () => Promise<void>): Promise<void> {
    this.queue = this.queue.then(fn).catch((e) => {
      console.error("[Comments]", e);
      this.say("The comments could not be saved.");
    });
    return this.queue;
  }

  private async save(nc: NoteComments) {
    const path = this.sidecarPath(nc.notePath);
    if (this.broken.has(path)) {
      this.say(`${path} is damaged, so changes to it were not saved.`);
      return;
    }
    if (!nc.threads.length) {
      await this.removeSidecar(nc.notePath);
      return;
    }
    const text = serializeNote(nc);
    this.raw.set(path, text); // first, so the change that comes back is recognised as ours
    await this.p.write(path, text);
  }

  private async removeSidecar(notePath: string) {
    const path = this.sidecarPath(notePath);
    this.raw.delete(path);
    if (await this.p.stat(path)) await this.p.trash(path);
  }
}
