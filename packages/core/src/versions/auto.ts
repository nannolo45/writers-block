// Automatic versions after a break (Note Versions 1.8.0's "Start a new version when you edit a note after leaving it
// alone for a while"). The app keeps the note as it was before the author came back to it: when a note is changed
// after a pause at least as long as the setting, the text from before the pause becomes a version ("V3", the next
// name after the newest), unless a version already holds that exact text. Nothing is written while he keeps working.
//
// The plugin instead starts a new version holding the text being written and keeps it up to date while typing;
// the app keeps what came before, so every automatic version is a finished state of the note.
import type { Platform } from "../platform";
import { nextName } from "./format";
import { addVersion, listVersions } from "./store";
import type { Version } from "./types";

/** "3 days", "5 hours", "20 minutes". */
export function spanText(ms: number): string {
  const min = Math.round(ms / 60_000);
  const h = Math.round(ms / 3_600_000);
  const d = Math.round(ms / 86_400_000);
  if (d >= 2 || (d >= 1 && h >= 36)) return `${d} days`;
  if (h >= 24) return "a day";
  if (h >= 2) return `${h} hours`;
  if (min >= 60) return "an hour";
  return min === 1 ? "a minute" : `${Math.max(1, min)} minutes`;
}

export class AutoVersions {
  /** Per note: its text when last seen settled, and when that was. */
  private last = new Map<string, { text: string; at: number }>();
  private busy = new Set<string>();

  constructor(
    private p: Platform,
    /** The pause, in milliseconds; 0 or less: no automatic versions. */
    private gap: () => number,
    private now: () => number = Date.now,
  ) {}

  /** A note was opened: its text, and when it last changed (the file's time). Kept until it is edited. */
  opened(path: string, text: string, changed: number) {
    if (!this.last.has(path)) this.last.set(path, { text, at: changed });
  }

  /** The note was renamed or moved: what is known about it follows. */
  moved(from: string, to: string) {
    for (const [k, v] of [...this.last]) {
      const q = k === from ? to : k.startsWith(from + "/") ? to + k.slice(from.length) : null;
      if (q === null) continue;
      this.last.delete(k);
      this.last.set(q, v);
    }
  }

  /** The author's change to a note was saved; `text` is the note now. Returns the version kept, if one was. */
  async edited(path: string, text: string): Promise<Version | null> {
    const now = this.now();
    const prev = this.last.get(path);
    this.last.set(path, { text, at: now });
    const gap = this.gap();
    if (!prev || gap <= 0 || now - prev.at < gap || prev.text === text || !prev.text.trim() || this.busy.has(path)) return null;
    this.busy.add(path);
    try {
      const list = await listVersions(this.p, path);
      if (list.some((v) => v.content === prev.text)) return null;
      const newest = [...list].sort((a, b) => b.created.localeCompare(a.created))[0];
      const name = newest ? nextName(newest.name, list.map((v) => v.name)) : "V1";
      const desc = `Kept by itself: the note as it was before you came back to it after ${spanText(now - prev.at)}.`;
      return await addVersion(this.p, path, name, desc, prev.text);
    } finally {
      this.busy.delete(path);
    }
  }
}
