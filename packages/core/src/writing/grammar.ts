/**
 * Grammar checks that work without any online service. They are rules of thumb for English, Italian and German:
 * they catch the usual slips and notice when a passage changes tense, but they are not a full grammar engine.
 */
import { mask } from "./words";

export type Kind = "spelling" | "repeat" | "forms" | "tense" | "spacing";

export const KINDS: { id: Kind; label: string; grammar: boolean }[] = [
  { id: "spelling", label: "Spelling", grammar: false },
  { id: "repeat", label: "Repeated words", grammar: true },
  { id: "forms", label: "Wrong word forms", grammar: true },
  { id: "tense", label: "Tense consistency", grammar: true },
  { id: "spacing", label: "Spacing and capitals", grammar: true },
];

export interface Issue {
  kind: Kind;
  line: number;
  from: number;
  to: number;
  text: string; // what is there now
  msg: string;
  fix?: string; // what to put instead
  word?: string; // spelling: the word
  start?: boolean; // spelling: at the start of a sentence
}

export type Lang = "en" | "it" | "de";
export const SUPPORTED: Lang[] = ["en", "it", "de"];
export const baseOf = (code: string): Lang | null => {
  const b = code.split("-")[0] as Lang;
  return SUPPORTED.includes(b) ? b : null;
};

/** Asks whether a word exists in the dictionary of a language (null: no dictionary is ready). */
export type Has = (lang: Lang, word: string) => boolean | null;

const set = (s: string) => new Set(s.split(/\s+/).filter(Boolean));

// ---------- which language is a passage in ----------

const MARK: Record<Lang, Set<string>> = {
  en: set("the and of to in that is it was for with as on are this have not but they you he she his her at by from or be were had which there their what an we"),
  it: set("il lo la le gli di che e è un una per con non sono ha hanno come più ma anche del della dei delle nel nella in si mi ti ci era erano questo quella loro se"),
  de: set("der die das und ist nicht ein eine zu den dem mit von sich auf für auch es war wie er sie wir ich sind aber oder wenn dass noch nach bei"),
};

export function langOf(text: string, allowed: Lang[]): Lang | null {
  if (!allowed.length) return null;
  if (allowed.length === 1) return allowed[0];
  const words = text.toLowerCase().match(/[\p{L}']+/gu) ?? [];
  let best: Lang | null = null;
  let top = 0;
  for (const l of allowed) {
    let n = 0;
    for (const w of words) if (MARK[l].has(w)) n++;
    if (n > top) {
      top = n;
      best = l;
    }
  }
  return best ?? allowed[0];
}

// ---------- repeated words, word forms, spacing ----------

const ALLOWED_TWICE = set("had that no ha bye very so");

function repeats(line: string, text: string, n: number, out: Issue[]) {
  const re = /(?<![\p{L}\p{N}'’-])(\p{L}{1,})(\s+)\1(?![\p{L}\p{N}'’-])/giu;
  for (const m of text.matchAll(re)) {
    if (ALLOWED_TWICE.has(m[1].toLowerCase())) continue;
    const at = m.index!;
    const from = at + m[1].length;
    const to = at + m[0].length;
    out.push({ kind: "repeat", line: n, from, to, text: line.slice(at, to), msg: `“${m[1]}” twice in a row`, fix: "" });
  }
}

interface FormRule {
  re: RegExp;
  fix: (m: RegExpMatchArray) => string;
  msg: (m: RegExpMatchArray) => string;
}

const caseLike = (from: string, to: string) => (from[0] !== from[0].toLowerCase() ? to[0].toUpperCase() + to.slice(1) : to);

const CONS_U = /^(uni(?![nmd])|use|usu|uti|uro|uran|eu|one|once|ubiq|uk|ukr|ugand)/;
const VOWEL_H = /^(hour|honest|heir|honou?r)/;

/** “a” before a vowel sound and “an” before a consonant sound. */
function articles(line: string, text: string, n: number, out: Issue[]) {
  for (const m of text.matchAll(/(?<![\p{L}'’-])(a|an)(\s+)(\p{L}[\p{L}'’-]*)/giu)) {
    const next = m[3];
    if (next.length > 1 && next === next.toUpperCase()) continue; // an FBI agent, a UFO
    const lo = next.toLowerCase();
    const vowel = (/^[aeiou]/.test(lo) && !CONS_U.test(lo)) || VOWEL_H.test(lo);
    const isA = m[1].toLowerCase() === "a";
    if (isA === !vowel) continue;
    const art = vowel ? "an" : "a";
    const fix = (m[1][0] === m[1][0].toUpperCase() ? art[0].toUpperCase() + art.slice(1) : art) + m[2] + next;
    out.push({ kind: "forms", line: n, from: m.index!, to: m.index! + m[0].length, text: line.slice(m.index!, m.index! + m[0].length), msg: vowel ? `“an ${next}”, not “a ${next}”` : `“a ${next}”, not “an ${next}”`, fix });
  }
}

/** A pattern that ends at letter edges (the plain \\b does not know è or ò). */
const W = (src: string) => new RegExp(`(?<![\\p{L}'’])(?:${src})(?![\\p{L}])`, "giu");

const FORMS: Record<Lang, FormRule[]> = {
  en: [
    { re: /\b(could|should|would|must|might)\s+of\b/gi, fix: (m) => `${m[1]} have`, msg: (m) => `“${m[1]} of” should be “${m[1]} have”` },
    { re: /\b(he|she|it)\s+(don't|dont)\b/gi, fix: (m) => `${m[1]} doesn't`, msg: () => "he/she/it takes “doesn't”" },
    { re: /\b(he|she|it)\s+have\b/gi, fix: (m) => `${m[1]} has`, msg: () => "he/she/it takes “has”" },
    { re: /\b(he|she|it)\s+are\b/gi, fix: (m) => `${m[1]} is`, msg: () => "he/she/it takes “is”" },
    { re: /\b(they|we|you)\s+was\b/gi, fix: (m) => `${m[1]} were`, msg: () => "this takes “were”" },
    { re: /\b(they|we)\s+is\b/gi, fix: (m) => `${m[1]} are`, msg: () => "this takes “are”" },
    { re: /\b(they|we|you)\s+has\b/gi, fix: (m) => `${m[1]} have`, msg: () => "this takes “have”" },
    { re: /\bI\s+(is|are)\b/g, fix: () => "I am", msg: () => "“I” takes “am”" },
    { re: /\bI\s+has\b/g, fix: () => "I have", msg: () => "“I” takes “have”" },
    { re: /\balot\b/gi, fix: (m) => caseLike(m[0], "a lot"), msg: () => "“a lot” is two words" },
  ],
  it: [
    { re: W("qual'è"), fix: (m) => caseLike(m[0], "qual è"), msg: () => "“qual è” has no apostrophe" },
    { re: W("un\\s+pò|un\\s+po(?!')"), fix: (m) => caseLike(m[0], "un po'"), msg: () => "“un po'” (short for poco)" },
    { re: W("(perch|finch|bench|affinch|poich|cosicch|nonostante\\s*ch)è"), fix: (m) => m[0].slice(0, -1) + "é", msg: () => "this takes the acute accent (é)" },
    { re: W("sopratutto"), fix: (m) => caseLike(m[0], "soprattutto"), msg: () => "“soprattutto” has a double t" },
    { re: W("daccordo"), fix: (m) => caseLike(m[0], "d'accordo"), msg: () => "“d'accordo”" },
    { re: W("un'(\\p{L}*o)"), fix: (m) => `un ${m[1]}`, msg: () => "masculine words take “un” without apostrophe" },
    { re: W("(a\\s+(?:me|te|lui|lei|noi|voi|loro))\\s+(mi|ti|gli|le|ci|vi)"), fix: (m) => m[1], msg: () => "the pronoun is doubled" },
    { re: W("(\\p{L}+)\\s+e'(?=\\s|[.,;:!?]|$)"), fix: (m) => `${m[1]} è`, msg: () => "“è” takes a grave accent, not an apostrophe" },
  ],
  de: [
    { re: /\bich\s+(ist|bist|sind)\b/gi, fix: (m) => caseLike(m[0], "ich bin"), msg: () => "“ich” takes “bin”" },
    { re: /\bdu\s+(bin|ist|sind)\b/gi, fix: (m) => caseLike(m[0], "du bist"), msg: () => "“du” takes “bist”" },
    { re: /\b(er|es)\s+(bin|bist|sind)\b/gi, fix: (m) => `${m[1]} ist`, msg: () => "this takes “ist”" },
    { re: /\bwir\s+(bin|bist|ist)\b/gi, fix: (m) => caseLike(m[0], "wir sind"), msg: () => "“wir” takes “sind”" },
    { re: /\bihr\s+(bin|bist|ist|sind)\b/gi, fix: (m) => caseLike(m[0], "ihr seid"), msg: () => "“ihr” takes “seid”" },
    { re: /\bich\s+(hat|hast|haben)\b/gi, fix: (m) => caseLike(m[0], "ich habe"), msg: () => "“ich” takes “habe”" },
    { re: /\bdu\s+(habe|hat|haben)\b/gi, fix: (m) => caseLike(m[0], "du hast"), msg: () => "“du” takes “hast”" },
    { re: /\b(er|es)\s+(habe|hast|haben)\b/gi, fix: (m) => `${m[1]} hat`, msg: () => "this takes “hat”" },
    { re: /\bwir\s+(habe|hast|hat)\b/gi, fix: (m) => caseLike(m[0], "wir haben"), msg: () => "“wir” takes “haben”" },
  ],
};

function forms(line: string, text: string, n: number, lang: Lang, out: Issue[]) {
  for (const r of FORMS[lang]) {
    for (const m of text.matchAll(r.re)) {
      const at = m.index!;
      const fix = r.fix(m);
      out.push({ kind: "forms", line: n, from: at, to: at + m[0].length, text: line.slice(at, at + m[0].length), msg: r.msg(m), fix });
    }
  }
}

const ABBR = set("etc vs eg ie ecc ca bzw usw sig dott ing avv prof mr mrs ms dr st no nr vol fig cfr pag");

function spacing(line: string, text: string, n: number, out: Issue[]) {
  if (/^\s*\|/.test(line)) return; // tables
  for (const m of text.matchAll(/(?<=\S)( {2,})(?=\S)/g)) {
    const at = m.index!;
    out.push({ kind: "spacing", line: n, from: at, to: at + m[1].length, text: m[1], msg: "more than one space", fix: " " });
  }
  for (const m of text.matchAll(/(?<=\p{L}) +([,;.!?])(?![\p{L}\p{N}.])/gu)) {
    const at = m.index!;
    out.push({ kind: "spacing", line: n, from: at, to: at + m[0].length, text: m[0], msg: "space before punctuation", fix: m[1] });
  }
  for (const m of text.matchAll(/(?<=\p{L}{2}),(?=\p{L})/gu)) {
    const at = m.index!;
    out.push({ kind: "spacing", line: n, from: at, to: at + 1, text: ",", msg: "space missing after comma", fix: ", " });
  }
  for (const m of text.matchAll(/(\p{L}{3,})([.!?]) +(\p{Ll})/gu)) {
    if (ABBR.has(m[1].toLowerCase())) continue;
    const cap = m[3].toUpperCase();
    const pos = text.indexOf(m[3], m.index! + m[1].length + m[2].length);
    out.push({ kind: "spacing", line: n, from: pos, to: pos + 1, text: m[3], msg: "a sentence starts with a capital", fix: cap });
  }
}

// ---------- tense ----------

type Tense = "past" | "present";

const PAST: Record<Lang, Set<string>> = {
  en: set("was were had did went said came saw took made got gave found thought told knew felt left kept began ran stood sat heard held brought bought sent spoke wrote read? met lost paid sold fell grew threw drew wore woke rose turned? stopped?".replace(/[?]/g, "")),
  it: set("era erano ero eri eravamo eravate aveva avevano avevo avevi avevamo faceva facevano dicevo diceva dicevano andava andavano veniva venivano vedeva vedevano sapeva sapevano poteva potevano voleva volevano doveva dovevano stava stavano fu furono fui ebbe ebbero disse dissero fece fecero vide videro venne vennero prese presero mise misero volle vollero seppe seppero rimase rimasero scrisse lesse chiese rispose diede stette tenne pose vissi visse"),
  de: set("war waren warst wart hatte hatten hattest hattet wurde wurden ging gingen kam kamen sagte sagten sah sahen nahm nahmen gab gaben fand fanden dachte dachten wusste wussten konnte konnten wollte wollten musste mussten sollte sollten durfte durften stand standen lief liefen blieb blieben hielt hielten brachte brachten schrieb las sprach trug zog fiel fuhr lag saß aß trank"),
};
const PRESENT: Record<Lang, Set<string>> = {
  en: set("is are am has does goes says comes sees takes makes gets gives finds thinks tells knows feels leaves keeps begins runs stands sits hears holds brings buys sends speaks writes reads meets loses pays sells falls grows throws draws wears wakes rises turns stops"),
  it: set("è sono sei siamo siete ha hai hanno ho abbiamo avete fa fanno dice dicono va vanno vado vai viene vengono vedo vede vedono sa sanno può possono vuole vogliono deve devono sta stanno c'è"),
  de: set("ist bin bist sind hat hast habe geht kommt sagt sieht nimmt gibt findet denkt weiß weiss kann will muss soll darf steht läuft bleibt hält macht fragt antwortet schreibt liest spricht trägt zieht fällt fährt liegt sitzt isst trinkt"),
};

const NOT_ADJ_PREV = set("the a an his her their my our its this that these those very so too more most have has had is are am was were be been being get gets got to will would can could should may might must not");
const IT_PERF_AUX = set("ho hai ha abbiamo avete hanno sono sei è siamo siete");
const DE_PERF_AUX = set("hat hast habe habt haben ist bin bist sind seid");

const IRREG_PAST_EN: Record<string, string> = {
  is: "was", are: "were", am: "was", has: "had", have: "had", does: "did", do: "did", goes: "went", says: "said", comes: "came", sees: "saw",
  takes: "took", makes: "made", gets: "got", gives: "gave", finds: "found", thinks: "thought", tells: "told", knows: "knew", feels: "felt",
  leaves: "left", keeps: "kept", begins: "began", runs: "ran", stands: "stood", sits: "sat", hears: "heard", holds: "held", brings: "brought",
  buys: "bought", sends: "sent", speaks: "spoke", writes: "wrote", meets: "met", loses: "lost", pays: "paid", sells: "sold", falls: "fell",
  grows: "grew", throws: "threw", draws: "drew", wears: "wore", wakes: "woke", rises: "rose",
};

const VOWEL = /[aeiou]/;
function pastOfEn(base: string): string | null {
  if (base.length < 3) return null;
  if (/[^aeiou]y$/.test(base)) return base.slice(0, -1) + "ied";
  if (base.endsWith("e")) return base + "d";
  if (/[^aeiou][aeiou][bdgmnprt]$/.test(base) && base.length <= 4 && VOWEL.test(base[1])) return base + base[base.length - 1] + "ed";
  if (/(ss|sh|ch|x|z|w|l|ll|y)$/.test(base) || /[aeiou]{2}[^aeiou]$/.test(base) || base.length > 4) return base + "ed";
  return null;
}

interface Tok {
  w: string;
  raw: string;
  from: number;
  to: number;
}
interface Cue {
  tense: Tense;
  tok: Tok;
  fix?: string;
}

/** Does `-ed` word come from a real verb? */
function edVerb(w: string, has: (x: string) => boolean | null): boolean {
  if (!/^\p{L}{4,}ed$/u.test(w)) return false;
  const stem = w.slice(0, -2);
  const tries = [stem, stem + "e"];
  if (stem.length > 3 && stem[stem.length - 1] === stem[stem.length - 2]) tries.push(stem.slice(0, -1));
  if (/i$/.test(stem)) tries.push(stem.slice(0, -1) + "y");
  let known: boolean | null = null;
  for (const t of tries) {
    const r = has(t);
    if (r === true) return true;
    if (r !== null) known = false;
  }
  return known === null; // no dictionary: accept
}

function cuesOf(toks: Tok[], lang: Lang, hasWord: (w: string) => boolean | null): Cue[] {
  const out: Cue[] = [];
  let seenS = false;
  const get = (i: number) => toks[i]?.w ?? "";
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    const w = t.w;
    const first = i === 0;
    if (lang === "en") {
      if (PAST.en.has(w)) out.push({ tense: "past", tok: t });
      else if (PRESENT.en.has(w) && (seenS = true)) out.push({ tense: "present", tok: t, fix: IRREG_PAST_EN[w] ? caseLike(t.raw, IRREG_PAST_EN[w]) : undefined });
      else if (/^(have|do)$/.test(w) && /^(i|we|you|they)$/.test(get(i - 1))) out.push({ tense: "present", tok: t, fix: IRREG_PAST_EN[w] });
      else if (w.endsWith("ed") && !NOT_ADJ_PREV.has(get(i - 1)) && edVerb(w, hasWord)) out.push({ tense: "past", tok: t });
      else if ((/^(he|she|it)$/.test(get(i - 1)) || (seenS && /^(and|then)$/.test(get(i - 1)))) && /^\p{L}{3,}s$/u.test(w) && !/(ss|us|is)$/.test(w) && !/^(was|has|does|his|this|always|perhaps|sometimes|its|yes)$/.test(w)) {
        const base = w.endsWith("ies") ? w.slice(0, -3) + "y" : /(sh|ch|x|z|o)es$/.test(w) ? w.slice(0, -2) : w.slice(0, -1);
        if (hasWord(base) !== false) {
          seenS = true;
          const p = pastOfEn(base);
          out.push({ tense: "present", tok: t, fix: p && hasWord(p) !== false ? caseLike(t.raw, p) : undefined });
        }
      }
    } else if (lang === "it") {
      if (PAST.it.has(w)) out.push({ tense: "past", tok: t });
      else if (IT_PERF_AUX.has(w) && /(?:at|ut|it)[oaie]$|^(stato|stata|fatto|detto|visto|preso|messo|scritto|letto|chiesto|risposto|aperto|chiuso|perso|rimasto|morto|nato|venuto)$/.test(get(i + 1))) out.push({ tense: "past", tok: toks[i] });
      else if (PRESENT.it.has(w)) out.push({ tense: "present", tok: t });
      else if (/^(\p{L}{3,})(ava|avano|eva|evano|avi|evi)$/u.test(w) && w.length >= 6) {
        const m = /^(\p{L}{3,})(ava|avano|eva|evano|avi|evi)$/u.exec(w)!;
        const inf = m[2][0] === "a" ? "are" : "ere";
        const ok = hasWord(m[1] + inf);
        if (ok !== false && !(ok === null && /^(nuova|brava|prova|cava|lava)/.test(w))) out.push({ tense: "past", tok: t });
      } else if (/^(\p{L}{2,})(arono|erono|irono|ò)$/u.test(w)) {
        const m = /^(\p{L}{2,})(arono|erono|irono|ò)$/u.exec(w)!;
        if (m[2] === "ò") {
          if (/^(ci|per|può|pu|gi)ò?$/.test(w) || /^(ciò|però|perciò|può|oibò)$/.test(w)) continue;
          const ok = hasWord(m[1] + "are");
          if (ok === true) out.push({ tense: "past", tok: t });
        } else {
          const ok = hasWord(m[1] + (m[2] === "arono" ? "are" : m[2] === "erono" ? "ere" : "ire"));
          if (ok !== false) out.push({ tense: "past", tok: t });
        }
      } else if (/^\p{L}{3,}(isce|iscono)$/u.test(w)) out.push({ tense: "present", tok: t });
    } else {
      if (PAST.de.has(w) && !first) out.push({ tense: "past", tok: t });
      else if (PAST.de.has(w)) out.push({ tense: "past", tok: t });
      else if (DE_PERF_AUX.has(w) && toks.slice(i + 1).some((x) => /^ge\p{L}{2,}(t|en)$/u.test(x.w) || /^\p{L}+ge\p{L}{2,}(t|en)$/u.test(x.w))) out.push({ tense: "past", tok: t });
      else if (PRESENT.de.has(w)) out.push({ tense: "present", tok: t });
      else if (/^\p{L}{3,}(te|ten)$/u.test(w) && t.raw[0] === t.raw[0].toLowerCase() && !first) {
        const stem = w.replace(/(te|ten)$/, "");
        const a = hasWord(stem + "en");
        const b = hasWord(stem + "n");
        if (a === true || b === true) out.push({ tense: "past", tok: t });
      }
    }
  }
  return out;
}

const QUOTES = /"[^"\n]*"|“[^”\n]*”|«[^»\n]*»|„[^“”\n]*[“”]|‘[^’\n]*’(?=\s|[.,;:!?]|$)/g;

export interface TenseLine {
  n: number;
  text: string; // raw line
}

/** Look through one scene (a run of prose lines) for sentences that are in a different tense from the rest. */
export function tenseIn(lines: TenseLine[], allowed: Lang[], has: Has): Issue[] {
  const text = lines.map((l) => l.text).join(" ");
  const lang = langOf(text, allowed);
  if (!lang) return [];
  const hasWord = (w: string) => has(lang, w);
  interface Sent {
    n: number;
    tense: Tense;
    cues: Cue[];
    line: string;
  }
  const sents: Sent[] = [];
  for (const l of lines) {
    const m = mask(l.text).replace(QUOTES, (q) => " ".repeat(q.length));
    for (const s of m.matchAll(/[^.!?…]+[.!?…]*/g)) {
      const base = s.index!;
      const toks: Tok[] = [];
      for (const w of s[0].matchAll(/[\p{L}\p{M}]+(?:['’][\p{L}\p{M}]+)?/gu)) toks.push({ raw: w[0], w: w[0].toLowerCase().replace(/’/g, "'"), from: base + w.index!, to: base + w.index! + w[0].length });
      if (toks.length < 3) continue;
      const cues = cuesOf(toks, lang, hasWord);
      const past = cues.filter((c) => c.tense === "past").length;
      const pres = cues.length - past;
      if (past && pres) continue; // both in one sentence: leave it
      if (!cues.length) continue;
      sents.push({ n: l.n, tense: past ? "past" : "present", cues, line: l.text });
    }
  }
  const nPast = sents.filter((s) => s.tense === "past").length;
  const nPres = sents.length - nPast;
  if (sents.length < 5) return [];
  const main: Tense = nPast >= nPres ? "past" : "present";
  const share = Math.max(nPast, nPres) / sents.length;
  if (share < 0.75) return [];
  const out: Issue[] = [];
  for (const s of sents) {
    if (s.tense === main) continue;
    for (const c of s.cues) {
      const fix = main === "past" && lang === "en" ? c.fix : undefined;
      out.push({
        kind: "tense",
        line: s.n,
        from: c.tok.from,
        to: c.tok.to,
        text: s.line.slice(c.tok.from, c.tok.to),
        msg: main === "past" ? "this is in the present, but the passage is in the past" : "this is in the past, but the passage is in the present",
        fix,
      });
    }
  }
  return out;
}

/** Repeated words, wrong forms and spacing for one line. */
export function lineChecks(line: string, n: number, lang: Lang | null, kinds: Set<Kind>, out: Issue[]) {
  const text = mask(line);
  if (kinds.has("repeat")) repeats(line, text, n, out);
  if (kinds.has("forms") && lang) {
    forms(line, text, n, lang, out);
    if (lang === "en") articles(line, text, n, out);
  }
  if (kinds.has("spacing")) spacing(line, text, n, out);
}
