// Submissions' shared state: the store from the core (one file per submission in `_submissions/`, the plugin's own
// files, so Obsidian and the app read each other's), what the screen shows, and the requests to submit a note that
// come from the note's menu or the file list.
import { subs, addVersion, readVersion, wordCount, goalOf, type Change, type Platform, type Version } from "@wb/core";

class SubmissionsState {
  store: subs.SubmissionStore | null = null;
  /** Every submission, as the store has them now. */
  list: subs.Submission[] = $state.raw([]);
  mags: Record<string, subs.MagazineInfo> = $state.raw({});
  /** Today, as YYYY-MM-DD: the days waited change at midnight. */
  day = $state(subs.today());
  /** "Submit to a magazine…" asked for this note: the Submissions panel opens its New submission dialog. */
  pending: string | null = $state(null);
  /** A submission to show open (from the Pieces tab, or after saving a new one). */
  focusId: string | null = $state(null);
  private platform: Platform | null = null;
  private off: (() => void) | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  async opened(platform: Platform) {
    this.off?.();
    this.platform = platform;
    const store = new subs.SubmissionStore(platform);
    this.store = store;
    this.off = store.onChange(() => {
      this.list = store.list();
      this.mags = store.mags;
    });
    await store.load();
    if (!this.timer) this.timer = setInterval(() => (this.day = subs.today()), 60_000);
  }

  changed(c: Change) {
    this.store?.changed(c);
  }

  request(path: string | null) {
    this.pending = path ?? "";
  }

  magazineNames(): string[] {
    return this.store?.magazineNames() ?? [];
  }

  /** The note's words as a reader counts them, and its own goal (the property "goal"); null when it is gone. */
  async words(path: string): Promise<{ words: number; goal: number | null } | null> {
    const text = await this.platform?.read(path).catch(() => null);
    if (text == null) return null;
    return { words: wordCount(text), goal: goalOf(text) };
  }

  /** Keeps the text as it is now as a version named "Sent to <magazine>, <date>", as the plugin does. */
  async keepText(path: string, magazine: string, sent: string, text: string): Promise<{ id: string; name: string } | undefined> {
    if (!this.platform) return undefined;
    try {
      const v = await addVersion(this.platform, path, subs.versionName(magazine, sent), `The text sent to ${magazine}.`, text);
      return { id: v.id, name: v.name };
    } catch (e) {
      console.error("[Submissions] could not keep the text as a version", e);
      return undefined;
    }
  }

  async sentText(s: subs.Submission): Promise<Version | null> {
    if (!this.platform || !s.version) return null;
    return readVersion(this.platform, s.piece, s.version.id).catch(() => null);
  }

  async exists(path: string): Promise<boolean> {
    return !!(await this.platform?.stat(path).catch(() => null));
  }
}

export const submissions = new SubmissionsState();
