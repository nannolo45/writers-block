// Live preview: the note reads as prose while it stays plain Markdown underneath.
//
// - Markdown marks (#, **, *, ~~, `, link brackets and addresses, >) are hidden on every line the cursor is not on,
//   and come back on the line being edited. Headings are sized, quotes get a rule, bullets become dots.
// - Hidden text (properties, %% comments, Story Planner's marks and crossed-out text, everything below
//   "sp:extra") is folded into a small chip, using the core's one rule (core/readers, `hiddenRanges`), the same rule
//   word counts and export use. Moving the cursor into a chip, or tapping it, opens it for editing.
// - Source mode shows every character as it is.
import { RangeSetBuilder, StateEffect, StateField, type EditorState, type Extension, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { hiddenRanges, links } from "@wb/core";

const HIGHLIGHT = /==(?=[^\s=])([^\n]*?[^\s=])==/g;

/** The lines touched by the selection (where marks are shown). */
function activeLines(state: EditorState): Set<number> {
  const out = new Set<number>();
  for (const r of state.selection.ranges) {
    const a = state.doc.lineAt(r.from).number;
    const b = state.doc.lineAt(r.to).number;
    for (let n = a; n <= b; n++) out.add(n);
  }
  return out;
}

// ── hidden text, folded into chips ─────────────────────────────────────────────────────────────────────────

// ── Story Planner's block heads ────────────────────────────────────────────────────────────────────────────
// In a story's note, a block's mark is drawn as the block's head: its number, its title, its plotline's colour
// (PLAN, section 6, "The manuscript is the real editor"). The story screens say what each block is.

export interface HeadInfo {
  /** "3", "×" (crossed out), "⑂" (branch), "–" (set aside). */
  n: string;
  color: string;
}
let headInfo: (id: string) => HeadInfo | null = () => null;
export function setHeadInfo(fn: (id: string) => HeadInfo | null) {
  headInfo = fn;
}
/** Sent when the story's blocks changed, so the heads are drawn again. */
export const redrawHeads = StateEffect.define<null>();

const MARK = /^%%\s*sp:(\/|[A-Za-z0-9_-]+)((?:\s+(?:crossed|aside|branch))*)\s*(?:·\s*([^%]*?))?\s*%%$/;

class Chip extends WidgetType {
  constructor(
    readonly label: string,
    readonly kind: string,
    readonly at: number,
    readonly head: HeadInfo | null = null,
  ) {
    super();
  }
  eq(o: Chip) {
    return o.label === this.label && o.kind === this.kind && o.at === this.at && o.head?.n === this.head?.n && o.head?.color === this.head?.color;
  }
  toDOM(view: EditorView) {
    const s = document.createElement("span");
    if (this.head) {
      s.className = `cm-head cm-head-${this.kind}`;
      s.style.setProperty("--lane", this.head.color);
      const n = document.createElement("span");
      n.className = "cm-head-n";
      n.textContent = this.head.n;
      const t = document.createElement("span");
      t.className = "cm-head-t";
      t.textContent = this.label;
      s.append(n, t);
    } else {
      s.className = `cm-chip cm-chip-${this.kind}`;
      // 0.28.1 (his question: "are these blocks?"): yes, a story block's start; say so, quietly, in his case
      s.textContent = this.kind === "mark" || this.kind === "crossed" ? `§ ${this.label}` : this.kind === "end" ? `${this.label || "Block"} §` : this.label;
    }
    const block = this.kind === "mark" || this.kind === "crossed";
    s.title = block ? `Story block “${this.label}”: tap for what it is and what you can do` : this.kind === "end" ? `End of the story block “${this.label}”. Readers and exports don't see it.` : "Hidden from readers. Tap to show.";
    s.addEventListener("mousedown", (e) => {
      e.preventDefault();
      if (block) {
        // 0.28.1 (his note: "not clear what you do with them"): a block's mark opens a short menu (Editor.svelte)
        const r = s.getBoundingClientRect();
        view.dom.dispatchEvent(new CustomEvent("wb-block", { bubbles: true, detail: { label: this.label, at: this.at, x: r.left, y: r.bottom + 4 } }));
        return;
      }
      view.dispatch({ selection: { anchor: this.at } });
      view.focus();
    });
    return s;
  }
  ignoreEvent() {
    return false;
  }
}

function chipFor(text: string, kind: string): { label: string; kind: string; id?: string } {
  if (kind === "properties") return { label: "Properties", kind: "props" };
  if (kind === "extra") return { label: "Set aside and branches · hidden", kind: "extra" };
  const one = text.trim();
  const m = MARK.exec(one);
  if (m) {
    if (m[1] === "/") return { label: "end of block", kind: "end" };
    const flags = m[2].trim();
    const title = (m[3] ?? "").trim() || "Block";
    return { label: flags.includes("crossed") ? `${title} · crossed out` : flags.includes("aside") ? `${title} · set aside` : title, kind: flags.includes("crossed") ? "crossed" : "mark", id: m[1] };
  }
  return { label: one.includes("\n") ? "hidden text" : "comment", kind: "comment" };
}

function hiddenDecorations(state: EditorState, live: boolean): DecorationSet {
  if (!live) return Decoration.none;
  const text = state.doc.toString();
  const sel = state.selection.ranges;
  const b = new RangeSetBuilder<Decoration>();
  let lastKind = "";
  let lastEnd = -1;
  const open: string[] = []; // the titles of the blocks open here, for their end marks
  for (const h of hiddenRanges(text)) {
    // The hidden body right under a crossed-out or set-aside mark is that block's text.
    const bodyOf = /^\s*$/.test(text.slice(lastEnd, h.from)) && (lastKind === "crossed" || lastKind === "aside") ? lastKind : "";
    // Trailing line break stays, so the next line keeps its place.
    let to = h.to;
    if (text[to - 1] === "\n") to--;
    if (to <= h.from) continue;
    const c = chipFor(text.slice(h.from, to), h.kind);
    // 0.28.3 (his ask: an end like a closing parenthesis): the end mark names the block it closes
    if (c.kind === "mark" || c.kind === "crossed") open.push(c.label.replace(/ · (crossed out|set aside)$/, ""));
    else if (c.kind === "end") c.label = open.pop() ?? "";
    if (bodyOf && c.kind === "comment") {
      c.label = bodyOf === "crossed" ? "crossed-out text" : "set-aside text";
      c.kind = "body";
    }
    lastKind = c.kind === "crossed" ? "crossed" : /set aside$/.test(c.label) ? "aside" : c.kind;
    lastEnd = h.to;
    if (sel.some((r) => r.from <= to && r.to >= h.from)) continue; // the cursor is in it: shown for editing
    b.add(h.from, to, Decoration.replace({ widget: new Chip(c.label, c.kind, h.from, c.id ? headInfo(c.id) : null) }));
  }
  return b.finish();
}

/** 0.28.3: the lines inside a story block carry a light rule on the left, from its § start to its end, like a bracket. */
const inBlock = Decoration.line({ class: "cm-inblock" });
function blockLines(state: EditorState, live: boolean): DecorationSet {
  if (!live) return Decoration.none;
  const text = state.doc.toString();
  const b = new RangeSetBuilder<Decoration>();
  let depth = 0;
  let from = -1;
  for (const h of hiddenRanges(text)) {
    if (h.kind !== "comment") continue;
    const m = MARK.exec(text.slice(h.from, h.to).trim());
    if (!m) continue;
    if (m[1] !== "/") {
      if (depth++ === 0) from = h.to;
    } else if (depth > 0 && --depth === 0 && from >= 0) {
      const first = state.doc.lineAt(Math.min(from, state.doc.length)).number;
      const last = state.doc.lineAt(h.from).number - 1;
      for (let l = first; l <= last; l++) {
        const line = state.doc.line(l);
        if (line.from >= from) b.add(line.from, line.from, inBlock);
      }
    }
  }
  return b.finish();
}
const blockLinesField = (live: boolean) =>
  StateField.define<DecorationSet>({
    create: (s) => blockLines(s, live),
    update: (deco, tr) => (tr.docChanged ? blockLines(tr.state, live) : deco),
    provide: (f) => EditorView.decorations.from(f),
  });

export const hiddenField = (live: boolean) =>
  StateField.define<DecorationSet>({
    create: (s) => hiddenDecorations(s, live),
    update: (deco, tr) => (tr.docChanged || tr.selection || tr.effects.some((e) => e.is(redrawHeads)) ? hiddenDecorations(tr.state, live) : deco),
    provide: (f) => EditorView.decorations.from(f),
  });

// ── Markdown marks and line styles ─────────────────────────────────────────────────────────────────────────

class Bullet extends WidgetType {
  eq() {
    return true;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-bullet";
    s.textContent = "•";
    return s;
  }
}

const hide = Decoration.replace({});
const bullet = Decoration.replace({ widget: new Bullet() });
const lineClass = (c: string) => Decoration.line({ class: c });
const MD_LINK = /^\[([^\[\]\n]*)\]\(([^()\n]+?)\)$/;
const PICTURE_FILE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)(#.*)?$/i;
/** A Markdown picture `![…](a.png)` (or one on the web) that editor/links.ts draws. */
function isPicture(md: string): boolean {
  const m = /^!\[[^\[\]\n]*\]\(([^()\n]+?)\)$/.exec(md);
  if (!m) return false;
  let t = m[1].trim();
  if (t.startsWith("<") && t.endsWith(">")) t = t.slice(1, -1);
  t = t.replace(/\s+["'(].*$/, "");
  return /^https?:/i.test(t) || PICTURE_FILE.test(t);
}
const WIKILINK = /\[\[([^\]|\n]+)(?:\|([^\]\n]+))?\]\]/g;

function markDecorations(view: EditorView, live: boolean): DecorationSet {
  const { state } = view;
  const active = live ? activeLines(state) : new Set<number>();
  const decos: Range<Decoration>[] = [];
  const doc = state.doc;
  const onActive = (pos: number) => active.has(doc.lineAt(pos).number);
  // Inline marks show only while the cursor is in (or touching) their own element, as in Obsidian.
  const near = (a: number, b: number) => !live || state.selection.ranges.some((r) => r.from <= b && r.to >= a);
  for (const { from, to } of view.visibleRanges) {
    syntaxTree(state).iterate({
      from,
      to,
      enter: (node) => {
        const name = node.name;
        const h = /^ATXHeading(\d)$/.exec(name) || /^SetextHeading(\d)$/.exec(name);
        if (h) {
          decos.push(lineClass(`cm-h cm-h${h[1]}`).range(doc.lineAt(node.from).from));
          return;
        }
        if (name === "Blockquote") {
          for (let l = doc.lineAt(node.from).number; l <= doc.lineAt(node.to).number; l++) decos.push(lineClass("cm-quote").range(doc.line(l).from));
          return;
        }
        if (name === "FencedCode" || name === "CodeBlock") {
          for (let l = doc.lineAt(node.from).number; l <= doc.lineAt(node.to).number; l++) decos.push(lineClass("cm-codeblock").range(doc.line(l).from));
          return false;
        }
        if (!live) return;
        const parent = node.node.parent;
        if (name === "Image") {
          // A picture away from the cursor is drawn by editor/links.ts; its marks are left to it.
          if (!onActive(node.from) && isPicture(doc.sliceString(node.from, node.to))) return false;
          return;
        }
        if (name === "Link") {
          // [shown](address): the shown part is a link to tap (an address in the vault or on the web).
          const m = MD_LINK.exec(doc.sliceString(node.from, node.to));
          if (m && m[1]) decos.push(Decoration.mark({ class: "cm-wikilink cm-mdlink", attributes: { "data-href": m[2] } }).range(node.from + 1, node.from + 1 + m[1].length));
          return;
        }
        if (name === "URL" && parent?.name !== "Link" && parent?.name !== "Image") {
          // A bare web address (or <address>) is a link too.
          const t = doc.sliceString(node.from, node.to);
          if (/^(https?:\/\/|www\.|mailto:)/i.test(t)) decos.push(Decoration.mark({ class: "cm-wikilink cm-mdlink", attributes: { "data-href": t } }).range(node.from, node.to));
          return;
        }
        if (name === "HeaderMark" || name === "QuoteMark") {
          if (onActive(node.from)) return;
          const end = doc.sliceString(node.to, node.to + 1) === " " ? node.to + 1 : node.to;
          decos.push(hide.range(node.from, end));
        } else if (name === "EmphasisMark" || name === "StrikethroughMark" || name === "LinkMark") {
          if (!parent || !near(parent.from, parent.to)) decos.push(hide.range(node.from, node.to));
        } else if (name === "CodeMark" && parent?.name === "InlineCode") {
          if (!near(parent.from, parent.to)) decos.push(hide.range(node.from, node.to));
        } else if (name === "URL" && parent?.name === "Link") {
          if (!near(parent.from, parent.to)) decos.push(hide.range(node.from, node.to));
        } else if (name === "ListMark") {
          if (onActive(node.from)) return;
          const t = doc.sliceString(node.from, node.to);
          if (t === "-" || t === "*" || t === "+") decos.push(bullet.range(node.from, node.to));
        }
      },
    });
    // [[Wikilinks]]: the shown part is a link; the brackets and the target hide away from the cursor.
    const text = doc.sliceString(from, to);
    for (const m of text.matchAll(WIKILINK)) {
      const a = from + m.index!;
      const b = a + m[0].length;
      const target = m[1].trim();
      // An embedded picture is drawn by editor/links.ts.
      if (text[m.index! - 1] === "!" && /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(target)) continue;
      const shownFrom = m[2] ? a + 2 + m[1].length + 1 : a + 2;
      const shownTo = b - 2;
      const editing = near(a, b);
      if (!editing) decos.push(hide.range(a, shownFrom));
      decos.push(Decoration.mark({ class: "cm-wikilink", attributes: { "data-target": target } }).range(shownFrom, shownTo));
      if (!editing) decos.push(hide.range(shownTo, b));
    }
    // 0.30.0: ==highlighted== text is drawn highlighted; its marks hide away from the cursor (live preview).
    for (const m of text.matchAll(HIGHLIGHT)) {
      const a = from + m.index!;
      const b = a + m[0].length;
      decos.push(Decoration.mark({ class: "cm-hl" }).range(a + 2, b - 2));
      if (live && !near(a, b)) {
        decos.push(hide.range(a, a + 2));
        decos.push(hide.range(b - 2, b));
      }
    }
  }
  return Decoration.set(decos, true);
}

export const marksPlugin = (live: boolean) =>
  ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      constructor(view: EditorView) {
        this.decorations = markDecorations(view, live);
      }
      update(u: ViewUpdate) {
        if (u.docChanged || u.viewportChanged || u.selectionSet || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = markDecorations(u.view, live);
      }
    },
    { decorations: (v) => v.decorations },
  );

/** Live preview or source, as one extension (swapped through a compartment). */
export function mode(live: boolean): Extension {
  return [hiddenField(live), blockLinesField(live), marksPlugin(live), EditorView.editorAttributes.of({ class: live ? "is-live" : "is-source" })];
}

export interface LinkOpener {
  /** A wikilink's target (`note#heading`), or a vault path from a Markdown link. */
  note(target: string, newTab: boolean): void;
  /** A web or mail address. */
  web(url: string): void;
}

/** Tapping a [[link]], a [Markdown](link) or a web address that is not being edited opens it. */
export function linkClicks(open: LinkOpener): Extension {
  return EditorView.domEventHandlers({
    mousedown(e, view) {
      const el = (e.target as HTMLElement).closest?.(".cm-wikilink") as HTMLElement | null;
      if (!el || !view.dom.classList.contains("is-live")) return false;
      // While the line is being edited (brackets shown), a tap places the cursor as usual.
      if (activeLines(view.state).has(view.state.doc.lineAt(view.posAtDOM(el)).number)) return false;
      e.preventDefault();
      const newTab = e.ctrlKey || e.metaKey || e.button === 1;
      const href = el.dataset.href;
      if (href === undefined) {
        open.note(el.dataset.target ?? "", newTab);
        return true;
      }
      const web = links.webAddress(href);
      if (web) open.web(web);
      else {
        const t = href.trim().startsWith("#") ? href.trim() : links.mdTarget(href);
        if (t !== null) open.note(t, newTab);
      }
      return true;
    },
  });
}
