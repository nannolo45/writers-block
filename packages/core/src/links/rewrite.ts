/**
 * Renames that update links (Phase 5). When notes move or are renamed, every link that pointed to them is rewritten
 * to point to the new place, as Obsidian does; links in the moved notes themselves are fixed too when they were
 * written as paths from the note's own folder.
 *
 * Pure: it gets the notes' texts and the vault's files before the move, and returns the new texts. The screen asks
 * the index which notes link to the moved ones, reads them, writes what comes back (each write keeps the old text in
 * the history first, so a rename can always be undone note by note).
 */
import { parseNote, type Link } from "./parse";
import { encodeMdPath, isNote, normalizePath, relativePath, Resolver, folderOf } from "./resolve";

export interface LinkEdit {
  /** Where the note is after the move. */
  path: string;
  text: string;
  /** How many links changed. */
  links: number;
}

/**
 * @param notes  the notes to look at, by their path before the move, with their text
 * @param moves  old path → new path, for every file that moved (a folder: each file in it)
 * @param before every file of the vault before the move
 */
export function updateLinks(notes: { path: string; text: string }[], moves: Map<string, string>, before: Iterable<string>): LinkEdit[] {
  const old = new Resolver(before);
  const after = new Resolver([...old.all()].map((p) => moves.get(p) ?? p));
  const out: LinkEdit[] = [];
  for (const n of notes) {
    const newPath = moves.get(n.path) ?? n.path;
    const edits: { from: number; to: number; text: string }[] = [];
    for (const l of parseNote(n.text).links) {
      if (!l.target) continue;
      const was = old.resolve(l.target, n.path);
      if (!was) continue;
      const now = moves.get(was) ?? was;
      const written = rewriteOne(l, n.text, n.path, newPath, was, now, after);
      if (written !== null) edits.push({ from: l.from, to: l.to, text: written });
    }
    if (!edits.length) continue;
    let text = n.text;
    for (const e of edits.sort((a, b) => b.from - a.from)) text = text.slice(0, e.from) + e.text + text.slice(e.to);
    out.push({ path: newPath, text, links: edits.length });
  }
  return out;
}

/** The link rewritten, or null when it still finds the same file as written. */
function rewriteOne(l: Link, text: string, fromOld: string, fromNew: string, was: string, now: string, after: Resolver): string | null {
  if (after.resolve(l.target, fromNew) === now) return null;
  const bang = l.embed ? "!" : "";
  if (l.kind === "wiki") {
    // Keep the way it was written: by name if it was, by path if it was.
    const byPath = l.target.includes("/");
    let t = byPath ? (isNote(now) && !l.target.toLowerCase().endsWith(".md") ? now.slice(0, -3) : now) : after.wikiTarget(now);
    if (!byPath && l.target.toLowerCase().endsWith(".md") && isNote(now)) t = `${t}.md`;
    const head = l.heading ? `#${l.heading}` : "";
    const shown = l.shown !== null ? `|${l.shown}` : "";
    return `${bang}[[${t}${head}${shown}]]`;
  }
  // A Markdown link: relative if it was written from the note's folder, else from the vault's top.
  const raw = text.slice(l.from, l.to);
  const relative = l.target.startsWith(".") || normalizePath(`${folderOf(fromOld)}/${l.target}`)?.toLowerCase() === was.toLowerCase() && folderOf(fromOld) !== "";
  let t = relative ? relativePath(fromNew, now) : now;
  if (!l.target.toLowerCase().endsWith(".md") && isNote(now)) t = t.slice(0, -3);
  const head = l.heading ? `#${l.heading}` : "";
  const open = raw.indexOf("](");
  return `${raw.slice(0, open)}](${encodeMdPath(t)}${head})`;
}
