// Carried over unchanged from Note Comments 1.2.0 (src/anchor.ts).
import type { Anchor } from "./types";

export const CONTEXT = 40; // characters of surrounding text kept on each side
export const QUOTE_MAX = 2000;

export interface Range {
  from: number;
  to: number;
}

export function makeAnchor(doc: string, from: number, to: number): Anchor {
  from = Math.max(0, Math.min(from, doc.length));
  to = Math.max(from, Math.min(to, doc.length));
  return {
    quote: doc.slice(from, Math.min(to, from + QUOTE_MAX)),
    length: to - from,
    prefix: doc.slice(Math.max(0, from - CONTEXT), from),
    suffix: doc.slice(to, to + CONTEXT),
    hint: from,
  };
}

function occurrences(doc: string, needle: string, limit = 500): number[] {
  const out: number[] = [];
  if (!needle) return out;
  let i = doc.indexOf(needle);
  while (i !== -1 && out.length < limit) {
    out.push(i);
    i = doc.indexOf(needle, i + 1);
  }
  return out;
}

function commonSuffix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
}

function commonPrefix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

function nearest(positions: number[], hint: number): number {
  let best = positions[0];
  for (const p of positions) if (Math.abs(p - hint) < Math.abs(best - hint)) best = p;
  return best;
}

/**
 * Find where an anchor is in the current text. Returns null if the commented text is gone.
 * If the quote occurs several times, the occurrence whose surrounding text matches best wins
 * (ties go to the one closest to where it used to be).
 */
export function resolveAnchor(doc: string, a: Anchor): Range | null {
  if (a.length === 0) return resolvePoint(doc, a);

  const hits = occurrences(doc, a.quote);
  if (!hits.length) return null;

  let best = hits[0];
  let bestScore = -1;
  for (const i of hits) {
    const end = i + a.length;
    const score =
      commonSuffix(doc.slice(Math.max(0, i - a.prefix.length), i), a.prefix) +
      commonPrefix(doc.slice(end, end + a.suffix.length), a.suffix);
    if (score > bestScore || (score === bestScore && Math.abs(i - a.hint) < Math.abs(best - a.hint))) {
      best = i;
      bestScore = score;
    }
  }
  return { from: best, to: Math.min(doc.length, best + a.length) };
}

function resolvePoint(doc: string, a: Anchor): Range | null {
  const at = (p: number): Range => ({ from: p, to: p });
  const ctx = a.prefix + a.suffix;
  if (!ctx) return at(Math.max(0, Math.min(a.hint, doc.length)));

  // 1. The text on both sides, unchanged.
  const exact = occurrences(doc, ctx);
  if (exact.length) return at(nearest(exact.map((i) => i + a.prefix.length), a.hint));

  // 2. Text on one side edited: use the longest surviving piece of the other side.
  for (let n = a.prefix.length; n >= Math.min(8, a.prefix.length) && n > 0; n--) {
    const found = occurrences(doc, a.prefix.slice(a.prefix.length - n));
    if (found.length) return at(nearest(found.map((i) => i + n), a.hint));
  }
  for (let n = a.suffix.length; n >= Math.min(8, a.suffix.length) && n > 0; n--) {
    const found = occurrences(doc, a.suffix.slice(0, n));
    if (found.length) return at(nearest(found, a.hint));
  }
  return null;
}
