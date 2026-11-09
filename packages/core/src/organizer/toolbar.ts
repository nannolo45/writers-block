// Carried over from File Organizer 2.30.1 (`src/toolbar.ts`) as it is.
import type { ToolbarItem } from "./types";

export type ButtonId = "note" | "folder" | "select" | "collapse" | "sort" | "tags" | "search" | "save" | "undo" | "redo" | "more" | "settings";

/** Every button the row at the top of a list can have, in the order they start in. */
export const BUTTONS: { id: ButtonId; icon: string; label: string }[] = [
  { id: "note", icon: "file-plus", label: "New note" },
  { id: "folder", icon: "folder-plus", label: "New folder" },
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

/** A saved arrangement, completed: unknown buttons dropped, new ones added at the end. */
export function resolveToolbar(saved: ToolbarItem[] | undefined): ToolbarItem[] {
  const out: ToolbarItem[] = [];
  for (const it of saved ?? []) if (BUTTONS.some((b) => b.id === it.id) && !out.some((o) => o.id === it.id)) out.push({ ...it });
  for (const b of BUTTONS) if (!out.some((o) => o.id === b.id)) out.push({ id: b.id, on: !saved || b.id === "undo" || b.id === "redo", size: "s", ...(!saved && b.id === "undo" ? { nl: true } : {}) });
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
