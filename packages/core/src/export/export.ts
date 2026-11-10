// Carried over from Note Export 1.1.0 (src/export.ts); only the PDF path changed (see render).
import { buildRemarks, placeMarkers, type CatIn, type StatusIn, type ThreadIn } from "./comments";
import { toDocx, type Img } from "./docx";
import type { Format, Inline, Prepared } from "./model";
import { holdersOf, parseNote } from "./parse";
import { toMarkdown } from "./md";
import { toTypst, type TypstOptions } from "./typst";

export type Loader = (src: string) => Promise<Uint8Array | null>;

export const FORMATS: { id: Format; name: string; ext: string; mime: string }[] = [
  { id: "docx", name: "Word", ext: "docx", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  { id: "pdf", name: "PDF", ext: "pdf", mime: "application/pdf" },
  { id: "md", name: "Markdown", ext: "md", mime: "text/markdown" },
];

/** Width and height of a PNG or JPEG, or null for anything else. */
export function imageInfo(b: Uint8Array): { type: "png" | "jpg"; w: number; h: number } | null {
  if (b.length > 24 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) {
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    return { type: "png", w: dv.getUint32(16), h: dv.getUint32(20) };
  }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2;
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) {
        i++;
        continue;
      }
      const m = b[i + 1];
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { type: "jpg", h: (b[i + 5] << 8) | b[i + 6], w: (b[i + 7] << 8) | b[i + 8] };
      i += 2 + ((b[i + 2] << 8) | b[i + 3]);
    }
  }
  return null;
}

export interface Source {
  title: string;
  doc: string;
  threads: ThreadIn[];
  cats: CatIn[];
  statuses: StatusIn[];
}

export function prepare(s: Source, includeClosed: boolean): Prepared {
  const { blocks } = parseNote(s.doc);
  const remarks = buildRemarks(s.doc, s.threads, s.cats, s.statuses, includeClosed);
  placeMarkers(blocks, remarks);
  return { title: s.title, doc: s.doc, blocks, remarks, images: { get: async () => null } };
}

function imageSources(p: Prepared): string[] {
  const out = new Set<string>();
  for (const h of holdersOf(p.blocks)) for (const x of h.inl as Inline[]) if (x.t === "img") out.add(x.src);
  return [...out];
}

async function loadImages(p: Prepared, load: Loader): Promise<Map<string, Img | null>> {
  const m = new Map<string, Img | null>();
  for (const src of imageSources(p)) {
    try {
      const bytes = await load(src);
      const info = bytes && imageInfo(bytes);
      m.set(src, bytes && info && info.w > 0 && info.h > 0 ? { bytes, ...info } : null);
    } catch {
      m.set(src, null);
    }
  }
  return m;
}

/**
 * Word and Markdown are made here, as in Note Export 1.1.0. PDF is no longer made in TypeScript (pdf-lib, with only
 * Helvetica): the app hands it to Rust's `typeset` crate (Typst), so it gets real fonts and hyphenation
 * (PLAN, section 6, "Export and compile").
 */
export async function render(format: Exclude<Format, "pdf">, p: Prepared, comments: boolean, load: Loader): Promise<Uint8Array | string> {
  if (format === "md") return toMarkdown(p.doc, p.remarks, comments);
  const imgs = await loadImages(p, load);
  return toDocx(p, comments, imgs);
}

/**
 * PDF: the Typst markup and the pictures it uses (PNG and JPEG with their size; SVG, GIF and WebP as they are),
 * for Rust's `typeset` to turn into the PDF.
 */
export async function typst(p: Prepared, comments: boolean, lang: string, load: Loader, book?: TypstOptions["book"]): Promise<{ source: string; files: Map<string, Uint8Array> }> {
  const files = new Map<string, Uint8Array>();
  const images = new Map<string, { file: string; w: number; h: number } | null>();
  let n = 0;
  for (const src of imageSources(p)) {
    try {
      const bytes = await load(src);
      if (!bytes) {
        images.set(src, null);
        continue;
      }
      const info = imageInfo(bytes);
      const ext = info ? info.type : /\.(svg|gif|webp)$/i.exec(src)?.[1]?.toLowerCase();
      if (!ext) {
        images.set(src, null);
        continue;
      }
      const file = `img/${++n}.${ext}`;
      files.set(file, bytes);
      images.set(src, { file, w: info?.w ?? 0, h: info?.h ?? 0 });
    } catch {
      images.set(src, null);
    }
  }
  return { source: toTypst(p, { lang, comments, images, book }), files };
}
