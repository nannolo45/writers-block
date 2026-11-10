// Carried over from Note Export 1.1.0 (src/docx.ts). Phase 6 adds `book` (Compile…): a title page, and each
// chapter (a level-1 heading) on a new page; without it the output is the plugin's, unchanged.
import {
  AlignmentType,
  BorderStyle,
  CommentRangeEnd,
  CommentRangeStart,
  CommentReference,
  Document,
  ExternalHyperlink,
  HeadingLevel,
  ImageRun,
  LevelFormat,
  LineRuleType,
  Packer,
  Paragraph,
  type ParagraphChild,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { fmtDate, type Block, type Holder, type Inline, type Prepared, type Remark } from "./model";
import type { Front, Head } from "./compile";
import { BREAKS, type SceneBreak } from "./book";

/** Compile… and Publish: a book's title page, front matter, chapter labels and scene breaks. */
export interface DocxBook {
  author: string;
  subtitle?: string;
  heads?: Head[];
  front?: Front;
  sceneBreak?: SceneBreak;
  lang?: string;
}

export type Img = { bytes: Uint8Array; type: "png" | "jpg"; w: number; h: number };

const HEADINGS = [HeadingLevel.HEADING_1, HeadingLevel.HEADING_2, HeadingLevel.HEADING_3, HeadingLevel.HEADING_4, HeadingLevel.HEADING_5, HeadingLevel.HEADING_6];
const SIZES = [34, 28, 25, 23, 22, 22]; // half-points
const MAX_W = 600; // px, about the text width of an A4 page

const hex = (c: string) => c.replace("#", "").toUpperCase();

export async function toDocx(p: Prepared, comments: boolean, imgs: Map<string, Img | null>, book?: DocxBook): Promise<Uint8Array> {
  let chapters = 0;
  let h1 = 0;
  const remarks = comments ? p.remarks : [];
  const cid = new Map(remarks.map((r) => [r.id, r.n - 1]));

  function runs(inl: Inline[], base: { bold?: boolean; italics?: boolean; color?: string; size?: number } = {}): ParagraphChild[] {
    const out: ParagraphChild[] = [];
    for (const x of inl) {
      if (x.t === "br") out.push(new TextRun({ break: 1 }));
      else if (x.t === "mark") {
        const id = cid.get(x.id);
        if (id === undefined) continue;
        if (x.kind !== "end") out.push(new CommentRangeStart(id));
        if (x.kind !== "start") {
          out.push(new CommentRangeEnd(id));
          out.push(new TextRun({ children: [new CommentReference(id)] }));
        }
      } else if (x.t === "img") {
        const im = imgs.get(x.src);
        if (im) {
          const scale = Math.min(1, (x.width ?? MAX_W) / im.w, MAX_W / im.w, 700 / im.h);
          out.push(new ImageRun({ type: im.type, data: im.bytes, transformation: { width: Math.max(1, Math.round(im.w * scale)), height: Math.max(1, Math.round(im.h * scale)) }, altText: { name: x.alt, description: x.alt, title: x.alt } }));
        } else out.push(new TextRun({ text: `[image: ${x.alt || x.src}]`, italics: true, color: "888888" }));
      } else {
        const tr = new TextRun({
          text: x.s,
          bold: x.b || base.bold,
          italics: x.i || base.italics,
          strike: x.st,
          highlight: x.hl ? "yellow" : undefined,
          font: x.code ? "Consolas" : undefined,
          shading: x.code ? { type: ShadingType.CLEAR, fill: "EEEEEE", color: "auto" } : undefined,
          color: x.href ? "1F5FBF" : base.color,
          underline: x.href ? {} : undefined,
          size: base.size,
        });
        out.push(x.href && /^https?:|^mailto:/i.test(x.href) ? new ExternalHyperlink({ link: x.href, children: [tr] }) : tr);
      }
    }
    return out;
  }

  const body: (Paragraph | Table)[] = [];
  const numbering: { reference: string; levels: any[] }[] = [];
  const levels = (fmt: (typeof LevelFormat)[keyof typeof LevelFormat], text: (l: number) => string) =>
    Array.from({ length: 6 }, (_, level) => ({
      level,
      format: fmt,
      text: text(level),
      alignment: AlignmentType.LEFT,
      style: { paragraph: { indent: { left: 540 + level * 360, hanging: 300 } } },
    }));
  numbering.push({ reference: "bullets", levels: levels(LevelFormat.BULLET, (l) => (["•", "◦", "▪"] as string[])[l % 3]) });
  let listNo = 0;
  let curList = "";

  if (book) {
    body.push(new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: [new TextRun({ text: p.title })], spacing: { before: 3000, after: 300 } }));
    if (book.subtitle) body.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: book.subtitle, size: 28, italics: true })], spacing: { after: 400 } }));
    if (book.author) body.push(new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: book.author, size: 28 })] }));
    // the front matter, each on a page of its own
    const f = book.front;
    const page = (bs: Block[], o: { center?: boolean; italics?: boolean; small?: boolean; before: number }) =>
      bs.flatMap((b, i) =>
        b.k === "p" || b.k === "h" || b.k === "quote" || b.k === "li"
          ? [new Paragraph({ children: runs(b.inl, { italics: o.italics, size: o.small ? 17 : undefined }), alignment: o.center ? AlignmentType.CENTER : undefined, pageBreakBefore: i === 0 || undefined, spacing: { before: i === 0 ? o.before : 0, after: 120 } })]
          : block(b),
      );
    if (f?.copyright.length) body.push(...page(f.copyright, { small: true, before: 6000 }));
    if (f?.dedication.length) body.push(...page(f.dedication, { center: true, italics: true, before: 3000 }));
    if (f?.epigraph.length) {
      body.push(...page(f.epigraph, { italics: true, before: 3000 }).map((x) => x));
      if (f.epigraphBy) body.push(new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `— ${f.epigraphBy}` })] }));
    }
    body.push(new Paragraph({ children: [], pageBreakBefore: false }), new Paragraph({ children: [new TextRun({ text: "", break: 0 })], pageBreakBefore: true }));
  }
  const firstBlock = book ? undefined : p.blocks.find((b) => b.k !== "hr");
  if (!book && !(firstBlock && firstBlock.k === "h" && firstBlock.level === 1)) {
    body.push(new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: p.title })], spacing: { after: 200 } }));
  }

  for (const b of p.blocks) {
    if (b.k === "li" && b.ordered && b.first && b.depth === 0) {
      curList = "num" + ++listNo;
      numbering.push({ reference: curList, levels: levels(LevelFormat.DECIMAL, (l) => `%${l + 1}.`) });
    }
    body.push(...block(b));
  }

  function block(b: Block): (Paragraph | Table)[] {
    switch (b.k) {
      case "h": {
        const newPage = !!book && b.level === 1 && chapters++ > 0;
        const head = book && b.level === 1 ? book.heads?.[h1++] : undefined;
        if (head?.label)
          return [
            new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: head.label.toUpperCase(), size: 18, characterSpacing: 40 })], spacing: { before: 1800, after: 120 }, keepNext: true, pageBreakBefore: newPage || undefined }),
            new Paragraph({ heading: HEADINGS[0], children: runs(b.inl, { size: SIZES[0] }), spacing: { after: 400 }, keepNext: true, alignment: AlignmentType.CENTER }),
          ];
        return [new Paragraph({ heading: HEADINGS[b.level - 1], children: runs(b.inl, { size: SIZES[b.level - 1] }), spacing: { before: 280, after: 100 }, keepNext: true, pageBreakBefore: newPage || undefined, alignment: book && b.level === 1 ? AlignmentType.CENTER : undefined })];
      }
      case "p":
        return [new Paragraph({ children: runs(b.inl), spacing: { after: 140, line: 300, lineRule: LineRuleType.AUTO } })];
      case "li": {
        const box = b.task === null ? [] : [new TextRun({ text: b.task ? "☑ " : "☐ " })];
        return [
          new Paragraph({
            children: [...box, ...runs(b.inl)],
            numbering: b.task !== null ? undefined : { reference: b.ordered ? curList || "bullets" : "bullets", level: Math.min(b.depth, 5) },
            indent: b.task !== null ? { left: 540 + b.depth * 360 } : undefined,
            spacing: { after: 60, line: 290, lineRule: LineRuleType.AUTO },
          }),
        ];
      }
      case "quote":
        return [
          new Paragraph({
            children: runs(b.inl, { italics: !b.title, color: "555555", bold: b.title }),
            indent: { left: 360 + (b.depth - 1) * 360 },
            border: { left: { style: BorderStyle.SINGLE, size: 18, color: "BBBBBB", space: 10 } },
            spacing: { after: b.title ? 20 : 120 },
          }),
        ];
      case "code": {
        const text = b.inl.map((x) => (x.t === "text" ? x.s : "")).join("");
        const lines = text.split("\n");
        const marks = b.inl.filter((x) => x.t === "mark");
        return lines.map(
          (ln, i) =>
            new Paragraph({
              children: [...(i === 0 ? runs(marks) : []), new TextRun({ text: ln || " ", font: "Consolas", size: 19 })],
              shading: { type: ShadingType.CLEAR, fill: "F3F3F3", color: "auto" },
              spacing: { after: i === lines.length - 1 ? 140 : 0, line: 260, lineRule: LineRuleType.AUTO },
              indent: { left: 120, right: 120 },
            }),
        );
      }
      case "hr":
        if (book?.sceneBreak && book.sceneBreak !== "line") {
          const shows = BREAKS.find((x) => x.id === book.sceneBreak)?.shows ?? "";
          return [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: shows || " " })], spacing: { before: 200, after: 200 } })];
        }
        return [new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "BBBBBB", space: 1 } }, spacing: { before: 120, after: 160 }, children: [] })];
      case "table": {
        const cols = Math.max(...b.rows.map((r) => r.length), 1);
        const line = { style: BorderStyle.SINGLE, size: 4, color: "BBBBBB" };
        const cell = (h: Holder | undefined, head: boolean) =>
          new TableCell({
            width: { size: Math.floor(100 / cols), type: WidthType.PERCENTAGE },
            shading: head ? { type: ShadingType.CLEAR, fill: "F0F0F0", color: "auto" } : undefined,
            margins: { top: 60, bottom: 60, left: 100, right: 100 },
            children: [new Paragraph({ children: h ? runs(h.inl, { bold: head }) : [] })],
          });
        return [
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line },
            rows: b.rows.map((r, ri) => new TableRow({ tableHeader: ri === 0, children: Array.from({ length: cols }, (_, c) => cell(r[c], ri === 0 && b.header)) })),
          }),
          new Paragraph({ children: [], spacing: { after: 120 } }),
        ];
      }
    }
  }

  const note = (r: Remark): Paragraph[] => {
    const head = [new TextRun({ text: r.category, bold: true, color: hex(r.color) })];
    if (r.closed) head.push(new TextRun({ text: "  ·  " + r.status, color: "777777" }));
    if (!r.found) head.push(new TextRun({ text: "  ·  text no longer in the note", color: "777777", italics: true }));
    const lines = (t: string) => t.split("\n").map((l, i) => new TextRun({ text: l, break: i ? 1 : 0 }));
    const out = [new Paragraph({ children: head }), new Paragraph({ children: lines(r.text) })];
    if (!r.found && r.quote) out.splice(1, 0, new Paragraph({ children: [new TextRun({ text: `On “${r.quote.length > 120 ? r.quote.slice(0, 120) + "…" : r.quote}”`, italics: true, color: "777777" })] }));
    for (const rep of r.replies) {
      out.push(new Paragraph({ children: [new TextRun({ text: `↳ ${rep.author}, ${fmtDate(rep.created)}: `, bold: true, color: "555555" }), ...lines(rep.text)] }));
    }
    return out;
  };

  // Comments whose text is gone from the note can't be pinned to a place: they go in a list at the end.
  const lost = remarks.filter((r) => !r.found);
  if (lost.length) {
    body.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun({ text: "Comments on text that is no longer in the note" })], spacing: { before: 360, after: 100 } }));
    for (const r of lost) {
      body.push(new Paragraph({ children: [new TextRun({ text: `${r.category}${r.closed ? " (" + r.status + ")" : ""} · ${r.author}, ${fmtDate(r.created)}`, bold: true })], spacing: { before: 100 } }));
      if (r.quote) body.push(new Paragraph({ children: [new TextRun({ text: `On “${r.quote.length > 120 ? r.quote.slice(0, 120) + "…" : r.quote}”`, italics: true, color: "777777" })] }));
      body.push(...r.text.split("\n").map((l) => new Paragraph({ children: [new TextRun({ text: l })] })));
      for (const rep of r.replies) body.push(new Paragraph({ children: [new TextRun({ text: `↳ ${rep.author}, ${fmtDate(rep.created)}: `, bold: true, color: "555555" }), new TextRun({ text: rep.text })] }));
    }
  }

  const doc = new Document({
    creator: remarks[0]?.author || "Note Export",
    title: p.title,
    styles: {
      default: { document: { run: { font: "Calibri", size: 22 } } },
      paragraphStyles: [
        { id: "Title", name: "Title", basedOn: "Normal", run: { size: 44, bold: true }, paragraph: { spacing: { after: 200 } } },
        ...HEADINGS.map((_, i) => ({ id: `Heading${i + 1}`, name: `Heading ${i + 1}`, basedOn: "Normal", next: "Normal", quickFormat: true, run: { size: SIZES[i], bold: true } })),
      ],
    },
    numbering: { config: numbering },
    comments: {
      children: remarks
        .filter((r) => r.found)
        .map((r) => ({
          id: r.n - 1,
          author: r.author || "Unknown",
          initials: (r.author || "?")
            .split(/\s+/)
            .map((w) => w[0])
            .join("")
            .slice(0, 3)
            .toUpperCase(),
          date: new Date(r.created),
          children: note(r),
        })),
    },
    sections: [{ properties: { page: { margin: { top: 1134, bottom: 1134, left: 1247, right: 1247 } } }, children: body }],
  });
  return new Uint8Array(await Packer.toArrayBuffer(doc));
}
