// The Note Board's shared state (APP_DESIGN, sections 5.5 and 5.7, decision 4): the core's store on
// `_note-board/board.md`, the plugin's own file, so Obsidian's Note Board and the app show the same board; each card's
// text read from its note; and "Add to Note Board" from the note's menu and the file list.
import { board as B, type Change, type Platform } from "@wb/core";

class BoardState {
  store: B.BoardStore | null = null;
  files: string[] = $state.raw([]);
  pinned: string[] = $state.raw([]);
  /** Each card's text (the first part of its note), by path. */
  texts: Record<string, string> = $state({});
  private platform: Platform | null = null;
  private off: (() => void) | null = null;
  private timers = new Map<string, ReturnType<typeof setTimeout>>();
  say: (text: string) => void = () => {};

  async opened(platform: Platform, say: (text: string) => void) {
    this.off?.();
    this.platform = platform;
    this.say = say;
    this.texts = {};
    const store = new B.BoardStore(platform);
    this.store = store;
    this.off = store.onChange(() => this.pull());
    await store.init().catch(() => {});
    this.pull();
  }

  private pull() {
    const s = this.store;
    if (!s) return;
    this.files = s.data.files.slice();
    this.pinned = s.data.pinned.slice();
    for (const f of this.files) if (!(f in this.texts)) void this.read(f);
  }

  private async read(path: string) {
    const t = await this.platform?.read(path).catch(() => null);
    const name = path.split("/").pop()!.replace(/\.md$/i, "");
    this.texts[path] = t == null ? "" : B.cardText(t, name);
  }

  changed(c: Change) {
    void this.store?.changed(c);
    if (c.type === "modified" && this.files.includes(c.path)) {
      // a card's note changed: read again once the typing stops (the plugin waits 0.7 s)
      clearTimeout(this.timers.get(c.path));
      this.timers.set(c.path, setTimeout(() => void this.read(c.path), 700));
    }
    if (c.type === "renamed" && this.texts[c.from] !== undefined) {
      this.texts[c.path] = this.texts[c.from];
      delete this.texts[c.from];
    }
  }

  isPinned(p: string) {
    return this.pinned.includes(p);
  }
  has(p: string) {
    return this.files.includes(p);
  }

  /** "Add to Note Board": notes, and folders standing for every note in them. */
  add(paths: string[], entries: { path: string; kind: "file" | "folder" }[]) {
    const notes = B.notesIn(entries, paths);
    if (!notes.length) return this.say("There are no notes to add.");
    const n = this.store?.add(notes) ?? 0;
    this.say(n ? `Added ${n} note${n === 1 ? "" : "s"} to the Note Board.` : "Already on the Note Board.");
  }
  addOne(path: string) {
    this.store?.add([path]);
  }
  remove(paths: string[]) {
    this.store?.remove(paths);
  }
  togglePin(path: string) {
    this.store?.togglePin(path);
  }
  arrange(files: string[], pinned: string[]) {
    this.store?.arrange(files, pinned);
  }
}

export const noteBoard = new BoardState();
