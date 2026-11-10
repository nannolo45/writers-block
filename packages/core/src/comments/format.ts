// Carried over unchanged from Note Comments 1.2.0 (src/format.ts): the files stay readable by the plugin and Obsidian.
import { DEFAULT_CATEGORIES, normalizeStatus, normalizeStatuses, type Category, type NoteComments, type StatusDef, type Thread } from "./types";

/**
 * Comments live in ordinary .md files inside the vault so that whatever syncs your notes
 * syncs them too. The data is a JSON block; backticks inside it are escaped so the block
 * can never be closed early by a comment's text.
 */

const BLOCK = /```json\n([\s\S]*?)\n```\s*$/;

function toJson(value: unknown): string {
  return JSON.stringify(value, null, 2).replace(/`/g, "\\u0060");
}

function extract(text: string): unknown {
  const m = text.match(BLOCK);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

export function serializeNote(nc: NoteComments): string {
  return (
    `# Comments for ${nc.notePath}\n\n` +
    `> Managed by the Note Comments plugin. Add, edit and reply to comments from the side panel, not in this file.\n\n` +
    "```json\n" +
    toJson(nc) +
    "\n```\n"
  );
}

export function parseNote(text: string): NoteComments | null {
  const v = extract(text) as Partial<NoteComments> | null;
  if (!v || typeof v.notePath !== "string" || !Array.isArray(v.threads)) return null;
  const threads: Thread[] = [];
  for (const t of v.threads as Thread[]) {
    if (!t || typeof t.id !== "string" || !t.anchor) continue;
    threads.push({
      ...t,
      status: normalizeStatus(t.status),
      category: t.category ?? "general",
      text: t.text ?? "",
      replies: Array.isArray(t.replies) ? t.replies : [],
      anchor: {
        quote: t.anchor.quote ?? "",
        length: t.anchor.length ?? (t.anchor.quote ?? "").length,
        prefix: t.anchor.prefix ?? "",
        suffix: t.anchor.suffix ?? "",
        hint: t.anchor.hint ?? 0,
      },
    });
  }
  return { version: 1, notePath: v.notePath, threads };
}

/** The category and status lists, shared by all your devices through one small file. */
export interface Labels {
  categories: Category[];
  statuses: StatusDef[];
}

export function serializeLabels(labels: Labels): string {
  return (
    `# Comment categories and statuses\n\n` +
    `> Managed by the Note Comments plugin. Change these in the plugin settings.\n\n` +
    "```json\n" +
    toJson({ version: 1, categories: labels.categories, statuses: labels.statuses }) +
    "\n```\n"
  );
}

/**
 * Files written by older versions have categories only; the statuses are then the defaults.
 * A list that is missing or unusable (no categories, or no status that isn't closed) falls back to the defaults.
 */
export function parseLabels(text: string): Labels | null {
  const v = extract(text) as { categories?: Category[]; statuses?: StatusDef[] } | null;
  if (!v || (!Array.isArray(v.categories) && !Array.isArray(v.statuses))) return null;

  const categories = (Array.isArray(v.categories) ? v.categories : [])
    .filter((c) => c && typeof c.id === "string" && typeof c.name === "string")
    .map((c) => ({ id: c.id, name: c.name, color: c.color || "#888888" }));
  return {
    categories: categories.length ? categories : structuredClone(DEFAULT_CATEGORIES),
    statuses: normalizeStatuses(Array.isArray(v.statuses) ? v.statuses : undefined),
  };
}
