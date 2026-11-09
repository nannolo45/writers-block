// "Check my note" (carried over from Spelling and Dictionary's checker.ts): spelling, repeated words, wrong word
// forms, tense, spacing. The plugin read Obsidian's editor; here the check reads plain text and asks the speller
// (Rust, `wb-spell`) in batches, so it runs the same in the app, in tests and in a Web Worker.
//
// What is checked is what readers see (core/readers): properties, hidden %% and <!-- --> text, Story Planner's
// marks and everything below "sp:extra" are blanked first, keeping every position where it is.
import { hiddenRanges } from "../readers";
import { baseOf, langOf, lineChecks, tenseIn, type Issue, type Kind, type Lang, type TenseLine } from "./grammar";
import { proseLines, wordsIn, type Rules } from "./words";

export interface Speller {
  /** One answer per word: right in at least one of the languages. */
  check(words: string[], langs: string[]): Promise<boolean[]>;
}

const HEADING = /^\s{0,3}#{1,6}\s/;
const RULE = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const LIST = /^\s*([-*+]|\d+[.)])\s/;

/** The text with everything readers never see turned into spaces (line breaks kept), so positions stay right. */
export function readerMask(text: string): string {
  let out = "";
  let at = 0;
  for (const h of hiddenRanges(text)) {
    out += text.slice(at, h.from) + text.slice(h.from, h.to).replace(/[^\n]/g, " ");
    at = h.to;
  }
  return out + text.slice(at);
}

/** Which languages of the note have grammar rules. */
export function grammarLangs(langs: string[]): Lang[] {
  const out: Lang[] = [];
  for (const c of langs) {
    const b = baseOf(c);
    if (b && !out.includes(b)) out.push(b);
  }
  return out;
}

/** A speller that remembers its answers; `personal` words are always right. */
export class CachedSpeller {
  private memo = new Map<string, boolean>();
  constructor(
    private inner: Speller,
    public personal: Set<string> = new Set(),
  ) {}
  private key = (w: string, langs: string[]) => langs.join(",") + "|" + w;
  isPersonal(w: string) {
    return this.personal.has(w.toLowerCase().replace(/’/g, "'"));
  }
  /** The answer if known now (personal words, or asked before); undefined if not asked yet. */
  known(w: string, langs: string[]): boolean | undefined {
    if (this.isPersonal(w)) return true;
    return this.memo.get(this.key(w, langs));
  }
  async check(words: string[], langs: string[]): Promise<boolean[]> {
    const ask = [...new Set(words.filter((w) => this.known(w, langs) === undefined))];
    if (ask.length) {
      const got = await this.inner.check(ask, langs);
      if (this.memo.size > 60000) this.memo.clear();
      ask.forEach((w, i) => this.memo.set(this.key(w, langs), got[i] ?? true));
    }
    return words.map((w) => this.known(w, langs) ?? true);
  }
  forget() {
    this.memo.clear();
  }
}

export interface CheckOptions {
  kinds: Kind[];
  langs: string[];
  rules: Rules;
  speller: CachedSpeller;
  /** Told how far the check is (0–1); the check pauses between slices so the screen never freezes. */
  progress?: (done: number) => void;
}

const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

/** Every issue in a note, in order. */
export async function checkText(raw: string, o: CheckOptions): Promise<Issue[]> {
  const want = new Set(o.kinds);
  const lines = readerMask(raw).split("\n");
  const prose = proseLines(raw.split("\n"));
  const gl = grammarLangs(o.langs);
  const out: Issue[] = [];
  let t0 = Date.now();
  const slice = async (i: number) => {
    if (Date.now() - t0 > 12) {
      o.progress?.(i / Math.max(1, lines.length));
      await breathe();
      t0 = Date.now();
    }
  };

  // The language of each line comes from its paragraph.
  const lineLang: (Lang | null)[] = new Array(lines.length).fill(null);
  if (gl.length) {
    let i = 0;
    while (i < lines.length) {
      if (!prose[i] || !lines[i].trim()) {
        i++;
        continue;
      }
      let j = i;
      while (j < lines.length && prose[j] && lines[j].trim()) j++;
      const l = langOf(lines.slice(i, j).join(" "), gl);
      for (let k = i; k < j; k++) lineLang[k] = l;
      i = j;
    }
  }

  // Spelling: every word asked at once.
  if (want.has("spelling")) {
    const found: { i: number; w: ReturnType<typeof wordsIn>[number] }[] = [];
    for (let i = 0; i < lines.length; i++) if (prose[i]) for (const w of wordsIn(lines[i], o.rules)) found.push({ i, w });
    const ok = await o.speller.check(
      found.map((f) => f.w.word),
      o.langs,
    );
    found.forEach((f, k) => {
      if (ok[k]) return;
      const line = lines[f.i];
      const before = line.slice(0, f.w.from).trimEnd();
      out.push({
        kind: "spelling",
        line: f.i,
        from: f.w.from,
        to: f.w.to,
        text: f.w.word,
        word: f.w.word,
        msg: "not in the dictionary",
        start: !before || /[.!?…:]["”»')]*$/.test(before) || /^(#+|[-*+>]|\d+[.)])$/.test(before),
      });
    });
  }

  for (let i = 0; i < lines.length; i++) {
    await slice(i);
    if (prose[i] && (want.has("repeat") || want.has("forms") || want.has("spacing"))) lineChecks(lines[i], i, lineLang[i], want, out);
  }

  if (want.has("tense") && gl.length) {
    // The tense rules ask the dictionary about words; ask them all first, per language, then answer from memory.
    const words = new Set<string>();
    for (let i = 0; i < lines.length; i++) if (prose[i]) for (const m of lines[i].matchAll(/[\p{L}\p{M}]+/gu)) words.add(m[0].toLowerCase());
    const list = [...words];
    const per = new Map<Lang, Map<string, boolean>>();
    for (const l of gl) {
      const codes = o.langs.filter((c) => baseOf(c) === l);
      const ans = await o.speller.check(list, codes);
      per.set(l, new Map(list.map((w, k) => [w, ans[k]])));
    }
    const has = (l: Lang, w: string) => per.get(l)?.get(w.toLowerCase()) ?? null;
    let scene: TenseLine[] = [];
    const flush = () => {
      if (scene.length) out.push(...tenseIn(scene, gl, has));
      scene = [];
    };
    for (let i = 0; i < lines.length; i++) {
      await slice(i);
      const l = lines[i];
      if (!prose[i] || HEADING.test(l) || RULE.test(l)) {
        if (prose[i]) flush();
        continue;
      }
      if (!l.trim() || LIST.test(l) || /^\s*[|>]/.test(l)) continue;
      scene.push({ n: i, text: l });
    }
    flush();
  }
  o.progress?.(1);
  out.sort((a, b) => a.line - b.line || a.from - b.from);
  return out;
}

/** Where an issue sits in the whole text. */
export function offsetOf(text: string, x: Issue): { from: number; to: number } {
  let at = 0;
  for (let n = 0; n < x.line; n++) {
    const nl = text.indexOf("\n", at);
    if (nl < 0) break;
    at = nl + 1;
  }
  return { from: at + x.from, to: at + x.to };
}

/** The changes to make for issues with a fix, back to front and never overlapping, as {from, to, insert}. */
export function fixesOf(text: string, issues: Issue[]): { from: number; to: number; insert: string }[] {
  const todo = issues
    .filter((x) => x.fix !== undefined)
    .map((x) => ({ ...offsetOf(text, x), insert: x.fix! }))
    .sort((a, b) => a.from - b.from);
  const out: { from: number; to: number; insert: string }[] = [];
  let end = -1;
  for (const c of todo) {
    if (c.from < end) continue;
    out.push(c);
    end = c.to;
  }
  return out;
}

/** The text with the fixes made. */
export function applyFixes(text: string, issues: Issue[]): string {
  let out = text;
  for (const c of fixesOf(text, issues).reverse()) out = out.slice(0, c.from) + c.insert + out.slice(c.to);
  return out;
}

/** A correction safe to make without asking: only when the slip has one clear answer (from the plugin). */
export function confident(word: string, suggestions: string[], atStart: boolean): string | null {
  if (word[0] !== word[0].toLowerCase() && !atStart) return null; // probably a name
  if (word.length < 3) return null;
  const c = suggestions.slice(0, 4);
  if (c.length === 1) return c[0];
  if (c.length > 1 && c.length <= 3 && word.length >= 5) return c[0];
  return null;
}

// ── languages ───────────────────────────────────────────────────────────────────────────────────────────────

export const LANGUAGES: { code: string; name: string; aliases: string[] }[] = [
  { code: "en", name: "English", aliases: ["en", "en-us", "en-gb", "english", "american english", "british english"] },
  { code: "it", name: "Italiano", aliases: ["it", "italian", "italiano"] },
  { code: "de", name: "Deutsch", aliases: ["de", "german", "deutsch"] },
];
