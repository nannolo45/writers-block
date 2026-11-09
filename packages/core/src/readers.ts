/**
 * What readers see (PLAN, section 4, rule 8): one rule, used everywhere.
 *
 * A note can hold text no reader should see: the properties block at the top, `%% … %%` comments (Obsidian's), HTML
 * comments `<!-- … -->`, Story Planner's block marks (`%% sp:id · Title %%`, comments themselves), crossed-out and
 * set-aside text (hidden in a comment under its mark) and everything below `%% sp:extra … %%`. Word counts, goals,
 * export, spelling, grammar, Submissions' counts and search all go through `hiddenRanges` or `readerText`, so hidden
 * text never reaches a reader or a count. The editor folds the same ranges away in live preview.
 *
 * Before this, each plugin had its own rule: Note Export removed `%%` then `<!-- -->` (so a `<!--` body holding
 * `%%` went wrong), spelling skipped only one-line `%%` comments, Story Planner removed both. Here the note is read
 * once, left to right, the way Obsidian reads it:
 * - a comment opens at the first `%%` or `<!--` and closes at the next `%%` or `-->`; one never closed hides
 *   everything after it, as in Obsidian;
 * - nothing inside a code block or inline code opens a comment.
 */

export type HiddenKind = "properties" | "comment" | "extra";

export interface Hidden {
  from: number;
  to: number;
  kind: HiddenKind;
}

const EXTRA = /^[ \t]*%%[ \t]*sp:extra\b[^\n]*%%[ \t]*$/m;

/** The properties block at the very top (`---` lines), with its last line break. */
function properties(text: string): number {
  if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) return 0;
  const m = /\r?\n---[ \t]*(?:\r?\n|$)/.exec(text.slice(3));
  return m ? 3 + m.index + m[0].length : 0;
}

/** The hidden parts of a note, in order, never overlapping. */
export function hiddenRanges(text: string): Hidden[] {
  const out: Hidden[] = [];
  let i = properties(text);
  if (i > 0) out.push({ from: 0, to: i, kind: "properties" });

  // Story Planner: from its "extra" mark to the end, nothing belongs to the story.
  let end = text.length;
  const extra = EXTRA.exec(text.slice(i));
  if (extra) end = i + extra.index;

  let lineStart = text.lastIndexOf("\n", i - 1) + 1;
  let fence: string | null = null;
  while (i < end) {
    // At the start of a line: code fences.
    if (i === lineStart) {
      const nl = text.indexOf("\n", i);
      const line = text.slice(i, nl < 0 ? text.length : nl);
      const f = /^[ \t]{0,3}(`{3,}|~{3,})/.exec(line);
      if (fence) {
        if (f && f[1][0] === fence[0] && f[1].length >= fence.length && line.trim() === f[1]) fence = null;
        i = nl < 0 ? text.length : nl + 1;
        lineStart = i;
        continue;
      }
      if (f) {
        fence = f[1];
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
      // Inline code: up to the same run of backticks on this line, or just this run if none.
      let n = 1;
      while (text[i + n] === "`") n++;
      const run = "`".repeat(n);
      const nl = text.indexOf("\n", i);
      const close = text.indexOf(run, i + n);
      i = close >= 0 && (nl < 0 || close < nl) ? close + n : i + n;
      continue;
    }
    if (c === "%" && text[i + 1] === "%") {
      const close = text.indexOf("%%", i + 2);
      const to = close < 0 ? text.length : close + 2;
      out.push({ from: i, to, kind: "comment" });
      i = to;
      continue;
    }
    if (c === "<" && text.startsWith("<!--", i)) {
      const close = text.indexOf("-->", i + 4);
      const to = close < 0 ? text.length : close + 3;
      out.push({ from: i, to, kind: "comment" });
      i = to;
      continue;
    }
    i++;
  }
  // A comment that ran to the end of the note may pass the extra mark: it ends there.
  for (const h of out) if (h.to > end && h.kind === "comment" && h.from < end) h.to = Math.max(h.from, end);
  if (end < text.length) out.push({ from: end, to: text.length, kind: "extra" });
  return out.filter((h) => h.to > h.from);
}

/** The note as a reader sees it: hidden parts removed, and lines that held only hidden text removed with them. */
export function readerText(text: string): string {
  const parts: string[] = [];
  let at = 0;
  for (const h of hiddenRanges(text)) {
    parts.push(text.slice(at, h.from));
    at = h.to;
  }
  parts.push(text.slice(at));
  // Lines left empty by a removed mark should not open a gap of several blank lines.
  return parts
    .join("")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const WORD = /[\p{L}\p{M}\p{N}]+(?:['’\-.][\p{L}\p{M}\p{N}]+)*/gu;
const HAS_WORD = /[\p{L}\p{N}]/u;

/** Markdown that is not words: link targets, addresses, images, footnote marks, HTML tags. */
function prose(text: string): string {
  return text
    .replace(/!\[\[[^\]]*\]\]/g, " ") // embeds
    .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, " $2 ") // [[note|shown]] → shown
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ") // images
    .replace(/\[([^\]]*)\]\([^)]*\)/g, " $1 ") // [text](address) → text
    .replace(/(?:https?:\/\/|www\.)\S+/g, " x ") // an address counts as one word
    .replace(/\[\^[^\]]*\]/g, " ") // footnote marks
    .replace(/<[^>\n]+>/g, " "); // html tags
}

export interface Counts {
  words: number;
  /** Characters a reader sees, spaces included, line breaks and Markdown marks not. */
  characters: number;
  /** Paragraphs: runs of text separated by blank lines. */
  paragraphs: number;
}

/** Words, characters and paragraphs as a reader counts them. `text` is the whole note. */
export function counts(text: string): Counts {
  const r = readerText(text);
  return countsOfReaderText(r);
}

/** As `counts`, for text that is already what readers see (a selection taken from `readerText`, say). */
export function countsOfReaderText(r: string): Counts {
  const p = prose(r);
  const words = (p.match(WORD) ?? []).length;
  const plain = p
    .replace(/^[ \t]*(#{1,6}[ \t]+|>[ \t]?|[-*+][ \t]+|\d+[.)][ \t]+)/gm, "") // headings, quotes, lists
    .replace(/(\*\*|__|\*|_|~~|==)/g, "") // emphasis marks
    .replace(/[ \t]+/g, " ")
    .replace(/\n/g, "");
  const paragraphs = r.split(/\n[ \t]*\n/).filter((s) => HAS_WORD.test(s)).length;
  return { words, characters: plain.trim().length, paragraphs };
}

/** Only words, for live counts while typing. */
export function wordCount(text: string): number {
  return counts(text).words;
}
