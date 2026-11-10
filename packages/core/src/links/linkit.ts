/**
 * "Link it" (Phase 5): a name written without a link becomes a wikilink to its note, as Obsidian's "Link" on an
 * unlinked mention does. Used by the Links panel ("Named without a link") and by the Bible's cards.
 *
 * Pure: it gets the note's text and returns the changes. Names are found as the index finds them (whole words,
 * accents and case aside), never inside hidden text, code, a heading line or a link already there. What was written
 * is kept as the link's shown text when it differs from the target's name: "la sorella" → `[[Annie|la sorella]]`.
 */
import { maskedText, parseNote } from "./parse";
import { fold, isWordAt, wordHits } from "./search";

export interface LinkChange {
  from: number;
  to: number;
  insert: string;
}

export interface LinkItOptions {
  /** Only on this line (from 0). */
  line?: number;
  /** Only the first one found (by place in the note). */
  first?: boolean;
}

/**
 * @param names  the target's name and its aliases
 * @param target how a wikilink to it is written (`Resolver.wikiTarget`)
 */
export function linkMentions(text: string, names: string[], target: string, opts: LinkItOptions = {}): LinkChange[] {
  const masked = maskedText(text);
  const folded = fold(masked);
  const taken = parseNote(text).links.map((l) => [l.from, l.to] as [number, number]);
  const lineStart: number[] = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) lineStart.push(i + 1);
  const lineOf = (at: number) => {
    let lo = 0;
    let hi = lineStart.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lineStart[mid] <= at) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  const found: [number, number][] = [];
  // Longest names first, so "la sorella" wins over "sorella".
  const wanted = [...new Set(names.map((n) => n.trim()).filter(Boolean))].sort((a, b) => b.length - a.length);
  for (const name of wanted) {
    const needle = fold(name);
    for (const a of wordHits(folded, needle)) {
      const b = a + needle.length;
      if (isWordAt(folded, b)) continue;
      if (taken.some(([x, y]) => a < y && b > x) || found.some(([x, y]) => a < y && b > x)) continue;
      const ln = lineOf(a);
      if (opts.line !== undefined && ln !== opts.line) continue;
      if (/^#{1,6}\s/.test(text.slice(lineStart[ln], lineStart[ln] + 7))) continue;
      found.push([a, b]);
    }
  }
  found.sort((x, y) => x[0] - y[0]);
  const pick = opts.first ? found.slice(0, 1) : found;
  const plain = target.slice(target.lastIndexOf("/") + 1);
  return pick.map(([a, b]) => {
    const written = text.slice(a, b);
    return { from: a, to: b, insert: written === plain && plain === target ? `[[${target}]]` : `[[${target}|${written}]]` };
  });
}

/** The text with the changes made (changes in any order, never overlapping). */
export function applyChanges(text: string, changes: LinkChange[]): string {
  let out = text;
  for (const c of [...changes].sort((x, y) => y.from - x.from)) out = out.slice(0, c.from) + c.insert + out.slice(c.to);
  return out;
}
