/**
 * A whole vault in memory, for tests: the core's tests and the screen tests (Playwright) run against it, so they
 * behave like the app without a device. It follows the same promises as the real one (platform.ts): renames never
 * overwrite, deleting goes to the trash, every change is reported.
 */

import { Change, checkPath, Entry, Platform, parentOf, TRASH } from "./platform";

interface Node {
  bytes: Uint8Array;
  mtime: number;
}

const enc = new TextEncoder();
const dec = new TextDecoder();

export class MemoryPlatform implements Platform {
  private files = new Map<string, Node>();
  private folders = new Set<string>();
  private listeners = new Set<(c: Change) => void>();
  /** Every write, in order, so tests can check what was written and when (the real app keeps this as history). */
  readonly history: { path: string; before: string | null }[] = [];
  private clock: () => number;

  constructor(readonly device = "test", files: Record<string, string> = {}, clock: () => number = Date.now) {
    this.clock = clock;
    for (const [p, t] of Object.entries(files)) this.put(checkPath(p), enc.encode(t));
  }

  async read(path: string): Promise<string | null> {
    const n = this.files.get(checkPath(path));
    return n ? dec.decode(n.bytes) : null;
  }

  async readBytes(path: string): Promise<Uint8Array | null> {
    const n = this.files.get(checkPath(path));
    return n ? n.bytes.slice() : null;
  }

  async write(path: string, text: string): Promise<void> {
    await this.writeBytes(path, enc.encode(text));
  }

  async writeBytes(path: string, bytes: Uint8Array): Promise<void> {
    checkPath(path);
    if (this.folders.has(path)) throw new Error(`A folder is already there: ${path}`);
    const old = this.files.get(path);
    this.history.push({ path, before: old ? dec.decode(old.bytes) : null });
    this.put(path, bytes.slice());
    this.emit({ type: old ? "modified" : "created", path });
  }

  async rename(from: string, to: string): Promise<void> {
    checkPath(from);
    checkPath(to);
    if (from === to) return;
    if (this.exists(to)) throw new Error(`Already exists: ${to}`);
    if (this.files.has(from)) {
      const n = this.files.get(from)!;
      this.files.delete(from);
      this.put(to, n.bytes, n.mtime);
    } else if (this.folders.has(from)) {
      if (to.startsWith(from + "/")) throw new Error(`Cannot move a folder into itself: ${from} → ${to}`);
      for (const [p, n] of [...this.files]) {
        if (p.startsWith(from + "/")) {
          this.files.delete(p);
          this.put(to + p.slice(from.length), n.bytes, n.mtime);
        }
      }
      for (const f of [...this.folders]) {
        if (f === from || f.startsWith(from + "/")) {
          this.folders.delete(f);
          this.folders.add(to + f.slice(from.length));
        }
      }
      this.addParents(to);
    } else {
      throw new Error(`No such file or folder: ${from}`);
    }
    this.emit({ type: "renamed", path: to, from });
  }

  async trash(path: string): Promise<string> {
    checkPath(path);
    if (!this.exists(path)) throw new Error(`No such file or folder: ${path}`);
    if (path === TRASH || path.startsWith(TRASH + "/")) throw new Error(`Already in the trash: ${path}`);
    let to = `${TRASH}/${path}`;
    for (let i = 2; this.exists(to); i++) {
      const dot = path.lastIndexOf(".");
      to = dot > path.lastIndexOf("/") + 1 ? `${TRASH}/${path.slice(0, dot)} (${i})${path.slice(dot)}` : `${TRASH}/${path} (${i})`;
    }
    await this.rename(path, to);
    this.emit({ type: "deleted", path });
    return to;
  }

  async list(folder = "", deep = true): Promise<Entry[]> {
    if (folder) checkPath(folder);
    const inside = (p: string) => (folder === "" ? true : p.startsWith(folder + "/")) && p !== folder;
    const shallow = (p: string) => deep || parentOf(p) === folder;
    const out: Entry[] = [];
    for (const f of this.folders) if (inside(f) && shallow(f)) out.push({ path: f, kind: "folder", size: 0, mtime: 0 });
    for (const [p, n] of this.files) if (inside(p) && shallow(p)) out.push({ path: p, kind: "file", size: n.bytes.length, mtime: n.mtime });
    return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  }

  async stat(path: string): Promise<Entry | null> {
    checkPath(path);
    const n = this.files.get(path);
    if (n) return { path, kind: "file", size: n.bytes.length, mtime: n.mtime };
    return this.folders.has(path) ? { path, kind: "folder", size: 0, mtime: 0 } : null;
  }

  watch(onChange: (c: Change) => void): () => void {
    this.listeners.add(onChange);
    return () => this.listeners.delete(onChange);
  }

  /** For tests: a change made outside the app (Obsidian, or a sync), reported like a real one. */
  async outside(path: string, text: string | null): Promise<void> {
    checkPath(path);
    if (text === null) {
      this.files.delete(path);
      this.emit({ type: "deleted", path });
    } else {
      const had = this.files.has(path);
      this.put(path, enc.encode(text));
      this.emit({ type: had ? "modified" : "created", path });
    }
  }

  private exists(p: string) {
    return this.files.has(p) || this.folders.has(p);
  }

  private put(path: string, bytes: Uint8Array, mtime = this.clock()) {
    this.files.set(path, { bytes, mtime });
    this.addParents(path);
  }

  private addParents(path: string) {
    for (let p = parentOf(path); p; p = parentOf(p)) this.folders.add(p);
  }

  private emit(c: Change) {
    for (const l of this.listeners) l(c);
  }
}
