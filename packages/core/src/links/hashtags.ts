/**
 * Tools › Turn #tags into tags (Phase 5, his answer of 10 Nov: one kind of tags). The `#tags` written in his notes
 * become File Organizer's tags on those notes, once, with a preview; the index builds no second tag tree.
 *
 * Pure: it gets each note's text and the #tags the index found in it (with their offsets), and returns which notes
 * get which tag, and, when asked, each note's text without its #tags.
 */
import type { TagUse } from "./parse";

export interface TagMove {
  /** As written, without `#` ("mare/notte" makes "notte" inside "mare", as File Organizer nests tags). */
  tag: string;
  paths: string[];
}

export interface TextEdit {
  path: string;
  text: string;
  /** Each changed line: [line number, before, after]. */
  lines: [number, string, string][];
}

export interface TagPlan {
  tags: TagMove[];
  edits: TextEdit[];
}

/** Tags are matched without case, as File Organizer matches names; the first spelling met is kept. */
export function planTagMove(notes: { path: string; text: string; tags: TagUse[] }[], removeFromText: boolean): TagPlan {
  const byKey = new Map<string, TagMove>();
  const edits: TextEdit[] = [];
  for (const n of notes) {
    for (const t of n.tags) {
      const key = t.tag.toLowerCase();
      const m = byKey.get(key) ?? { tag: t.tag, paths: [] };
      if (!m.paths.includes(n.path)) m.paths.push(n.path);
      byKey.set(key, m);
    }
    if (removeFromText && n.tags.length) {
      const e = removeTags(n.text, n.tags);
      if (e !== n.text) edits.push({ path: n.path, text: e, lines: changedLines(n.text, e) });
    }
  }
  const tags = [...byKey.values()].sort((a, b) => b.paths.length - a.paths.length || a.tag.localeCompare(b.tag));
  return { tags, edits };
}

/** The text without these #tags: each with one space beside it, and a line left holding only spaces emptied. */
export function removeTags(text: string, tags: TagUse[]): string {
  let out = text;
  for (const t of [...tags].sort((a, b) => b.from - a.from)) {
    if (out.slice(t.from, t.to) !== `#${t.tag}`) continue;
    let a = t.from;
    let b = t.to;
    if (out[a - 1] === " " || out[a - 1] === "\t") a--;
    else if (out[b] === " " || out[b] === "\t") b++;
    out = out.slice(0, a) + out.slice(b);
  }
  // Lines that held only tags are left empty, not full of spaces.
  return out.replace(/^[ \t]+$/gm, "");
}

function changedLines(before: string, after: string): [number, string, string][] {
  const a = before.split("\n");
  const b = after.split("\n");
  const out: [number, string, string][] = [];
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) out.push([i, a[i] ?? "", b[i] ?? ""]);
  return out;
}
