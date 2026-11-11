// Free boards in columns (Phase 6B): which open notes are Kanban boards (their properties have `kanban-plugin`), and
// which of them he chose to see as text. A board is a note like any other; it opens as columns (views/Columns).
import { kanban as K } from "@wb/core";
import { ws } from "./workspace.svelte";

class Boards {
  /** Notes seen so far, and whether each is a board. */
  private kinds: Record<string, boolean> = $state({});
  /** Boards shown as text for now (Show as text). */
  private text: Record<string, boolean> = $state({});
  private started = false;

  start() {
    if (this.started) return;
    this.started = true;
    const see = (path: string, text: string) => {
      const b = K.isKanban(text);
      if (this.kinds[path] !== b) this.kinds[path] = b;
    };
    ws.openFollowers.push(see);
    ws.savedFollowers.push(see);
    ws.reloadFollowers.add(see);
    ws.pathFollowers.add((from, to) => {
      for (const m of [this.kinds, this.text]) {
        if (from in m) {
          m[to] = m[from];
          delete m[from];
        }
      }
    });
  }

  /** The note is a board. */
  isBoard(path: string | null | undefined): boolean {
    return !!path && !!this.kinds[path];
  }
  /** The note is a board and shows as columns. */
  shows(path: string | null | undefined): boolean {
    return this.isBoard(path) && !this.text[path!];
  }
  toggle(path: string) {
    this.text[path] = !this.text[path];
  }
  /** The board was written here (views/Columns): it is still a board. */
  wrote(path: string, text: string) {
    this.kinds[path] = K.isKanban(text);
  }

  /** A new board in a folder ("Untitled board.md"), with three columns, opened. */
  async create(folder = ""): Promise<string> {
    const text = K.newKanban([{ title: "To do" }, { title: "Doing" }, { title: "Done", complete: true }]);
    const path = await ws.platform!.create(`${folder ? folder + "/" : ""}Untitled board.md`, text);
    this.kinds[path] = true;
    await ws.refresh();
    ws.changed();
    ws.openNote(path, true);
    return path;
  }
}

export const boards = new Boards();
