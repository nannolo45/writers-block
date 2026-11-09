// The poem tools (PLAN, Phase 7, step 7; his choice: all four): the poem's lines and stanzas, line numbers,
// syllables per line (Italian metric syllables with synalepha, and English), and which lines rhyme.
//
// Everything here works on the text a reader sees (core/readers), one line at a time; blank lines part stanzas.
// It is a counting aid, not a prosody engine: it does not know where a word is stressed unless the spelling says so
// (an accent on the last vowel), so a "sdrucciola" ending (cantano, tenebre) counts one syllable too many, and a
// line read with a diaeresis or a syneresis the poet meant counts as written. The numbers say so where they show.

export type PoemLang = "it" | "en" | "de";

export interface PoemLine {
  /** Index of the line in the text given (0-based), as the editor numbers lines. */
  line: number;
  /** The line's number in the poem: blank lines and hidden text are not counted. */
  n: number;
  stanza: number;
  text: string;
  syllables: number;
  /** The line's rhyme as a letter (A, B, …) when another line rhymes with it, "" otherwise. */
  rhyme: string;
  /** Where the rhyming word is, in the line (for highlighting). */
  word: { from: number; to: number } | null;
}

export interface Poem {
  lines: PoemLine[];
  stanzas: number;
}

const ACCENTED: Record<string, string> = { à: "a", á: "a", è: "e", é: "e", ì: "i", í: "i", ò: "o", ó: "o", ù: "u", ú: "u", ï: "i", ü: "u" };
const plain = (s: string) => s.replace(/[àáèéìíòóùúïü]/g, (c) => ACCENTED[c] ?? c);
const VOWEL_IT = /[aeiouàáèéìíòóùúïü]/;
const isVowelIt = (c: string) => VOWEL_IT.test(c);
const strongIt = (c: string) => /[aeoàáèéìíòóùúïü]/.test(c); // a, e, o, and any accented vowel

/** A word's letters, lower case, without the punctuation around it. */
function letters(w: string): string {
  return w.toLowerCase().replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "").replace(/[’']/g, "");
}
/** Words of a line, with their places. */
function wordsOf(line: string): { w: string; from: number; to: number }[] {
  const out: { w: string; from: number; to: number }[] = [];
  const re = /[\p{L}][\p{L}’'-]*/gu;
  for (let m; (m = re.exec(line)); ) out.push({ w: m[0], from: m.index, to: m.index + m[0].length });
  return out;
}

// ── Italian ──────────────────────────────────────────────────────────────────────────────────────────────────

/** Syllables of one Italian word, as spoken (no synalepha). */
export function syllablesIt(word: string): number {
  const w = letters(word).replace(/h/g, ""); // h is never heard: ahi, ho, che
  if (!w) return 0;
  // "qu", "gu" before a vowel: the u is a glide. "ci", "gi", "sci" before a vowel: the i is only spelling.
  const s = w.replace(/([qg])u(?=[aeiouàèéìòóù])/g, "$1").replace(/(c|g|sc)i(?=[aeouàèéòóù])/g, "$1");
  // A monosyllable by spelling ending in a stressed i or u and a vowel (via, mia, Dio, tua, suo) has two.
  if (/^[^aeiouàèéìòóù]+(i[aeo]|u[aeo])$/.test(s)) return 2;
  let n = 0;
  let i = 0;
  while (i < s.length) {
    if (!isVowelIt(s[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < s.length && isVowelIt(s[j])) j++;
    const group = s.slice(i, j);
    // Each strong vowel (a, e, o, or an accented one) is its own syllable (hiatus); i and u beside one are glides.
    const strong = [...group].filter(strongIt).length;
    n += Math.max(1, strong);
    i = j;
  }
  return n; // 0 for an elided article ('l)
}

/** Metric syllables of an Italian line: synalepha between words, one more for a line ending on a stressed vowel. */
export function metricIt(line: string): number {
  const ws = wordsOf(line).map((x) => letters(x.w)).filter(Boolean);
  if (!ws.length) return 0;
  let n = ws.reduce((k, w) => k + syllablesIt(w), 0);
  for (let i = 1; i < ws.length; i++) {
    const a = ws[i - 1],
      b = ws[i].replace(/^h/, "");
    // Synalepha: a word ending in a vowel and the next beginning with one are read as one syllable.
    if (isVowelIt(a[a.length - 1]) && isVowelIt(b[0]) && !/[.;:!?—]\s*$/.test(line.slice(0, line.indexOf(ws[i])))) n--;
  }
  const last = ws[ws.length - 1];
  if (/[àèéìòóù]$/.test(last)) n++; // "tronca": città, virtù
  return n;
}

/** The rhyme of an Italian word: from the stressed vowel (the accented one, or the one before the last) to the end. */
export function rhymeIt(word: string): string {
  const w = letters(word);
  if (!w) return "";
  const acc = w.search(/[àèéìòóù]/);
  if (acc >= 0) return plain(w.slice(acc));
  const s = w.replace(/([qg])u(?=[aeiou])/g, "$1").replace(/(c|g|sc)i(?=[aeou])/g, "$1");
  const groups: [number, number][] = [];
  for (let i = 0; i < s.length; ) {
    if (!isVowelIt(s[i])) {
      i++;
      continue;
    }
    let j = i;
    while (j < s.length && isVowelIt(s[j])) j++;
    groups.push([i, j]);
    i = j;
  }
  if (!groups.length) return s;
  const [a, b] = groups.length > 1 ? groups[groups.length - 2] : groups[0];
  // In a vowel group, the stress falls on its strong vowel (cuore → "ore", gioia → "oia").
  let k = a;
  for (let x = a; x < b; x++)
    if (strongIt(s[x])) {
      k = x;
      break;
    }
  return plain(s.slice(k));
}

// ── English (and German, roughly) ────────────────────────────────────────────────────────────────────────────

/** Syllables of one English word: vowel groups, less a silent e (final, or before -ly, -ment, -ful, -ness), and
 *  less the e of -es and -ed where it is not heard (it is after s, z, x, ch, sh, ge, ce, and -ed after t and d). */
export function syllablesEn(word: string): number {
  let w = letters(word).replace(/[’']s$/, "");
  if (!w) return 0;
  if (w.length <= 3) return 1;
  w = w
    .replace(/([^aeiouy])e(ly|ment|ful|ness|less)$/, "$1$2")
    .replace(/([^aeiouyszxgch])es$/, "$1s")
    .replace(/([^aeiouytd])ed$/, "$1d")
    .replace(/([^aeiouyl])e$/, "$1")
    .replace(/^y/, "");
  return Math.max(1, (w.match(/[aeiouy]+/g) ?? []).length);
}
/** Syllables of one German word: its vowel groups (ei, ie, au, eu, äu count once). */
export function syllablesDe(word: string): number {
  const w = letters(word).replace(/ei|ie|au|eu|äu|aa|ee|oo/g, "a");
  return Math.max(1, (w.match(/[aeiouyäöü]+/g) ?? []).length);
}

/** The rhyme of an English word: its last vowel group and what follows; before a silent final e, the vowel before it
 *  (time / rhyme). A y counts as a vowel. */
export function rhymeEn(word: string): string {
  const w = letters(word).replace(/y/g, "i");
  const m = /[aeiou]+[^aeiou]*$/.exec(w);
  if (!m) return w;
  if (m[0] === "e" && m.index > 1) {
    const n = /[aeiou]+[^aeiou]*e$/.exec(w);
    if (n) return n[0];
  }
  return m[0];
}

// ── the poem ─────────────────────────────────────────────────────────────────────────────────────────────────

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * Reads a poem. `hidden(line)` says whether a line is hidden from readers (properties, comments, Story Planner's
 * marks): those are left out of the numbers. The language decides the syllables and rhymes.
 */
export function readPoem(text: string, lang: PoemLang, hidden: (line: number) => boolean = () => false): Poem {
  const out: PoemLine[] = [];
  const keys: string[] = [];
  let stanza = 0;
  let inStanza = false;
  let n = 0;
  text.split("\n").forEach((raw, line) => {
    const t = raw.replace(/^\s*(?:[-*>]|\d+\.)\s+/, "").trim();
    if (hidden(line) || !t || /^#{1,6}\s/.test(raw)) {
      if (!t || /^#{1,6}\s/.test(raw)) inStanza = false;
      return;
    }
    if (!inStanza) {
      stanza++;
      inStanza = true;
    }
    n++;
    const ws = wordsOf(raw);
    const last = ws[ws.length - 1];
    const syl = lang === "it" ? metricIt(t) : ws.reduce((k, x) => k + (lang === "de" ? syllablesDe(x.w) : syllablesEn(x.w)), 0);
    const key = last ? (lang === "it" ? rhymeIt(last.w) : rhymeEn(last.w)) : "";
    keys.push(key);
    out.push({ line, n, stanza, text: t, syllables: syl, rhyme: "", word: last ? { from: last.from, to: last.to } : null });
  });
  // A rhyme is a key two or more lines share (and long enough to mean something); letters in order of first use.
  const count = new Map<string, number>();
  for (const k of keys) if (k.length >= 2) count.set(k, (count.get(k) ?? 0) + 1);
  const letter = new Map<string, string>();
  out.forEach((l, i) => {
    const k = keys[i];
    if ((count.get(k) ?? 0) < 2) return;
    if (!letter.has(k)) letter.set(k, LETTERS[letter.size % LETTERS.length]);
    l.rhyme = letter.get(k)!;
  });
  return { lines: out, stanzas: stanza };
}

/** "14 lines · 4 stanzas" */
export function poemSummary(p: Poem): string {
  const l = p.lines.length;
  return `${l} ${l === 1 ? "line" : "lines"} · ${p.stanzas} ${p.stanzas === 1 ? "stanza" : "stanzas"}`;
}
