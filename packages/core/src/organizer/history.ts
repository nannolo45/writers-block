// Carried over from File Organizer 2.30.1 (`src/history.ts`): undo and redo, with the vault calls on the Platform.
import type { OrganizerStore } from "./store";

interface Entry {
  label: string;
  before: string; // the data before
  after: string; // the data after
  moves?: { from: string; to: string }[]; // files and folders that were moved (and are moved back by undo)
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(() => r(), ms));
const MAX = 40;

/**
 * Undo and redo for what this plugin does: order, sorting, tags, colours, views, settings and moving items.
 * Every change is a snapshot of the plugin's data, so any change can be taken back without each one needing its own code.
 */
export class History {
  private undoS: Entry[] = [];
  private redoS: Entry[] = [];
  private last = "";
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busy = 0;
  /** Called when what can be undone or redone changes, so the buttons can show it. */
  onChange: () => void = () => {};
  private moveLog: { from: string; to: string }[] | null = null;

  constructor(private store: OrganizerStore) {
    store.onMutate = () => this.mutated();
    store.onLoaded = () => this.reset();
    store.onMoved = (from, to) => this.moveLog?.push({ from, to });
  }

  /** Forget everything (the data was read again from disk, e.g. after a sync). */
  reset() {
    if (this.busy) return;
    this.undoS = [];
    this.redoS = [];
    this.last = this.store.snapshot();
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  canUndo() {
    return this.undoS.length > 0 || this.timer !== null; // a change just made is still being noted: it can be undone already
  }
  canRedo() {
    return this.redoS.length > 0;
  }
  undoLabel() {
    return this.undoS[this.undoS.length - 1]?.label ?? "";
  }
  redoLabel() {
    return this.redoS[this.redoS.length - 1]?.label ?? "";
  }

  private mutated() {
    if (this.busy) return;
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.capture(), 600);
    this.redoS = []; // a new change ends what could be redone
    this.onChange();
  }

  private capture() {
    this.timer = null;
    if (this.busy) return;
    const now = this.store.snapshot();
    if (!this.last) this.last = now;
    if (now === this.last) return;
    this.push({ label: "change", before: this.last, after: now });
    this.last = now;
    this.onChange();
  }

  private push(e: Entry) {
    this.undoS.push(e);
    if (this.undoS.length > MAX) this.undoS.shift();
    this.redoS = [];
  }

  /** Run a move of items and remember it, so it can be undone (the files go back where they were). */
  async recordMove<T>(label: string, fn: () => Promise<T>): Promise<T> {
    if (this.busy) return fn();
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.capture(); // whatever came before is its own step
    }
    const before = this.last || this.store.snapshot();
    this.busy++;
    const log: { from: string; to: string }[] = [];
    this.moveLog = log;
    try {
      return await fn();
    } finally {
      this.moveLog = null;
      await sleep(200); // let the renames reach the data
      this.busy--;
      const after = this.store.snapshot();
      if (after !== before || log.length) this.push({ label, before, after, moves: log });
      this.last = after;
      this.onChange();
    }
  }

  async undo() {
    await this.flushPending();
    const e = this.undoS.pop();
    if (!e) return void this.store.say("Nothing to undo.");
    await this.apply(e, "before");
    this.redoS.push(e);
    this.onChange();
    this.store.say(`Undone: ${e.label}.`);
  }

  async redo() {
    await this.flushPending();
    const e = this.redoS.pop();
    if (!e) return void this.store.say("Nothing to redo.");
    await this.apply(e, "after");
    this.undoS.push(e);
    this.onChange();
    this.store.say(`Redone: ${e.label}.`);
  }

  private async flushPending() {
    while (this.busy) await sleep(50); // a move still being recorded is its own step (the app: Undo pressed at once)
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.capture();
    }
  }

  private async apply(e: Entry, to: "before" | "after") {
    this.busy++;
    try {
      if (e.moves?.length) {
        const list = to === "before" ? [...e.moves].reverse().map((m) => ({ from: m.to, to: m.from })) : e.moves;
        for (const m of list) {
          const f = this.store.tree().get(m.from);
          if (!f || this.store.tree().get(m.to)) continue;
          try {
            await this.store.moveRaw(m.from, m.to);
          } catch (err) {
            this.store.say(`Could not move “${m.from}” back: ${err instanceof Error ? err.message : String(err)}`);
          }
        }
        await sleep(200);
      }
      this.store.restore(e[to]);
      await sleep(50);
    } finally {
      this.busy--;
      this.last = this.store.snapshot();
    }
  }
}

