// Versions' shared state (Phase 6): automatic versions after a break, and the version whose differences are shown
// in the note (Note Versions' "compare in the note").
import { AutoVersions, type Platform, type Version } from "@wb/core";
import { settings } from "./settings.svelte";

class VersionsState {
  private auto: AutoVersions | null = null;
  private platform: Platform | null = null;
  /** Bumped when a version is kept by itself, so an open Versions panel reads the list again. */
  tick = $state(0);
  /** The note's text is shown with its differences from this version (the editor marks them). */
  compare: { path: string; version: Version } | null = $state(null);
  say: (text: string) => void = () => {};

  opened(p: Platform, say: (text: string) => void) {
    this.platform = p;
    this.say = say;
    this.compare = null;
    this.auto = new AutoVersions(p, () => (settings.autoVersions && settings.autoGapHours > 0 ? settings.autoGapHours * 3_600_000 : 0));
  }

  async noteOpened(path: string, text: string) {
    if (!this.platform || !this.auto) return;
    const st = await this.platform.stat(path).catch(() => null);
    this.auto.opened(path, text, st?.mtime ?? Date.now());
  }

  async saved(path: string, text: string) {
    try {
      const v = await this.auto?.edited(path, text);
      if (v) {
        this.tick++;
        this.say(`The text from before your break is kept as the version “${v.name}”.`);
      }
    } catch (e) {
      console.error("[Versions] automatic version", e);
    }
  }

  moved(from: string, to: string) {
    this.auto?.moved(from, to);
    if (this.compare?.path === from) this.compare = { ...this.compare, path: to };
  }
}

export const versionsState = new VersionsState();
