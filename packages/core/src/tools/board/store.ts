// The Note Board's store, carried over from the plugin note-board 1.3.11 (`src/store.ts`) with Obsidian's vault
// replaced by the core's Platform. What is on the board lives in one small note in the vault, so whatever syncs the
// notes syncs the board too: the notes in order, and which of them are pinned. The file is written exactly as the
// plugin writes it, so Obsidian's Note Board and the app read each other's board.
import type { Change, Platform } from "../../platform";

export const BOARD_FOLDER = "_note-board";
export const BOARD_FILE = `${BOARD_FOLDER}/board.md`;
const BLOCK = /```json\n([\s\S]*?)\n```\s*$/;

/** The vault's trash folders (the app's `_trash`, Obsidian's `.trash`). */
export const inTrash = (p: string) => /^(_trash|\.trash)(\/|$)/.test(p);

export interface BoardData {
  files: string[];
  pinned: string[];
}

function clean(d: Partial<BoardData> | null): BoardData | null {
  if (!d || !Array.isArray(d.files)) return null;
  const files = [...new Set(d.files.filter((x): x is string => typeof x === "string"))];
  const pinned = [...new Set((Array.isArray(d.pinned) ? d.pinned : []).filter((x): x is string => typeof x === "string" && files.includes(x)))];
  return { files, pinned };
}

/** The board's file as the plugin writes it. */
export function boardText(d: BoardData): string {
  return (
    "# Note Board\n\n> Managed by the Note Board plugin. Add, pin and arrange notes from the board, not in this file.\n\n" +
    "```json\n" +
    JSON.stringify({ version: 1, ...d }, null, 2).replace(/`/g, "\\u0060") +
    "\n```\n"
  );
}

/** The board in a file's text, or null when the text holds no board. */
export function parseBoard(text: string): BoardData | null {
  const m = text.match(BLOCK);
  if (!m) return null;
  try {
    return clean(JSON.parse(m[1]));
  } catch {
    return null;
  }
}

/** New order (old indexes) after moving the items at `from` so they sit together at position `to`. (The plugin's.) */
export function moveIdx(n: number, from: number[], to: number): number[] | null {
  const sel = [...new Set(from)].filter((k) => k >= 0 && k < n).sort((a, b) => a - b);
  if (!sel.length || to < 0 || to >= n) return null;
  const rest = Array.from({ length: n }, (_, k) => k).filter((k) => !sel.includes(k));
  const at = rest.indexOf(to);
  const pos = at < 0 ? (to <= sel[0] ? 0 : rest.length) : to < sel[0] ? at : at + 1;
  rest.splice(pos, 0, ...sel);
  return rest;
}

/**
 * The notes inside these files and folders (a folder stands for every note in it, in name order), leaving out folders
 * whose name starts with "." or "_". `entries` is every path in the vault with whether it is a folder.
 */
export function notesIn(entries: { path: string; kind: "file" | "folder" }[], paths: string[]): string[] {
  const out: string[] = [];
  const add = (p: string) => {
    if (!out.includes(p)) out.push(p);
  };
  const isNote = (p: string) => /\.md$/i.test(p);
  const hidden = (rel: string) => rel.split("/").slice(0, -1).some((n) => n.startsWith(".") || n.startsWith("_"));
  const byName = (a: string, b: string) => {
    // folders walk in name order, each folder's children together (the plugin sorts each folder's children by name)
    const pa = a.split("/"),
      pb = b.split("/");
    for (let i = 0; i < Math.min(pa.length, pb.length); i++) {
      if (pa[i] === pb[i]) continue;
      return pa[i].localeCompare(pb[i], undefined, { numeric: true });
    }
    return pa.length - pb.length;
  };
  const kinds = new Map(entries.map((e) => [e.path, e.kind]));
  for (const p of paths) {
    const kind = kinds.get(p);
    if (kind === "folder") {
      const name = p.split("/").pop() ?? "";
      if (name.startsWith(".") || name.startsWith("_")) continue;
      const inside = entries
        .filter((e) => e.kind === "file" && e.path.startsWith(p + "/") && isNote(e.path) && !hidden(e.path.slice(p.length + 1)))
        .map((e) => e.path)
        .sort(byName);
      for (const q of inside) add(q);
    } else if (kind === "file" && isNote(p)) add(p);
  }
  return out;
}

export class BoardStore {
  data: BoardData = { files: [], pinned: [] };
  private raw = "";
  private listeners = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private p: Platform) {}

  onChange(cb: () => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
  private emit() {
    for (const l of this.listeners) l();
  }

  async init() {
    const text = await this.p.read(BOARD_FILE).catch(() => null);
    if (text === null) return;
    this.raw = text;
    const d = parseBoard(text);
    if (d) this.data = d;
    await this.dropMissing();
    this.emit();
  }

  /** Notes that no longer exist leave the board (as in the plugin, only in memory until the next change). */
  private async dropMissing() {
    const keep: string[] = [];
    for (const f of this.data.files) if (await this.p.stat(f).catch(() => null)) keep.push(f);
    if (keep.length !== this.data.files.length) this.data = { files: keep, pinned: this.data.pinned.filter((p) => keep.includes(p)) };
  }

  /** Something changed in the vault: the board's own file (a sync brought another device's board), or a note on it. */
  async changed(c: Change) {
    if (c.type === "modified" || c.type === "created") {
      if (c.path === BOARD_FILE) await this.reload();
    } else if (c.type === "renamed") {
      if (c.path === BOARD_FILE) await this.reload();
      else if (inTrash(c.path)) {
        // moved to the trash: it leaves the board, as a deletion does in Obsidian
        const gone = this.data.files.filter((f) => f === c.from || f.startsWith(c.from + "/"));
        if (gone.length) this.remove(gone);
      } else this.renamed(c.from, c.path);
    } else if (c.type === "deleted") {
      const gone = this.data.files.filter((f) => f === c.path || f.startsWith(c.path + "/"));
      if (gone.length) this.remove(gone);
    }
  }

  private async reload() {
    const text = await this.p.read(BOARD_FILE).catch(() => null);
    if (text === null || text === this.raw) return;
    this.raw = text;
    const d = parseBoard(text);
    if (!d) return;
    this.data = d;
    await this.dropMissing();
    this.emit();
  }

  /** A note (or a folder holding notes on the board) was renamed or moved. */
  renamed(from: string, to: string) {
    const map = (p: string) => (p === from ? to : p.startsWith(from + "/") ? to + p.slice(from.length) : p);
    if (!this.data.files.some((p) => map(p) !== p)) return;
    this.data = { files: this.data.files.map(map), pinned: this.data.pinned.map(map) };
    this.commit();
  }

  // ── changes ──

  /** New notes go to the top, like a new note in Google Keep. Returns how many were new. */
  add(paths: string[]) {
    const fresh = paths.filter((p) => !this.data.files.includes(p));
    if (!fresh.length) return 0;
    this.data = { ...this.data, files: [...fresh, ...this.data.files] };
    this.commit();
    return fresh.length;
  }
  remove(paths: string[]) {
    this.data = { files: this.data.files.filter((p) => !paths.includes(p)), pinned: this.data.pinned.filter((p) => !paths.includes(p)) };
    this.commit();
  }
  /** Replace the notes (from the picker), keeping the order and pins of those that stay. */
  setFiles(files: string[]) {
    const keep = this.data.files.filter((p) => files.includes(p));
    const fresh = files.filter((p) => !keep.includes(p));
    this.data = { files: [...fresh, ...keep], pinned: this.data.pinned.filter((p) => files.includes(p)) };
    this.commit();
  }
  togglePin(path: string) {
    const on = this.data.pinned.includes(path);
    this.data = { ...this.data, pinned: on ? this.data.pinned.filter((p) => p !== path) : [...this.data.pinned, path] };
    this.commit();
  }
  /** A new order and pin state (after dragging). */
  arrange(files: string[], pinned: string[]) {
    this.data = { files: files.slice(), pinned: pinned.slice() };
    this.commit();
  }
  isPinned(p: string) {
    return this.data.pinned.includes(p);
  }
  has(p: string) {
    return this.data.files.includes(p);
  }

  /** Waits for the writes asked for so far (tests). */
  settled() {
    return this.queue;
  }

  private commit() {
    this.emit();
    const text = boardText(this.data);
    this.raw = text;
    this.queue = this.queue
      .then(async () => {
        if (!(await this.p.stat(BOARD_FOLDER).catch(() => null))) await this.p.mkdir(BOARD_FOLDER).catch(() => {});
        await this.p.write(BOARD_FILE, text);
      })
      .catch((e) => console.error("[Note Board]", e));
  }
}

/**
 * The first part of a note as its card shows it (the plugin's `fill`): no properties, no first heading that only
 * repeats the note's name, at most about 700 characters cut at a line's end. "" for an empty note.
 */
export function cardText(text: string, name: string): string {
  let md = text.replace(/^---\n[\s\S]*?\n---\n?/, "").trim();
  const first = md.split("\n")[0]?.replace(/^#+\s*/, "").trim();
  if (first && first.toLowerCase() === name.toLowerCase()) md = md.split("\n").slice(1).join("\n").trim();
  return md.length > 700 ? md.slice(0, 700).replace(/\n[^\n]*$/, "") : md;
}

export interface CardBlock {
  kind: "h" | "li" | "task" | "quote" | "p";
  text: string;
  done?: boolean;
  depth?: number;
}

/** Plain words of a line: links show their text, emphasis marks and hidden text go, pictures go. */
export function plainLine(s: string): string {
  return s
    .replace(/%%[\s\S]*?%%/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/!\[\[[^\]]*\]\]/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, (_, t: string) => t.replace(/#.*$/, "").split("/").pop()!)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|==)(.+?)\1/g, "$2")
    .replace(/(^|[^\w*])[*_]([^*_\s][^*_]*?)[*_](?=[^\w*]|$)/g, "$1$2")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

/** A card's text as a few blocks to draw (headings, list items, tasks, quotes, paragraphs), no HTML. */
export function cardBlocks(md: string): CardBlock[] {
  const out: CardBlock[] = [];
  let para: string[] = [];
  const flush = () => {
    const t = plainLine(para.join(" "));
    if (t) out.push({ kind: "p", text: t });
    para = [];
  };
  let fence = false;
  for (const raw of md.split("\n")) {
    if (/^\s*(```|~~~)/.test(raw)) {
      flush();
      fence = !fence;
      continue;
    }
    if (fence) {
      if (raw.trim()) out.push({ kind: "p", text: raw.trim() });
      continue;
    }
    let m: RegExpMatchArray | null;
    if (!raw.trim()) flush();
    else if ((m = raw.match(/^#{1,6}\s+(.*)$/))) {
      flush();
      out.push({ kind: "h", text: plainLine(m[1]) });
    } else if ((m = raw.match(/^(\s*)[-*+]\s+\[([ xX])\]\s*(.*)$/))) {
      flush();
      out.push({ kind: "task", text: plainLine(m[3]), done: m[2] !== " ", depth: Math.floor(m[1].replace(/\t/g, "    ").length / 2) });
    } else if ((m = raw.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/))) {
      flush();
      out.push({ kind: "li", text: plainLine(m[2]), depth: Math.floor(m[1].replace(/\t/g, "    ").length / 2) });
    } else if ((m = raw.match(/^>\s?(.*)$/))) {
      flush();
      const t = plainLine(m[1].replace(/^\[![^\]]*\][-+]?\s*/, ""));
      if (t) out.push({ kind: "quote", text: t });
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(raw)) flush();
    else para.push(raw.trim());
  }
  flush();
  return out.filter((b) => b.text || b.kind === "task");
}
