// Compile… (Phase 6): a work's chapters, in the binder's order, as one book: Word, PDF, EPUB or Markdown. Each
// chapter is its note as a reader sees it (properties, hidden text and Story Planner's marks left out), under its
// name as a level-1 heading unless the note starts with a heading of its own; a folder of chapters can give a part
// title. The book is then made by the same engines as Export as…, with a book's layout.
import { imageInfo, prepare, render, typst, type Loader } from "./export";
import { toEpub } from "./epub";
import { toDocx, type Img } from "./docx";
import type { Inline, Prepared } from "./model";
import { holdersOf } from "./parse";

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
  size: "a5" | "a4" | "us-trade";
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

/** All the chapters as one Markdown text, a level-1 heading starting each. */
export function bookText(chapters: Chapter[], o: Pick<BookOptions, "headings">): string {
  const out: string[] = [];
  for (const c of chapters) {
    if (c.part) {
      out.push(`# ${c.title}`);
      continue;
    }
    const b = body(c.text).replace(/\s+$/, "");
    const own = /^#\s+\S/.test(b);
    if (o.headings && !own) out.push(`# ${c.title}`);
    if (b) out.push(b);
  }
  return out.join("\n\n") + "\n";
}

export function bookModel(chapters: Chapter[], o: BookOptions): Prepared {
  return prepare({ title: o.title, doc: bookText(chapters, o), threads: [], cats: [], statuses: [] }, false);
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
  const p = bookModel(chapters, o);
  if (format === "md") {
    const head = o.titlePage ? `# ${o.title}\n\n${o.author ? `*${o.author}*\n\n` : ""}` : "";
    return { text: head + (await render("md", p, false, load)) };
  }
  if (format === "pdf") return { typst: await typst(p, false, o.lang, load, { author: o.author, titlePage: o.titlePage, toc: o.toc, size: o.size }) };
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
  if (format === "epub") return { bytes: toEpub(p, { author: o.author, lang: o.lang, titlePage: o.titlePage, images: imgs, id }) };
  const word = new Map<string, Img | null>();
  for (const [k, v] of imgs) word.set(k, v && (v.type === "png" || v.type === "jpg") && v.w > 0 ? { bytes: v.bytes, type: v.type, w: v.w, h: v.h } : null);
  return { bytes: await toDocx(p, false, word, { author: o.author }) };
}
