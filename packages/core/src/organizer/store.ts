// Carried over from File Organizer 2.30.1 (`src/store.ts`) with Obsidian's vault replaced by the core's Platform and the
// vault tree (`tree.ts`); its Notice became `say`, which the screen shows. Behaviour and wording are the plugin's.
import type { Platform } from "../platform";
import type { Node, Tree } from "./tree";
import { cleanLook, lookEmpty, parseCats, parseColors, parseGlobalSort, parseLayout, parseToolbars, parseViews, parseDir, serializeCats, serializeDir } from "./format";
import { type Parts, catParts, hexToRgba } from "./style";
import type { Category, DirRec, Layout, Look, SortSpec, ToolbarItem, ViewDef } from "./types";
import { resolveToolbar } from "./toolbar";
import type { History } from "./history";

export const ROOT = "/";
export const dirOf = (path: string) => {
  const i = path.lastIndexOf("/");
  return i < 0 ? ROOT : path.slice(0, i);
};
export const baseName = (path: string) => path.slice(path.lastIndexOf("/") + 1);
const join = (dir: string, name: string) => (dir === ROOT ? name : `${dir}/${name}`);

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "important", name: "Important", color: "#e5534b" },
  { id: "active", name: "In progress", color: "#e0a030" },
  { id: "done", name: "Done", color: "#3fb27f" },
  { id: "reference", name: "Reference", color: "#5b8def" },
];

export interface Effective extends Partial<Omit<Parts, "bar">> {
  bar: boolean;
  bold: boolean;
  italic: boolean;
  cat: Category | null;
  inherited: boolean; // the category comes from a folder above
}

/**
 * Order and looks live in the vault as small files, `<folder>/dirs/<one per folder>.md`, plus
 * `<folder>/_categories.md`. One file per folder means two devices rearranging different folders
 * never touch the same file.
 */
export class OrganizerStore {
  dirs = new Map<string, DirRec>();
  colors: string[] = []; // colours you saved, in your order
  views: ViewDef[] = []; // sidebar views that show only some top-level folders
  layout: Layout = { order: [], hideMain: false }; // the order of the sidebar tabs
  toolbars: Record<string, ToolbarItem[]> = {}; // the buttons at the top of each list: "main" or a view's id
  globalSort: "custom" | "obsidian" = "custom"; // what a folder without a setting of its own follows
  /** Set by the file list: the order Obsidian itself shows a folder's rows in right now (null if unknown). */
  nativeOrder: (dir: string) => string[] | null = () => null;
  private dates = new Map<string, { cmin: number; cmax: number; mmin: number; mmax: number }>();
  invalidateDates() {
    this.dates.clear();
  }
  categories: Category[] = structuredClone(DEFAULT_CATEGORIES);
  private raw = new Map<string, string>(); // last text of each file we wrote or read: spots our own writes
  private listeners = new Set<() => void>();
  private queue: Promise<void> = Promise.resolve();

  constructor(
    readonly p: Platform,
    /** The vault as it is now. */
    readonly tree: () => Tree,
    /** Moves a file or folder the way the app does (open notes follow); returns the new path. */
    private move: (from: string, to: string) => Promise<string> = (from, to) => p.rename(from, to),
    private folderName: () => string = () => "_organizer",
  ) {}
  /** Moves without recording anything (undo and redo use it to move items back). */
  async moveRaw(from: string, to: string) {
    const n = this.tree().get(from);
    await this.move(from, to);
    this.handleRename(to, from, !!n?.folder);
  }
  /** Shows a short message (the plugin's Notice). */
  say: (text: string) => void = () => {};

  // ---------- paths ----------
  folder(): string {
    return this.folderName();
  }
  private dirsFolder() {
    return `${this.folder()}/dirs`;
  }
  private catsPath() {
    return `${this.folder()}/_categories.md`;
  }
  private recPath(dir: string) {
    return `${this.dirsFolder()}/${dir === ROOT ? "~root" : dir.replace(/\//g, "__")}.md`;
  }
  inData(path: string) {
    return path === this.folder() || path.startsWith(this.folder() + "/");
  }

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  // ---------- hooks for undo and redo ----------
  onMutate: (() => void) | null = null; // something in the data changed
  onLoaded: (() => void) | null = null; // the data was (re)read from disk
  onMoved: ((from: string, to: string) => void) | null = null; // an item was moved by the plugin

  /** All the plugin's data as one string, to compare and to go back to. */
  snapshot(): string {
    return JSON.stringify({ dirs: [...this.dirs.values()], categories: this.categories, colors: this.colors, views: this.views, toolbars: this.toolbars, layout: this.layout, globalSort: this.globalSort });
  }
  /** Put the data back as it was in a snapshot, and write it to the vault. */
  restore(snap: string) {
    let d: any;
    try {
      d = JSON.parse(snap);
    } catch {
      return;
    }
    const was = new Set(this.dirs.keys());
    this.dirs = new Map((d.dirs as DirRec[]).map((r) => [r.path, r]));
    for (const k of this.dirs.keys()) was.add(k);
    this.categories = d.categories;
    this.colors = d.colors;
    this.views = d.views;
    this.toolbars = d.toolbars;
    this.layout = d.layout;
    this.globalSort = d.globalSort;
    for (const k of was) this.touch(k);
    void this.saveCategories();
  }

  private emit() {
    this.dates.clear();
    for (const l of this.listeners) l();
  }

  // ---------- loading ----------
  /** What was found the last time the data was read, for the settings page. */
  lastLoad = { dirs: 0, cats: 0, at: 0, folderExists: false };

  async load() {
    this.dirs.clear();
    await this.reload(true);
  }

  /**
   * Read the data files straight from disk. Going through the disk (not Obsidian's file index) means files a
   * sync just brought in count even if Obsidian has not noticed them yet, which is common on a phone.
   * Returns true when something differed from what was already loaded.
   */
  async reload(initial = false): Promise<boolean> {
    let changed = false;
    const catsPath = this.catsPath();
    const folderExists = !!(await this.p.stat(this.folder()).catch(() => null));
    const catsText = await this.p.read(catsPath).catch(() => null);
    if (catsText !== null) {
      const text = catsText;
      if (this.raw.get(catsPath) !== text) {
        this.raw.set(catsPath, text);
        const cats = parseCats(text);
        if (cats) this.categories = cats;
        this.colors = parseColors(text) ?? this.colors;
        this.globalSort = parseGlobalSort(text);
        this.views = parseViews(text) ?? this.views;
        this.toolbars = parseToolbars(text) ?? this.toolbars;
        this.layout = parseLayout(text) ?? this.layout;
        changed = true;
      }
    }
    const dir = this.dirsFolder();
    let found = 0;
    const listing = await this.p.list(dir, false).catch(() => []);
    {
      for (const { path, kind } of listing) {
        if (kind !== "file" || !path.endsWith(".md")) continue;
        const text = await this.p.read(path).catch(() => null);
        if (text === null) continue;
        found++;
        if (this.raw.get(path) === text) continue;
        const rec = parseDir(text);
        if (!rec) {
          if (initial) this.say(`Could not read ${path}. It is left untouched.`);
          continue;
        }
        this.raw.set(path, text);
        this.dirs.set(rec.path, rec);
        changed = true;
      }
    }
    this.lastLoad = { dirs: found, cats: this.categories.length, at: Date.now(), folderExists };
    if (changed || initial) {
      this.emit();
      this.onLoaded?.();
    }
    return changed;
  }

  // ---------- reacting to files changing on disk (a sync brought another device's changes) ----------
  async handleModify(path: string) {
    if (!this.inData(path)) return;
    const isCats = path === this.catsPath();
    if (!isCats && !path.startsWith(this.dirsFolder() + "/")) return;
    const text = await this.p.read(path);
    if (text === null) return;
    if (this.raw.get(path) === text) return; // our own write
    this.raw.set(path, text);
    if (isCats) {
      const cats = parseCats(text);
      if (cats) this.categories = cats;
      this.colors = parseColors(text) ?? this.colors;
      this.globalSort = parseGlobalSort(text);
      this.views = parseViews(text) ?? this.views;
      this.toolbars = parseToolbars(text) ?? this.toolbars;
        this.layout = parseLayout(text) ?? this.layout;
    } else {
      const rec = parseDir(text);
      if (!rec) return;
      this.dirs.set(rec.path, rec);
    }
    this.emit();
    this.onLoaded?.();
  }

  handleDataDelete(path: string) {
    if (!this.inData(path)) return;
    this.raw.delete(path);
    for (const [dir, rec] of [...this.dirs]) {
      if (this.recPath(rec.path) === path || path === this.folder()) this.dirs.delete(dir);
    }
    if (path === this.folder()) this.categories = structuredClone(DEFAULT_CATEGORIES);
    this.emit();
  }

  /** An item was renamed or moved (by us, by you in the file explorer, or by a sync). Its look follows. */
  handleRename(path: string, oldPath: string, folder: boolean) {
    if (this.inData(path) || this.inData(oldPath)) return;
    if (folder) this.rekey(oldPath, path);
    const oldDir = dirOf(oldPath);
    const newDir = dirOf(path);
    const oldName = baseName(oldPath);
    const newName = baseName(path);
    if (oldDir === newDir && oldName === newName) return;
    const from = this.dirs.get(oldDir);
    if (!from || (!(oldName in from.items) && !from.order.includes(oldName))) return; // nothing to carry (or already carried)
    const look = from.items[oldName];
    const at = from.order.indexOf(oldName);
    delete from.items[oldName];
    if (oldDir === newDir) {
      if (at >= 0) from.order[at] = newName;
      if (look) from.items[newName] = look;
      this.touch(oldDir);
    } else {
      from.order = from.order.filter((n) => n !== oldName);
      this.touch(oldDir);
      if (look) {
        const to = this.ensure(newDir);
        if (!(newName in to.items)) to.items[newName] = look;
        this.touch(newDir);
      }
    }
    this.emit();
  }

  /** A whole folder was renamed or moved: the records of everything inside it get new paths. */
  private rekey(oldPath: string, newPath: string) {
    for (const [dir, rec] of [...this.dirs]) {
      if (dir !== oldPath && !dir.startsWith(oldPath + "/")) continue;
      const nd = newPath + dir.slice(oldPath.length);
      this.dirs.delete(dir);
      this.queueDelete(this.recPath(dir));
      rec.path = nd;
      this.dirs.set(nd, rec);
      this.touch(nd);
    }
  }

  handleDelete(path: string, folder: boolean) {
    if (this.inData(path)) return;
    const dir = dirOf(path);
    const name = baseName(path);
    const rec = this.dirs.get(dir);
    if (rec && (name in rec.items || rec.order.includes(name))) {
      delete rec.items[name];
      rec.order = rec.order.filter((n) => n !== name);
      this.touch(dir);
    }
    if (folder) {
      for (const d of [...this.dirs.keys()]) {
        if (d === path || d.startsWith(path + "/")) {
          this.queueDelete(this.recPath(d));
          this.dirs.delete(d);
        }
      }
    }
    this.emit();
  }

  // ---------- reading ----------
  private ensure(dir: string): DirRec {
    let r = this.dirs.get(dir);
    if (!r) {
      r = { path: dir, order: [], items: {} };
      this.dirs.set(dir, r);
    }
    return r;
  }

  look(path: string): Look {
    return this.dirs.get(dirOf(path))?.items[baseName(path)] ?? {};
  }

  category(id: string | undefined): Category | null {
    return (id && this.categories.find((c) => c.id === id)) || null;
  }

  /** 0.26.2: what a folder's tag passes to what is inside when the tag does not say (the app's setting; the plugin's
   *  default was nothing). */
  defaultExtend: "none" | "direct" | "all" = "all";
  /** The category an item shows: its own, or one passed down by a folder above that is set to extend. */
  catFor(path: string): { cat: Category | null; inherited: boolean } {
    const own = this.primaryCat(this.look(path));
    if (own) return { cat: own, inherited: false };
    let dir = dirOf(path);
    let k = 1;
    while (dir !== ROOT) {
      const c = this.primaryCat(this.look(dir));
      const ext = c?.extend ?? this.defaultExtend;
      if (c && (ext === "all" || (ext === "direct" && k === 1))) return { cat: c, inherited: true };
      dir = dirOf(dir);
      k++;
    }
    return { cat: null, inherited: false };
  }

  // ---------- tags: several per item, arranged in a hierarchy ----------

  /** The tags an item has itself (only ones that still exist). */
  tagsOf(path: string): string[] {
    const l = this.look(path);
    return (l.tags ?? (l.cat ? [l.cat] : [])).filter((id) => this.category(id));
  }

  /** The tag whose look an item shows: its first one that has a colour (or just its first). */
  primaryCat(l: Look | undefined): Category | null {
    let first: Category | null = null;
    for (const id of l?.tags ?? (l?.cat ? [l.cat] : [])) {
      const c = this.category(id);
      if (!c) continue;
      if (c.color) return c; // the first tag that has a colour decides how the item looks
      first ??= c;
    }
    return first;
  }

  parentOf(id: string): Category | null {
    const p = this.category(this.category(id)?.parent);
    return p && p.id !== id ? p : null;
  }
  childrenOf(id: string | null): Category[] {
    return this.categories.filter((c) => (id === null ? !this.parentOf(c.id) : c.parent === id && c.id !== id));
  }
  /** The tag and everything above it, nearest first. */
  lineage(id: string): Category[] {
    const out: Category[] = [];
    for (let c = this.category(id); c && !out.includes(c); c = this.parentOf(c.id)) out.push(c);
    return out;
  }
  /** "Status / Draft": a tag with the names above it. */
  tagPath(id: string): string {
    return this.lineage(id).reverse().map((c) => c.name).join(" / ");
  }
  /** Every tag in tree order, with its depth. */
  tagTree(): { cat: Category; depth: number }[] {
    const out: { cat: Category; depth: number }[] = [];
    const seen = new Set<string>();
    const walk = (parent: string | null, depth: number) => {
      for (const c of this.childrenOf(parent)) {
        if (seen.has(c.id)) continue;
        seen.add(c.id);
        out.push({ cat: c, depth });
        walk(c.id, depth + 1);
      }
    };
    walk(null, 0);
    return out;
  }
  /** The tag and everything below it. */
  descendantIds(id: string): Set<string> {
    const out = new Set<string>([id]);
    const walk = (p: string) => {
      for (const c of this.childrenOf(p)) if (!out.has(c.id)) { out.add(c.id); walk(c.id); }
    };
    walk(id);
    return out;
  }

  /**
   * Every tag an item counts as having: its own, those of the folders above it, and the tags above each of those
   * (a note tagged "Draft" under "Status" is also in "Status").
   */
  memberTags(path: string): Set<string> {
    const out = new Set<string>();
    let p = path;
    for (;;) {
      for (const id of this.tagsOf(p)) for (const c of this.lineage(id)) out.add(c.id);
      const d = dirOf(p);
      if (d === ROOT) break;
      p = d;
    }
    return out;
  }

  setTags(paths: string[], ids: string[]) {
    for (const p of paths) this.setLook(p, { tags: ids.length ? ids : undefined });
  }
  /** Put a tag on (or take it off) every one of these items. */
  toggleTag(paths: string[], id: string, on: boolean) {
    for (const p of paths) {
      const cur = this.tagsOf(p);
      const next = on ? (cur.includes(id) ? cur : [...cur, id]) : cur.filter((x) => x !== id);
      this.setLook(p, { tags: next.length ? next : undefined });
    }
  }

  /** Make a tag. "Status/Draft" makes (or finds) "Status", then "Draft" inside it. Returns the last one. */
  createTag(name: string, parent: string | null = null): Category | null {
    const parts = name.split("/").map((x) => x.trim()).filter(Boolean);
    let par = parent;
    let last: Category | null = null;
    for (const part of parts) {
      let c = this.childrenOf(par).find((x) => x.name.toLowerCase() === part.toLowerCase());
      if (!c) {
        c = { id: "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: part, color: "" };
        if (par) c.parent = par;
        this.categories.push(c);
      }
      par = c.id;
      last = c;
    }
    if (last) void this.saveCategories();
    return last;
  }
  /** Move a tag under another one (or to the top level) at a place among its new siblings. */
  moveTag(id: string, parent: string | null, index: number): boolean {
    const c = this.category(id);
    if (!c) return false;
    if (parent && this.descendantIds(id).has(parent)) {
      this.say("A tag can't go inside itself.");
      return false;
    }
    const sibs = this.childrenOf(parent).filter((x) => x.id !== id);
    this.categories.splice(this.categories.indexOf(c), 1);
    if (parent) c.parent = parent;
    else delete c.parent;
    const before = sibs[Math.max(0, Math.min(index, sibs.length))];
    if (before) this.categories.splice(this.categories.indexOf(before), 0, c);
    else {
      const last = sibs[sibs.length - 1];
      this.categories.splice(last ? this.categories.indexOf(last) + 1 : this.categories.length, 0, c);
    }
    void this.saveCategories();
    return true;
  }
  /** Remove a tag; the tags inside it move up one level. Items that had it simply lose it. */
  deleteTag(id: string) {
    const c = this.category(id);
    if (!c) return;
    for (const k of this.categories) if (k.parent === id) {
      if (c.parent) k.parent = c.parent;
      else delete k.parent;
    }
    this.categories.splice(this.categories.indexOf(c), 1);
    void this.saveCategories();
  }

  /**
   * The category an item belongs to when filtering: its own, or its nearest folder's, whether or not that
   * folder passes its colours down. (What an item looks like is `effective`; this is only about membership.)
   */
  memberCat(path: string): Category | null {
    let p = path;
    for (;;) {
      const c = this.primaryCat(this.look(p));
      if (c) return c;
      const d = dirOf(p);
      if (d === ROOT) return null;
      p = d;
    }
  }

  effective(path: string): Effective {
    const l = this.look(path);
    const { cat, inherited } = this.catFor(path);
    const p = cat ? catParts(cat) : null;
    return {
      cat,
      inherited,
      accent: l.barColor === "none" ? undefined : l.barColor ?? p?.accent,
      text: l.color === "none" ? null : l.color ?? p?.text ?? null,
      bg: l.bg === "none" ? null : l.bg ? hexToRgba(l.bg, (l.bgOpacity ?? 25) / 100) : (p?.bg ?? null),
      icon: p?.icon ?? true,
      bar: l.barColor === "none" ? false : l.barColor ? true : (p?.bar ?? false),
      border: inherited ? null : (p?.border ?? null),
      bold: !!l.bold,
      italic: !!l.italic,
    };
  }

  /** Oldest and newest created/modified time among all the files inside a folder (null if there are none). */
  private dateRange(folder: Node): { cmin: number; cmax: number; mmin: number; mmax: number } | null {
    const hit = this.dates.get(folder.path);
    if (hit) return hit.cmin === Infinity ? null : hit;
    const r = { cmin: Infinity, cmax: -Infinity, mmin: Infinity, mmax: -Infinity };
    const walk = (f: Node) => {
      for (const c of f.children) {
        if (c.folder) {
          if (c.path !== this.folder()) walk(c);
        } else {
          r.cmin = Math.min(r.cmin, c.ctime);
          r.cmax = Math.max(r.cmax, c.ctime);
          const mt = this.modifiedAt(c.path, c.mtime);
          r.mmin = Math.min(r.mmin, mt);
          r.mmax = Math.max(r.mmax, mt);
        }
      }
    };
    walk(folder);
    this.dates.set(folder.path, r);
    return r.cmin === Infinity ? null : r;
  }

  /** The children of a folder in your order; anything you haven't placed yet comes after, folders first. */
  ordered(folder: Node, override?: SortSpec[]): Node[] {
    const rec = this.dirs.get(folder.path);
    const pos = new Map<string, number>();
    rec?.order.forEach((n, i) => pos.set(n, i));
    const mine = folder.children.filter((c) => c.path !== this.folder());
    const own = override?.filter((o) => o.key !== "manual");
    if (own?.length) return this.sortList(mine, own);
    const sp = this.autoSort(folder.path);
    if (sp) return this.sortList(mine, sp);
    return mine
      .sort((a, b) => {
        const pa = pos.get(a.name);
        const pb = pos.get(b.name);
        if (pa !== undefined && pb !== undefined) return pa - pb;
        if (pa !== undefined) return -1;
        if (pb !== undefined) return 1;
        const fa = a.folder;
        const fb = b.folder;
        if (fa !== fb) return fa ? -1 : 1;
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
      });
  }

  /**
   * Sort any list of items by one or several levels: each level breaks the ties of the one before, and the name the last ties.
   * A folder counts as the newest or oldest file inside it, so folders and files are put in order together.
   */
  /** When a note was last modified, by the rules in the settings (edited, commented, versioned), as the Recent log knows it from any device. Set by the plugin. */
  editedAt?: (path: string, mtime: number) => number;
  modifiedAt(path: string, mtime: number): number {
    return this.editedAt ? this.editedAt(path, mtime) : mtime;
  }

  sortList(mine: Node[], sps: SortSpec | SortSpec[]): Node[] {
    const levels = (Array.isArray(sps) ? sps : [sps]).filter((x) => x.key !== "manual");
    const nameOf = (f: Node) => (f.folder ? f.name : f.name.replace(/\.md$/i, ""));
    const nat = (a: Node, b: Node) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: "base" });
    const rank = new Map(this.tagTree().map((t, i) => [t.cat.id, i]));
    const tagKey = (f: Node) => {
      // items that share their tags sit together, groups in the order of the tag list (as in the settings), items without a tag last
      const ids = this.tagsOf(f.path).filter((id) => rank.has(id)).sort((x, y) => rank.get(x)! - rank.get(y)!);
      return ids.length ? ids.map((id) => String(rank.get(id)!).padStart(5, "0")).join(".") : "~";
    };
    const when = (f: Node, sp: SortSpec): number => {
      const empty = sp.desc ? -Infinity : Infinity;
      if (f.folder) {
        const d = this.dateRange(f);
        if (!d) return empty;
        return sp.key === "created" ? (sp.desc ? d.cmax : d.cmin) : sp.desc ? d.mmax : d.mmin;
      }
      // modified: by the rules of the settings (a file's own time also moves when a sync writes it)
      return sp.key === "created" ? f.ctime : this.modifiedAt(f.path, f.mtime);
    };
    const cmps: ((a: Node, b: Node) => number)[] = levels.map((sp) => {
      if (sp.key === "name") return (a, b) => (sp.desc ? nat(b, a) : nat(a, b));
      if (sp.key === "tags") {
        const ks = new Map(mine.map((f) => [f.path, tagKey(f)]));
        return (a, b) => {
          const x = ks.get(a.path)!;
          const y = ks.get(b.path)!;
          return x === y ? 0 : x < y ? -1 : 1;
        };
      }
      const ks = new Map(mine.map((f) => [f.path, when(f, sp)]));
      return (a, b) => {
        const x = ks.get(a.path)!;
        const y = ks.get(b.path)!;
        if (x === y) return 0;
        return sp.desc ? (y > x ? 1 : -1) : x > y ? 1 : -1;
      };
    });
    return mine.sort((a, b) => {
      for (const c of cmps) {
        const r = c(a, b);
        if (r) return r;
      }
      return nat(a, b);
    });
  }

  /** Paths of a folder's children in your order, optionally without one of them. */
  childPaths(dir: string, exclude: string): string[] {
    return this.shownOrder(dir).filter((p) => p !== exclude);
  }
  private childPathsRaw(dir: string): string[] {
    const f = this.tree().get(dir);
    if (!f?.folder) return [];
    return this.ordered(f).map((c) => c.path);
  }

  hasOrder(dir: string): boolean {
    return (this.dirs.get(dir)?.order.length ?? 0) > 0;
  }

  // ---------- changing things ----------
  /** Set parts of an item's look; a value of `undefined` clears that part. */
  setLook(path: string, patch: Partial<Record<keyof Look, Look[keyof Look] | undefined>>) {
    if ("cat" in patch && !("tags" in patch)) patch = { ...patch, tags: patch.cat ? [patch.cat as string] : undefined }; // the old one-category way
    const dir = dirOf(path);
    const name = baseName(path);
    const rec = this.ensure(dir);
    const merged: Record<string, unknown> = { ...(rec.items[name] ?? {}) };
    for (const [k, v] of Object.entries(patch)) {
      if (v === undefined || v === "" || v === false) delete merged[k];
      else merged[k] = v;
    }
    delete merged.cat; // cleanLook sets it from the first tag
    const clean = cleanLook(merged);
    if (lookEmpty(clean)) delete rec.items[name];
    else rec.items[name] = clean;
    this.touch(dir);
    this.emit();
  }

  /** Take away how an item looks (colours, bar, bold, italic) but keep its tags and its star. */
  clearAppearance(path: string) {
    const rec = this.ensure(dirOf(path));
    const cur = rec.items[baseName(path)] ?? {};
    const keep: Look = { color: "none", barColor: "none", bg: "none" }; // plain: no colour of its own, whatever the tag says
    if (cur.tags) keep.tags = cur.tags;
    if (cur.cat) keep.cat = cur.cat;
    if (cur.star) keep.star = true;
    if (cur.noRecent) keep.noRecent = cur.noRecent;
    rec.items[baseName(path)] = keep;
    this.touch(rec.path);
    this.emit();
  }

  /** Is this note (or a folder above it) kept out of the Recent view? */
  hiddenFromRecent(path: string, at: number): boolean {
    for (let p = path; ; p = dirOf(p)) {
      const n = this.look(p).noRecent;
      if (n === true || (typeof n === "number" && at <= n)) return true; // worked on after it was taken out: it is back
      if (p === ROOT || dirOf(p) === p) return false;
    }
  }
  /** Every starred item, as paths. */
  starred(): string[] {
    const out: string[] = [];
    for (const rec of this.dirs.values()) {
      for (const [name, l] of Object.entries(rec.items)) if (l.star) out.push(rec.path === ROOT ? name : `${rec.path}/${name}`);
    }
    return out;
  }

  /** Items with colours of their own (name, bar or background): those win over their tags' colours. */
  ownColoured(): string[] {
    const out: string[] = [];
    const own = (v: string | undefined) => !!v && v !== "none";
    for (const rec of this.dirs.values())
      for (const [name, l] of Object.entries(rec.items))
        if (own(l.color) || own(l.barColor) || own(l.bg)) out.push(rec.path === ROOT ? name : `${rec.path}/${name}`);
    return out;
  }
  /** Takes away their own colours, so their tags colour them (tags, star, icon, bold and italic stay). */
  letTagsColour(paths: string[]) {
    for (const p of paths) this.setLook(p, { color: undefined, barColor: undefined, bg: undefined, bgOpacity: undefined });
  }
  clearLook(path: string) {
    const rec = this.dirs.get(dirOf(path));
    if (!rec || !(baseName(path) in rec.items)) return;
    delete rec.items[baseName(path)];
    this.touch(rec.path);
    this.emit();
  }

  /** How a folder sorts itself by name or date, or undefined. */
  autoSort(dir: string): SortSpec | undefined {
    const s = this.dirs.get(dir)?.sort;
    return s && s.key !== "manual" ? s : undefined;
  }

  /** Whose order a folder shows: yours ("custom"), a name/date sorting ("auto"), or Obsidian's own ("obsidian"). */
  mode(dir: string): "custom" | "auto" | "obsidian" {
    const s = this.dirs.get(dir)?.sort;
    if (s) return s.key === "manual" ? "custom" : "auto";
    return this.globalSort === "custom" ? "custom" : "obsidian";
  }

  /** The order the rows of a folder are shown in right now, as paths. */
  shownOrder(dir: string): string[] {
    if (this.mode(dir) === "obsidian") {
      const n = this.nativeOrder(dir);
      if (n) return n;
    }
    return this.childPathsRaw(dir);
  }

  /** Set a folder's sorting: `undefined` follows the global one. Leaving a sorted order for Custom keeps the order shown now. */
  setSort(dir: string, spec: SortSpec | undefined) {
    const before = this.mode(dir) !== "custom" ? this.shownOrder(dir).map((p) => baseName(p)) : null;
    const rec = this.ensure(dir);
    rec.sort = spec;
    if (before && this.mode(dir) === "custom") rec.order = before;
    this.touch(dir);
    this.emit();
  }

  setGlobalSort(g: "custom" | "obsidian") {
    if (g === this.globalSort) return;
    this.globalSort = g; // your own orders are kept as they are, so going back to Custom brings them back
    void this.saveCategories();
  }

  /** Every folder goes back to following the global sorting. */
  resetAllSorts() {
    for (const [dir, rec] of this.dirs) {
      if (!rec.sort) continue;
      delete rec.sort;
      this.touch(dir);
    }
    this.emit();
  }

  resetOrder(dir: string) {
    const rec = this.dirs.get(dir);
    if (!rec || !rec.order.length) return;
    rec.order = [];
    this.touch(dir);
    this.emit();
  }

  /** 0.28.0: put a folder's items in this order (paths), as its Custom order; items not named keep their place after. */
  setOrder(dir: string, paths: string[]) {
    const folder = this.tree().get(dir);
    if (!folder?.folder) return;
    if (this.mode(dir) !== "custom") this.setSort(dir, { key: "manual", desc: false });
    const names = paths.map((p) => p.split("/").pop()!);
    const rest = this.ordered(folder).map((c) => c.name).filter((n) => !names.includes(n));
    this.ensure(dir).order = [...names, ...rest];
    this.touch(dir);
    this.emit();
  }

  /** Put `name` at `index` among a folder's children (counted without the item itself). */
  place(name: string, dir: string, index: number) {
    const folder = this.tree().get(dir);
    if (!folder?.folder) return;
    const names = this.ordered(folder)
      .map((c) => c.name)
      .filter((n) => n !== name);
    names.splice(Math.max(0, Math.min(index, names.length)), 0, name);
    this.ensure(dir).order = names;
    this.touch(dir);
    this.emit();
  }

  /** Move an item into a folder (if it isn't there already) and put it at a position. */
  moveItem(item: Node, dir: string, index: number): Promise<boolean> {
    const run = () => this.moveItemRaw(item, dir, index);
    return this.history ? this.history.recordMove(`move “${item.name}”`, run) : run();
  }
  history: History | null = null;
  private async moveItemRaw(item: Node, dir: string, index: number): Promise<boolean> {
    const here = dirOf(item.path);
    if (here !== dir) {
      const target = join(dir, item.name);
      if (this.tree().get(target)) {
        this.say(`There is already an item named “${item.name}” there.`);
        return false;
      }
      if (item.folder && (dir === item.path || dir.startsWith(item.path + "/"))) {
        this.say("A folder can't go inside itself.");
        return false;
      }
      try {
        this.onMoved?.(item.path, target);
        await this.move(item.path, target);
        this.handleRename(target, item.path, item.folder);
      } catch (e) {
        this.say(`Could not move it: ${e instanceof Error ? e.message : String(e)}`);
        return false;
      }
    }
    if (this.mode(dir) !== "custom") {
      if (here !== dir) {
        this.emit(); // it takes its place by the folder's own sorting
        return true;
      }
      this.setSort(dir, { key: "manual", desc: false });
      this.say("This folder now uses your own (Custom) order.");
    }
    this.place(item.name, dir, index);
    return true;
  }

  /** Every item in the vault, numbered in the order the file list shows them. */
  flatOrder(): Map<string, number> {
    const m = new Map<string, number>();
    const walk = (f: Node) => {
      for (const c of this.ordered(f)) {
        m.set(c.path, m.size);
        if (c.folder) walk(c);
      }
    };
    walk(this.tree().root);
    return m;
  }

  /** Move several items into a folder and put them, in their current order, from `index` on. */
  moveItems(items: Node[], dir: string, index: number): Promise<boolean> {
    const run = () => this.moveItemsRaw(items, dir, index);
    return this.history ? this.history.recordMove(`move ${items.length} items`, run) : run();
  }
  private async moveItemsRaw(items: Node[], dir: string, index: number): Promise<boolean> {
    const paths = new Set(items.map((i) => i.path));
    const hadHere = items.some((i) => dirOf(i.path) === dir);
    // a folder carries what is inside it, so an item whose folder is also chosen is left out
    const order = this.flatOrder();
    const keep = items
      .filter((i) => {
        for (let d = dirOf(i.path); d !== ROOT; d = dirOf(d)) if (paths.has(d)) return false;
        return true;
      })
      .sort((a, b) => (order.get(a.path) ?? 0) - (order.get(b.path) ?? 0));
    for (const it of keep) {
      if (dirOf(it.path) !== dir && this.tree().get(join(dir, it.name))) {
        this.say(`There is already an item named “${it.name}” there. Nothing was moved.`);
        return false;
      }
      if (it.folder && (dir === it.path || dir.startsWith(it.path + "/"))) {
        this.say("A folder can't go inside itself. Nothing was moved.");
        return false;
      }
    }
    for (const it of keep) {
      if (dirOf(it.path) === dir) continue;
      try {
        this.onMoved?.(it.path, join(dir, it.name));
        await this.move(it.path, join(dir, it.name));
        this.handleRename(join(dir, it.name), it.path, it.folder);
      } catch (e) {
        this.say(`Could not move everything: ${e instanceof Error ? e.message : String(e)}`);
        return false;
      }
    }
    const folder = this.tree().get(dir);
    if (!folder?.folder) return false;
    if (this.mode(dir) !== "custom") {
      if (!hadHere) {
        this.emit();
        return true;
      }
      this.setSort(dir, { key: "manual", desc: false });
      this.say("This folder now uses your own (Custom) order.");
    }
    const names = new Set(keep.map((k) => k.name));
    const rest = this.ordered(folder).map((c) => c.name).filter((n) => !names.has(n));
    rest.splice(Math.max(0, Math.min(index, rest.length)), 0, ...keep.map((k) => k.name));
    this.ensure(dir).order = rest;
    this.touch(dir);
    this.emit();
    return true;
  }

  /** The buttons at the top of every list, in order (one arrangement for all of them). */
  toolbar(_key = "main"): ToolbarItem[] {
    return resolveToolbar(this.toolbars.main);
  }
  setToolbar(_key: string, items: ToolbarItem[]) {
    this.toolbars.main = items.map((i) => ({ ...i }));
    void this.saveCategories();
  }

  /** The tabs of the left sidebar in the order you set: "main" (the Files list, unless removed) and the views. */
  entries(): ("main" | ViewDef)[] {
    const out: ("main" | ViewDef)[] = [];
    const used = new Set<string>();
    const add = (id: string) => {
      if (used.has(id)) return;
      if (id === "main") {
        if (this.layout.hideMain) return;
        used.add(id);
        out.push("main");
        return;
      }
      const v = this.views.find((x) => x.id === id);
      if (v) {
        used.add(id);
        out.push(v);
      }
    };
    if (!this.layout.order.includes("main")) add("main");
    for (const id of this.layout.order) add(id);
    for (const v of this.views) add(v.id);
    return out;
  }
  /**
   * Every tab of the left sidebar in order: "main" (Files), the views, and other tabs ("type:<view type>") that are
   * there now (`present`) or were placed before. What is not placed yet goes last.
   */
  tabIds(present: string[] = []): string[] {
    const ok = new Set([...this.entries().map((e) => (e === "main" ? "main" : e.id)), ...present]);
    const out: string[] = [];
    for (const id of this.layout.order) if (ok.has(id) && !out.includes(id)) out.push(id);
    for (const id of ok) if (!out.includes(id)) out.push(id);
    return out;
  }
  moveTab(id: string, delta: number, present: string[]) {
    const ids = this.tabIds(present);
    const i = ids.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    this.layout.order = [...ids, ...this.layout.order.filter((x) => !ids.includes(x))];
    void this.saveCategories();
  }
  /** The tabs as they are in the sidebar now, after you dragged them: kept, with the absent ones where they were. */
  adoptTabOrder(actual: string[]) {
    const rest = this.layout.order.filter((x) => !actual.includes(x));
    const next = [...actual, ...rest];
    if (next.join("|") === this.layout.order.join("|") && this.layout.adopted) return false;
    this.layout.order = next;
    this.layout.adopted = true;
    void this.saveCategories();
    return true;
  }
  setTabHidden(id: string, hide: boolean) {
    const h = new Set(this.layout.hidden ?? []);
    if (hide) h.add(id);
    else h.delete(id);
    this.layout.hidden = [...h];
    void this.saveCategories();
  }
  isTabHidden(id: string) {
    return (this.layout.hidden ?? []).includes(id);
  }
  moveEntry(id: string, delta: number) {
    const ids = this.entries().map((e) => (e === "main" ? "main" : e.id));
    const i = ids.indexOf(id);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    this.layout.order = ids;
    void this.saveCategories();
  }
  setMainFilter(f: import("./types").ViewFilter | undefined) {
    if (f) this.layout.mainFilter = f;
    else delete this.layout.mainFilter;
    void this.saveCategories();
  }
  setHideMain(hide: boolean) {
    this.layout.hideMain = hide;
    void this.saveCategories();
  }

  // ---------- categories ----------
  private catsTimer: ReturnType<typeof setTimeout> | null = null;
  /** Categories changed: show it now, write the file a moment later (sliders send many changes). */
  async saveCategories() {
    this.emit();
    this.onMutate?.();
    if (this.catsTimer !== null) clearTimeout(this.catsTimer);
    this.catsTimer = setTimeout(() => void this.writeCats(), 300);
  }
  private async writeCats() {
    if (this.catsTimer !== null) clearTimeout(this.catsTimer);
    this.catsTimer = null;
    await this.mergeFromDisk();
    const text = serializeCats(this.categories, this.colors, this.globalSort, this.views, this.toolbars, this.layout);
    this.raw.set(this.catsPath(), text);
    await this.enqueue(() => this.put(this.catsPath(), text));
  }

  /**
   * Another device's version of the tags, views and colours may have arrived (by sync) since we last read it. Writing ours
   * over it would lose theirs, so whatever it has that we don't is taken in first.
   */
  private async mergeFromDisk() {
    try {
      const path = this.catsPath();
      const text = await this.p.read(path);
      if (text === null || text === this.raw.get(path)) return;
      const cats = parseCats(text);
      const views = parseViews(text);
      let added = false;
      if (cats) {
        for (const c of cats) if (!this.categories.some((x) => x.id === c.id)) {
          this.categories.push(c);
          added = true;
        }
      }
      if (views) {
        for (const v of views) if (!this.views.some((x) => x.id === v.id)) {
          this.views.push(v);
          added = true;
        }
      }
      for (const c of parseColors(text) ?? []) if (!this.colors.includes(c)) this.colors.push(c);
      const tb = parseToolbars(text);
      if (tb && !Object.keys(this.toolbars).length) this.toolbars = tb;
      if (added) this.emit();
    } catch {
      /* could not read it: write as before */
    }
  }

  // ---------- writing files ----------
  private pending = new Set<string>();
  private flushTimer: ReturnType<typeof setTimeout> | null = null;

  /** Mark a folder's record as changed; the file is written a moment later, once per burst of changes. */
  private touch(dir: string) {
    this.pending.add(dir);
    this.onMutate?.();
    if (this.flushTimer !== null) clearTimeout(this.flushTimer);
    this.flushTimer = setTimeout(() => void this.flush(), 250);
  }

  async flush() {
    if (this.catsTimer !== null) await this.writeCats();
    if (this.flushTimer !== null) clearTimeout(this.flushTimer);
    this.flushTimer = null;
    const dirs = [...this.pending];
    this.pending.clear();
    for (const dir of dirs) {
      const rec = this.dirs.get(dir);
      const path = this.recPath(rec?.path ?? dir);
      if (!rec || (!rec.order.length && !rec.sort && !Object.keys(rec.items).length)) {
        if (rec) this.dirs.delete(dir);
        this.queueDelete(path);
        continue;
      }
      const text = serializeDir(rec);
      this.raw.set(path, text);
      await this.enqueue(() => this.put(path, text));
    }
  }

  private queueDelete(path: string) {
    this.raw.delete(path);
    void this.enqueue(async () => {
      if (await this.p.stat(path)) await this.p.trash(path);
    });
  }

  private enqueue(fn: () => Promise<void>): Promise<void> {
    this.queue = this.queue.then(fn).catch((e) => {
      this.say(`Could not save the file list's order and looks: ${e instanceof Error ? e.message : String(e)}`);
    });
    return this.queue;
  }

  private async put(path: string, text: string) {
    await this.p.write(path, text);
  }
}
