// Links in the editor (Phase 5): `[[` autocomplete with notes, aliases, pictures and headings; pictures embedded
// with `![[…]]` shown in live preview; pictures pasted or dropped into the note saved in the vault and linked.
import { autocompletion, type Completion, type CompletionContext, type CompletionResult } from "@codemirror/autocomplete";
import { type Extension, RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { links as L } from "@wb/core";

export interface LinkItem {
  path: string;
  name: string;
  alias: string | null;
  note: boolean;
}

export interface LinkHost {
  /** Every note, alias and file, newest first. */
  items(): Promise<LinkItem[]>;
  /** How a link to `path` is best written (its name, or its path when the name is not unique). */
  wikiTarget(path: string): string;
  /** The headings of the note a link finds. */
  headings(target: string): Promise<{ level: number; text: string }[]>;
  /** A picture's address for the screen, or null; `from` is the note it is shown in. */
  picture(target: string, from: string): Promise<string | null>;
  /** The note shown now. */
  current(): string | null;
  /** Saves a pasted or dropped file in the vault; returns the text to insert (`![[name.png]]`). */
  attach(file: File): Promise<string | null>;
}

const PICTURE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

/** Scores a name for what was typed: every word must start a word of it (accents and case aside). */
function score(name: string, words: string[]): number {
  const hay = L.fold(name);
  let s = 0;
  for (const w of words) {
    const hits = L.wordHits(hay, w);
    if (!hits.length) {
      const i = hay.indexOf(w);
      if (i < 0) return -1;
      s += 5;
    } else s += hits[0] === 0 ? 0 : 1;
  }
  return s;
}

function linkSource(h: LinkHost) {
  return async (ctx: CompletionContext): Promise<CompletionResult | null> => {
    const line = ctx.state.doc.lineAt(ctx.pos);
    const before = line.text.slice(0, ctx.pos - line.from);
    const open = before.lastIndexOf("[[");
    if (open < 0 || before.slice(open).includes("]]")) return null;
    const typed = before.slice(open + 2);
    // a name never holds | or ]: past them the link is being closed, not named
    if (typed.includes("|") || typed.includes("]")) return null;
    const after = line.text.slice(ctx.pos - line.from);
    const closes = after.startsWith("]]");
    const from = line.from + open + 2;
    const hash = typed.indexOf("#");
    if (hash >= 0) {
      const target = typed.slice(0, hash);
      const hs = await h.headings(target);
      const words = L.termsOf(typed.slice(hash + 1)).map(L.fold);
      const options: Completion[] = hs
        .map((x) => ({ x, s: words.length ? score(x.text, words) : 0 }))
        .filter((o) => o.s >= 0)
        .sort((a, b) => a.s - b.s)
        .map(({ x }) => ({ label: x.text, detail: "#".repeat(x.level), apply: `${x.text}${closes ? "" : "]]"}` }));
      return { from: from + hash + 1, options, filter: false };
    }
    const words = L.termsOf(typed).map(L.fold);
    const items = await h.items();
    const seen = new Set<string>();
    const ranked = items
      .map((it) => ({ it, s: words.length ? score(it.name, words) : 0 }))
      .filter((o) => o.s >= 0)
      .sort((a, b) => a.s - b.s)
      .filter(({ it }) => {
        const k = `${it.path}|${it.alias ?? ""}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .slice(0, 60);
    const options: Completion[] = ranked.map(({ it }) => {
      const target = h.wikiTarget(it.path);
      const text = it.alias ? `${target}|${it.alias}` : target;
      const dir = it.path.includes("/") ? it.path.slice(0, it.path.lastIndexOf("/")) : "";
      return {
        label: it.name,
        detail: it.alias ? `→ ${L.linkName(it.path)}` : dir,
        type: it.note ? "text" : "variable",
        apply: `${text}${closes ? "" : "]]"}`,
      };
    });
    if (typed.trim() && !ranked.some(({ it }) => L.fold(it.name) === L.fold(typed.trim()))) {
      options.push({ label: typed.trim(), detail: "new note", apply: `${typed.trim()}${closes ? "" : "]]"}` });
    }
    return { from, options, filter: false };
  };
}

class Picture extends WidgetType {
  constructor(
    readonly target: string,
    readonly from: string,
    readonly host: LinkHost,
    readonly width: number | null = null,
    readonly height: number | null = null,
    readonly web = false,
  ) {
    super();
  }
  eq(o: Picture) {
    return o.target === this.target && o.from === this.from && o.width === this.width && o.height === this.height && o.web === this.web;
  }
  toDOM() {
    const box = document.createElement("span");
    box.className = "cm-picture";
    const img = document.createElement("img");
    img.alt = this.target;
    // A size from the link (`|300`, `|300x200`) is a most: the picture never grows past the note's width.
    if (this.width) img.style.width = `${this.width}px`;
    if (this.height) {
      img.style.height = `${this.height}px`;
      img.style.objectFit = "contain";
    }
    if (this.width || this.height) img.style.maxHeight = "none";
    box.append(img);
    if (this.web) img.src = this.target;
    else
      void this.host.picture(this.target, this.from).then((src) => {
        if (src) img.src = src;
        else box.textContent = `Picture not found: ${this.target}`;
      });
    return box;
  }
  ignoreEvent() {
    return false;
  }
}

/** `![[name.png]]`, `![[name.png|300]]`, `![[name.png|alt|300x200]]`. */
const EMBED = /!\[\[([^\]|#\n]+)((?:[|#][^\]\n]*)?)\]\]/g;
/** `![alt](name.png)`, `![alt|300](<a name.png>)`, `![](https://…/a.png)`. */
const MD_PICTURE = /!\[([^\[\]\n]*)\]\(([^()\n]+?)\)/g;

function pictures(view: EditorView, h: LinkHost): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  if (!view.dom.classList.contains("is-live")) return b.finish();
  const from = h.current() ?? "";
  const sel = view.state.selection.main;
  const found: { a: number; z: number; w: Picture }[] = [];
  for (const r of view.visibleRanges) {
    const text = view.state.doc.sliceString(r.from, r.to);
    for (const m of text.matchAll(EMBED)) {
      const target = m[1].trim();
      if (!PICTURE.test(target)) continue;
      const size = L.pictureSize(m[2].startsWith("|") ? m[2].slice(1) : null);
      const a = r.from + m.index!;
      found.push({ a, z: a + m[0].length, w: new Picture(target, from, h, size.width, size.height) });
    }
    for (const m of text.matchAll(MD_PICTURE)) {
      const web = L.webAddress(m[2]);
      const path = web ? null : L.mdTarget(m[2]);
      const target = web ?? path;
      if (!target || (!web && !PICTURE.test(target.replace(/#.*$/, "")))) continue;
      const size = L.pictureSize(m[1].includes("|") ? m[1] : /^\d/.test(m[1]) ? m[1] : null);
      const a = r.from + m.index!;
      found.push({ a, z: a + m[0].length, w: new Picture(target, from, h, size.width, size.height, !!web) });
    }
  }
  found.sort((x, y) => x.a - y.a);
  let last = -1;
  for (const { a, z, w } of found) {
    if (a < last) continue;
    // While the cursor is on its line, the link is shown to edit.
    const line = view.state.doc.lineAt(a);
    if (sel.head >= line.from && sel.head <= line.to) continue;
    b.add(a, z, Decoration.replace({ widget: w }));
    last = z;
  }
  return b.finish();
}

function picturePlugin(h: LinkHost) {
  return ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(v: EditorView) {
        this.decorations = pictures(v, h);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.viewportChanged || u.selectionSet) this.decorations = pictures(u.view, h);
      }
    },
    { decorations: (v) => v.decorations },
  );
}

function attaching(h: LinkHost): Extension {
  const put = async (view: EditorView, files: File[], at: number) => {
    const texts: string[] = [];
    for (const f of files) {
      const t = await h.attach(f);
      if (t) texts.push(t);
    }
    if (!texts.length) return;
    const insert = texts.join("\n");
    view.dispatch({ changes: { from: at, insert }, selection: { anchor: at + insert.length }, userEvent: "input.paste" });
  };
  return EditorView.domEventHandlers({
    paste(e, view) {
      const files = [...(e.clipboardData?.files ?? [])];
      if (!files.length) return false;
      e.preventDefault();
      void put(view, files, view.state.selection.main.head);
      return true;
    },
    drop(e, view) {
      const files = [...(e.dataTransfer?.files ?? [])];
      if (!files.length) return false;
      e.preventDefault();
      const at = view.posAtCoords({ x: e.clientX, y: e.clientY }) ?? view.state.selection.main.head;
      void put(view, files, at);
      return true;
    },
  });
}

export function linkTools(h: LinkHost): Extension {
  return [
    autocompletion({ override: [linkSource(h)], activateOnTyping: true, icons: false, closeOnBlur: true }),
    picturePlugin(h),
    attaching(h),
    EditorView.baseTheme({
      ".cm-picture": { display: "inline-block", maxWidth: "100%", margin: "4px 0" },
      ".cm-picture img": { maxWidth: "100%", maxHeight: "60vh", borderRadius: "6px", display: "block" },
    }),
  ];
}
