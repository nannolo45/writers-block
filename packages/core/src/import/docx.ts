// Word import (Phase 6, new): a .docx becomes Markdown, as one note or one note per chapter (each Heading 1 starts
// one), with its comments kept as the app's comments. Read with Scrivener Importer's own zip and XML readers, so no
// new library: the paragraphs and their styles, bold, italic, struck text, lists, quotes, links, line breaks, tables;
// tracked changes as accepted; comments with their replies (Word 2013 and later) and whether they were resolved.
// Pictures, footnotes, fonts and colours are not carried over; their text, if any, is.
import { readZip } from "./scrivener/zip";
import { decodeBytes } from "./scrivener/scrivener";
import { child, findAll, parseXml, type El } from "./scrivener/xml";

export interface DocxComment {
  from: number;
  to: number;
  author: string;
  created: string;
  text: string;
  resolved: boolean;
  replies: { author: string; created: string; text: string }[];
}

export interface DocxPart {
  /** The chapter's heading, or the document's title for the text before the first heading (or a single note). */
  title: string;
  text: string;
  comments: DocxComment[];
}

export interface DocxDocument {
  title: string;
  parts: DocxPart[];
  /** What could not be carried over ("3 pictures", "2 footnotes"). */
  left: string[];
}

interface Raw {
  id: string;
  author: string;
  date: string;
  text: string;
  paraId: string;
  parent?: string;
  done: boolean;
}

const attr = (el: El | undefined, name: string) => (el ? (el.attrs[`w:${name}`] ?? el.attrs[name] ?? "") : "");
const on = (el: El | undefined) => !!el && !["0", "false", "off", "none"].includes(attr(el, "val").toLowerCase());

/** Reads a Word file. `split`: a note per Heading 1; otherwise the whole document is one part. */
export async function readDocx(bytes: Uint8Array, opts: { split: boolean; name?: string }): Promise<DocxDocument> {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  const files = await readZip(buf);
  const text = (p: string) => {
    const f = files.get(p);
    return f ? decodeBytes(f.data) : null;
  };
  const docXml = text("word/document.xml");
  if (!docXml) throw new Error("This is not a Word document (it has no word/document.xml).");

  // styles: id → name ("heading 1", "title", "quote"…), and what they make bold or italic
  const styles = new Map<string, string>();
  const styleXml = text("word/styles.xml");
  if (styleXml) for (const s of findAll(parseXml(styleXml), "w:style")) styles.set(attr(s, "styleId"), attr(child(s, "w:name"), "val").toLowerCase());

  // links
  const rels = new Map<string, string>();
  const relXml = text("word/_rels/document.xml.rels");
  if (relXml) for (const r of findAll(parseXml(relXml), "Relationship")) rels.set(r.attrs.Id, r.attrs.Target);

  // lists: numId → level → bullet or numbered
  const ordered = new Map<string, Map<string, boolean>>();
  const numXml = text("word/numbering.xml");
  if (numXml) {
    const root = parseXml(numXml);
    const abstract = new Map<string, Map<string, boolean>>();
    for (const a of findAll(root, "w:abstractNum")) {
      const lv = new Map<string, boolean>();
      for (const l of findAll(a, "w:lvl")) lv.set(attr(l, "ilvl"), attr(child(l, "w:numFmt"), "val") !== "bullet");
      abstract.set(attr(a, "abstractNumId"), lv);
    }
    for (const n of findAll(root, "w:num")) ordered.set(attr(n, "numId"), abstract.get(attr(child(n, "w:abstractNumId"), "val")) ?? new Map());
  }

  // comments, and which ones answer which (commentsExtended: a reply's paragraph points to its parent's)
  const raws = new Map<string, Raw>();
  const comXml = text("word/comments.xml");
  if (comXml) {
    for (const c of findAll(parseXml(comXml), "w:comment")) {
      const paras = findAll(c, "w:p");
      const body = paras.map((p) => findAll(p, "w:t").map((t) => t.text).join("")).join("\n").trim();
      const last = paras[paras.length - 1];
      raws.set(attr(c, "id"), { id: attr(c, "id"), author: attr(c, "author") || attr(c, "initials"), date: attr(c, "date"), text: body, paraId: last?.attrs["w14:paraId"] ?? "", done: false });
    }
    const extXml = text("word/commentsExtended.xml");
    if (extXml) {
      const byPara = new Map([...raws.values()].filter((r) => r.paraId).map((r) => [r.paraId, r]));
      for (const e of findAll(parseXml(extXml), "w15:commentEx")) {
        const r = byPara.get(e.attrs["w15:paraId"] ?? "");
        if (!r) continue;
        r.done = e.attrs["w15:done"] === "1";
        const parent = byPara.get(e.attrs["w15:paraIdParent"] ?? "");
        if (parent) r.parent = parent.id;
      }
    }
  }

  let title = opts.name ?? "Imported";
  const core = text("docProps/core.xml");
  if (core) {
    const t = findAll(parseXml(core), "dc:title")[0]?.text.trim();
    if (t) title = t;
  }

  const left = { pictures: 0, footnotes: 0 };
  const parts: DocxPart[] = [];
  let cur: { title: string; text: string; starts: Map<string, number>; comments: Map<string, { from: number; to: number }> } = { title, text: "", starts: new Map(), comments: new Map() };
  const finish = () => {
    const t = cur.text.replace(/\n{3,}/g, "\n\n").replace(/\s+$/, "");
    // comments left open at the end of a part end there
    for (const [id, from] of cur.starts) cur.comments.set(id, { from, to: t.length });
    if (t || cur.comments.size) {
      const comments: DocxComment[] = [];
      for (const [id, at] of cur.comments) {
        const r = raws.get(id);
        if (!r || r.parent) continue;
        const replies = [...raws.values()].filter((x) => x.parent === id).map((x) => ({ author: x.author, created: x.date || new Date().toISOString(), text: x.text }));
        comments.push({ from: Math.min(at.from, t.length), to: Math.min(Math.max(at.to, at.from), t.length), author: r.author, created: r.date || new Date().toISOString(), text: r.text, resolved: r.done, replies });
      }
      comments.sort((a, b) => a.from - b.from);
      parts.push({ title: cur.title, text: t ? t + "\n" : "", comments });
    }
  };

  /** The runs of a paragraph (or a hyperlink in it) as Markdown, recording where comments start and end. */
  const inline = (el: El, base: number, out: { s: string }) => {
    type Seg = { s: string; b: boolean; i: boolean; st: boolean };
    let segs: Seg[] = [];
    const flush = () => {
      for (const g of merge(segs)) out.s += styled(g);
      segs = [];
    };
    for (const c of el.children) {
      switch (c.name) {
        case "w:r": {
          const pr = child(c, "w:rPr");
          const b = on(child(pr ?? c, "w:b")) && !!pr;
          const i = on(child(pr ?? c, "w:i")) && !!pr;
          const st = !!pr && (on(child(pr, "w:strike")) || on(child(pr, "w:dstrike")));
          for (const x of c.children) {
            if (x.name === "w:t") segs.push({ s: x.text, b, i, st });
            else if (x.name === "w:tab") segs.push({ s: "\t", b, i, st });
            else if (x.name === "w:br" || x.name === "w:cr") segs.push({ s: "\n", b: false, i: false, st: false });
            else if (x.name === "w:drawing" || x.name === "w:pict") left.pictures++;
            else if (x.name === "w:footnoteReference" || x.name === "w:endnoteReference") left.footnotes++;
          }
          break;
        }
        case "w:hyperlink": {
          flush();
          const inner = { s: "" };
          inline(c, base + out.s.length, inner);
          const target = rels.get(c.attrs["r:id"] ?? "");
          out.s += target && inner.s.trim() ? `[${inner.s}](${target.replace(/ /g, "%20")})` : inner.s;
          break;
        }
        case "w:commentRangeStart":
          flush();
          cur.starts.set(attr(c, "id"), base + out.s.length);
          break;
        case "w:commentRangeEnd": {
          flush();
          const id = attr(c, "id");
          const from = cur.starts.get(id);
          if (from !== undefined) {
            cur.comments.set(id, { from, to: base + out.s.length });
            cur.starts.delete(id);
          }
          break;
        }
        case "w:ins":
        case "w:smartTag":
        case "w:customXml":
        case "w:fldSimple":
        case "w:sdtContent":
          flush();
          inline(c, base + out.s.length, out);
          break;
        case "w:sdt": {
          const sc = child(c, "w:sdtContent");
          if (sc) {
            flush();
            inline(sc, base + out.s.length, out);
          }
          break;
        }
        // w:del (a tracked deletion) and w:pPr are left out
      }
    }
    flush();
  };

  const paragraph = (p: El): { prefix: string; body: string; kind: "p" | "h" | "li" | "quote"; level: number; tight: boolean } => {
    const pr = child(p, "w:pPr");
    const style = styles.get(attr(child(pr ?? p, "w:pStyle"), "val")) ?? "";
    const outline = pr ? child(pr, "w:outlineLvl") : undefined;
    const hm = /^heading (\d)$/.exec(style);
    const level = style === "title" ? 1 : hm ? Number(hm[1]) : outline ? Number(attr(outline, "val")) + 1 : 0;
    const num = pr ? child(pr, "w:numPr") : undefined;
    if (level >= 1 && level <= 6) return { prefix: "#".repeat(level) + " ", body: "", kind: "h", level, tight: false };
    if (num) {
      const ilvl = attr(child(num, "w:ilvl"), "val") || "0";
      const isOrdered = ordered.get(attr(child(num, "w:numId"), "val"))?.get(ilvl) ?? false;
      return { prefix: "  ".repeat(Number(ilvl) || 0) + (isOrdered ? "1. " : "- "), body: "", kind: "li", level: 0, tight: true };
    }
    if (style.includes("quote")) return { prefix: "> ", body: "", kind: "quote", level: 0, tight: false };
    return { prefix: "", body: "", kind: "p", level: 0, tight: false };
  };

  let lastTight = false;
  const block = (el: El) => {
    for (const c of el.children) {
      if (c.name === "w:p") {
        const info = paragraph(c);
        if (info.kind === "h" && info.level === 1 && opts.split) {
          // a new chapter: its heading is the note's name, not a line of its text
          const out = { s: "" };
          inline(c, 0, out);
          const name = out.s.replace(/\s+/g, " ").trim();
          if (name) {
            finish();
            cur = { title: name, text: "", starts: new Map(), comments: new Map() };
            lastTight = false;
            continue;
          }
        }
        const sep = cur.text ? (info.tight && lastTight ? "\n" : "\n\n") : "";
        const base = cur.text.length + sep.length + info.prefix.length;
        const out = { s: "" };
        inline(c, base, out);
        const body = info.kind === "quote" ? out.s.replace(/\n/g, "\n> ") : out.s;
        if (!body.trim()) {
          // an empty paragraph: only what it records about comments counts
          continue;
        }
        cur.text += sep + info.prefix + body;
        lastTight = info.tight;
      } else if (c.name === "w:tbl") {
        const rows = findAll(c, "w:tr").map((tr) => findAll(tr, "w:tc").map((tc) => findAll(tc, "w:t").map((t) => t.text).join("").replace(/\|/g, "\\|").trim()));
        if (!rows.length) continue;
        const cols = Math.max(...rows.map((r) => r.length));
        const line = (r: string[]) => `| ${Array.from({ length: cols }, (_, i) => r[i] ?? "").join(" | ")} |`;
        const table = [line(rows[0]), `| ${Array(cols).fill("---").join(" | ")} |`, ...rows.slice(1).map(line)].join("\n");
        cur.text += (cur.text ? "\n\n" : "") + table;
        lastTight = false;
      } else if (c.name === "w:sdt") {
        const sc = child(c, "w:sdtContent");
        if (sc) block(sc);
      }
    }
  };

  const body = findAll(parseXml(docXml), "w:body")[0];
  if (body) block(body);
  finish();

  const leftOut: string[] = [];
  if (left.pictures) leftOut.push(`${left.pictures} ${left.pictures === 1 ? "picture" : "pictures"}`);
  if (left.footnotes) leftOut.push(`${left.footnotes} ${left.footnotes === 1 ? "footnote" : "footnotes"}`);
  return { title, parts: parts.length ? parts : [{ title, text: "", comments: [] }], left: leftOut };
}

type Seg = { s: string; b: boolean; i: boolean; st: boolean };
function merge(segs: Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const g of segs) {
    const last = out[out.length - 1];
    if (last && last.b === g.b && last.i === g.i && last.st === g.st) last.s += g.s;
    else out.push({ ...g });
  }
  return out;
}

/** A run with its marks, the spaces at its edges kept outside them (`**word** `, never `**word **`). */
function styled(g: Seg): string {
  if (!(g.b || g.i || g.st) || !g.s.trim()) return g.s;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(g.s)!;
  let core = m[2];
  if (g.st) core = `~~${core}~~`;
  if (g.i) core = `*${core}*`;
  if (g.b) core = `**${core}**`;
  return m[1] + core + m[3];
}
