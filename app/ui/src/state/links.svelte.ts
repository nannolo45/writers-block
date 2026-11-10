// Links on the screen (Phase 5): which note a link opens, the names for the quick switcher and `[[` autocomplete,
// renames that update links, and opening a note at a line. The answers come from the index (Rust's, or the one in
// memory in the browser); which file a link finds is decided by the same rules everywhere (core/links/resolve.ts).
import { links as L } from "@wb/core";
import { host, type IndexStatus } from "../host";
import { ws, titleOf, isNote } from "./workspace.svelte";

export interface MovePlan {
  moving: string[];
  linkers: string[];
  files: string[];
}

export interface NameItem {
  path: string;
  /** What is shown and matched: the note's name, or one of its aliases. */
  name: string;
  /** Set when `name` is an alias. */
  alias: string | null;
  mtime: number;
  note: boolean;
}

class Links {
  /** The index has answered once since the vault opened. */
  ready = $state(false);
  status: IndexStatus | null = $state(null);
  /** Bumped whenever the vault's notes or links may have changed: panels ask again. */
  version = $state(0);
  /** Brings the note into sight after opening it (the phone: its Note screen). Set by App. */
  showNote: () => void = () => {};
  private names: L.Names | null = null;
  private stale = true;
  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    host.onIndexReady((s) => {
      this.status = s;
      this.ready = true;
      this.stale = true;
      this.version++;
    });
    ws.follow(() => {
      this.stale = true;
      // The index follows the change on its own thread; ask again a moment later.
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => this.version++, 400);
    });
    ws.linkMover = {
      before: (path) => this.beforeMove(path),
      after: (plan, from, to) => this.afterMove(plan as MovePlan, from, to),
    };
  }

  /** Every note (and alias) and file, newest first, for the switcher and autocomplete. */
  async items(): Promise<NameItem[]> {
    if (this.stale || !this.names) {
      this.names = await host.index.names();
      this.stale = false;
    }
    const out: NameItem[] = [];
    for (const n of this.names.notes) {
      out.push({ path: n.path, name: titleOf(n.path), alias: null, mtime: n.mtime, note: true });
      for (const a of n.aliases) out.push({ path: n.path, name: a, alias: a, mtime: n.mtime, note: true });
    }
    // Notes not indexed (in data folders) are still files the switcher can open; pictures and PDFs for links.
    for (const f of this.names.files) out.push({ path: f, name: L.linkName(f), alias: null, mtime: 0, note: false });
    return out.sort((a, b) => b.mtime - a.mtime);
  }

  /** The files of the vault as the screen knows them now (for resolving without waiting for the index). */
  resolver(): L.Resolver {
    return new L.Resolver(ws.entries.filter((e) => e.kind === "file").map((e) => e.path));
  }

  /** Where `[[target]]` written in `from` leads, or null for a note not written yet. */
  resolve(target: string, from: string): string | null {
    return this.resolver().resolve(target, from);
  }

  /**
   * Opens what a link points to. A heading (`#…`) scrolls to it. A note not written yet is made, in the linking
   * note's folder, as Obsidian does on a tap.
   */
  async open(raw: string, from: string, newTab = false) {
    const hash = raw.indexOf("#");
    const target = (hash >= 0 ? raw.slice(0, hash) : raw).trim();
    const heading = hash >= 0 ? raw.slice(hash + 1).trim() : "";
    let path = this.resolve(target, from);
    if (!path) {
      if (/[\\:*?"<>|]/.test(target)) {
        ws.say(`“${target}” cannot be a note's name.`);
        return;
      }
      const folder = from.includes("/") ? from.slice(0, from.lastIndexOf("/")) : "";
      const name = target.includes("/") ? target : folder ? `${folder}/${target}` : target;
      path = await ws.platform!.create(isNote(name) ? name : `${name}.md`, "");
      await ws.refresh();
      ws.say(`Made “${titleOf(path)}”.`);
    }
    if (!isNote(path)) {
      ws.say(`“${L.linkName(path)}” is not a note: open it from Files.`);
      return;
    }
    ws.openNote(path, newTab);
    this.showNote();
    if (heading) await this.toHeading(path, heading);
  }

  /** Opens a note from a list (the Links and Bible panels). */
  openPath(path: string) {
    ws.openNote(path);
    this.showNote();
  }

  private async waitFor(path: string): Promise<string | null> {
    for (let i = 0; i < 40; i++) {
      const t = ws.active === path ? ws.hooks.text() : null;
      if (t !== null) return t;
      await new Promise((r) => setTimeout(r, 50));
    }
    return null;
  }

  async toHeading(path: string, heading: string) {
    const t = await this.waitFor(path);
    if (t === null) return;
    const want = L.fold(heading.replace(/^\^/, ""));
    const h = L.parseNote(t).headings.find((x) => L.fold(x.text) === want);
    if (h) ws.hooks.select(h.from, h.from);
  }

  /** Opens a note with a stretch of a line selected (`from`/`to` within the line). */
  async openAt(path: string, line: number, from = 0, to = from) {
    ws.openNote(path);
    this.showNote();
    const t = await this.waitFor(path);
    if (t === null) return;
    let at = 0;
    for (let n = 0; n < line && at >= 0; n++) at = t.indexOf("\n", at) + 1;
    ws.hooks.select(at + from, at + to);
  }

  /** Opens a note with `from`–`to` (offsets in the note) selected. */
  async openOffset(path: string, from: number, to = from) {
    ws.openNote(path);
    this.showNote();
    if ((await this.waitFor(path)) !== null) ws.hooks.select(from, to);
  }

  /**
   * "Link it": the names of `target` (its name and aliases) written without a link in `path` become links to it.
   * In the open note the change goes through the editor, so Undo takes it back; any other note keeps its old text
   * in the History first. Returns how many were linked.
   */
  async linkIt(path: string, target: string, opts: L.LinkItOptions = {}): Promise<number> {
    const names = [L.linkName(target), ...((await host.index.names()).notes.find((n) => n.path === target)?.aliases ?? [])];
    const write = this.resolver().wikiTarget(target);
    const open = ws.active === path ? ws.hooks.text() : null;
    if (open !== null) {
      const changes = L.linkMentions(open, names, write, opts);
      if (changes.length) {
        ws.hooks.apply(changes, "input.link");
        // the panels ask the index again once the autosave has written the note
        setTimeout(() => this.version++, 1500);
      }
      return this.told(changes.length, target);
    }
    await ws.sessionNow(path)?.flush();
    const text = await ws.platform!.read(path);
    if (text === null) return 0;
    const changes = L.linkMentions(text, names, write, opts);
    if (changes.length) {
      await host.writeBecause(path, L.applyChanges(text, changes), "before linking names");
      await ws.reloadIfOpen(path);
      this.stale = true;
      setTimeout(() => this.version++, 300);
    }
    return this.told(changes.length, target);
  }
  private told(n: number, target: string): number {
    ws.say(n ? `Linked ${n === 1 ? "1 name" : `${n} names`} to “${L.linkName(target)}”.` : `No unlinked “${L.linkName(target)}” left there.`);
    return n;
  }

  /**
   * Before a rename or a move: which notes may need their links changed (those linking to what moves, and the
   * notes that move, for their own relative links). Asked before the move, while the index still knows the old
   * names.
   */
  async beforeMove(path: string): Promise<MovePlan | null> {
    const files = ws.entries.filter((e) => e.kind === "file").map((e) => e.path);
    const moving = files.filter((p) => p === path || p.startsWith(`${path}/`));
    if (!moving.length) return null;
    let linkers: string[] = [];
    try {
      linkers = await host.index.linkers(moving);
    } catch {
      // the index is not open yet: look through the notes that could link (slower, same answer)
      const r = new L.Resolver(files);
      for (const p of files.filter((f) => isNote(f) && !moving.includes(f))) {
        const t = (await ws.platform!.read(p)) ?? "";
        if (L.parseNote(t).links.some((l) => l.target && moving.includes(r.resolve(l.target, p) ?? ""))) linkers.push(p);
      }
    }
    return { moving, linkers, files };
  }

  /** After the move: rewrites the links, each note's old text kept in its History first. Says how many changed. */
  async afterMove(plan: MovePlan, from: string, to: string) {
    const moves = new Map(plan.moving.map((p) => [p, p === from ? to : to + p.slice(from.length)]));
    const look = [...new Set([...plan.linkers, ...plan.moving.filter(isNote)])];
    const notes: { path: string; text: string }[] = [];
    for (const p of look) {
      const now = moves.get(p) ?? p;
      await ws.sessionNow(now)?.flush();
      const text = await ws.platform!.read(now);
      if (text !== null) notes.push({ path: p, text });
    }
    const edits = L.updateLinks(notes, moves, plan.files);
    let n = 0;
    for (const e of edits) {
      await host.writeBecause(e.path, e.text, "before updating links");
      await ws.reloadIfOpen(e.path);
      n += e.links;
    }
    const others = edits.filter((e) => !moves.has(e.path) && ![...moves.values()].includes(e.path)).length;
    if (n) ws.say(`Updated ${n === 1 ? "1 link" : `${n} links`}${others ? ` in ${others === 1 ? "1 other note" : `${others} other notes`}` : ""}.`);
  }
}

export const links = new Links();
