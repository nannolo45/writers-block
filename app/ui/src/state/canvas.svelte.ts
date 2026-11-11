// Canvases (Phase 6B): which one is open, making a new one, and their file cards following notes the app renames or
// moves (as Obsidian's canvases do). The canvas itself is drawn and edited by views/Canvas.svelte.
import { canvas as C } from "@wb/core";
import { ws } from "./workspace.svelte";

export const isCanvas = (path: string | null | undefined) => !!path && /\.canvas$/i.test(path);

class Canvases {
  /** The canvas shown in the centre (laptop) or over the row (phone), or null. */
  path: string | null = $state(null);
  /** Counts requests to show it; the frame follows (App.svelte). */
  want = $state(0);
  private following = false;
  private pending: [string, string][] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  open(path: string) {
    this.follow();
    this.path = path;
    this.want++;
    ws.worked(path, "open");
  }

  close() {
    this.path = null;
  }

  /** A new, empty canvas in a folder ("Untitled.canvas", or "Untitled (2).canvas"…), opened. */
  async create(folder = ""): Promise<string> {
    const base = `${folder ? folder + "/" : ""}Untitled.canvas`;
    const path = await ws.platform!.create(base, C.writeCanvas({ nodes: [], edges: [], extra: {} }));
    await ws.refresh();
    ws.changed();
    this.open(path);
    return path;
  }

  /** Canvases in the vault, or inside a folder. */
  list(folder = ""): string[] {
    return ws.entries
      .filter((e) => e.kind === "file" && isCanvas(e.path) && (!folder || e.path.startsWith(folder + "/")) && !e.path.startsWith("_trash/"))
      .map((e) => e.path)
      .sort((a, b) => a.localeCompare(b));
  }

  /** Starts following renames (once a vault is open). */
  follow() {
    if (this.following) return;
    this.following = true;
    // the open canvas renamed outside the app (Obsidian, a sync)
    ws.follow((c) => {
      if (c.type === "renamed" && this.path === c.from) this.path = c.path;
    });
    ws.pathFollowers.add((from, to) => {
      if (this.path === from) this.path = to;
      else if (this.path?.startsWith(from + "/")) this.path = to + this.path.slice(from.length);
      if (isCanvas(to)) return;
      this.pending.push([from, to]);
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => void this.carry(), 400);
    });
  }

  /** File cards on every canvas follow the notes and folders moved (several moves at once, one write per canvas). */
  private async carry() {
    const moves = this.pending;
    this.pending = [];
    // the open canvas changes itself (views/Canvas), so nothing it has not saved is lost
    for (const path of this.list().filter((p) => p !== this.path)) {
      const text = await ws.platform!.read(path).catch(() => null);
      if (text === null) continue;
      let c: C.Canvas;
      try {
        c = C.parseCanvas(text);
      } catch {
        continue;
      }
      let changed = false;
      for (const [from, to] of moves) changed = C.renameFile(c, from, to) || changed;
      if (!changed) continue;
      await ws.platform!.write(path, C.writeCanvas(c));
      ws.changed();
    }
  }
}

export const canvases = new Canvases();
