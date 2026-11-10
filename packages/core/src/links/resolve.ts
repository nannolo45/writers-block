/**
 * Which file a link points to, as Obsidian decides (and Rust's `crates/index/src/resolve.rs`, the same rules):
 * 1. the path from the vault's top, with `.md` added when the link has none;
 * 2. the path from the linking note's folder (`./`, `../` allowed);
 * 3. any file with that name (or ending in that path): the one in the linking note's folder first, then the one
 *    with the shortest path, then A–Z.
 * Upper and lower case do not matter. An empty target (`[[#heading]]`) is the note itself.
 */

export const isNote = (p: string) => p.toLowerCase().endsWith(".md");
export const folderOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
export const fileName = (p: string) => p.slice(p.lastIndexOf("/") + 1);
/** "Racconti/Il faro.md" → "Il faro"; a picture keeps its extension. */
export const linkName = (p: string) => (isNote(p) ? fileName(p).slice(0, -3) : fileName(p));

/** "a/b/../c" → "a/c"; null when it climbs above the vault. */
export function normalizePath(p: string): string | null {
  const out: string[] = [];
  for (const s of p.split("/")) {
    if (s === "" || s === ".") continue;
    if (s === "..") {
      if (!out.length) return null;
      out.pop();
    } else out.push(s);
  }
  return out.join("/");
}

export class Resolver {
  private byPath = new Map<string, string>();
  private byName = new Map<string, string[]>();

  constructor(paths: Iterable<string>) {
    for (const p of paths) this.add(p);
  }

  add(p: string) {
    this.byPath.set(p.toLowerCase(), p);
    const n = fileName(p).toLowerCase();
    const list = this.byName.get(n);
    if (list) {
      if (!list.includes(p)) list.push(p);
    } else this.byName.set(n, [p]);
  }

  remove(p: string) {
    this.byPath.delete(p.toLowerCase());
    const n = fileName(p).toLowerCase();
    const list = this.byName.get(n)?.filter((x) => x !== p);
    if (list?.length) this.byName.set(n, list);
    else this.byName.delete(n);
  }

  has(p: string) {
    return this.byPath.has(p.toLowerCase());
  }

  /** The file a link points to, or null when there is none (a link to a note not written yet). */
  resolve(target: string, from: string): string | null {
    const t = target.trim().replace(/\\/g, "/");
    if (!t) return from;
    const tries = t.toLowerCase().endsWith(".md") ? [t] : [t, `${t}.md`];
    for (const x of tries) {
      const abs = normalizePath(x.startsWith("/") ? x.slice(1) : x);
      if (abs !== null && !x.startsWith(".") && this.byPath.has(abs.toLowerCase())) return this.byPath.get(abs.toLowerCase())!;
    }
    const dir = folderOf(from);
    for (const x of tries) {
      const rel = normalizePath(dir ? `${dir}/${x}` : x);
      if (rel !== null && this.byPath.has(rel.toLowerCase())) return this.byPath.get(rel.toLowerCase())!;
    }
    for (const x of tries) {
      const clean = normalizePath(x);
      if (!clean) continue;
      const lower = clean.toLowerCase();
      const cands = (this.byName.get(fileName(lower)) ?? []).filter((p) => {
        const l = p.toLowerCase();
        return l === lower || l.endsWith(`/${lower}`);
      });
      if (cands.length) return pick(cands, dir);
    }
    return null;
  }

  /**
   * How a wikilink to `path` is best written: its name alone when that finds it from anywhere, otherwise its path
   * from the vault's top (without `.md`).
   */
  wikiTarget(path: string): string {
    const others = (this.byName.get(fileName(path).toLowerCase()) ?? []).filter((p) => p !== path);
    if (!others.length) return linkName(path);
    return isNote(path) ? path.slice(0, -3) : path;
  }

  /** Every file known, for the quick switcher and autocomplete. */
  all(): string[] {
    return [...this.byPath.values()];
  }
}

function pick(cands: string[], dir: string): string {
  return cands.slice().sort((a, b) => {
    const sa = folderOf(a) === dir ? 0 : 1;
    const sb = folderOf(b) === dir ? 0 : 1;
    if (sa !== sb) return sa - sb;
    const da = a.split("/").length;
    const db = b.split("/").length;
    if (da !== db) return da - db;
    return a < b ? -1 : a > b ? 1 : 0;
  })[0];
}

/** The path a Markdown link should hold to reach `to` from the note at `from`, relative, with spaces as `%20`. */
export function relativePath(from: string, to: string): string {
  const a = folderOf(from).split("/").filter(Boolean);
  const b = to.split("/");
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  const up = a.slice(i).map(() => "..");
  return [...up, ...b.slice(i)].join("/");
}

export const encodeMdPath = (p: string) => p.split("/").map((s) => encodeURI(s).replace(/\(/g, "%28").replace(/\)/g, "%29")).join("/");
