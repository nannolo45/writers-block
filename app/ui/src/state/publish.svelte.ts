// Publish mode (Phase 6; APP_DESIGN, sections 3 and 10): a work's book. Its settings are kept in the work's own file
// (`_works/<key>.md`, `book`), so every device makes the same book. The preview is the real book: the same Typst
// markup as the PDF, laid out by Rust (`book_layout`) and drawn one page at a time (`book_page`), so what he sees
// beside the text is what Publish will make. EPUB, Word and Markdown are made from the same chapters and settings.
import { readBook, bookToSave, stripNumber, type BookSettings, type BookFormat } from "@wb/core/src/export/book";
import { works as W } from "@wb/core";
import { ws, titleOf } from "./workspace.svelte";
import { works, type Work } from "./works.svelte";
import { settings, saveSettings } from "./settings.svelte";
import { writing } from "./writing.svelte";
import { links } from "./links.svelte";
import { host, type BookLayout } from "../host";

export const FORMAT_NAMES: Record<BookFormat, string> = { pdf: "PDF", epub: "EPUB", docx: "Word", md: "Markdown" };
const EXT: Record<BookFormat, string> = { pdf: "pdf", epub: "epub", docx: "docx", md: "md" };

export interface BookItem {
  path: string;
  depth: number;
  folder: boolean;
}

class Publish {
  /** The laid-out book shown (null before the first layout). */
  layout: BookLayout | null = $state.raw(null);
  /** The page shown, from 0. */
  page = $state(0);
  busy = $state(false);
  publishing = $state(false);
  error = $state("");
  /** Which page each note of the book starts on (from the layout's markers). */
  pageOf: Map<string, number> = $state.raw(new Map());
  /** The work the layout is of. */
  of: string | null = $state(null);
  /** The open note the page last followed: the page jumps only when another chapter is opened. */
  followed: string | null = null;
  private svgs = new Map<number, Promise<string>>();
  private seq = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  // ── settings ─────────────────────────────────────────────────────────────────────────────────────────────

  /** The work's book settings, with every field (his last format and size are the defaults of a new book). */
  settingsOf(w: Work): BookSettings {
    return readBook(w.data?.book, { size: settings.compileSize, format: settings.compileFormat });
  }
  /** Keeps a change in the work's file and lays the book out again. */
  async save(w: Work, patch: Partial<BookSettings>) {
    const next = { ...this.settingsOf(w), ...patch };
    settings.compileFormat = next.format;
    settings.compileSize = next.size;
    saveSettings();
    await works.store?.update(w.path, w.kind, { book: bookToSave(next) });
    this.soon(w, 300);
  }
  /** The title, subtitle and author: the work's own (the Library shows them too). */
  async setInfo(w: Work, patch: { title?: string; subtitle?: string; author?: string }) {
    const clean = Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v?.trim() ? v.trim() : undefined]));
    await works.store?.update(w.path, w.kind, clean);
    this.soon(w, 300);
  }
  titleOf(w: Work) {
    return w.data?.title?.trim() || w.title;
  }
  authorOf(w: Work) {
    return (typeof w.data?.author === "string" && w.data.author.trim()) || settings.author;
  }

  // ── what goes in ─────────────────────────────────────────────────────────────────────────────────────────

  /** The notes and folders of the work in the binder's order (the plan's order first), without its Bible. */
  items(w: Work): BookItem[] {
    const bible = W.bibleFolder(w);
    return works.notesOf(w).filter((n) => !bible || (n.path !== bible && !n.path.startsWith(bible + "/")));
  }
  /** A Scrivener project's Draft folder: only its notes go in, until he chooses otherwise. */
  draftOf(w: Work): string | null {
    return this.items(w).find((n) => n.folder && /^(draft|bozza|manuscript|manoscritto|entwurf)$/i.test(titleOf(n.path)))?.path ?? null;
  }
  /** Whether a note goes in the book. */
  includes(w: Work, b: BookSettings, path: string): boolean {
    if (b.leaveOut.includes(path)) return false;
    const draft = this.draftOf(w);
    const chosen = w.data?.book && typeof w.data.book === "object" && "leaveOut" in w.data.book;
    return !draft || !!chosen || path.startsWith(draft + "/");
  }
  async toggle(w: Work, path: string) {
    const b = this.settingsOf(w);
    const notes = this.items(w).filter((n) => !n.folder);
    // the first choice writes the whole list, so the Draft rule stops applying
    const out = new Set(notes.filter((n) => !this.includes(w, b, n.path)).map((n) => n.path));
    if (out.has(path)) out.delete(path);
    else out.add(path);
    await this.save(w, { leaveOut: [...out] });
  }
  async togglePart(w: Work, path: string) {
    const b = this.settingsOf(w);
    await this.save(w, { parts: b.parts.includes(path) ? b.parts.filter((p) => p !== path) : [...b.parts, path] });
  }
  name(b: BookSettings, path: string) {
    return b.stripNumbers ? stripNumber(titleOf(path)) : titleOf(path);
  }

  /** The chapters in order, with the note each comes from. */
  private async chapters(w: Work, b: BookSettings) {
    const p = ws.platform!;
    const chapters: { title: string; text: string; part?: boolean }[] = [];
    const paths: string[] = [];
    let first = "";
    for (const n of this.items(w)) {
      if (n.folder) {
        if (b.parts.includes(n.path)) {
          chapters.push({ title: this.name(b, n.path), text: "", part: true });
          paths.push(n.path);
        }
        continue;
      }
      if (!this.includes(w, b, n.path)) continue;
      const text = (ws.active === n.path ? ws.hooks.text() : null) ?? (await p.read(n.path)) ?? "";
      if (!first && text.trim()) first = text;
      chapters.push({ title: this.name(b, n.path), text });
      paths.push(n.path);
    }
    return { chapters, paths, lang: writing.langsFor(first)[0] ?? settings.languages[0] ?? "en" };
  }
  private async options(w: Work, b: BookSettings, lang: string) {
    const cover = b.cover && typeof w.data?.cover === "string" ? await ws.platform!.readBytes(w.data.cover).catch(() => null) : null;
    return {
      title: this.titleOf(w),
      subtitle: typeof w.data?.subtitle === "string" ? w.data.subtitle : "",
      author: this.authorOf(w),
      lang,
      titlePage: b.titlePage,
      toc: b.toc,
      headings: b.headings,
      size: b.size,
      style: b.style,
      numbering: b.numbering,
      sceneBreak: b.sceneBreak,
      matter: b,
      cover,
    };
  }
  /** Pictures are found from the work's folder, the nearest place to look. */
  private loader(w: Work) {
    return async (src: string) => {
      const target = links.resolve(decodeURIComponent(src), `${w.folder ? w.path : w.path.replace(/\/[^/]*$/, "")}/x.md`);
      return target ? ws.platform!.readBytes(target) : null;
    };
  }

  // ── the preview ──────────────────────────────────────────────────────────────────────────────────────────

  /** Lays the book out again after a pause (typing, a setting changed). */
  soon(w: Work, ms = 1500) {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.refresh(w), ms);
  }
  async refresh(w: Work) {
    if (!ws.platform) return;
    const mine = ++this.seq;
    this.busy = true;
    try {
      const b = this.settingsOf(w);
      const { chapters, paths, lang } = await this.chapters(w, b);
      const c = await import("@wb/core/src/export/compile");
      const o = await this.options(w, b, lang);
      const made = await c.compileBook("pdf", chapters, o, this.loader(w), w.path);
      const layout = await host.bookLayout(made.typst!.source, made.typst!.files);
      if (mine !== this.seq) return;
      const { starts } = c.bookPieces(chapters, o);
      const at = new Map(layout.marks.map(([n, page]) => [n, page]));
      const pageOf = new Map<string, number>();
      starts.forEach((h, i) => {
        const pg = h >= 0 ? at.get(h) : undefined;
        if (pg !== undefined) pageOf.set(paths[i], pg);
      });
      const fresh = this.of !== w.path;
      // the page stays on the same chapter (and as far into it) when the book is laid out again
      const was = fresh ? null : this.noteAt(this.page);
      const into = was !== null ? this.page - (this.pageOf.get(was) ?? this.page) : 0;
      const before = this.page;
      this.svgs.clear();
      this.of = w.path;
      this.pageOf = pageOf;
      this.layout = layout;
      this.error = "";
      if (fresh) {
        this.followed = null;
        this.page = 0;
      } else if (was !== null && pageOf.has(was)) this.page = pageOf.get(was)! + into;
      else this.page = before;
      this.page = Math.min(this.page, Math.max(0, layout.pages - 1));
    } catch (e) {
      if (mine === this.seq) this.error = e instanceof Error ? e.message : String(e);
    } finally {
      if (mine === this.seq) this.busy = false;
    }
  }
  /** One page as SVG, drawn once per layout. */
  svg(n: number): Promise<string> {
    let s = this.svgs.get(n);
    if (!s) {
      s = host.bookPage(n);
      this.svgs.set(n, s);
    }
    return s;
  }
  go(n: number) {
    if (!this.layout) return;
    this.page = Math.max(0, Math.min(this.layout.pages - 1, n));
  }
  /** The note whose chapter the page belongs to (the last start at or before it). */
  noteAt(page: number): string | null {
    let best: string | null = null;
    let bp = -1;
    for (const [path, pg] of this.pageOf) if (pg <= page && pg > bp && !ws.entries.some((e) => e.path === path && e.kind === "folder")) [best, bp] = [path, pg];
    return best;
  }

  // ── making the book ──────────────────────────────────────────────────────────────────────────────────────

  /** The file the book is written to: the Exports folder, the title as its name. */
  outOf(w: Work, b: BookSettings) {
    const folder = settings.exportFolder.trim().replace(/^\/+|\/+$/g, "") || "Exports";
    return { folder, path: `${folder}/${this.titleOf(w).replace(/[\\/:*?"<>|]/g, " ").trim() || "Book"}.${EXT[b.format]}` };
  }
  async publish(w: Work) {
    const p = ws.platform;
    if (!p || this.publishing) return;
    this.publishing = true;
    try {
      await ws.flushAll();
      const b = this.settingsOf(w);
      const { chapters, lang } = await this.chapters(w, b);
      const count = chapters.filter((c) => !c.part).length;
      if (!count) {
        ws.say("Nothing goes in the book yet: choose its notes in Book settings.");
        return;
      }
      const c = await import("@wb/core/src/export/compile");
      const made = await c.compileBook(b.format, chapters, await this.options(w, b, lang), this.loader(w), w.path);
      const { folder, path } = this.outOf(w, b);
      if (!ws.entries.some((e) => e.path === folder)) await p.mkdir(folder).catch(() => {});
      if (made.typst) await host.exportPdf(path, made.typst.source, made.typst.files);
      else if (made.text !== undefined) await p.write(path, made.text);
      else if (made.bytes) await p.writeBytes(path, made.bytes);
      await ws.refresh();
      ws.say(`“${this.titleOf(w)}” published as ${FORMAT_NAMES[b.format]}: ${path}.`, { label: "Open", run: () => void host.openFile(path).catch((e) => ws.say(`It could not be opened here (${e instanceof Error ? e.message : e}). It is in ${path}.`)) }, 9000);
    } catch (e) {
      ws.say(`The book could not be made: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      this.publishing = false;
    }
  }
}

export const publish = new Publish();
