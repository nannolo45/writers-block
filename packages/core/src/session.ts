/**
 * One open note: the editor's text, saving it, and changes from outside (PLAN, section 4, rule 1).
 *
 * Typing never waits for the disk. The editor hands every change to `edit`; the session then
 * - sends the text to the recovery journal at most every `journalAfter` ms (a killed app loses at most that);
 * - saves after `saveAfter` ms without typing, or every `saveAtMost` ms during long typing, and at once on `flush`
 *   (closing the note, leaving the app, switching notes);
 * - after a save, tells the journal how far the note is saved, so a late journal message never brings back older
 *   text (each edit has a number that only grows, `seq`).
 *
 * A change made outside the app (Obsidian, the sync, a file manager):
 * - with nothing unsaved here, the note simply shows the new text ("reloaded");
 * - with unsaved typing here, the typing wins and is saved at once; the other text was put in the local history
 *   by the save ("both-changed": the screen says so). Phase 2's sync merges words instead.
 */

import type { Change, Platform } from "./platform";

export interface Timers {
  set(fn: () => void, ms: number): unknown;
  clear(handle: unknown): void;
  now(): number;
}

export const realTimers: Timers = {
  set: (fn, ms) => setTimeout(fn, ms),
  clear: (h) => clearTimeout(h as number),
  now: () => Date.now(),
};

export type SaveState = "saved" | "unsaved" | "saving" | "failed";

export type SessionEvent =
  | { type: "state"; state: SaveState; error?: string }
  /** The note was changed outside and nothing was unsaved here: show this text. */
  | { type: "reloaded"; text: string }
  /** Changed outside while typing here: the typing was kept and saved; the other text is in the history. */
  | { type: "both-changed" }
  | { type: "renamed"; path: string }
  /** Gone from outside (deleted or moved to the trash) with nothing unsaved here. */
  | { type: "deleted" };

export interface SessionOptions {
  saveAfter?: number;
  saveAtMost?: number;
  journalAfter?: number;
  timers?: Timers;
  on?: (e: SessionEvent) => void;
}

let lastSeq = 0;
/** A number for each edit that only grows, across all notes, within this run of the app. */
function nextSeq(now: number): number {
  lastSeq = Math.max(lastSeq + 1, now);
  return lastSeq;
}

export class NoteSession {
  /** What the editor shows. */
  text: string;
  /** What the file holds, as far as this session knows. */
  private disk: string | null;
  private seq = 0;
  private savedSeq = 0;
  private state: SaveState = "saved";
  private saving: Promise<void> | null = null;
  private saveTimer: unknown = null;
  private journalTimer: unknown = null;
  private firstUnsaved = 0;
  private closed = false;
  private readonly t: Timers;
  private readonly saveAfter: number;
  private readonly saveAtMost: number;
  private readonly journalAfter: number;
  private on: (e: SessionEvent) => void;

  private constructor(private readonly p: Platform, public path: string, text: string | null, opts: SessionOptions) {
    this.text = text ?? "";
    this.disk = text;
    this.t = opts.timers ?? realTimers;
    this.saveAfter = opts.saveAfter ?? 1000;
    this.saveAtMost = opts.saveAtMost ?? 10_000;
    this.journalAfter = opts.journalAfter ?? 300;
    this.on = opts.on ?? (() => {});
  }

  /** Opens a note. A note that does not exist yet opens empty and is made at the first save. */
  static async open(p: Platform, path: string, opts: SessionOptions = {}): Promise<NoteSession> {
    return new NoteSession(p, path, await p.read(path), opts);
  }

  listen(on: (e: SessionEvent) => void) {
    this.on = on;
  }

  get saveState(): SaveState {
    return this.state;
  }

  get unsaved(): boolean {
    return this.text !== this.disk || this.state === "saving";
  }

  private setState(s: SaveState, error?: string) {
    if (s === this.state && !error) return;
    this.state = s;
    this.on({ type: "state", state: s, ...(error ? { error } : {}) });
  }

  /** The editor's text changed. */
  edit(text: string) {
    if (this.closed || text === this.text) return;
    this.text = text;
    this.seq = nextSeq(this.t.now());
    if (this.state !== "saving") this.setState("unsaved");
    const now = this.t.now();
    if (!this.firstUnsaved) this.firstUnsaved = now;
    if (this.journalTimer === null) {
      this.journalTimer = this.t.set(() => {
        this.journalTimer = null;
        if (this.text !== this.disk) this.p.journal(this.path, this.text, this.seq);
      }, this.journalAfter);
    }
    if (this.saveTimer !== null) this.t.clear(this.saveTimer);
    const wait = Math.max(0, Math.min(this.saveAfter, this.firstUnsaved + this.saveAtMost - now));
    this.saveTimer = this.t.set(() => {
      this.saveTimer = null;
      void this.save();
    }, wait);
  }

  /** Saves now if anything is unsaved, and waits for it. */
  async flush(): Promise<void> {
    if (this.saveTimer !== null) {
      this.t.clear(this.saveTimer);
      this.saveTimer = null;
    }
    await this.save();
  }

  private async save(): Promise<void> {
    if (this.saving) {
      await this.saving;
      // Typing during that save is saved now.
      if (this.text !== this.disk) return this.save();
      return;
    }
    if (this.text === this.disk) {
      if (this.state !== "saved") this.setState("saved");
      return;
    }
    const text = this.text;
    const seq = this.seq;
    this.setState("saving");
    this.saving = (async () => {
      try {
        await this.p.write(this.path, text);
        this.disk = text;
        this.savedSeq = Math.max(this.savedSeq, seq);
        // Saved up to `seq`: the journal forgets older text, and newer text now counts from what was saved.
        this.p.journal(this.path, null, seq);
        if (this.text === text) this.firstUnsaved = 0;
        this.setState(this.text === text ? "saved" : "unsaved");
      } catch (e) {
        // The text stays in the editor and in the journal; the next edit or flush tries again.
        this.setState("failed", e instanceof Error ? e.message : String(e));
        this.p.journal(this.path, this.text, this.seq);
      } finally {
        this.saving = null;
      }
    })();
    await this.saving;
    if (this.text !== this.disk && this.state === "unsaved" && this.saveTimer === null) {
      this.saveTimer = this.t.set(() => {
        this.saveTimer = null;
        void this.save();
      }, this.saveAfter);
    }
  }

  /** A change reported by the platform; ignores changes to other notes. */
  async onChange(c: Change): Promise<void> {
    if (this.closed) return;
    if (c.type === "renamed") {
      if (c.from === this.path) {
        this.path = c.path;
        this.on({ type: "renamed", path: c.path });
      } else if (this.path.startsWith(c.from + "/")) {
        this.path = c.path + this.path.slice(c.from.length);
        this.on({ type: "renamed", path: this.path });
      }
      return;
    }
    if (c.path !== this.path) return;
    if (this.saving) await this.saving;
    const now = await this.p.read(this.path);
    if (now === this.disk || now === this.text) {
      this.disk = now;
      return; // our own save, or nothing new
    }
    const typing = this.text !== this.disk;
    if (now === null) {
      if (typing) {
        await this.save();
        this.on({ type: "both-changed" });
      } else {
        this.disk = null;
        this.on({ type: "deleted" });
      }
      return;
    }
    if (typing) {
      this.disk = now;
      await this.save(); // the other text goes to the local history first (the vault's keeper)
      this.on({ type: "both-changed" });
    } else {
      this.disk = now;
      this.text = now;
      this.on({ type: "reloaded", text: now });
    }
  }

  /** Stops without saving (the note is gone, and nothing was unsaved). */
  discard() {
    for (const h of [this.saveTimer, this.journalTimer]) if (h !== null) this.t.clear(h);
    this.saveTimer = this.journalTimer = null;
    this.closed = true;
  }

  /** Saves and stops. */
  async close(): Promise<void> {
    await this.flush();
    if (this.journalTimer !== null) this.t.clear(this.journalTimer);
    this.journalTimer = null;
    this.closed = true;
  }
}
