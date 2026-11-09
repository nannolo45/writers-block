/** Finding the words of a note that are worth checking: leaves out code, links, addresses, tags and the like. */

/** Replace with blanks (same length, so positions stay right) everything in a line that is not prose. */
export function mask(line: string): string {
  const blank = (m: string) => " ".repeat(m.length);
  return line
    .replace(/`[^`]*`/g, blank) // inline code
    .replace(/!?\[\[[^\]]*\]\]/g, blank) // [[links]] and ![[embeds]]
    .replace(/\]\([^)]*\)/g, blank) // the address of a [link](address)
    .replace(/<[^>\n]+>/g, blank) // html
    .replace(/(?:https?:\/\/|www\.)\S+/g, blank) // web addresses
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, blank) // e-mail addresses
    .replace(/(^|[\s(])#[\p{L}\p{N}_/-]+/gu, (m, a: string) => a + " ".repeat(m.length - a.length)) // #tags
    .replace(/\$[^$\n]*\$/g, blank) // inline maths
    .replace(/%%[^%\n]*%%/g, blank) // comments
    .replace(/\[\^[^\]]*\]/g, blank) // footnote marks
    .replace(/\^[A-Za-z0-9-]+\s*$/g, blank); // block ids
}

export interface Piece {
  word: string;
  from: number; // offset in the line
  to: number;
}

const WORD = /[\p{L}\p{M}]+(?:['’\-][\p{L}\p{M}]+)*/gu;

export interface Rules {
  minLength: number;
  skipCaps: boolean;
  skipMixed: boolean;
}

/** The words in one line of prose that are to be checked. */
export function wordsIn(line: string, rules: Rules): Piece[] {
  const out: Piece[] = [];
  const text = mask(line);
  for (const m of text.matchAll(WORD)) {
    const word = m[0];
    const from = m.index!;
    const to = from + word.length;
    const before = text[from - 1];
    const after = text[to];
    if ((before && /[\d_]/.test(before)) || (after && /[\d_]/.test(after))) continue; // part of something with digits
    const letters = word.replace(/[^\p{L}]/gu, "");
    if (letters.length < rules.minLength) continue;
    if (rules.skipCaps && letters.length > 1 && letters === letters.toUpperCase()) continue;
    if (rules.skipMixed && /\p{Ll}\p{Lu}/u.test(letters.slice(1))) continue; // camelCase, iPhone, McDonald
    out.push({ word, from, to });
  }
  return out;
}

/** Which lines of a note are not prose: the front matter and fenced code. */
export function proseLines(lines: string[]): boolean[] {
  const prose: boolean[] = [];
  let fence: string | null = null;
  let i = 0;
  if (lines[0]?.trim() === "---") {
    let end = -1;
    for (let k = 1; k < lines.length; k++) {
      if (lines[k].trim() === "---" || lines[k].trim() === "...") {
        end = k;
        break;
      }
    }
    if (end > 0) for (; i <= end; i++) prose.push(false);
  }
  for (; i < lines.length; i++) {
    const m = /^\s*(```+|~~~+)/.exec(lines[i]);
    if (fence) {
      prose.push(false);
      if (m && m[1][0] === fence[0] && m[1].length >= fence.length) fence = null;
    } else if (m) {
      fence = m[1];
      prose.push(false);
    } else prose.push(true);
  }
  return prose;
}

/** The language property in a note's front matter, if there is one: "it", "it, de", "off". */
export function propertyOf(text: string): string | null {
  if (!text.startsWith("---")) return null;
  const end = text.indexOf("\n---", 3);
  if (end < 0) return null;
  const head = text.slice(3, end);
  const m = /^(?:spellcheck-language|spellcheck|language|lang)\s*:\s*(.+)$/im.exec(head);
  if (!m) return null;
  return m[1].replace(/^[\[\s"']+|[\]\s"']+$/g, "").trim();
}

/** The languages for a note: its own property when it has one ("it", "it, de", "off"), else the defaults. */
export function languagesFor(text: string, defaults: string[]): string[] | "off" {
  const prop = propertyOf(text);
  if (prop) {
    const parts = prop.split(/[,;\s]+/).map((x) => x.trim().toLowerCase()).filter(Boolean);
    if (parts.some((x) => ["off", "none", "no", "false"].includes(x))) return "off";
    const found = new Set<string>();
    for (const x of parts) {
      const b = x.split(/[-_]/)[0];
      const code = { english: "en", italian: "it", italiano: "it", german: "de", deutsch: "de" }[x] ?? b;
      if (["en", "it", "de"].includes(code)) found.add(code);
    }
    if (found.size) return [...found];
  }
  return defaults;
}
