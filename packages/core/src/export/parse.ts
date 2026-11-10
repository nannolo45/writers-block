// Carried over unchanged from Note Export 1.1.0 (src/parse.ts).
import type { Block, Holder, Inline } from "./model";

/** Same-length blanking, so offsets in the result are offsets in the note. */
function blank(s: string): string {
  return s
    .replace(/%%[\s\S]*?%%/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, " "))
    .replace(/\r/g, " ");
}

interface Line {
  t: string;
  o: number; // offset of t[0] in the note
}

interface Style {
  b?: boolean;
  i?: boolean;
  st?: boolean;
  hl?: boolean;
  href?: string;
}

const PUNCT = /[\\`*_{}\[\]()#+\-.!|>~=<$%&^]/;

export function parseInline(s: string, off: number, style: Style = {}): Inline[] {
  const out: Inline[] = [];
  let buf = "";
  let bufFrom = off;
  const flush = () => {
    if (buf) out.push({ t: "text", s: buf, from: bufFrom, ...style });
    buf = "";
  };
  const add = (ch: string, pos: number) => {
    if (!buf) bufFrom = off + pos;
    buf += ch;
  };
  let i = 0;
  while (i < s.length) {
    const c = s[i];
    const rest = s.slice(i);
    let m: RegExpMatchArray | null;

    if (c === "\\" && i + 1 < s.length && PUNCT.test(s[i + 1])) {
      flush();
      out.push({ t: "text", s: s[i + 1], from: off + i + 1, ...style });
      i += 2;
      continue;
    }
    if (c === "`") {
      const n = rest.match(/^`+/)![0].length;
      const close = s.indexOf("`".repeat(n), i + n);
      if (close > i + n) {
        flush();
        out.push({ t: "text", s: s.slice(i + n, close), from: off + i + n, code: true, ...style });
        i = close + n;
        continue;
      }
    }
    if (c === "!" && (m = rest.match(/^!\[\[([^\]]+)\]\]/))) {
      flush();
      const [target, opt] = m[1].split("|");
      const w = opt && /^\d+/.test(opt.trim()) ? parseInt(opt, 10) : undefined;
      out.push({ t: "img", src: target.split("#")[0].trim(), alt: target.trim(), from: off + i, width: w });
      i += m[0].length;
      continue;
    }
    if (c === "!" && (m = rest.match(/^!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/))) {
      flush();
      let src = m[2];
      try {
        src = decodeURIComponent(src);
      } catch {
        /* keep as written */
      }
      out.push({ t: "img", src, alt: m[1], from: off + i });
      i += m[0].length;
      continue;
    }
    if (c === "[" && (m = rest.match(/^\[\[([^\]]+)\]\]/))) {
      flush();
      const inner = m[1];
      const bar = inner.indexOf("|");
      const target = bar < 0 ? inner : inner.slice(0, bar);
      const shown = bar < 0 ? target.replace(/^#/, "").replace(/#/g, " › ") : inner.slice(bar + 1);
      out.push({ t: "text", s: shown, from: off + i + 2 + (bar < 0 ? 0 : bar + 1), ...style });
      i += m[0].length;
      continue;
    }
    if (c === "[" && (m = rest.match(/^\[((?:[^\[\]]|\[[^\]]*\])*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/))) {
      flush();
      out.push(...parseInline(m[1], off + i + 1, { ...style, href: m[2] }));
      i += m[0].length;
      continue;
    }
    if (c === "<" && (m = rest.match(/^<br\s*\/?>/i))) {
      flush();
      out.push({ t: "br", at: off + i });
      i += m[0].length;
      continue;
    }
    // emphasis
    const span = (tok: string, patch: Style): boolean => {
      if (!rest.startsWith(tok)) return false;
      const after = s[i + tok.length];
      if (after === undefined || /\s/.test(after)) return false;
      if ((tok[0] === "_") && i > 0 && /[A-Za-z0-9]/.test(s[i - 1])) return false;
      let j = i + tok.length;
      for (;;) {
        j = s.indexOf(tok, j);
        if (j < 0) return false;
        if (j > i + tok.length && !/\s/.test(s[j - 1]) && !(tok.length === 1 && (s[j + 1] === tok || s[j - 1] === tok))) break;
        j += 1;
      }
      flush();
      out.push(...parseInline(s.slice(i + tok.length, j), off + i + tok.length, { ...style, ...patch }));
      i = j + tok.length;
      return true;
    };
    if (c === "*" || c === "_") {
      if (span(c.repeat(3), { b: true, i: true }) || span(c.repeat(2), { b: true }) || span(c, { i: true })) continue;
    }
    if (c === "~" && span("~~", { st: true })) continue;
    if (c === "=" && span("==", { hl: true })) continue;
    add(c, i);
    i++;
  }
  flush();
  return out;
}

/** Lines of one paragraph-ish block: each line parsed on its own, joined by line breaks (like Obsidian shows them). */
function inlineLines(lines: Line[]): Inline[] {
  const out: Inline[] = [];
  lines.forEach((l, k) => {
    if (k) out.push({ t: "br", at: lines[k - 1].o + lines[k - 1].t.length });
    const lead = l.t.length - l.t.trimStart().length;
    out.push(...parseInline(l.t.trim(), l.o + lead));
  });
  return out;
}

const HEADING = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const FENCE = /^\s{0,3}(```+|~~~+)\s*([\w+-]*)/;
const HR = /^\s{0,3}([-*_])(\s*\1){2,}\s*$/;
const QUOTE = /^\s{0,3}>/;
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(?:\[( |x|X)\]\s+)?(.*)$/;
const SEPARATOR = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const isBlank = (l: Line) => !l.t.trim();
const startsBlock = (l: Line, next?: Line) =>
  HEADING.test(l.t) || FENCE.test(l.t) || HR.test(l.t) || QUOTE.test(l.t) || ITEM.test(l.t) || (l.t.includes("|") && !!next && SEPARATOR.test(next.t) && next.t.includes("-"));

function splitRow(l: Line): Holder[] {
  const cells: Holder[] = [];
  const t = l.t;
  let start = 0;
  const parts: { s: string; o: number }[] = [];
  for (let i = 0; i <= t.length; i++) {
    if (i === t.length || (t[i] === "|" && t[i - 1] !== "\\")) {
      parts.push({ s: t.slice(start, i), o: l.o + start });
      start = i + 1;
    }
  }
  if (!parts[0].s.trim()) parts.shift();
  if (parts.length && !parts[parts.length - 1].s.trim()) parts.pop();
  for (const p of parts) {
    const lead = p.s.length - p.s.trimStart().length;
    const txt = p.s.trim();
    cells.push({ inl: parseInline(txt, p.o + lead), from: p.o + lead, to: p.o + lead + txt.length });
  }
  return cells;
}

function parseBlocks(lines: Line[]): Block[] {
  const blocks: Block[] = [];
  const indents: number[] = [];
  let i = 0;
  const width = (ws: string) => ws.replace(/\t/g, "    ").length;
  while (i < lines.length) {
    const l = lines[i];
    if (isBlank(l)) {
      i++;
      continue;
    }
    let m: RegExpMatchArray | null;

    if ((m = l.t.match(FENCE))) {
      const fence = m[1];
      const lang = m[2] ?? "";
      let j = i + 1;
      const body: Line[] = [];
      while (j < lines.length && !lines[j].t.trim().startsWith(fence)) body.push(lines[j++]);
      const text = body.map((b) => b.t).join("\n");
      const from = body.length ? body[0].o : l.o + l.t.length;
      blocks.push({ k: "code", lang, inl: [{ t: "text", s: text, from, code: true }], from, to: from + text.length });
      i = j + 1;
      indents.length = 0;
      continue;
    }
    if ((m = l.t.match(HEADING))) {
      const lead = l.t.indexOf(m[2]);
      blocks.push({ k: "h", level: m[1].length, inl: parseInline(m[2], l.o + lead), from: l.o + lead, to: l.o + lead + m[2].length });
      i++;
      indents.length = 0;
      continue;
    }
    if (HR.test(l.t)) {
      blocks.push({ k: "hr" });
      i++;
      indents.length = 0;
      continue;
    }
    if (QUOTE.test(l.t)) {
      let depth = 1;
      const inner: Line[] = [];
      while (i < lines.length && QUOTE.test(lines[i].t)) {
        const q = lines[i].t.match(/^(\s{0,3}>\s?)/)![1];
        let t = lines[i].t.slice(q.length);
        let o = lines[i].o + q.length;
        const extra = t.match(/^(>\s?)+/);
        if (extra) {
          depth = Math.max(depth, 1 + (extra[0].match(/>/g) || []).length);
          t = t.slice(extra[0].length);
          o += extra[0].length;
        }
        inner.push({ t, o });
        i++;
      }
      const call = inner[0] && inner[0].t.match(/^\s*\[!(\w+)\][+-]?\s*(.*?)\s*$/);
      if (call) {
        const label = call[2] || call[1].charAt(0).toUpperCase() + call[1].slice(1);
        const at = call[2] ? inner[0].o + inner[0].t.indexOf(call[2], inner[0].t.indexOf("]")) : inner[0].o;
        blocks.push({ k: "quote", depth, title: true, inl: [{ t: "text", s: label, from: at, b: true }], from: at, to: at + label.length });
        inner.shift();
      }
      for (const b of parseBlocks(inner)) {
        if (b.k === "p" || b.k === "h") blocks.push({ k: "quote", depth, inl: b.inl, from: b.from, to: b.to });
        else blocks.push(b);
      }
      indents.length = 0;
      continue;
    }
    if (l.t.includes("|") && lines[i + 1] && SEPARATOR.test(lines[i + 1].t) && lines[i + 1].t.includes("-")) {
      const rows: Holder[][] = [splitRow(l)];
      let j = i + 2;
      while (j < lines.length && !isBlank(lines[j]) && lines[j].t.includes("|")) rows.push(splitRow(lines[j++]));
      blocks.push({ k: "table", rows, header: true });
      i = j;
      indents.length = 0;
      continue;
    }
    if ((m = l.t.match(ITEM))) {
      const ind = width(m[1]);
      while (indents.length && ind < indents[indents.length - 1]) indents.pop();
      if (!indents.length || ind > indents[indents.length - 1]) indents.push(ind);
      const depth = indents.length - 1;
      const bodyFrom = l.o + l.t.length - m[4].length;
      const body: Line[] = [{ t: m[4], o: bodyFrom }];
      let j = i + 1;
      while (j < lines.length && !isBlank(lines[j]) && !startsBlock(lines[j], lines[j + 1])) body.push(lines[j++]);
      const ordered = /\d/.test(m[2]);
      const n = ordered ? parseInt(m[2], 10) : 0;
      const prev = blocks[blocks.length - 1];
      blocks.push({
        k: "li",
        ordered,
        n,
        depth,
        task: m[3] === undefined ? null : m[3] !== " ",
        first: !(prev && prev.k === "li" && prev.ordered === ordered && prev.depth <= depth) && !(prev && prev.k === "li" && prev.depth > depth),
        inl: inlineLines(body),
        from: bodyFrom,
        to: body[body.length - 1].o + body[body.length - 1].t.length,
      });
      i = j;
      continue;
    }
    // paragraph
    const para: Line[] = [l];
    let j = i + 1;
    while (j < lines.length && !isBlank(lines[j]) && !startsBlock(lines[j], lines[j + 1])) para.push(lines[j++]);
    const first = para[0];
    const last = para[para.length - 1];
    const lead = first.t.length - first.t.trimStart().length;
    blocks.push({ k: "p", inl: inlineLines(para), from: first.o + lead, to: last.o + last.t.trimEnd().length });
    i = j;
    indents.length = 0;
  }
  return blocks;
}

export function parseNote(doc: string): { blocks: Block[]; body: number } {
  const clean = blank(doc);
  let body = 0;
  const fm = clean.match(/^---[ \t]*\n[\s\S]*?\n(---|\.\.\.)[ \t]*(\n|$)/);
  if (fm) body = fm[0].length;
  const lines: Line[] = [];
  let o = body;
  for (const t of clean.slice(body).split("\n")) {
    lines.push({ t, o });
    o += t.length + 1;
  }
  return { blocks: parseBlocks(lines), body };
}

/** Every block of text a comment can sit in, in reading order. */
export function holdersOf(blocks: Block[]): Holder[] {
  const out: Holder[] = [];
  for (const b of blocks) {
    if (b.k === "table") for (const r of b.rows) for (const c of r) out.push(c);
    else if (b.k !== "hr") out.push(b);
  }
  return out;
}
