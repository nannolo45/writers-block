// EPUB 3 (Compile…, Phase 6, new): a work as an e-book that phones, e-readers and Kindle's Send to Kindle read. Made
// from Note Export's model, like Word and PDF: a title page, the contents, one file per chapter (each level-1
// heading starts one), pictures that could be read, one small stylesheet. No comments: a book is for readers.
import type { Block, Inline, Prepared } from "./model";
import { zip } from "./zipw";
import type { Front, Head } from "./compile";
import type { SceneBreak } from "./book";

export interface EpubOptions {
  author: string;
  lang: string;
  titlePage: boolean;
  /** Pictures that could be read, by their source in the note: the bytes and their kind. */
  images: Map<string, { bytes: Uint8Array; type: string } | null>;
  /** A stable id for the book (the work's path), so a reader sees a new export as the same book. */
  id: string;
  /** For the book's date (tests pass a fixed one). */
  now?: Date;
  /** Publish (all optional). */
  subtitle?: string;
  heads?: Head[];
  front?: Front;
  style?: "classic" | "modern";
  sceneBreak?: SceneBreak;
  cover?: { bytes: Uint8Array; type: "png" | "jpg" };
}

const BREAK_CSS: Record<SceneBreak, string> = {
  stars: `hr::after { content: "*\\00a0\\00a0\\00a0*\\00a0\\00a0\\00a0*"; }`,
  asterism: `hr::after { content: "\\2042"; font-size: 1.2em; }`,
  fleuron: `hr::after { content: "\\2766"; font-size: 1.3em; }`,
  line: `hr { border-top: 1px solid #999; width: 30%; margin: 1.2em auto; }`,
  space: `hr { margin: 0.8em 0; height: 0.8em; }`,
};
const MODERN_CSS = `h1 { text-align: left; font-weight: bold; margin: 2em 0 1.2em; padding-bottom: 0.3em; border-bottom: 1px solid #888; }
.label { text-align: left; font-size: 2.2em; font-weight: bold; color: #888; margin-top: 2em; }
p { text-indent: 0; margin: 0 0 0.7em; }
`;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const CSS = `body { font-family: serif; line-height: 1.5; margin: 0 5%; }
h1 { text-align: center; font-weight: normal; font-size: 1.6em; margin: 3em 0 1.5em; page-break-before: always; }
h2, h3, h4 { font-weight: bold; margin: 1.4em 0 0.6em; }
p { margin: 0; text-indent: 1.3em; text-align: justify; }
h1 + p, h2 + p, h3 + p, hr + p, blockquote + p, .first { text-indent: 0; }
blockquote { margin: 0.8em 1.5em; font-style: italic; }
blockquote p { text-indent: 0; }
hr { border: 0; text-align: center; margin: 1.2em 0; }
pre { white-space: pre-wrap; font-size: 0.85em; }
table { border-collapse: collapse; margin: 1em 0; }
td, th { border: 1px solid #999; padding: 0.2em 0.5em; }
img { max-width: 100%; }
.title { text-align: center; margin-top: 30%; }
.title h1 { page-break-before: auto; margin: 0 0 1em; font-size: 2em; }
.title p { text-align: center; text-indent: 0; font-size: 1.2em; }
.title .sub { font-style: italic; font-size: 1.05em; margin-bottom: 1.5em; }
.label { text-align: center; text-indent: 0; font-size: 0.8em; letter-spacing: 0.14em; text-transform: uppercase; margin: 3em 0 0; page-break-before: always; }
.label + h1 { margin-top: 0.6em; page-break-before: avoid; }
.part { margin-top: 35%; font-size: 1.9em; }
.copyright { margin-top: 60%; font-size: 0.8em; }
.copyright p, .dedication p, .epigraph p { text-indent: 0; text-align: left; }
.dedication { margin-top: 30%; text-align: center; font-style: italic; }
.dedication p { text-align: center; }
.epigraph { margin: 30% 0 0 25%; font-style: italic; }
.epigraph .by { text-align: right; font-style: normal; margin-top: 0.6em; }
.cover { margin: 0; padding: 0; text-align: center; }
.cover img { height: 100%; max-width: 100%; }
nav ol { list-style: none; padding: 0; }
nav li { margin: 0.4em 0; }
`;

const page = (title: string, lang: string, body: string, extra = "") =>
  `<?xml version="1.0" encoding="utf-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="${esc(lang)}" xml:lang="${esc(lang)}">
<head><meta charset="utf-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/>${extra}</head>
<body>
${body}
</body>
</html>
`;

export function toEpub(p: Prepared, o: EpubOptions): Uint8Array {
  const imgFiles = new Map<string, string>();
  let coverFile = "";
  const files: [string, Uint8Array | string][] = [];
  let n = 0;
  for (const [src, im] of o.images) {
    if (!im) continue;
    const ext = im.type === "jpg" || im.type === "jpeg" ? "jpg" : im.type;
    const name = `img/${++n}.${ext}`;
    imgFiles.set(src, name);
    files.push([`OEBPS/${name}`, im.bytes]);
  }

  const inline = (inl: Inline[]): string => {
    let s = "";
    for (const x of inl) {
      if (x.t === "text") {
        let e = esc(x.s);
        if (x.code) e = `<code>${e}</code>`;
        if (x.b) e = `<strong>${e}</strong>`;
        if (x.i) e = `<em>${e}</em>`;
        if (x.st) e = `<del>${e}</del>`;
        if (x.hl) e = `<mark>${e}</mark>`;
        if (x.href && /^(https?:|mailto:)/i.test(x.href)) e = `<a href="${esc(x.href)}">${e}</a>`;
        s += e;
      } else if (x.t === "br") s += "<br/>";
      else if (x.t === "img") {
        const f = imgFiles.get(x.src);
        s += f ? `<img src="${f}" alt="${esc(x.alt)}"/>` : `<em>[${esc(x.alt || x.src)}]</em>`;
      }
    }
    return s;
  };

  // the chapters: each level-1 heading starts one; anything before the first is a chapter without a title
  const chapters: { title: string; blocks: Block[]; head?: Head }[] = [];
  let h1 = 0;
  for (const b of p.blocks) {
    if (b.k === "h" && b.level === 1) chapters.push({ title: plainText(b.inl) || "Untitled", blocks: [b], head: o.heads?.[h1++] });
    else {
      if (!chapters.length) chapters.push({ title: "", blocks: [] });
      chapters[chapters.length - 1].blocks.push(b);
    }
  }

  const html = (blocks: Block[], head?: Head): string => {
    const out: string[] = [];
    // lists: open and close <ul>/<ol> by depth
    const stack: ("ul" | "ol")[] = [];
    const closeTo = (d: number) => {
      while (stack.length > d) out.push(`</li></${stack.pop()}>`);
    };
    for (const b of blocks) {
      if (b.k !== "li") closeTo(0);
      switch (b.k) {
        case "h":
          if (b.level === 1 && head?.label) out.push(`<p class="label">${esc(head.label)}</p>`);
          out.push(`<h${Math.min(b.level, 6)}${b.level === 1 && head?.part ? ` class="part"` : ""}>${inline(b.inl)}</h${Math.min(b.level, 6)}>`);
          break;
        case "p":
          out.push(`<p>${inline(b.inl)}</p>`);
          break;
        case "quote":
          out.push(`<blockquote><p>${inline(b.inl)}</p></blockquote>`);
          break;
        case "code":
          out.push(`<pre>${esc(b.inl.map((x) => (x.t === "text" ? x.s : "")).join(""))}</pre>`);
          break;
        case "hr":
          out.push("<hr/>");
          break;
        case "table":
          out.push(`<table>${b.rows.map((r, ri) => `<tr>${r.map((c) => (ri === 0 && b.header ? `<th>${inline(c.inl)}</th>` : `<td>${inline(c.inl)}</td>`)).join("")}</tr>`).join("")}</table>`);
          break;
        case "li": {
          const tag = b.ordered ? "ol" : "ul";
          const want = b.depth + 1;
          if (stack.length < want) {
            while (stack.length < want) {
              out.push(`<${tag}>`);
              stack.push(tag);
              if (stack.length < want) out.push("<li>");
            }
          } else {
            closeTo(want);
            out.push("</li>");
          }
          const box = b.task === null ? "" : b.task ? "☑ " : "☐ ";
          out.push(`<li>${box}${inline(b.inl)}`);
          break;
        }
      }
    }
    closeTo(0);
    return out.join("\n");
  };

  const lang = o.lang || "en";
  const spine: { id: string; file: string; title: string }[] = [];
  const front = new Set(["cover", "title", "copyright", "dedication", "epigraph"]);
  if (o.cover) {
    const name = `img/cover.${o.cover.type}`;
    files.push([`OEBPS/${name}`, o.cover.bytes]);
    coverFile = name;
    files.push(["OEBPS/cover.xhtml", page(p.title, lang, `<section class="cover" epub:type="cover"><img src="${name}" alt="${esc(p.title)}"/></section>`)]);
    spine.push({ id: "cover", file: "cover.xhtml", title: p.title });
  }
  if (o.titlePage) {
    files.push(["OEBPS/title.xhtml", page(p.title, lang, `<section class="title" epub:type="titlepage"><h1>${esc(p.title)}</h1>${o.subtitle ? `<p class="sub">${esc(o.subtitle)}</p>` : ""}${o.author ? `<p>${esc(o.author)}</p>` : ""}</section>`)]);
    spine.push({ id: "title", file: "title.xhtml", title: p.title });
  }
  const f = o.front;
  if (f?.copyright.length) {
    files.push(["OEBPS/copyright.xhtml", page(p.title, lang, `<section class="copyright" epub:type="copyright-page">\n${html(f.copyright)}\n</section>`)]);
    spine.push({ id: "copyright", file: "copyright.xhtml", title: "" });
  }
  if (f?.dedication.length) {
    files.push(["OEBPS/dedication.xhtml", page(p.title, lang, `<section class="dedication" epub:type="dedication">\n${html(f.dedication)}\n</section>`)]);
    spine.push({ id: "dedication", file: "dedication.xhtml", title: "" });
  }
  if (f?.epigraph.length) {
    files.push(["OEBPS/epigraph.xhtml", page(p.title, lang, `<section class="epigraph" epub:type="epigraph">\n${html(f.epigraph)}${f.epigraphBy ? `\n<p class="by">— ${esc(f.epigraphBy)}</p>` : ""}\n</section>`)]);
    spine.push({ id: "epigraph", file: "epigraph.xhtml", title: "" });
  }
  chapters.forEach((c, i) => {
    const file = `chapter-${String(i + 1).padStart(3, "0")}.xhtml`;
    files.push([`OEBPS/${file}`, page(c.title || p.title, lang, `<section epub:type="${c.head?.part ? "part" : "chapter"}">\n${html(c.blocks, c.head)}\n</section>`)]);
    spine.push({ id: `c${i + 1}`, file, title: c.title });
  });
  const tocItems = spine.filter((s) => !front.has(s.id) && s.title);
  files.push(["OEBPS/nav.xhtml", page("Contents", lang, `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${(tocItems.length ? tocItems : spine).map((s) => `<li><a href="${s.file}">${esc(s.title || p.title)}</a></li>`).join("")}</ol></nav>`)]);
  files.push(["OEBPS/style.css", CSS + BREAK_CSS[o.sceneBreak ?? "stars"] + "\n" + (o.style === "modern" ? MODERN_CSS : "")]);

  const modified = (o.now ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z");
  const media = (f: string) => (/\.png$/.test(f) ? "image/png" : /\.jpg$/.test(f) ? "image/jpeg" : /\.gif$/.test(f) ? "image/gif" : /\.svg$/.test(f) ? "image/svg+xml" : /\.webp$/.test(f) ? "image/webp" : "application/octet-stream");
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="${esc(lang)}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">urn:writers-block:${esc(o.id)}</dc:identifier>
<dc:title>${esc(p.title)}</dc:title>
<dc:language>${esc(lang)}</dc:language>
${o.author ? `<dc:creator>${esc(o.author)}</dc:creator>\n` : ""}<meta property="dcterms:modified">${modified}</meta>
${coverFile ? `<meta name="cover" content="cover-image"/>\n` : ""}
</metadata>
<manifest>
<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>
<item id="css" href="style.css" media-type="text/css"/>
${spine.map((s) => `<item id="${s.id}" href="${s.file}" media-type="application/xhtml+xml"/>`).join("\n")}
${[...imgFiles.values()].map((f, i) => `<item id="img${i + 1}" href="${f}" media-type="${media(f)}"/>`).join("\n")}
${coverFile ? `<item id="cover-image" href="${coverFile}" media-type="${media(coverFile)}" properties="cover-image"/>` : ""}
</manifest>
<spine>
${spine.map((s) => `<itemref idref="${s.id}"/>`).join("\n")}
</spine>
</package>
`;
  const container = `<?xml version="1.0" encoding="utf-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
<rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>
</container>
`;
  return zip([["mimetype", "application/epub+zip"], ["META-INF/container.xml", container], ["OEBPS/content.opf", opf], ...files]);
}

function plainText(inl: Inline[]): string {
  return inl
    .map((x) => (x.t === "text" ? x.s : x.t === "br" ? " " : ""))
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}
