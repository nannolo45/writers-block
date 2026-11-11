// Notes side by side (APP_DESIGN, section 8: "Notes side by side (tiling), Tiles on the phone", Phase 6), rebuilt from the
// plugins Notes tiling (split-notes 1.20.4) and Note Board's Tiles, with their behaviour kept: notes tiled beside the
// main note in columns, rows or a grid; a tile folds to a strip; tiles linked so they scroll together (by the same
// share of their length, as the plugin does); the tiles saved as a named layout. The main note stays the one every
// panel and command works on; a tile's ⋯ makes it the main note. Kept per device in the settings, as Obsidian keeps
// its workspace.
import { settings, saveSettings, type TileLayout } from "./settings.svelte";
import { ws, titleOf, isNote } from "./workspace.svelte";
import { board } from "@wb/core";

const { moveIdx, notesIn } = board;

export const MAIN = "@main";
export const TILE_LAYOUTS: Record<TileLayout, string> = { columns: "Side by side", rows: "Stacked", grid: "Grid" };
export const LINK_COLORS = ["#e5484d", "#3e9bff", "#30a46c", "#f5a524", "#a259ff", "#12a594", "#ec4899", "#8b8b8b"];
export const linkColor = (id: number) => LINK_COLORS[(id - 1) % LINK_COLORS.length];

class Tiles {
  /** The main note's scroller (views/Editor), for scrolling it with linked tiles. */
  mainScroller: HTMLElement | null = null;
  private scrollers = new Map<string, HTMLElement>();
  private syncing = false;
  /** Asks the screen to show the tiles (the phone moves to the note's screen). */
  wantShow = $state(0);

  get files() {
    return settings.tiles.files;
  }
  get layout() {
    return settings.tiles.layout;
  }
  get on() {
    return settings.tiles.files.length > 0;
  }

  private save() {
    // a fresh object, so screens that read it redraw
    settings.tiles = { ...settings.tiles };
    saveSettings();
  }

  /** Opens notes in tiles beside the main note (a folder: every note in it). The main note itself is never a tile. */
  add(paths: string[]) {
    let notes = notesIn(ws.entries, paths).filter((p) => p !== ws.active);
    if (!ws.active && notes.length) {
      // nothing open: the first is the main note
      ws.openNote(notes[0]);
      notes = notes.slice(1);
      if (!notes.length) return void this.wantShow++;
    }
    const fresh = notes.filter((p) => !settings.tiles.files.includes(p));
    if (!fresh.length) {
      if (notes.length) this.wantShow++;
      else ws.say(paths.length === 1 && paths[0] === ws.active ? "That note is the main note already." : "There are no notes to tile.");
      return;
    }
    settings.tiles.files = [...settings.tiles.files, ...fresh];
    for (const p of fresh) ws.held.add(p);
    this.save();
    this.wantShow++;
  }
  remove(paths: string[], gone = false) {
    const t = settings.tiles;
    t.files = t.files.filter((f) => !paths.includes(f));
    t.folded = t.folded.filter((f) => !paths.includes(f));
    for (const p of paths) delete t.groups[p];
    this.tidyGroups();
    this.save();
    for (const p of paths) void ws.release(p, gone);
  }
  closeAll() {
    this.remove([...settings.tiles.files]);
    delete settings.tiles.groups[MAIN];
    this.save();
  }
  /** Every open tab tiled beside the main note (the plugin's "Tile all open tabs"). */
  tileTabs() {
    this.add(ws.tabs.map((t) => t.path).filter((p) => p !== ws.active));
  }
  setLayout(l: TileLayout) {
    settings.tiles.layout = l;
    this.save();
  }
  isFolded(p: string) {
    return settings.tiles.folded.includes(p);
  }
  fold(p: string, on: boolean) {
    const f = settings.tiles.folded.filter((x) => x !== p);
    settings.tiles.folded = on ? [...f, p] : f;
    this.save();
  }
  move(p: string, by: number) {
    const files = settings.tiles.files;
    const i = files.indexOf(p);
    const order = moveIdx(files.length, [i], Math.max(0, Math.min(files.length - 1, i + by)));
    if (!order) return;
    settings.tiles.files = order.map((k) => files[k]);
    this.save();
  }
  /** Moves a tile to where another one is (dragging its head). */
  moveTo(p: string, target: string) {
    const files = settings.tiles.files;
    const order = moveIdx(files.length, [files.indexOf(p)], files.indexOf(target));
    if (!order) return;
    settings.tiles.files = order.map((k) => files[k]);
    this.save();
  }

  /**
   * The tile's note becomes the main note; the main note takes its place among the tiles (so the panels, the
   * commands and the status line follow the note he works on).
   */
  makeMain(p: string) {
    const was = ws.active;
    const t = settings.tiles;
    const i = t.files.indexOf(p);
    if (i < 0) return;
    const files = t.files.slice();
    if (was && isNote(was) && !files.includes(was)) {
      files[i] = was;
      ws.held.add(was);
    } else files.splice(i, 1);
    // their link groups swap places too
    const g = { ...t.groups };
    const gp = g[p],
      gm = g[MAIN];
    delete g[p];
    delete g[MAIN];
    if (gp !== undefined) g[MAIN] = gp;
    if (gm !== undefined && was) g[was] = gm;
    const folded = t.folded.filter((x) => x !== p);
    settings.tiles = { ...t, files, groups: g, folded };
    saveSettings();
    ws.held.delete(p);
    ws.openNote(p);
  }

  // ── linked scrolling ──
  group(key: string): number | undefined {
    return settings.tiles.groups[key];
  }
  /** Puts these tiles in one link group (joining groups they are already in). The plugin's `linkInto`. */
  link(keys: string[]) {
    const g = settings.tiles.groups;
    const have = [...new Set(keys.map((k) => g[k]).filter((x): x is number => x !== undefined))];
    let id: number;
    if (have.length) id = Math.min(...have);
    else {
      const used = new Set(Object.values(g));
      id = 1;
      while (used.has(id)) id++;
    }
    for (const k of keys) g[k] = id;
    for (const k of Object.keys(g)) if (have.includes(g[k])) g[k] = id;
    this.save();
  }
  unlink(keys: string[]) {
    for (const k of keys) delete settings.tiles.groups[k];
    this.tidyGroups();
    this.save();
  }
  linkAll() {
    this.link([MAIN, ...settings.tiles.files]);
  }
  unlinkAll() {
    settings.tiles.groups = {};
    this.save();
  }
  /** A group with one member left links nothing: it goes. */
  private tidyGroups() {
    const g = settings.tiles.groups;
    const count = new Map<number, number>();
    for (const v of Object.values(g)) count.set(v, (count.get(v) ?? 0) + 1);
    for (const k of Object.keys(g)) if ((count.get(g[k]) ?? 0) < 2) delete g[k];
  }
  /** The other tiles (and the main note) a tile can be linked with, for its menu. */
  mates(key: string): { key: string; name: string }[] {
    return [MAIN, ...settings.tiles.files].filter((k) => k !== key).map((k) => ({ key: k, name: k === MAIN ? (ws.active ? titleOf(ws.active) : "The main note") : titleOf(k) }));
  }

  register(key: string, el: HTMLElement | null) {
    if (el) this.scrollers.set(key, el);
    else this.scrollers.delete(key);
  }
  /** A tile scrolled: the others in its group follow, by the same share of their length. */
  scrolled(key: string, el: HTMLElement) {
    if (this.syncing) return;
    const g = settings.tiles.groups[key];
    if (g === undefined) return;
    const max = el.scrollHeight - el.clientHeight;
    if (max <= 0) return;
    const ratio = el.scrollTop / max;
    this.syncing = true;
    for (const [k, other] of [[MAIN, this.mainScroller] as const, ...this.scrollers]) {
      if (!other || k === key || settings.tiles.groups[k] !== g) continue;
      other.scrollTop = ratio * (other.scrollHeight - other.clientHeight);
    }
    requestAnimationFrame(() => (this.syncing = false));
  }

  // ── saved layouts ──
  saveLayout(name: string) {
    const files = [...(ws.active ? [ws.active] : []), ...settings.tiles.files];
    const rest = settings.tileLayouts.filter((l) => l.name !== name);
    settings.tileLayouts = [...rest, { name, files, layout: settings.tiles.layout }];
    saveSettings();
    ws.say(`Saved the layout “${name}”.`);
  }
  openLayout(name: string) {
    const l = settings.tileLayouts.find((x) => x.name === name);
    if (!l) return;
    const there = new Set(ws.entries.map((e) => e.path));
    const files = l.files.filter((f) => there.has(f));
    if (!files.length) return ws.say(`The notes of “${name}” are gone.`);
    const [first, ...rest] = files;
    this.remove([...settings.tiles.files]);
    ws.openNote(first);
    settings.tiles.layout = l.layout;
    this.add(rest);
    if (!rest.length) this.save();
  }
  deleteLayout(name: string) {
    settings.tileLayouts = settings.tileLayouts.filter((l) => l.name !== name);
    saveSettings();
  }

  // ── following the vault ──
  /** At the start: the tiled notes are held; notes gone since are dropped. */
  opened() {
    const there = new Set(ws.entries.map((e) => e.path));
    const gone = settings.tiles.files.filter((f) => !there.has(f) || f === ws.active);
    if (gone.length) this.remove(gone, true);
    for (const f of settings.tiles.files) ws.held.add(f);
  }
  moved(from: string, to: string) {
    if (board.inTrash(to)) return this.deleted(from);
    const map = (p: string) => (p === from ? to : p.startsWith(from + "/") ? to + p.slice(from.length) : p);
    const t = settings.tiles;
    if (!t.files.some((f) => map(f) !== f)) return;
    const groups: Record<string, number> = {};
    for (const [k, v] of Object.entries(t.groups)) groups[map(k)] = v;
    settings.tiles = { ...t, files: t.files.map(map), folded: t.folded.map(map), groups };
    saveSettings();
  }
  deleted(path: string) {
    const gone = settings.tiles.files.filter((f) => f === path || f.startsWith(path + "/"));
    if (gone.length) this.remove(gone, true);
  }
}

export const tiles = new Tiles();

ws.movedFollowers.add((from, to) => tiles.moved(from, to));
ws.follow((c) => {
  if (c.type === "renamed") tiles.moved(c.from, c.path);
  else if (c.type === "deleted") tiles.deleted(c.path);
});
