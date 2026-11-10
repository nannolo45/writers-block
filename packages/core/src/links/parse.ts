/**
 * What a note links to, its headings, its #tags and its properties (Phase 5).
 *
 * One reading of a note, shared by the screen (autocomplete, the Links panel, renames) and by Rust's index
 * (`crates/index/src/parse.rs`), which follows this file line for line. Both are checked against the same fixture
 * files in `tests/fixtures/formats/links/` (PLAN, section 4, rules 7 and 8), so the two can never disagree about
 * where a link is.
 *
 * Rules, as Obsidian reads a note:
 * - nothing inside hidden text (`readers.ts`: the properties block, `%%` and `<!-- -->` comments, Story Planner's
 *   "extra"), a code block or inline code is a link, a heading or a tag;
 * - `[[target]]`, `[[target#heading]]`, `[[target|shown]]`, `![[embed]]`; `[shown](path.md)` and `![](picture.png)`
 *   when the path is not a web address;
 * - a #tag starts after a space or the start of a line and holds letters, digits, `_`, `-` and `/`, at least one of
 *   them not a digit.
 *
 * Offsets are UTF-16 code units (JavaScript's), lines count from 0.
 */
import { hiddenRanges, type Hidden } from "../readers";

export interface Link {
  /** The note or file as written, without `#heading` and `|shown`; for Markdown links, decoded (`%20` → space). */
  target: string;
  /** After `#`: a heading, or `^id` for a block. */
  heading: string | null;
  /** After `|` (wikilinks), or the link's text (Markdown links). */
  shown: string | null;
  embed: boolean;
  kind: "wiki" | "md";
  /** The whole link, `[[` or `[` (or `!`) to the last bracket. */
  from: number;
  to: number;
  line: number;
}

export interface Heading {
  level: number;
  text: string;
  line: number;
  from: number;
}

export interface TagUse {
  /** Without `#`. */
  tag: string;
  from: number;
  to: number;
  line: number;
}

export type PropValue = string | string[];

export interface Parsed {
  links: Link[];
  headings: Heading[];
  tags: TagUse[];
  properties: Record<string, PropValue>;
  /** `aliases` (or `alias`) from the properties, as a list. */
  aliases: string[];
}

/** Code blocks and inline code: never links, headings or tags. Same scan as `readers.ts`, without comments. */
export function codeRanges(text: string, hidden: Hidden[] = hiddenRanges(text)): [number, number][] {
  const out: [number, number][] = [];
  let i = 0;
  let h = 0;
  let lineStart = 0;
  let fence: { mark: string; from: number } | null = null;
  while (i < text.length) {
    // Hidden text is skipped whole (a comment's backticks open nothing).
    while (h < hidden.length && hidden[h].to <= i) h++;
    if (!fence && h < hidden.length && hidden[h].from <= i) {
      i = hidden[h].to;
      lineStart = text.lastIndexOf("\n", i - 1) + 1;
      continue;
    }
    if (i === lineStart) {
      const nl = text.indexOf("\n", i);
      const end = nl < 0 ? text.length : nl;
      const line = text.slice(i, end);
      const f = /^[ \t]{0,3}(`{3,}|~{3,})/.exec(line);
      if (fence) {
        if (f && f[1][0] === fence.mark[0] && f[1].length >= fence.mark.length && line.trim() === f[1]) {
          out.push([fence.from, end]);
          fence = null;
        }
        i = nl < 0 ? text.length : nl + 1;
        lineStart = i;
        continue;
      }
      if (f) {
        fence = { mark: f[1], from: i };
        i = nl < 0 ? text.length : nl + 1;
        lineStart = i;
        continue;
      }
    }
    const c = text[i];
    if (c === "\n") {
      i++;
      lineStart = i;
      continue;
    }
    if (c === "`") {
      let n = 1;
      while (text[i + n] === "`") n++;
      const run = "`".repeat(n);
      const nl = text.indexOf("\n", i);
      const close = text.indexOf(run, i + n);
      if (close >= 0 && (nl < 0 || close < nl)) {
        out.push([i, close + n]);
        i = close + n;
      } else i += n;
      continue;
    }
    i++;
  }
  if (fence) out.push([fence.from, text.length]);
  return out;
}

/** Hidden text and code, merged and in order: where nothing counts. */
export function skipRanges(text: string): [number, number][] {
  const hidden = hiddenRanges(text);
  const all = [...hidden.map((x) => [x.from, x.to] as [number, number]), ...codeRanges(text, hidden)].sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const r of all) {
    const last = out[out.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else out.push([r[0], r[1]]);
  }
  return out;
}

/** The note with every skipped character turned into a space (line breaks kept): offsets and lines stay the same. */
export function maskedText(text: string, skip: [number, number][] = skipRanges(text)): string {
  let out = "";
  let at = 0;
  for (const [a, b] of skip) {
    out += text.slice(at, a) + text.slice(a, b).replace(/[^\n]/g, " ");
    at = b;
  }
  return out + text.slice(at);
}

const WIKI = /(!?)\[\[([^\[\]\n]+?)\]\]/g;
const MD = /(!?)\[([^\[\]\n]*)\]\(([^()\n]+?)\)/g;
const TAG = /(^|[ \t])#([\p{L}\p{N}_\-/]+)/gmu;
const HEADING = /^(#{1,6})[ \t]+(.*?)(?:[ \t]+#+)?[ \t]*\r?$/gm;

/** A Markdown link's path, or null for a web address, a mail link or a link inside the note. */
export function mdTarget(raw: string): string | null {
  let t = raw.trim();
  const title = /^(\S+)\s+["'(].*$/.exec(t);
  if (title && !t.startsWith("<")) t = title[1];
  if (t.startsWith("<") && t.endsWith(">")) t = t.slice(1, -1);
  if (!t || t.startsWith("#") || /^[a-z][a-z0-9+.-]*:/i.test(t)) return null;
  try {
    return decodeURI(t);
  } catch {
    return t;
  }
}

/** A Markdown link's web or mail address (`https://…`, `mailto:…`), or null when it points into the vault. */
export function webAddress(raw: string): string | null {
  let t = raw.trim();
  if (t.startsWith("<") && t.endsWith(">")) t = t.slice(1, -1);
  const title = /^(\S+)\s+["'(].*$/.exec(t);
  if (title) t = title[1];
  return /^(https?:|mailto:|www\.)/i.test(t) ? (/^www\./i.test(t) ? `https://${t}` : t) : null;
}

export interface PictureSize {
  width: number | null;
  height: number | null;
}

/**
 * A picture's size as Obsidian writes it: `![[a.png|300]]`, `![[a.png|300x200]]`, `![[a.png|alt text|300]]`, and in
 * Markdown `![alt|300](a.png)`. `spec` is what follows the name (from `|`), or the Markdown link's text. Anything
 * that is not a size is alt text and gives no size.
 */
export function pictureSize(spec: string | null | undefined): PictureSize {
  const none = { width: null, height: null };
  if (!spec) return none;
  const last = spec.slice(spec.lastIndexOf("|") + 1).trim();
  const m = /^(\d{1,5})(?:\s*x\s*(\d{1,5}))?$/i.exec(last);
  if (!m) return none;
  const width = Number(m[1]) || null;
  const height = m[2] ? Number(m[2]) || null : null;
  return { width, height };
}

function lineStarts(text: string): number[] {
  const out = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) out.push(i + 1);
  return out;
}

function lineOf(starts: number[], at: number): number {
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (starts[mid] <= at) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

export function parseNote(text: string): Parsed {
  const masked = maskedText(text);
  const starts = lineStarts(text);
  const links: Link[] = [];
  const taken: [number, number][] = [];

  for (const m of masked.matchAll(WIKI)) {
    const from = m.index!;
    const to = from + m[0].length;
    const inner = text.slice(from + m[1].length + 2, to - 2);
    const bar = inner.indexOf("|");
    const left = bar >= 0 ? inner.slice(0, bar) : inner;
    const hash = left.indexOf("#");
    const target = (hash >= 0 ? left.slice(0, hash) : left).trim();
    const heading = hash >= 0 ? left.slice(hash + 1).trim() : null;
    links.push({ target, heading: heading || null, shown: bar >= 0 ? inner.slice(bar + 1) : null, embed: m[1] === "!", kind: "wiki", from, to, line: lineOf(starts, from) });
    taken.push([from, to]);
  }
  for (const m of masked.matchAll(MD)) {
    const from = m.index!;
    const to = from + m[0].length;
    if (taken.some(([a, b]) => from < b && to > a)) continue;
    const raw = mdTarget(text.slice(to - 1 - m[3].length, to - 1));
    if (raw === null) continue;
    const hash = raw.indexOf("#");
    links.push({
      target: hash >= 0 ? raw.slice(0, hash) : raw,
      heading: hash >= 0 ? raw.slice(hash + 1) || null : null,
      shown: text.slice(from + m[1].length + 1, from + m[1].length + 1 + m[2].length),
      embed: m[1] === "!",
      kind: "md",
      from,
      to,
      line: lineOf(starts, from),
    });
    taken.push([from, to]);
  }
  links.sort((a, b) => a.from - b.from);

  const tags: TagUse[] = [];
  for (const m of masked.matchAll(TAG)) {
    const from = m.index! + m[1].length;
    const tag = m[2].replace(/[/-]+$/, "");
    if (!tag || /^\d+$/.test(tag)) continue;
    if (taken.some(([a, b]) => from < b && from >= a)) continue;
    tags.push({ tag, from, to: from + 1 + tag.length, line: lineOf(starts, from) });
  }

  const headings: Heading[] = [];
  for (const m of masked.matchAll(HEADING)) {
    const from = m.index!;
    const t = text.slice(from + m[1].length, from + m[0].length).replace(/\r$/, "").replace(/^[ \t]+/, "").replace(/(?:[ \t]+#+)?[ \t]*$/, "");
    if (!t) continue;
    headings.push({ level: m[1].length, text: t, line: lineOf(starts, from), from });
  }

  const properties = readProperties(text);
  const al = properties.aliases ?? properties.alias;
  const aliases = (Array.isArray(al) ? al : al ? [al] : []).map((a) => a.trim()).filter(Boolean);
  return { links, headings, tags, properties, aliases };
}

function unquote(s: string): string {
  s = s.trim();
  if (s.length >= 2 && ((s[0] === '"' && s.endsWith('"')) || (s[0] === "'" && s.endsWith("'")))) return s.slice(1, -1);
  return s;
}

/** The properties block as simple YAML: `key: value`, `key: [a, b]`, and `key:` followed by `- item` lines. */
export function readProperties(text: string): Record<string, PropValue> {
  const out: Record<string, PropValue> = {};
  const h = hiddenRanges(text)[0];
  if (!h || h.kind !== "properties") return out;
  const all = text.slice(0, h.to).split(/\r?\n/);
  const close = all.findIndex((l, i) => i > 0 && /^---[ \t]*$/.test(l));
  const lines = all.slice(1, close < 0 ? all.length : close);
  let key: string | null = null;
  for (const line of lines) {
    const item = /^\s+-\s*(.*)$/.exec(line) ?? /^-\s+(.*)$/.exec(line);
    if (item && key) {
      const cur = out[key];
      const v = unquote(item[1]);
      if (v) out[key] = Array.isArray(cur) ? [...cur, v] : cur ? [cur, v] : [v];
      continue;
    }
    const kv = /^([^:\s#][^:]*):[ \t]*(.*)$/.exec(line);
    if (!kv) continue;
    key = kv[1].trim();
    const v = kv[2].trim();
    if (v.startsWith("[") && v.endsWith("]")) out[key] = v.slice(1, -1).split(",").map(unquote).filter(Boolean);
    else out[key] = unquote(v);
  }
  return out;
}
