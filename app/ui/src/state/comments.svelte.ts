// Comments' shared state (Phase 6): the store from the core (Note Comments' own files in `_comments/`, so Obsidian and
// the app read each other's), where each comment of the open note sits in its text, the comment being written, and
// the one to show in the panel (a tap on a commented word).
import { comments as C, type Change, type Platform } from "@wb/core";
import { plain } from "@wb/core/src/export/comments";
import { settings, saveSettings } from "./settings.svelte";

export type Thread = C.Thread;
export interface Placed {
  thread: Thread;
  /** Where it is in the note now; null when its words can no longer be found. */
  at: { from: number; to: number } | null;
}

class CommentsState {
  store: C.CommentStore | null = null;
  /** Bumped whenever comments change (here, by a sync, or in Obsidian). */
  tick = $state(0);
  /** The comment to show open in the panel. */
  focusId: string | null = $state(null);
  /** A new comment being written: the note and the words it is about. */
  draft: { path: string; from: number; to: number; quote: string } | null = $state(null);
  /** The open note's comments in the order of the text, as the editor placed them. */
  placed: Placed[] = $state.raw([]);
  placedFor: string | null = $state(null);
  /** Asks the frame to show the Comments panel. */
  wantPanel = $state(0);
  say: (text: string) => void = () => {};

  async opened(platform: Platform, say: (text: string) => void) {
    this.say = say;
    const store = new C.CommentStore(platform);
    store.say = say;
    this.store = store;
    this.placed = [];
    this.placedFor = null;
    store.onChange(() => this.tick++);
    await store.init();
    await this.adoptName(platform);
    this.tick++;
  }

  changed(c: Change) {
    void this.store?.changed(c);
  }

  /** The first time: his name from Note Comments' (or Note Versions') settings in Obsidian. */
  private async adoptName(p: Platform) {
    if (settings.commentsAdopted) return;
    settings.commentsAdopted = true;
    for (const plugin of ["note-comments", "note-versions"]) {
      try {
        const raw = await p.read(`.obsidian/plugins/${plugin}/data.json`);
        const name = raw ? (JSON.parse(raw) as { author?: unknown }).author : null;
        if (typeof name === "string" && name.trim() && !settings.author) settings.author = name.trim();
      } catch {
        // no plugin settings: nothing to take over
      }
    }
    saveSettings();
  }

  /** The note's comments placed in a text (the editor's), each found again from its anchor. */
  async place(path: string, doc: string): Promise<Placed[]> {
    if (!this.store) return [];
    const nc = await this.store.load(path);
    // Copies, so the panel sees a changed comment as changed (the store changes its own objects in place).
    return nc.threads.map((thread) => ({ thread: { ...thread, replies: thread.replies.map((r) => ({ ...r })) }, at: C.resolveAnchor(doc, thread.anchor) }));
  }

  /** Called by the editor when it has drawn the marks of the note shown. */
  setPlaced(path: string, list: Placed[]) {
    const order = (p: Placed) => (p.at ? p.at.from : Number.MAX_SAFE_INTEGER);
    this.placed = [...list].sort((a, b) => order(a) - order(b) || a.thread.created.localeCompare(b.thread.created));
    this.placedFor = path;
  }

  openCount(path: string | null): number {
    void this.tick;
    if (!path || !this.store) return 0;
    return (this.store.cachedFor(path)?.threads ?? []).filter((t) => !this.store!.isClosed(t.status)).length;
  }

  /** Starts a comment on the selection (or at the cursor). */
  start(path: string, doc: string, sel: { from: number; to: number }) {
    this.draft = { path, from: sel.from, to: sel.to, quote: plain(doc.slice(sel.from, sel.to)).slice(0, 160) };
    this.wantPanel++;
  }

  async add(text: string, category: string, doc: string) {
    const d = this.draft;
    if (!d || !this.store || !text.trim()) return;
    this.draft = null;
    const t = await this.store.addThread(d.path, C.makeAnchor(doc, d.from, d.to), category, settings.author, text.trim());
    this.focusId = t.id;
  }

  label(id: string) {
    return this.store?.categoryOf(id) ?? C.DEFAULT_CATEGORIES[0];
  }
}

export const comments = new CommentsState();
export { plain };
