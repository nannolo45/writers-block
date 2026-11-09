// Smart typography while typing (PLAN, Phase 3): straight quotes become the language's own, two hyphens a dash,
// three dots an ellipsis, << and >> guillemets. Pure: the editor asks what to do with one typed character and
// does it; Backspace right after undoes it (editor/typing.ts).

export type QuoteStyle = "guillemets" | "curly" | "low";

/** The quotes each language uses by default: Italian « », English “ ”, German „ “. */
export const DEFAULT_QUOTES: Record<string, QuoteStyle> = { it: "guillemets", en: "curly", de: "low" };

const DOUBLE: Record<QuoteStyle, [string, string]> = { guillemets: ["«", "»"], curly: ["“", "”"], low: ["„", "“"] };
const SINGLE: Record<QuoteStyle, [string, string]> = { guillemets: ["‘", "’"], curly: ["‘", "’"], low: ["‚", "‘"] };

/** Where a quote opens: at the start, after a space, an opening bracket or another opening quote, or a dash. */
const OPENS = /(^|[\s([{«“„‘‚—–/-])$/u;

export interface Replace {
  /** Characters before the cursor to remove (the ones typed earlier that are part of the sign). */
  back: number;
  insert: string;
}

/**
 * What to put instead of `ch`, typed after `before` (the line up to the cursor), or null to keep it.
 * `style` is the note's quote style.
 */
export function smartInput(before: string, ch: string, style: QuoteStyle): Replace | null {
  if (ch === '"') {
    const [o, c] = DOUBLE[style];
    return { back: 0, insert: OPENS.test(before) ? o : c };
  }
  if (ch === "'") {
    // A letter before it: an apostrophe (l’albero, don’t), also the closing single quote.
    if (/[\p{L}\p{N}.,!?…)]$/u.test(before)) return { back: 0, insert: "’" };
    const [o, c] = SINGLE[style];
    return { back: 0, insert: OPENS.test(before) ? o : c };
  }
  if (ch === "-" && before.endsWith("-") && !before.endsWith("--") && !/^\s*-$/.test(before)) return { back: 1, insert: "—" };
  if (ch === "." && before.endsWith("..")) return { back: 2, insert: "…" };
  if (ch === "<" && before.endsWith("<") && /\S/.test(before.slice(0, -1) || "x")) return { back: 1, insert: "«" };
  if (ch === ">" && before.endsWith(">") && /\S/.test(before.slice(0, -1))) return { back: 1, insert: "»" };
  return null;
}

/** The same rules over a whole pasted text (paste cleaning), outside code. */
export function smartText(text: string, style: QuoteStyle): string {
  let out = "";
  for (const ch of text) {
    const line = out.slice(out.lastIndexOf("\n") + 1);
    const r = smartInput(line, ch, style);
    if (r) out = out.slice(0, out.length - r.back) + r.insert;
    else out += ch;
  }
  return out;
}
