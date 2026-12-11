// The menus that ask a kind or switch a mode: one set for the file list's menu, the chip under a note's title, the
// Plan tab and ⋯ (APP_DESIGN, sections 4 and 5.2). One home per feature: the works state does the work.
import { works as W } from "@wb/core";
import type { MenuItem } from "../kit/Menu.svelte";
import { works, type Work } from "../state/works.svelte";
import { ws } from "../state/workspace.svelte";

/** "This is a novel…" and the others, for a folder or a note; with "Not a work any more" when it is one. */
export function kindItems(path: string, folder: boolean, after?: (kind: W.KnownKind) => void): MenuItem[] {
  const w = works.find(path);
  const items: MenuItem[] = W.KINDS.filter((k) => folder || k.is === "note" || k.id === "novel").map((k, i) => ({
    label: w ? k.name : `This is a${/^[AEIOU]/.test(k.name) ? "n" : ""} ${k.name.toLowerCase()}`,
    on: w?.kind === k.id,
    sep: i === 0,
    run: async () => {
      await works.mark(path, k.id);
      after?.(k.id);
    },
  }));
  if (w)
    items.push({
      label: "Not a work any more",
      sep: true,
      run: async () => {
        await works.unmark(path);
        ws.say(`“${w.title}” is a plain ${folder ? "folder" : "note"} again. Its text and its plan are kept.`);
      },
    });
  return items;
}

/** The modes of the open work, a tick on the current one, then Kind… (the chip and ⋯ › Work). */
export function modeItems(w: Work, kindMenu: () => void): MenuItem[] {
  const items: MenuItem[] = works.modesOf(w).map((m) => ({ label: W.MODE_NAMES[m], on: works.mode === m, run: () => void works.setMode(m) }));
  // A piece of a collection, opened from it, has the collection's modes; it can be opened on its own (decision 9).
  const own = works.workOf(ws.active);
  if (own && own.path !== w.path) items.push({ label: `Open “${own.title}” on its own`, sep: true, run: () => void works.enter(own.path) });
  items.push({ label: "Kind…", sep: true, run: kindMenu });
  items.push({ label: "Its home", run: () => void works.enter(w.path) });
  items.push({ label: "Leave the work", run: () => works.leave() });
  return items;
}

/** "Make it a story…": the kind asked for a plain note; the work opens in its first mode. */
export function makeItItems(path: string): MenuItem[] {
  return [
    ...(["short", "poem", "novel"] as const).map((k) => ({
      label: W.kindName(k),
      run: async () => {
        await works.mark(path, k);
        const w = works.find(path);
        if (w) await works.enter(path, works.modesOf(w)[0]);
      },
    })),
    { label: "Just a note", sep: true, run: () => {} },
  ];
}

/** "Short story · Write": the chip's words. */
export function chipText(note: string | null): { kind: string; action: string; inWork: boolean; part?: boolean } {
  const cur = works.current;
  const of = works.workOf(note);
  // inside the open work (a piece opened from its collection included), the open work's modes
  const inside = !!cur && !!note && cur.folder && note.startsWith(cur.path + "/");
  if (cur && (!note || of?.path === cur.path || note === cur.path || inside)) return { kind: W.kindName(cur.kind), action: works.modesOf(cur).length ? W.MODE_NAMES[works.mode] : "", inWork: true };
  // 0.35.0 (design H): a part of a story says so under its title ("Part 3 of …" opens the Story panel); no chip here
  if (of) return { kind: W.kindName(of.kind), action: "", inWork: false, part: true };
  return { kind: "Just a note", action: "Make it a story…", inWork: false };
}
