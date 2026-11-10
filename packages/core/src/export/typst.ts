// A note as Typst markup, for PDF (PLAN, section 6, "Export and compile"; Phase 6). Made from Note Export's model
// (the same blocks Word and Markdown are made from), then typeset by Rust's `typeset` crate with the fonts bundled in
// the app: real typography, justified text, hyphenation in the note's language. Comments are shown as Note Export's
// PDF showed them: the commented words tinted, a small number after them, and the comments listed at the end.
// Every piece of the note's text goes into Typst as a string, so nothing he writes can be read as Typst code.
import { fmtDate, type Block, type Inline, type Prepared, type Remark } from "./model";

/** A Typst string literal. */
export function str(s: string): string {
  let out = '"';
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (ch === "\\") out += "\\\\";
    else if (ch === '"') out += '\\"';
    else if (ch === "\n") out += "\\n";
    else if (ch === "\t") out += "\\t";
    else if (c < 0x20 || c === 0x7f) out += `\\u{${c.toString(16)}}`;
    else out += ch;
  }
  return out + '"';
}

export interface TypstOptions {
  /** The note's language, for hyphenation and quotes ("it", "en", "de"). */
  lang: string;
  /** Show comments (only those `p.remarks` holds). */
  comments: boolean;
  /** Pictures that could be read, by their source in the note: the file name they are given to Typst under. */
  images: Map<string, { file: string; w: number; h: number } | null>;
  /** Compile… (a whole work): a book page, a title page, the contents, each chapter on a new page. */
  book?: { author: string; titlePage: boolean; toc: boolean; size: "a5" | "a4" | "us-trade" };
}

const NOTE_FILL = 'rgb("#f6e7c8")';
const NOTE_INK = 'rgb("#7a5c2e")';

export function toTypst(p: Prepared, o: TypstOptions): string {
  const remarks = o.comments ? p.remarks : [];
  const byId = new Map(remarks.map((r) => [r.id, r]));
  const open = new Set<string>(); // comments whose words are being written out
  const out: string[] = [];

  const bk = o.book;
  const page = !bk ? `#set page(paper: "a4", margin: (x: 2.4cm, y: 2.6cm), numbering: "1")` : bk.size === "a4" ? `#set page(paper: "a4", margin: (x: 3cm, y: 3cm), numbering: "1")` : bk.size === "us-trade" ? `#set page(width: 6in, height: 9in, margin: (inside: 0.85in, outside: 0.65in, y: 0.8in), numbering: "1")` : `#set page(paper: "a5", margin: (inside: 2cm, outside: 1.6cm, y: 1.9cm), numbering: "1")`;
  out.push(
    `#set document(title: ${str(p.title)}${bk?.author ? `, author: ${str(bk.author)}` : ""})`,
    page,
    `#set text(font: ("Libertinus Serif", "New Computer Modern"), size: 11.5pt, lang: ${str(o.lang)}, hyphenate: true)`,
    `#set par(justify: true, first-line-indent: (amount: 1.2em, all: false), leading: 0.66em, spacing: 0.9em)`,
    `#show heading.where(level: 1): it => align(center, block(above: 1.4em, below: 1.4em, text(size: 19pt, weight: "regular", it.body)))`,
    `#show heading.where(level: 2): it => block(above: 1.5em, below: 0.8em, text(size: 13pt, weight: "semibold", it.body))`,
    `#show heading: set block(above: 1.3em, below: 0.7em)`,
    `#show raw: set text(font: "DejaVu Sans Mono", size: 9.5pt)`,
    `#show link: set text(fill: rgb("#1f5fbf"))`,
    "",
  );

  if (bk) {
    // a chapter starts on a new page, its title lower down and centred, the first paragraph not indented
    out.push(
      `#set text(size: ${bk.size === "a4" ? "11.5pt" : "10.5pt"})`,
      `#show heading.where(level: 1): it => { pagebreak(weak: true); v(18%); align(center, text(size: 17pt, weight: "regular", it.body)); v(2.2em) }`,
      `#show link: set text(fill: black)`,
      "",
    );
    if (bk.titlePage) {
      out.push(`#page(numbering: none)[#v(30%)#align(center)[#text(size: 24pt)[#${str(p.title)}]${bk.author ? `#v(1.2em)#text(size: 13pt)[#${str(bk.author)}]` : ""}]]`, "");
    }
    if (bk.toc) out.push(`#page(numbering: none)[#outline(title: none, depth: 1, indent: auto)]`, "");
    out.push(`#counter(page).update(1)`, "");
  } else {
    const first = p.blocks.find((b) => b.k !== "hr");
    if (!(first && first.k === "h" && first.level === 1)) out.push(`= #${str(p.title)}`, "");
  }

  function piece(x: Extract<Inline, { t: "text" }>): string {
    // Hidden text is blanked to spaces where it was (parse.ts keeps offsets); Typst would print every one of them.
    let e = x.code ? `raw(${str(x.s)})` : str(x.s.replace(/[ \t]{2,}/g, " "));
    if (x.b) e = `strong(${e})`;
    if (x.i) e = `emph(${e})`;
    if (x.st) e = `strike(${e})`;
    if (x.hl) e = `highlight(${e})`;
    if (x.href && /^(https?:|mailto:)/i.test(x.href)) e = `link(${str(x.href)}, ${e})`;
    if (open.size) e = `highlight(fill: ${NOTE_FILL}, ${e})`;
    return "#" + e;
  }
  const number = (r: Remark) => `#super(text(fill: ${NOTE_INK}, weight: "bold", ${str(String(r.n))}))`;

  function inline(inl: Inline[], heading = false): string {
    let s = "";
    for (const x of inl) {
      if (x.t === "text") s += piece(x);
      else if (x.t === "br") s += heading ? " " : "#linebreak()";
      else if (x.t === "img") {
        const im = o.images.get(x.src);
        if (im) {
          const px = x.width ?? im.w;
          // A pixel is 0.75pt; never wider than the text (A4 less its margins: 459pt).
          s += `#box(image(${str(im.file)}, width: ${px > 0 ? `${Math.min(459, Math.round(px * 0.75))}pt` : "100%"}))`;
        } else s += `#emph(${str(`[picture: ${x.alt || x.src}]`)})`;
      } else if (x.t === "mark") {
        const r = byId.get(x.id);
        if (!r) continue;
        if (x.kind === "start") open.add(r.id);
        else {
          open.delete(r.id);
          s += number(r);
        }
      }
    }
    return s;
  }

  const indent = (d: number) => "  ".repeat(d);
  let prev: Block | null = null;
  for (const b of p.blocks) {
    if (prev?.k === "li" && b.k !== "li") out.push(""); // a list ends before what follows it
    out.push(block(b));
    prev = b;
  }

  function block(b: Block): string {
    switch (b.k) {
      case "h":
        return `${"=".repeat(Math.min(6, b.level))} ${inline(b.inl, true)}\n`;
      case "p":
        return `${inline(b.inl)}\n`;
      case "li": {
        const box = b.task === null ? "" : `#${str(b.task ? "☑ " : "☐ ")}`;
        return `${indent(b.depth)}${b.ordered ? "+" : "-"} ${box}${inline(b.inl)}`;
      }
      case "quote":
        return `#quote(block: true)[${b.title ? `#strong[${inline(b.inl)}]` : inline(b.inl)}]\n`;
      case "code": {
        const text = p.doc.slice(b.from, b.to).replace(/^```[^\n]*\n?/, "").replace(/\n?```\s*$/, "");
        return `#raw(block: true, ${b.lang ? `lang: ${str(b.lang)}, ` : ""}${str(text)})\n`;
      }
      case "hr":
        return `#align(center, block(above: 1em, below: 1em, line(length: 30%, stroke: 0.5pt + luma(170))))\n`;
      case "table": {
        const cols = Math.max(1, ...b.rows.map((r) => r.length));
        const cells = b.rows.flatMap((r, ri) => Array.from({ length: cols }, (_, ci) => (r[ci] ? `[${b.header && ri === 0 ? `#strong[${inline(r[ci].inl)}]` : inline(r[ci].inl)}]` : "[]")));
        return `#table(columns: ${cols}, stroke: 0.4pt + luma(190), inset: 6pt, ${cells.join(", ")})\n`;
      }
    }
  }

  if (remarks.length) {
    out.push(
      "",
      `#v(1.6em)`,
      `#line(length: 100%, stroke: 0.4pt + rgb("#c9bfa9"))`,
      `#set par(first-line-indent: 0pt, justify: false)`,
      `#text(size: 8.5pt, tracking: 0.06em, weight: "bold", upper(${str("Comments")}))`,
      "",
    );
    for (const r of remarks) {
      const head = `${r.category}${r.closed ? ` (${r.status.toLowerCase()})` : ""} · ${r.author || "—"}, ${fmtDate(r.created)}${r.found ? "" : " · its words are no longer in the note"}`;
      const quote = r.quote.replace(/\s+/g, " ").trim();
      let line = `#text(size: 9pt)[${number(r)} #strong(${str(head)})`;
      if (quote) line += ` — #emph(${str(`“${quote.length > 90 ? quote.slice(0, 90) + "…" : quote}”`)})`;
      line += `#linebreak()#${str(r.text.trim())}`;
      for (const rep of r.replies) line += `#linebreak()#h(1em)#emph(${str(`↳ ${rep.author || "—"}, ${fmtDate(rep.created)}:`)}) #${str(rep.text.trim())}`;
      out.push(line + "]", "");
    }
  }
  return out.join("\n");
}
