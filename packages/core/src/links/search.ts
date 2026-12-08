/**
 * Accent- and case-insensitive matching (Rust: `crates/index/src/fold.rs` and `lib.rs`, the same rules).
 *
 * Each character folds to one of the same UTF-16 length, so an offset in the folded text is the same offset in
 * the note. A search word is found where it starts a word ("far" finds "faro", not "safari"); a name in the bible
 * is found as a whole word ("Anna" is not in "Annalisa").
 */

const MARK = /\p{M}/gu;
const WORD = /[\p{L}\p{N}]/u;

export function foldChar(c: string): string {
  const base = c.normalize("NFD").replace(MARK, "");
  const b = base.length === c.length && [...base].length === 1 ? base : c;
  const low = b.toLowerCase();
  return low.length === b.length && [...low].length === 1 ? low : b;
}

const ASCII = /^[\x00-\x7f]*$/;
const folded = new Map<string, string>();

/** Folded, with the same UTF-16 length. ASCII folds by lowercasing alone; other characters are worked out once
 *  and remembered (a note of his is mostly ASCII, with accents here and there: this is what makes the index fast). */
export function fold(s: string): string {
  if (ASCII.test(s)) return s.toLowerCase();
  const parts: string[] = [];
  let from = 0;
  let i = 0;
  while (i < s.length) {
    const code = s.charCodeAt(i);
    if (code < 0x80) {
      i++;
      continue;
    }
    if (i > from) parts.push(s.slice(from, i).toLowerCase());
    const n = code >= 0xd800 && code < 0xdc00 && i + 1 < s.length ? 2 : 1;
    const c = s.slice(i, i + n);
    let f = folded.get(c);
    if (f === undefined) {
      f = foldChar(c);
      folded.set(c, f);
    }
    parts.push(f);
    i += n;
    from = i;
  }
  if (from < s.length) parts.push(s.slice(from).toLowerCase());
  return parts.join("");
}

/** Is the character at UTF-16 offset `i` a letter or digit (a pair's second half counts as its character)? */
export function isWordAt(t: string, i: number): boolean {
  if (i < 0 || i >= t.length) return false;
  const code = t.charCodeAt(i);
  if (code >= 0xdc00 && code < 0xe000 && i > 0) return WORD.test(t.slice(i - 1, i + 1));
  if (code >= 0xd800 && code < 0xdc00) return WORD.test(t.slice(i, i + 2));
  return WORD.test(t[i]);
}

/** The words and "phrases" of a search. */
export function termsOf(q: string): string[] {
  const out: string[] = [];
  let rest = q.trim();
  while (rest) {
    if (rest.startsWith('"')) {
      const r = rest.slice(1);
      const end = r.indexOf('"');
      const p = (end < 0 ? r : r.slice(0, end)).trim();
      if (p) out.push(p);
      rest = end < 0 ? "" : r.slice(end + 1).trimStart();
    } else {
      const m = /\s/.exec(rest);
      const end = m ? m.index : rest.length;
      const w = rest.slice(0, end).replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "");
      if (w && /[\p{L}\p{N}]/u.test(w)) out.push(w);
      rest = rest.slice(end).trimStart();
    }
  }
  return out;
}

/** Where `needle` starts a word in `hay` (both folded). */
export function wordHits(hay: string, needle: string): number[] {
  const out: number[] = [];
  if (!needle) return out;
  let i = hay.indexOf(needle);
  while (i >= 0) {
    if (i === 0 || !isWordAt(hay, i - 1)) {
      out.push(i);
      i = hay.indexOf(needle, i + needle.length);
    } else i = hay.indexOf(needle, i + 1);
  }
  return out;
}

export function lineStarts(t: string): number[] {
  const out = [0];
  for (let i = 0; i < t.length; i++) if (t.charCodeAt(i) === 10) out.push(i + 1);
  return out;
}

export function lineAt(starts: number[], at: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= at) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** A line cut to about 160 units, starting up to 60 before `at`: [text, where the cut starts in the line]. */
export function cut(t: string, starts: number[], line: number, at: number): [string, number] {
  const ls = starts[line];
  const le = line + 1 < starts.length ? starts[line + 1] - 1 : t.length;
  const col = at - ls;
  let a = Math.max(0, col - 60);
  if (a > 0) {
    const c = t.charCodeAt(ls + a);
    if (c >= 0xdc00 && c < 0xe000) a--;
  }
  let b = Math.min(col + 100, le - ls);
  if (b < le - ls && b > 0) {
    const c = t.charCodeAt(ls + b - 1);
    if (c >= 0xd800 && c < 0xdc00) b++;
  }
  return [t.slice(ls + a, ls + b).trimEnd(), a];
}

/** One snippet per line with hits `[line, from]` (offsets in the note), by line. */
export function snippets(t: string, hits: Iterable<[number, number]>): [number, string, number][] {
  const starts = lineStarts(t);
  const out: [number, string, number][] = [];
  for (const [line, from] of hits) {
    if (line >= starts.length || out.some(([l]) => l === line)) continue;
    const [s, a] = cut(t, starts, line, Math.max(from, starts[line]));
    out.push([line, s, a]);
  }
  return out.sort((x, y) => x[0] - y[0]);
}
