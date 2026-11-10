// Carried over unchanged from Note Comments 1.2.0 (src/types.ts).
/** Id of a status. You can define your own; the built-in ones are listed in DEFAULT_STATUSES. */
export type Status = string;

export interface StatusDef {
  id: string;
  name: string;
  color: string; // #rrggbb
  /** A closed status means "done with": such comments are faded or hidden, depending on the setting. */
  closed: boolean;
  /** Only meaningful when closed: hide such comments instead of fading them. */
  hide?: boolean;
}

export const DEFAULT_STATUSES: StatusDef[] = [
  { id: "open", name: "Open", color: "#4c8dff", closed: false },
  { id: "resolved", name: "Resolved", color: "#4caf7d", closed: true },
];

/** A comment is either open or resolved. Statuses from earlier versions are mapped to one of the two. */
export function normalizeStatus(id: string | undefined): Status {
  return id === "resolved" || id === "dismissed" ? "resolved" : "open";
}

/** The status list is always exactly Open and Resolved; only their colours (and what resolved does) are kept from `saved`. */
export function normalizeStatuses(saved: StatusDef[] | undefined): StatusDef[] {
  const out = structuredClone(DEFAULT_STATUSES);
  for (const s of out) {
    const old = saved?.find((x) => x && x.id === s.id);
    if (old?.color) s.color = old.color;
    if (s.closed && old) s.hide = !!old.hide;
  }
  return out;
}

export interface Category {
  id: string;
  name: string;
  color: string; // #rrggbb
}

export const DEFAULT_CATEGORIES: Category[] = [
  { id: "general", name: "General", color: "#7c8aa5" },
  { id: "question", name: "Question", color: "#a67cf0" },
  { id: "suggestion", name: "Suggestion", color: "#4caf7d" },
  { id: "issue", name: "Issue", color: "#e5534b" },
  { id: "todo", name: "To-do", color: "#e8a33d" },
];

/**
 * Where a comment points. Offsets alone break as soon as you edit the note, so the anchor
 * also remembers the commented text and the text around it, and is re-found by searching.
 * A comment placed at the cursor (no selection) has length 0 and an empty quote.
 */
export interface Anchor {
  quote: string; // the commented text (first 2000 characters)
  length: number; // full length of the commented text; 0 = comment at a point
  prefix: string; // text just before
  suffix: string; // text just after
  hint: number; // offset when last seen; only used to pick between look-alikes
}

export interface Reply {
  id: string;
  author: string;
  created: string; // ISO date
  edited?: string;
  text: string;
}

export interface Thread {
  id: string;
  category: string; // Category.id
  status: Status;
  pinned?: boolean; // kept at the top of the panel
  author: string;
  created: string; // ISO date
  edited?: string;
  text: string;
  anchor: Anchor;
  replies: Reply[];
}

/** Contents of one sidecar file: all comments of one note. */
export interface NoteComments {
  version: 1;
  notePath: string;
  threads: Thread[];
}
