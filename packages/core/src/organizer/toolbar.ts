// Carried over from File Organizer 2.30.1 (`src/toolbar.ts`) as it is.
import type { ToolbarItem } from "./types";

export type ButtonId = "note" | "folder" | "grid" | "view" | "select" | "collapse" | "sort" | "tags" | "search" | "save" | "undo" | "redo" | "more" | "settings";

/** Every button the row at the top of a list can have, in the order they start in. */
export const BUTTONS: { id: ButtonId; icon: string; label: string }[] = [
  { id: "note", icon: "file-plus", label: "New note" },
  { id: "folder", icon: "folder-plus", label: "New folder" },
  // Writer's Block 0.45.3 (his note: one toolbar, not two): the slim row's buttons became buttons of this one
  { id: "grid", icon: "layout-grid", label: "List or grid" },
  { id: "view", icon: "sliders-horizontal", label: "View" },
  { id: "select", icon: "check-square", label: "Select several items" },
  { id: "collapse", icon: "chevrons-down-up", label: "Open or close all folders" },
  { id: "sort", icon: "arrow-up-down", label: "Sort" },
  { id: "tags", icon: "tag", label: "Filter by tags" },
  { id: "search", icon: "search", label: "Filter by name" },
  { id: "save", icon: "bookmark-plus", label: "Save the filter as a view" },
  { id: "undo", icon: "undo-2", label: "Undo the last change" },
  { id: "redo", icon: "redo-2", label: "Redo" },
  { id: "more", icon: "more-horizontal", label: "More" },
  { id: "settings", icon: "settings", label: "Tags, colours and views" },
];

export const SIZES: Record<ToolbarItem["size"], string> = { s: "Small", m: "Medium", l: "Big" };

export const defaultToolbar = (): ToolbarItem[] => BUTTONS.map((b) => ({ id: b.id, on: true, size: "s", ...(b.id === "undo" ? { nl: true } : {}) }));

/** The buttons shown before he arranges any: New note, New folder, View (0.47.2: List or grid lives in the View menu). */
/** Writer's Block 0.48.0: the buttons that are also View menu items; off the toolbar they live in the View menu (unless hidden). */
export const IN_VIEW: string[] = ["sort", "tags", "search", "save", "grid", "collapse", "select"];

export const FIRST_ON: ButtonId[] = ["note", "folder", "view"];

/** A saved arrangement, completed: unknown buttons dropped, new ones added at the end (off). Nothing saved: the
 *  first four on, the rest off, ready to be switched on. */
export function resolveToolbar(saved: ToolbarItem[] | undefined): ToolbarItem[] {
  const out: ToolbarItem[] = [];
  for (const it of saved ?? []) if (BUTTONS.some((b) => b.id === it.id) && !out.some((o) => o.id === it.id)) out.push({ ...it });
  for (const b of BUTTONS) if (!out.some((o) => o.id === b.id)) out.push({ id: b.id, on: saved ? ["undo", "redo", "view"].includes(b.id) : FIRST_ON.includes(b.id), size: "s" });
  return out;
}

/** The buttons that are shown, in rows. A row starts where a button says so; a toolbar saved before rows existed is one row that wraps by itself. */
export function rowsOf(items: ToolbarItem[]): ToolbarItem[][] {
  const rows: ToolbarItem[][] = [];
  let brk = false;
  for (const it of items) {
    if (it.nl) brk = true;
    if (!it.on) continue;
    if (!rows.length || brk) rows.push([]);
    brk = false;
    rows[rows.length - 1].push(it);
  }
  return rows;
}
