// A note as Typst markup, for PDF (PLAN, section 6, "Export and compile"; Phase 6). Made from Note Export's model
// (the same blocks Word and Markdown are made from), then typeset by Rust's `typeset` crate with the fonts bundled in
// the app: real typography, justified text, hyphenation in the note's language. Comments are shown as Note Export's
// PDF showed them: the commented words tinted, a small number after them, and the comments listed at the end.
// Every piece of the note's text goes into Typst as a string, so nothing he writes can be read as Typst code.
import { fmtDate, type Block, type Inline, type Prepared, type Remark } from "./model";
import { bookWord, roundedWords, type BookSize, type BookStyle, type SceneBreak } from "./book";
import type { Front, Head } from "./compile";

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
  book?: {
    author: string;
    titlePage: boolean;
    toc: boolean;
    size: BookSize;
    /** Publish (all optional: without them, Compile…'s classic book). */
    subtitle?: string;
    style?: BookStyle;
    sceneBreak?: SceneBreak;
    /** What each level-1 heading is, in order (a part, a chapter with its label). */
    heads?: Head[];
    front?: Front;
    /** The book's words, for a manuscript's first page. */
    words?: number;
    /** The cover picture's file name among the files given with the markup. */
    cover?: string;
  };
}

const PAGES: Record<BookSize, { paper: string; margin: string; size: string }> = {
  a5: { paper: `paper: "a5"`, margin: `(inside: 2cm, outside: 1.6cm, top: 1.9cm, bottom: 2cm)`, size: "10.5pt" },
  pocket: { paper: `width: 5in, height: 8in`, margin: `(inside: 0.75in, outside: 0.55in, top: 0.7in, bottom: 0.75in)`, size: "10pt" },
  "us-trade": { paper: `width: 6in, height: 9in`, margin: `(inside: 0.85in, outside: 0.65in, top: 0.8in, bottom: 0.85in)`, size: "10.5pt" },
  a4: { paper: `paper: "a4"`, margin: `(x: 3cm, y: 3cm)`, size: "11.5pt" },
  letter: { paper: `paper: "us-letter"`, margin: `(x: 1.1in, y: 1.1in)`, size: "11.5pt" },
};

/** How a scene break (a `---` line) shows in the book. */
function sceneBreak(b: SceneBreak | undefined, manuscript: boolean): string {
  const around = (x: string) => `#align(center, block(above: 1.1em, below: 1.1em, sticky: true, ${x}))\n`;
  if (manuscript) return around(str("#"));
  switch (b) {
    case "stars":
      return around(`[\\* #h(0.9em) \\* #h(0.9em) \\*]`);
    case "asterism":
      return around(`text(size: 1.2em, ${str("⁂")})`);
    case "fleuron":
      return around(`text(size: 1.3em, ${str("❦")})`);
    case "space":
      return `#v(1.4em)\n`;
    default:
      return `#align(center, block(above: 1em, below: 1em, line(length: 30%, stroke: 0.5pt + luma(170))))\n`;
  }
}

const NOTE_FILL = 'rgb("#f6e7c8")';
const NOTE_INK = 'rgb("#7a5c2e")';

export function toTypst(p: Prepared, o: TypstOptions): string {
  const remarks = o.comments ? p.remarks : [];
  const byId = new Map(remarks.map((r) => [r.id, r]));
  const open = new Set<string>(); // comments whose words are being written out
  const out: string[] = [];

  const bk = o.book;
  // a book sets its own page below
  const page = bk ? "" : `#set page(paper: "a4", margin: (x: 2.4cm, y: 2.6cm), numbering: "1")`;
  out.push(
    `#set document(title: ${str(p.title)}${bk?.author ? `, author: ${str(bk.author)}` : ""})`,
    page,
    `#set text(font: ("Libertinus Serif", "New Computer Modern", "DejaVu Sans Mono"), size: 11.5pt, lang: ${str(o.lang)}, hyphenate: true)`,
    `#set par(justify: true, first-line-indent: (amount: 1.2em, all: false), leading: 0.66em, spacing: 0.9em)`,
    `#show heading.where(level: 1): it => align(center, block(above: 1.4em, below: 1.4em, text(size: 19pt, weight: "regular", it.body)))`,
    `#show heading.where(level: 2): it => block(above: 1.5em, below: 0.8em, text(size: 13pt, weight: "semibold", it.body))`,
    `#show heading: set block(above: 1.3em, below: 0.7em)`,
    `#show raw: set text(font: "DejaVu Sans Mono", size: 9.5pt)`,
    `#show link: set text(fill: rgb("#1f5fbf"))`,
    "",
  );

  const heads = bk?.heads ?? [];
  let headAt = 0;
  const manuscript = bk?.style === "manuscript";
  if (bk) {
    const pg = PAGES[manuscript && bk.size !== "letter" ? "a4" : bk.size];
    const style = bk.style ?? "classic";
    const surname = bk.author.trim().split(/\s+/).pop() ?? "";
    const short = p.title.length > 30 ? p.title.slice(0, 30).replace(/\s+\S*$/, "") : p.title;
    if (manuscript) {
      // Standard manuscript format: 12 pt, double spaced, ragged right, indented paragraphs, "Surname / Title / page"
      // at the top of every page after the first; each chapter a third of the way down a new page.
      out.push(
        `#set page(${pg.paper}, margin: 2.54cm, numbering: none, header: context { if counter(page).get().first() > 1 { set text(size: 12pt); align(right, [#${str(`${surname}${surname ? " / " : ""}${short.toUpperCase()} / `)}#counter(page).display()]) } })`,
        `#set text(size: 12pt)`,
        `#set par(justify: false, first-line-indent: (amount: 1.27cm, all: true), leading: 1.25em, spacing: 1.25em)`,
        `#show heading.where(level: 1): it => text(weight: "regular", hyphenate: false, it.body)`,
        `#let wbchapter(label, body, part: false, mark: none) = { pagebreak(weak: true); if mark != none [#metadata(mark) <wbch>]; v(28%); block(width: 100%, inset: (bottom: 2.5em), align(center, { if label != "" { label; linebreak() }; heading(level: 1, body) })) }`,
        `#show link: set text(fill: black)`,
        "",
      );
      // the first page: the author's name and the words at the top, the title halfway down
      out.push(
        `#grid(columns: (1fr, 1fr), align(left, ${str(bk.author)}), align(right, ${str(bk.words ? `about ${roundedWords(bk.words).toLocaleString("en-US")} ${bookWord(o.lang, "words")}` : "")}))`,
        `#v(30%)`,
        `#align(center)[#${str(p.title)}${bk.subtitle ? `#linebreak()#${str(bk.subtitle)}` : ""}#linebreak()#linebreak()#${str(bk.author ? `${bookWord(o.lang, "by")} ${bk.author}` : "")}]`,
        "",
      );
    } else {
      // Classic: the title and author at the top of the pages (author on the left page, title on the right), none
      // on a page where a chapter starts. Modern: page numbers only.
      const runningHead =
        style === "classic"
          ? `header: context { let n = here().page(); if n > 1 and query(heading.where(level: 1)).all(h => h.location().page() != n) and query(<wbbody>).any(m => m.location().page() <= n) { set text(size: 8.5pt, tracking: 0.08em); align(center, upper(if calc.even(n) { ${str(bk.author || p.title)} } else { ${str(p.title)} })) } }, `
          : "";
      out.push(
        `#set page(${pg.paper}, margin: ${pg.margin}, ${runningHead}numbering: none, footer: context { if query(<wbbody>).any(m => m.location().page() <= here().page()) { align(center, text(size: 9pt, counter(page).display())) } })`,
        `#set text(size: ${pg.size})`,
        `#show link: set text(fill: black)`,
        `#show heading: set text(hyphenate: false)`,
        style === "modern" ? `#show heading.where(level: 1): it => it.body` : `#show heading.where(level: 1): it => text(weight: "regular", it.body)`,
        style === "modern"
          ? `#set par(first-line-indent: 0pt, spacing: 1.1em)`
          : `#set par(first-line-indent: (amount: 1.2em, all: false))`,
        style === "modern"
          ? `#let wbchapter(label, body, part: false, mark: none) = { pagebreak(weak: true); if mark != none [#metadata(mark) <wbch>]; v(if part { 30% } else { 12% }); block(width: 100%, inset: (bottom: 1.8em), { if label != "" { text(size: 34pt, weight: "bold", fill: luma(140), label); v(0.1em) }; text(size: if part { 24pt } else { 19pt }, weight: "bold", heading(level: 1, body)); v(0.2em); line(length: 100%, stroke: 0.6pt) }); if part { pagebreak(weak: true) } }`
          : `#let wbchapter(label, body, part: false, mark: none) = { pagebreak(weak: true); if mark != none [#metadata(mark) <wbch>]; v(if part { 30% } else { 18% }); block(width: 100%, inset: (bottom: 2.2em), align(center, { if label != "" { text(size: 9.5pt, tracking: 0.14em, upper(label)); v(0.7em) }; text(size: if part { 22pt } else { 17pt }, heading(level: 1, body)) })); if part { pagebreak(weak: true) } }`,
        "",
      );
      const f = bk.front;
      if (bk.cover) out.push(`#page(margin: 0pt, header: none, footer: none, image(${str(bk.cover)}, width: 100%, height: 100%, fit: "cover"))`, "");
      if (bk.titlePage) {
        out.push(
          `#page(header: none, footer: none)[#v(28%)#align(center)[#text(size: 24pt)[#${str(p.title)}]${bk.subtitle ? `#v(0.6em)#text(size: 13pt, style: "italic")[#${str(bk.subtitle)}]` : ""}${bk.author ? `#v(1.6em)#text(size: 13pt)[#${str(bk.author)}]` : ""}]]`,
          "",
        );
      }
      // the front matter, each on its own page; their text goes through the same blocks as the chapters
      const blocks = (bs: Block[]) => bs.map((b) => block(b)).join("\n");
      if (f?.copyright.length) out.push(`#page(header: none, footer: none)[#v(1fr)#set text(size: 8.5pt)\n#set par(first-line-indent: 0pt, justify: false, spacing: 0.8em)\n${blocks(f.copyright)}]`, "");
      if (f?.dedication.length) out.push(`#page(header: none, footer: none)[#v(25%)#set par(first-line-indent: 0pt, justify: false)\n#align(center, emph[${blocks(f.dedication)}])]`, "");
      if (f?.epigraph.length)
        out.push(
          `#page(header: none, footer: none)[#v(25%)#set par(first-line-indent: 0pt, justify: false)\n#align(right, block(width: 75%, align(left)[#emph[${blocks(f.epigraph)}]${f.epigraphBy ? `\n#align(right)[#${str(`— ${f.epigraphBy}`)}]` : ""}]))]`,
          "",
        );
      if (bk.toc) out.push(`#page(header: none, footer: none)[#text(size: 15pt, ${str(bookWord(o.lang, "contents"))})#v(1.4em)#outline(title: none, depth: 1, indent: auto)]`, "");
      out.push(`#counter(page).update(1)`, `#metadata("body") <wbbody>`, "");
    }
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

  function indent(d: number) {
    return "  ".repeat(d);
  }
  let prev: Block | null = null;
  for (const b of p.blocks) {
    if (prev?.k === "li" && b.k !== "li") out.push(""); // a list ends before what follows it
    out.push(block(b));
    prev = b;
  }

  function block(b: Block): string {
    switch (b.k) {
      case "h":
        if (bk && b.level === 1) {
          const h = heads[headAt++] ?? { part: false, label: "", start: false };
          return `#wbchapter(${str(h.label)}, [${inline(b.inl, true)}]${h.part ? ", part: true" : ""}${h.start ? `, mark: ${headAt - 1}` : ""})\n`;
        }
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
        return bk ? sceneBreak(bk.sceneBreak, manuscript) : `#align(center, block(above: 1em, below: 1em, line(length: 30%, stroke: 0.5pt + luma(170))))\n`;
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
