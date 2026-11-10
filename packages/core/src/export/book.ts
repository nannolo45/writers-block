// Publish (Phase 6, APP_DESIGN section 10): a work's book settings, kept in its `_works/<key>.md` as `book`
// (APP_DESIGN, section 4), so every device makes the same book. Size, style, how chapters are numbered, the scene
// break, front and back matter, the cover, and which notes are left out or give a part title. Fields the app does
// not know are kept as they are when the settings are written back.

export type BookSize = "a5" | "pocket" | "us-trade" | "a4" | "letter";
/** Classic: a printed novel (centred chapter titles lower down, running heads). Modern: titles to the left, a large
 *  number, a rule. Manuscript: standard manuscript format, to send to agents and publishers. */
export type BookStyle = "classic" | "modern" | "manuscript";
export type Numbering = "none" | "number" | "chapter" | "words";
export type SceneBreak = "stars" | "asterism" | "fleuron" | "line" | "space";
export type BookFormat = "pdf" | "epub" | "docx" | "md";

export interface Matter {
  copyright: string;
  dedication: string;
  epigraph: string;
  epigraphBy: string;
  acknowledgements: string;
  about: string;
}

export interface BookSettings extends Matter {
  format: BookFormat;
  size: BookSize;
  style: BookStyle;
  numbering: Numbering;
  sceneBreak: SceneBreak;
  titlePage: boolean;
  toc: boolean;
  /** Each chapter's name as its heading (off: only the headings written in the notes). */
  headings: boolean;
  /** "01 Il faro" → "Il faro". */
  stripNumbers: boolean;
  /** The work's cover (its `cover`) on the first page and as the e-book's cover. */
  cover: boolean;
  /** Notes of the work left out of the book (paths). */
  leaveOut: string[];
  /** Folders whose name is a part title (paths). */
  parts: string[];
  [field: string]: unknown;
}

export const SIZES: { id: BookSize; name: string; what: string }[] = [
  { id: "a5", name: "A5", what: "14.8 × 21 cm, a European paperback" },
  { id: "pocket", name: "5 × 8 in", what: "A small paperback" },
  { id: "us-trade", name: "6 × 9 in", what: "A US trade paperback" },
  { id: "a4", name: "A4", what: "21 × 29.7 cm, to print at home" },
  { id: "letter", name: "Letter", what: "8.5 × 11 in, to print at home in the US" },
];
export const STYLES: { id: BookStyle; name: string; what: string }[] = [
  { id: "classic", name: "Classic", what: "A printed novel: chapter titles centred lower down, the title and author at the top of the pages" },
  { id: "modern", name: "Modern", what: "Chapter titles to the left under a large number, a rule, paragraphs spaced" },
  { id: "manuscript", name: "Manuscript", what: "Standard manuscript format for agents and publishers: double spaced, your name, title and page on each page, the word count" },
];
export const NUMBERINGS: { id: Numbering; name: string }[] = [
  { id: "none", name: "No number" },
  { id: "number", name: "1" },
  { id: "chapter", name: "Chapter 1" },
  { id: "words", name: "Chapter One" },
];
export const BREAKS: { id: SceneBreak; name: string; shows: string }[] = [
  { id: "stars", name: "Three stars", shows: "*   *   *" },
  { id: "asterism", name: "Asterism", shows: "⁂" },
  { id: "fleuron", name: "Fleuron", shows: "❦" },
  { id: "line", name: "A short line", shows: "———" },
  { id: "space", name: "A blank line", shows: "" },
];

export const DEFAULT_BOOK: BookSettings = {
  format: "pdf",
  size: "a5",
  style: "classic",
  numbering: "none",
  sceneBreak: "stars",
  titlePage: true,
  toc: true,
  headings: true,
  stripNumbers: true,
  cover: true,
  leaveOut: [],
  parts: [],
  copyright: "",
  dedication: "",
  epigraph: "",
  epigraphBy: "",
  acknowledgements: "",
  about: "",
};

const pick = <T extends string>(v: unknown, list: readonly { id: T }[], d: T): T => (list.some((x) => x.id === v) ? (v as T) : d);
const bool = (v: unknown, d: boolean) => (typeof v === "boolean" ? v : d);
const text = (v: unknown) => (typeof v === "string" ? v : "");
const paths = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);

/** The book settings as kept in the work's file, with every field there: what is missing or wrong takes its default. */
export function readBook(raw: unknown, defaults: Partial<BookSettings> = {}): BookSettings {
  const r = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const d = { ...DEFAULT_BOOK, ...defaults };
  return {
    ...r,
    format: pick(r.format, [{ id: "pdf" }, { id: "epub" }, { id: "docx" }, { id: "md" }] as const, d.format),
    size: pick(r.size, SIZES, d.size),
    style: pick(r.style, STYLES, d.style),
    numbering: pick(r.numbering, NUMBERINGS, d.numbering),
    sceneBreak: pick(r.sceneBreak, BREAKS, d.sceneBreak),
    titlePage: bool(r.titlePage, d.titlePage),
    toc: bool(r.toc, d.toc),
    headings: bool(r.headings, d.headings),
    stripNumbers: bool(r.stripNumbers, d.stripNumbers),
    cover: bool(r.cover, d.cover),
    leaveOut: paths(r.leaveOut),
    parts: paths(r.parts),
    copyright: text(r.copyright),
    dedication: text(r.dedication),
    epigraph: text(r.epigraph),
    epigraphBy: text(r.epigraphBy),
    acknowledgements: text(r.acknowledgements),
    about: text(r.about),
  };
}

/** What is written back: only what differs from the defaults (and fields the app does not know), so the file stays short. */
export function bookToSave(b: BookSettings): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(b)) {
    const d = (DEFAULT_BOOK as Record<string, unknown>)[k];
    if (Array.isArray(v) ? v.length === 0 : v === d) continue;
    out[k] = v;
  }
  return out;
}

/** Leaves out the numbers at the start of a note's name: "01 Il faro" → "Il faro". */
export const stripNumber = (name: string) => name.replace(/^\d+[\s.\-_)]+(?=\S)/, "");

// ── words of the book, in its language ──────────────────────────────────────────────────────────────────────

type Lang = "it" | "en" | "de";
const langOf = (lang: string): Lang => (/^it/i.test(lang) ? "it" : /^de/i.test(lang) ? "de" : "en");

const WORDS: Record<Lang, { chapter: string; contents: string; acknowledgements: string; about: string; by: string; words: string }> = {
  it: { chapter: "Capitolo", contents: "Indice", acknowledgements: "Ringraziamenti", about: "L’autore", by: "di", words: "parole" },
  en: { chapter: "Chapter", contents: "Contents", acknowledgements: "Acknowledgements", about: "About the author", by: "by", words: "words" },
  de: { chapter: "Kapitel", contents: "Inhalt", acknowledgements: "Danksagung", about: "Über den Autor", by: "von", words: "Wörter" },
};
export const bookWord = (lang: string, w: keyof (typeof WORDS)["en"]) => WORDS[langOf(lang)][w];

const IT = ["zero", "uno", "due", "tre", "quattro", "cinque", "sei", "sette", "otto", "nove", "dieci", "undici", "dodici", "tredici", "quattordici", "quindici", "sedici", "diciassette", "diciotto", "diciannove"];
const IT10 = ["", "", "venti", "trenta", "quaranta", "cinquanta", "sessanta", "settanta", "ottanta", "novanta"];
const EN = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const EN10 = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const DE = ["null", "eins", "zwei", "drei", "vier", "fünf", "sechs", "sieben", "acht", "neun", "zehn", "elf", "zwölf", "dreizehn", "vierzehn", "fünfzehn", "sechzehn", "siebzehn", "achtzehn", "neunzehn"];
const DE10 = ["", "", "zwanzig", "dreißig", "vierzig", "fünfzig", "sechzig", "siebzig", "achtzig", "neunzig"];

/** A number in words, 1 to 999 (beyond, the digits). */
export function numberWords(n: number, lang: string): string {
  if (!Number.isInteger(n) || n < 1 || n > 999) return String(n);
  const l = langOf(lang);
  const under100 = (x: number): string => {
    if (l === "it") {
      if (x < 20) return IT[x];
      const t = IT10[Math.floor(x / 10)];
      const u = x % 10;
      if (!u) return t;
      // venti + uno → ventuno, venti + otto → ventotto; tre at the end takes its accent: ventitré
      return (u === 1 || u === 8 ? t.slice(0, -1) : t) + (u === 3 ? "tré" : IT[u]);
    }
    if (l === "de") {
      if (x < 20) return DE[x];
      const u = x % 10;
      return u ? `${u === 1 ? "ein" : DE[u]}und${DE10[Math.floor(x / 10)]}` : DE10[Math.floor(x / 10)];
    }
    if (x < 20) return EN[x];
    const u = x % 10;
    return EN10[Math.floor(x / 10)] + (u ? `-${EN[u]}` : "");
  };
  const h = Math.floor(n / 100);
  const rest = n % 100;
  if (!h) return under100(rest);
  if (l === "it") {
    const head = h === 1 ? "cento" : `${IT[h]}cento`;
    if (!rest) return head;
    const r = under100(rest);
    // centottanta: cento drops its o before otto/ottanta
    return (/^ott/.test(r) ? head.slice(0, -1) : head) + r;
  }
  if (l === "de") return `${h === 1 ? "ein" : DE[h]}hundert${rest ? (rest === 1 ? "eins" : under100(rest)) : ""}`;
  return `${EN[h]} hundred${rest ? ` and ${under100(rest)}` : ""}`;
}

/** The label above a chapter's title: "", "3", "Chapter 3", "Capitolo tre". */
export function chapterLabel(n: number, numbering: Numbering, lang: string): string {
  if (numbering === "none") return "";
  if (numbering === "number") return String(n);
  const w = bookWord(lang, "chapter");
  if (numbering === "chapter") return `${w} ${n}`;
  const words = numberWords(n, lang);
  // English capitalises the number ("Chapter Three"); Italian and German keep it as written ("Capitolo tre", "Kapitel drei")
  return `${w} ${langOf(lang) === "en" ? words.replace(/(^|-)\w/g, (c) => c.toUpperCase()) : words}`;
}

/** Words as a manuscript's first page gives them: rounded (to the hundred under 10,000, else to the thousand). */
export function roundedWords(n: number): number {
  if (n <= 0) return 0;
  return n < 10000 ? Math.max(100, Math.round(n / 100) * 100) : Math.round(n / 1000) * 1000;
}
