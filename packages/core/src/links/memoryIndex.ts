/**
 * The index for a vault in memory: the same answers as Rust's index (`crates/index`), for the screen tests and the
 * browser. The real app asks Rust, which keeps the index on disk and searches with SQLite.
 *
 * The shapes are the ones Rust sends (generated into `app/ui/src/bindings.ts`); `host.ts` checks that they match.
 */
import type { Platform } from "../platform";
import { maskedText, parseNote, type Heading, type Link, type TagUse } from "./parse";
import { isNote, linkName, Resolver } from "./resolve";
import { cut, fold, isWordAt, lineAt, lineStarts, snippets, termsOf, wordHits } from "./search";

export interface SearchQuery {
  text?: string;
  limit?: number | null;
  folder?: string | null;
}
export interface LineHit {
  line: number;
  from: number;
  to: number;
}
export interface SearchFile {
  path: string;
  title: boolean;
  hits: LineHit[];
  lines: [number, string, number][];
}
export interface SearchResult {
  files: SearchFile[];
  total: number;
  more: boolean;
}
export interface OutLink {
  target: string;
  path: string | null;
  count: number;
  embed: boolean;
}
export interface LinkedFrom {
  path: string;
  count: number;
  lines: [number, string, number][];
}
export interface NoteLinks {
  outgoing: OutLink[];
  backlinks: LinkedFrom[];
  unlinked: LinkedFrom[];
}
export interface NoteName {
  path: string;
  aliases: string[];
  mtime: number;
}
export interface Names {
  notes: NoteName[];
  files: string[];
}
export interface Mention {
  path: string;
  line: number;
  from: number;
  to: number;
  text: string;
  at: number;
}
export interface NameMentions {
  name: string;
  mentions: Mention[];
}
export interface NoteTags {
  path: string;
  tags: TagUse[];
}
export interface IndexStatus {
  ready: boolean;
  notes: number;
  files: number;
  read: number;
  ms: number;
}

/** What every index answers (Rust's through Tauri commands, this one in memory). */
export interface LinkIndex {
  status(): Promise<IndexStatus>;
  search(q: SearchQuery): Promise<SearchResult>;
  links(path: string): Promise<NoteLinks>;
  names(): Promise<Names>;
  headings(path: string): Promise<Heading[]>;
  linkers(targets: string[]): Promise<string[]>;
  mentions(names: string[], folder: string | null): Promise<NameMentions[]>;
  hashtags(): Promise<NoteTags[]>;
}

export const indexedNote = (p: string) => isNote(p) && !p.split("/").some((s) => s.startsWith("_") || s.startsWith("."));
export const linkable = (p: string) => !p.split("/").some((s) => s.startsWith(".")) && !p.startsWith("_trash/") && p !== "_trash";

interface Note {
  masked: string;
  folded: string;
  links: Link[];
  headings: Heading[];
  tags: TagUse[];
  aliases: string[];
  mtime: number;
}

export class MemoryIndex implements LinkIndex {
  private notes = new Map<string, Note>();
  private resolver = new Resolver([]);
  private ready = false;
  private stop: (() => void) | null = null;

  constructor(private platform: Platform) {}

  /** Reads the whole vault, then follows its changes. */
  async refresh(): Promise<IndexStatus> {
    const t0 = Date.now();
    this.notes.clear();
    this.resolver = new Resolver([]);
    for (const e of await this.platform.list("", true)) {
      if (e.kind !== "file" || !linkable(e.path)) continue;
      this.resolver.add(e.path);
      if (indexedNote(e.path)) this.put(e.path, (await this.platform.read(e.path)) ?? "", e.mtime);
    }
    this.ready = true;
    this.stop ??= this.platform.watch((c) => void this.changed(c.type, c.path, c.type === "renamed" ? c.from : undefined));
    return { ...(await this.status()), read: this.notes.size, ms: Date.now() - t0 };
  }

  private async changed(type: string, path: string, from?: string) {
    if (type === "deleted") return this.drop(path);
    if (type === "renamed" && from) this.drop(from);
    const e = await this.platform.stat(path);
    if (!e) return;
    if (e.kind === "folder") {
      for (const f of await this.platform.list(path, true)) if (f.kind === "file") await this.changed("created", f.path);
      return;
    }
    if (!linkable(path)) return;
    this.resolver.add(path);
    if (indexedNote(path)) this.put(path, (await this.platform.read(path)) ?? "", e.mtime);
  }

  private drop(path: string) {
    for (const p of this.resolver.all()) {
      if (p === path || p.startsWith(`${path}/`)) {
        this.resolver.remove(p);
        this.notes.delete(p);
      }
    }
  }

  private put(path: string, text: string, mtime: number) {
    const p = parseNote(text);
    const masked = maskedText(text);
    this.notes.set(path, { masked, folded: fold(masked), links: p.links, headings: p.headings, tags: p.tags, aliases: p.aliases, mtime });
  }

  async status(): Promise<IndexStatus> {
    return { ready: this.ready, notes: this.notes.size, files: this.resolver.all().length, read: 0, ms: 0 };
  }

  async names(): Promise<Names> {
    const notes = [...this.notes].map(([path, n]) => ({ path, aliases: n.aliases, mtime: n.mtime }));
    const files = this.resolver.all().filter((p) => !this.notes.has(p) && !isNote(p)).sort();
    return { notes, files };
  }

  async headings(path: string): Promise<Heading[]> {
    return this.notes.get(path)?.headings ?? [];
  }

  async hashtags(): Promise<NoteTags[]> {
    return [...this.notes].filter(([, n]) => n.tags.length).map(([path, n]) => ({ path, tags: n.tags })).sort((a, b) => (a.path < b.path ? -1 : 1));
  }

  async linkers(targets: string[]): Promise<string[]> {
    const want = new Set(targets.map((t) => t.toLowerCase()));
    const out: string[] = [];
    for (const [src, n] of this.notes) {
      if (n.links.some((l) => l.target && want.has((this.resolver.resolve(l.target, src) ?? "").toLowerCase()))) out.push(src);
    }
    return out.sort();
  }

  async links(path: string): Promise<NoteLinks> {
    const outgoing: OutLink[] = [];
    for (const l of this.notes.get(path)?.links ?? []) {
      if (!l.target.trim()) continue;
      const found = this.resolver.resolve(l.target, path);
      if (found === path) continue;
      const same = outgoing.find((o) => (o.path && found ? o.path === found : !o.path && !found && o.target.toLowerCase() === l.target.toLowerCase()));
      if (same) same.count++;
      else outgoing.push({ target: l.target, path: found, count: 1, embed: l.embed });
    }
    const backlinks: LinkedFrom[] = [];
    const linking = new Set<string>();
    for (const [src, n] of [...this.notes].sort(([a], [b]) => (a < b ? -1 : 1))) {
      if (src === path) continue;
      const ls = n.links.filter((l) => l.target && this.resolver.resolve(l.target, src) === path);
      if (!ls.length) continue;
      linking.add(src);
      backlinks.push({ path: src, count: ls.length, lines: snippets(n.masked, ls.map((l) => [l.line, l.from])) });
    }
    const names = [linkName(path), ...(this.notes.get(path)?.aliases ?? [])];
    const unl = new Map<string, [number, number][]>();
    for (const nm of await this.mentions(names, null)) {
      for (const m of nm.mentions) {
        if (m.path === path || linking.has(m.path)) continue;
        if (this.notes.get(m.path)!.links.some((l) => l.from <= m.from && l.to > m.from)) continue;
        const list = unl.get(m.path) ?? [];
        if (!list.some(([l, f]) => l === m.line && f === m.from)) list.push([m.line, m.from]);
        unl.set(m.path, list);
      }
    }
    const unlinked = [...unl].sort(([a], [b]) => (a < b ? -1 : 1)).map(([p, list]) => ({ path: p, count: list.length, lines: snippets(this.notes.get(p)!.masked, list) }));
    return { outgoing, backlinks, unlinked };
  }

  async mentions(names: string[], folder: string | null): Promise<NameMentions[]> {
    const prefix = folder ? `${folder}/` : null;
    const out: NameMentions[] = [];
    for (const raw of names) {
      const name = raw.trim();
      if (!name) continue;
      const needle = fold(name);
      const mentions: Mention[] = [];
      for (const [path, n] of [...this.notes].sort(([a], [b]) => (a < b ? -1 : 1))) {
        if (prefix && !path.startsWith(prefix)) continue;
        const starts = lineStarts(n.masked);
        for (const a of wordHits(n.folded, needle)) {
          const b = a + needle.length;
          if (isWordAt(n.folded, b)) continue;
          const line = lineAt(starts, a);
          const [text, at] = cut(n.masked, starts, line, a);
          mentions.push({ path, line, from: a, to: b, text, at });
        }
      }
      out.push({ name, mentions });
    }
    return out;
  }

  async search(q: SearchQuery): Promise<SearchResult> {
    const terms = termsOf(q.text ?? "").map(fold);
    if (!terms.length) return { files: [], total: 0, more: false };
    const limit = Math.min(1000, Math.max(1, q.limit ?? 100));
    const prefix = q.folder ? `${q.folder}/` : null;
    const files: SearchFile[] = [];
    let total = 0;
    let more = false;
    for (const [path, n] of this.notes) {
      if (prefix && !path.startsWith(prefix)) continue;
      const name = fold([linkName(path), ...n.aliases].join(" · "));
      const spots: [number, number][] = [];
      let all = true;
      for (const t of terms) {
        const h = wordHits(n.folded, t);
        if (!h.length && !wordHits(name, t).length) all = false;
        for (const a of h) spots.push([a, a + t.length]);
      }
      if (!all) continue;
      if (files.length >= limit) {
        more = true;
        break;
      }
      spots.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      const starts = lineStarts(n.masked);
      const hits = spots.map(([a, b]) => ({ line: lineAt(starts, a), from: a, to: b }));
      total += Math.max(1, hits.length);
      files.push({
        path,
        title: terms.every((t) => wordHits(fold(linkName(path)), t).length > 0),
        hits: hits.map((h) => ({ line: h.line, from: h.from - starts[h.line], to: h.to - starts[h.line] })),
        lines: snippets(n.masked, hits.map((h) => [h.line, h.from])),
      });
    }
    // Names first, then the notes with most hits.
    files.sort((a, b) => Number(b.title) - Number(a.title) || b.hits.length - a.hits.length || (a.path < b.path ? -1 : 1));
    return { files, total, more };
  }
}
