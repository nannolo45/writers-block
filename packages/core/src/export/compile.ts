// Compile… (Phase 6): a work's chapters, in the binder's order, as one book: Word, PDF, EPUB or Markdown. Each
// chapter is its note as a reader sees it (properties, hidden text and Story Planner's marks left out), under its
// name as a level-1 heading unless the note starts with a heading of its own; a folder of chapters can give a part
// title. The book is then made by the same engines as Export as…, with a book's layout.
import { imageInfo, prepare, render, typst, type Loader } from "./export";
import { toEpub } from "./epub";
import { toDocx, type Img } from "./docx";
import type { Block, Inline, Prepared } from "./model";
import { holdersOf, parseNote } from "./parse";
import { bookWord, chapterLabel, type BookSize, type BookStyle, type Matter, type Numbering, type SceneBreak } from "./book";

export interface Chapter {
  title: string;
  text: string;
  /** A part's title page (a folder of chapters): only its title. */
  part?: boolean;
}

export interface BookOptions {
  title: string;
  author: string;
  lang: string;
  titlePage: boolean;
  toc: boolean;
  /** Each chapter's name as its heading (off: only the headings written in the notes). */
  headings: boolean;
  size: BookSize;
  /** Publish's settings (all optional: Compile… without them makes the book it always made). */
  subtitle?: string;
  style?: BookStyle;
  numbering?: Numbering;
  sceneBreak?: SceneBreak;
  matter?: Partial<Matter>;
  /** The cover picture's bytes (PNG or JPEG). */
  cover?: Uint8Array | null;
}

/** One level-1 heading of the book, in order: a part's title, or a chapter's (with its label, "Capitolo tre"). */
export interface Head {
  part: boolean;
  label: string;
  /** The first heading of a binder item (a part, a chapter, a page of back matter): where the preview jumps to. */
  start: boolean;
}

/** The front matter, as blocks each engine sets on its own page. */
export interface Front {
  copyright: Block[];
  dedication: Block[];
  epigraph: Block[];
  epigraphBy: string;
}

/** The note's text without its properties block. */
function body(text: string): string {
  const m = /^---[ \t]*\r?\n[\s\S]*?\r?\n(---|\.\.\.)[ \t]*(\r?\n|$)/.exec(text);
  // hidden text (%% %%, <!-- -->, Story Planner's marks) goes, so no format keeps the spaces it leaves
  return (m ? text.slice(m[0].length) : text)
    .replace(/%%[\s\S]*?%%/g, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/([^\s]) {2,}(?=\S)/g, "$1 ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\s+/, "");
}

const h1s = (md: string) => parseNote(md).blocks.filter((b) => b.k === "h" && b.level === 1).length;
const heading = (title: string) => `# ${title.replace(/^#+\s*/, "").replace(/\n/g, " ")}`;

/** All the chapters as one Markdown text, a level-1 heading starting each, with what each level-1 heading is. */
export function bookPieces(chapters: Chapter[], o: Pick<BookOptions, "headings" | "numbering" | "matter"> & { lang?: string }): { text: string; heads: Head[]; starts: number[] } {
  const out: string[] = [];
  const heads: Head[] = [];
  /** For each chapter given, the number of the heading it starts at (its preview marker), or -1. */
  const starts: number[] = [];
  let n = 0;
  const add = (md: string, first: Omit<Head, "start"> | null) => {
    const count = h1s(md);
    for (let i = 0; i < count; i++) heads.push(i === 0 && first ? { ...first, start: true } : { part: false, label: "", start: false });
    out.push(md);
  };
  for (const c of chapters) {
    if (c.part) {
      starts.push(heads.length);
      add(heading(c.title), { part: true, label: "" });
      continue;
    }
    const b = body(c.text).replace(/\s+$/, "");
    const own = /^#\s+\S/.test(b);
    const md = [o.headings && !own ? heading(c.title) : "", b].filter(Boolean).join("\n\n");
    const titled = (o.headings && !own) || own;
    starts.push(md && titled ? heads.length : -1);
    if (!md) continue;
    add(md, titled ? { part: false, label: chapterLabel(++n, o.numbering ?? "none", o.lang ?? "en") } : null);
  }
  // the back matter: pages of their own, in the contents, without a chapter's number
  const back: [string, string | undefined][] = [
    [bookWord(o.lang ?? "en", "acknowledgements"), o.matter?.acknowledgements],
    [bookWord(o.lang ?? "en", "about"), o.matter?.about],
  ];
  for (const [title, t] of back) if (t?.trim()) add(`${heading(title)}\n\n${t.trim()}`, { part: false, label: "" });
  return { text: out.join("\n\n") + "\n", heads, starts };
}

/** All the chapters as one Markdown text, a level-1 heading starting each. */
export function bookText(chapters: Chapter[], o: Pick<BookOptions, "headings">): string {
  return bookPieces(chapters, o).text;
}

export function bookModel(chapters: Chapter[], o: BookOptions): Prepared {
  return prepare({ title: o.title, doc: bookText(chapters, o), threads: [], cats: [], statuses: [] }, false);
}

/** The words a reader reads in the book (for a manuscript's first page). */
export function bookWords(text: string): number {
  return (text.replace(/^#+\s.*$/gm, "").match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) ?? []).length;
}

export function frontOf(o: Pick<BookOptions, "matter">): Front {
  const blocks = (t: string | undefined) => (t?.trim() ? parseNote(t.trim()).blocks : []);
  return { copyright: blocks(o.matter?.copyright), dedication: blocks(o.matter?.dedication), epigraph: blocks(o.matter?.epigraph), epigraphBy: o.matter?.epigraphBy?.trim() ?? "" };
}

function sources(p: Prepared): string[] {
  const out = new Set<string>();
  for (const h of holdersOf(p.blocks)) for (const x of h.inl as Inline[]) if (x.t === "img") out.add(x.src);
  return [...out];
}

export type BookFormat = "pdf" | "epub" | "docx" | "md";

/** The book in one format: bytes or text (PDF: the Typst markup and its pictures, for Rust to typeset). */
export async function compileBook(
  format: BookFormat,
  chapters: Chapter[],
  o: BookOptions,
  load: Loader,
  id = o.title,
): Promise<{ bytes?: Uint8Array; text?: string; typst?: { source: string; files: Map<string, Uint8Array> } }> {
  const { text: doc, heads } = bookPieces(chapters, o);
  const p = prepare({ title: o.title, doc, threads: [], cats: [], statuses: [] }, false);
  const front = frontOf(o);
  const m = o.matter ?? {};
  if (format === "md") {
    const parts: string[] = [];
    if (o.titlePage) parts.push(`# ${o.title}`, ...(o.subtitle ? [`*${o.subtitle}*`] : []), ...(o.author ? [`*${o.author}*`] : []));
    if (m.copyright?.trim()) parts.push(m.copyright.trim());
    if (m.dedication?.trim()) parts.push(m.dedication.trim().split(/\n/).map((l) => (l.trim() ? `*${l.trim()}*` : "")).join("\n"));
    if (m.epigraph?.trim()) parts.push(m.epigraph.trim().split(/\n/).map((l) => `> ${l}`).join("\n") + (m.epigraphBy?.trim() ? `\n>\n> — ${m.epigraphBy.trim()}` : ""));
    const head = parts.length ? parts.join("\n\n") + "\n\n" : "";
    return { text: head + (await render("md", p, false, load)) };
  }
  const cover = o.cover ? imageInfo(o.cover) : null;
  if (format === "pdf") {
    const t = await typst(p, false, o.lang, load, {
      author: o.author,
      subtitle: o.subtitle ?? "",
      titlePage: o.titlePage,
      toc: o.toc,
      size: o.size,
      style: o.style ?? "classic",
      sceneBreak: o.sceneBreak ?? "line",
      heads,
      front,
      words: bookWords(doc),
      cover: cover ? `cover.${cover.type}` : undefined,
    });
    if (cover && o.cover) t.files.set(`cover.${cover.type}`, o.cover);
    return { typst: t };
  }
  const imgs = new Map<string, { bytes: Uint8Array; type: string; w: number; h: number } | null>();
  for (const src of sources(p)) {
    try {
      const bytes = await load(src);
      const info = bytes && imageInfo(bytes);
      const ext = info?.type ?? /\.(svg|gif|webp)$/i.exec(src)?.[1]?.toLowerCase();
      imgs.set(src, bytes && ext ? { bytes, type: ext, w: info?.w ?? 0, h: info?.h ?? 0 } : null);
    } catch {
      imgs.set(src, null);
    }
  }
  const style = o.style === "modern" ? "modern" : "classic";
  if (format === "epub")
    return {
      bytes: toEpub(p, {
        author: o.author,
        subtitle: o.subtitle,
        lang: o.lang,
        titlePage: o.titlePage,
        images: imgs,
        id,
        heads,
        front,
        style,
        sceneBreak: o.sceneBreak ?? "stars",
        cover: cover && o.cover ? { bytes: o.cover, type: cover.type } : undefined,
      }),
    };
  const word = new Map<string, Img | null>();
  for (const [k, v] of imgs) word.set(k, v && (v.type === "png" || v.type === "jpg") && v.w > 0 ? { bytes: v.bytes, type: v.type, w: v.w, h: v.h } : null);
  return { bytes: await toDocx(p, false, word, { author: o.author, subtitle: o.subtitle, heads, front, sceneBreak: o.sceneBreak ?? "stars", lang: o.lang }) };
}
