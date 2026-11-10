// The story bible on the screen (APP_DESIGN, section 5.4; Phase 5): the open work's entries (notes in its Bible
// folder, with their aliases), matched with Story Planner's characters and places, and where each is named in the
// work's notes (the index's mentions: whole words, accents and case aside). The right panel's Bible tab shows it;
// the editor marks the names when Settings › Works › "Mark names from the bible" is on.
import { links as L, works as W } from "@wb/core";
import { host } from "../host";
import { links } from "./links.svelte";
import { settings } from "./settings.svelte";
import { works } from "./works.svelte";
import { ws } from "./workspace.svelte";
import { planner } from "../story/controller.svelte";

type Work = NonNullable<ReturnType<typeof works.workOf>>;

export interface BibleState {
  work: Work;
  folder: string;
  entries: W.BibleEntry[];
  mentions: Map<string, W.Mentioned[]>;
  /** The plan's characters and places with no entry yet. */
  missing: (W.PlanName & { wants?: string; because?: string; but?: string; change?: string })[];
}

class Bible {
  /** The bible of the open note's work, once read. */
  now: BibleState | null = $state(null);
  /** An entry to bring forward in the Bible tab (a marked name was tapped). */
  focus: string | null = $state(null);
  private key = "";
  private busy: Promise<void> | null = null;

  /** The work whose bible applies to a note: a work kept in a folder (a novel by default; others once they have one). */
  workFor(path: string | null): Work | null {
    const w = works.workOf(path) ?? works.current;
    if (!w || !W.bibleFolder(w)) return null;
    return w;
  }

  /** Whether the Bible tab shows for this note: novels always; other works only once their Bible folder exists. */
  shows(path: string | null): boolean {
    const w = this.workFor(path);
    if (!w) return false;
    if (w.kind === "novel") return true;
    const f = W.bibleFolder(w)!;
    return ws.entries.some((e) => e.path === f);
  }

  private planNames(w: Work) {
    const plan = planner.all().find((p) => p.folder === w.path);
    if (!plan) return [];
    return [
      ...plan.characters.map((c) => ({ kind: "character" as const, id: c.id, name: c.name, wants: c.wants, because: c.because, but: c.but, change: c.change })),
      ...plan.places.map((p) => ({ kind: "place" as const, id: p.id, name: p.text })),
    ];
  }

  /** Reads the bible of `path`'s work again if anything changed since (the vault, the links, the plan). */
  async load(path: string | null): Promise<void> {
    const w = this.workFor(path);
    if (!w) {
      this.now = null;
      this.key = "";
      return;
    }
    const key = `${w.path}|${links.version}|${planner.plansTick}|${links.ready}`;
    if (key === this.key && this.now) return;
    if (this.busy) await this.busy;
    if (key === this.key && this.now) return;
    this.key = key;
    this.busy = (async () => {
      const folder = W.bibleFolder(w)!;
      const names = await host.index.names();
      const plan = this.planNames(w);
      const entries = W.bibleEntries(folder, names.notes, plan);
      const all = W.namesOf(entries).map((n) => n.name);
      const found = all.length ? await host.index.mentions(all, w.folder ? w.path : null) : [];
      this.now = { work: w, folder, entries, mentions: W.mentionsByEntry(entries, found), missing: W.withoutEntry(entries, plan) };
    })();
    try {
      await this.busy;
    } finally {
      this.busy = null;
    }
  }

  /** The names to mark in a note (longest first), each with its entry; none when marking is off. */
  marks(path: string | null): { name: string; folded: string; entry: W.BibleEntry }[] {
    if (!settings.markNames || !this.now || !path) return [];
    if (this.workFor(path)?.path !== this.now.work.path) return [];
    const by = new Map(this.now.entries.map((e) => [e.path, e]));
    return W.namesOf(this.now.entries)
      .filter((n) => n.entry !== path)
      .map((n) => ({ name: n.name, folded: L.fold(n.name), entry: by.get(n.entry)! }));
  }

  /** Makes an entry: `<Bible>/People/<name>.md` (Places for a place), with the plan's lines if it has them. */
  async make(name: string, kind: "character" | "place" | null, from?: { wants?: string; because?: string; but?: string; change?: string }): Promise<string | null> {
    const s = this.now;
    if (!s) return null;
    const clean = name.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim();
    if (!clean) return null;
    const group = kind === "place" ? "Places" : kind === "character" ? "People" : "";
    const dir = group ? `${s.folder}/${group}` : s.folder;
    let made = "";
    for (const part of dir.split("/")) {
      made = made ? `${made}/${part}` : part;
      if (!ws.entries.some((e) => e.path === made)) await ws.platform!.mkdir(made).catch(() => {});
    }
    const path = await ws.platform!.create(`${dir}/${clean}.md`, W.entryTemplate(clean, from));
    await ws.refresh();
    return path;
  }
}

export const bible = new Bible();
