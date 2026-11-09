// Writing tools inside the editor that are not Markdown: the places sync could not merge, focus mode's dimming and
// typewriter scrolling.
import { StateField, type EditorState, type Extension, type Range } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, WidgetType, type DecorationSet, type ViewUpdate } from "@codemirror/view";

// ── places to choose: ⟦Laptop: … ‖ Phone: …⟧ ──────────────────────────────────────────────────────────────────
//
// When both devices changed the same words, sync keeps both, marked in the text (crates/sync, merge/text.rs). The
// marks stay plain text in the file, so Obsidian and any other editor still show both; here each side is drawn in
// its device's own colour with its name, and "Keep" replaces the whole place with that side. With the cursor inside,
// the marks show as they are, still coloured.

export const CHOICE = /⟦([^⟦⟧]*?)⟧/g;

export interface Side {
  device: string;
  text: string;
}

/** The sides of one place: "Laptop: la notte ‖ Phone: (deleted)". */
export function sidesOf(inner: string): Side[] {
  return inner.split("‖").map((part) => {
    const p = part.trim();
    const m = /^([^:\n]{1,40}):\s?([\s\S]*)$/.exec(p);
    const device = m ? m[1].trim() : "?";
    const text = m ? m[2] : p;
    return { device, text: text === "(deleted)" ? "" : text };
  });
}

/** Every place to choose in a text. */
export function choicesIn(text: string): { from: number; to: number; sides: Side[] }[] {
  const out: { from: number; to: number; sides: Side[] }[] = [];
  for (const m of text.matchAll(CHOICE)) out.push({ from: m.index!, to: m.index! + m[0].length, sides: sidesOf(m[1]) });
  return out;
}

/** A device's colour: the same name always gets the same hue. */
export function hueOf(device: string): number {
  let h = 0;
  for (const c of device.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const hues = [150, 350, 210, 285, 28, 48]; // "Laptop" blue, "Phone" orange
  return hues[h % hues.length];
}

/** The hues of one place's sides: each device its own, and never two alike in one place. */
function huesOf(sides: Side[]): number[] {
  const out: number[] = [];
  for (const s of sides) {
    let h = hueOf(s.device);
    while (out.some((o) => Math.min(Math.abs(o - h), 360 - Math.abs(o - h)) < 60)) h = (h + 137) % 360;
    out.push(h);
  }
  return out;
}

class Choice extends WidgetType {
  constructor(
    readonly from: number,
    readonly to: number,
    readonly sides: Side[],
  ) {
    super();
  }
  eq(o: Choice) {
    return o.from === this.from && o.to === this.to && JSON.stringify(o.sides) === JSON.stringify(this.sides);
  }
  toDOM(view: EditorView) {
    const box = document.createElement("span");
    box.className = "cm-choice";
    box.title = "Both devices changed these words. Keep one, or tap the text to edit it by hand.";
    const hues = huesOf(this.sides);
    this.sides.forEach((s, i) => {
      if (i) {
        const or = document.createElement("span");
        or.className = "cm-choice-or";
        or.textContent = "or";
        box.append(or);
      }
      const side = document.createElement("span");
      side.className = "cm-choice-side";
      side.style.setProperty("--h", String(hues[i]));
      const name = document.createElement("span");
      name.className = "cm-choice-device";
      name.textContent = s.device;
      const text = document.createElement("span");
      text.className = "cm-choice-text" + (s.text ? "" : " deleted");
      text.textContent = s.text || "deleted";
      text.addEventListener("mousedown", (e) => {
        e.preventDefault();
        view.dispatch({ selection: { anchor: this.from + 1 } });
        view.focus();
      });
      const keep = document.createElement("button");
      keep.className = "cm-choice-keep";
      keep.textContent = "Keep";
      keep.setAttribute("aria-label", `Keep ${s.device}'s text`);
      keep.addEventListener("mousedown", (e) => e.preventDefault());
      keep.addEventListener("click", (e) => {
        e.preventDefault();
        const cur = view.state.sliceDoc(this.from, this.to);
        if (!cur.startsWith("⟦") || !cur.endsWith("⟧")) return;
        view.dispatch({ changes: { from: this.from, to: this.to, insert: s.text }, selection: { anchor: this.from + s.text.length }, userEvent: "input.choose" });
      });
      side.append(name, text, keep);
      box.append(side);
    });
    return box;
  }
  ignoreEvent() {
    return true;
  }
}

function choiceDecos(state: EditorState): DecorationSet {
  const text = state.doc.toString();
  if (!text.includes("⟦")) return Decoration.none;
  const out: Range<Decoration>[] = [];
  const sel = state.selection.ranges;
  for (const c of choicesIn(text)) {
    const inside = sel.some((r) => r.to >= c.from && r.from <= c.to);
    if (!inside) {
      out.push(Decoration.replace({ widget: new Choice(c.from, c.to, c.sides) }).range(c.from, c.to));
      continue;
    }
    // The cursor is inside: plain text, each side tinted.
    let at = c.from + 1;
    const inner = text.slice(c.from + 1, c.to - 1).split("‖");
    const hues = huesOf(c.sides);
    inner.forEach((part, i) => {
      const end = at + part.length;
      if (end > at) out.push(Decoration.mark({ class: "cm-choice-raw", attributes: { style: `--h:${hues[i] ?? 0}` } }).range(at, end));
      at = end + (i < inner.length - 1 ? 1 : 0);
    });
  }
  return Decoration.set(out, true);
}

const choices = StateField.define<DecorationSet>({
  create: choiceDecos,
  update(v, tr) {
    return tr.docChanged || tr.selection ? choiceDecos(tr.state) : v;
  },
  provide: (f) => EditorView.decorations.from(f),
});

const choiceLook = EditorView.baseTheme({
  ".cm-choice": { display: "inline", lineHeight: "inherit" },
  ".cm-choice-or": { color: "var(--muted)", fontSize: "0.8em", fontStyle: "italic", margin: "0 0.35em" },
  ".cm-choice-side": {
    background: "hsl(var(--h) 75% 55% / 0.16)",
    borderBottom: "2px solid hsl(var(--h) 65% 50%)",
    borderRadius: "4px",
    padding: "1px 2px",
    boxDecorationBreak: "clone",
    WebkitBoxDecorationBreak: "clone",
  },
  ".cm-choice-device": {
    display: "inline-block",
    fontFamily: "var(--ui-font, system-ui)",
    fontSize: "0.62em",
    fontWeight: "700",
    letterSpacing: "0.05em",
    textTransform: "uppercase",
    color: "#fff",
    background: "hsl(var(--h) 60% 45%)",
    borderRadius: "999px",
    padding: "1px 7px",
    marginRight: "5px",
    verticalAlign: "0.15em",
  },
  ".cm-choice-text": { cursor: "text" },
  ".cm-choice-text.deleted": { fontStyle: "italic", color: "var(--muted)" },
  ".cm-choice-keep": {
    fontFamily: "var(--ui-font, system-ui)",
    fontSize: "0.7em",
    fontWeight: "600",
    marginLeft: "6px",
    padding: "1px 9px",
    minHeight: "0",
    height: "auto",
    lineHeight: "1.6",
    border: "1px solid hsl(var(--h) 60% 45%)",
    color: "hsl(var(--h) 60% 40%)",
    background: "var(--bg)",
    borderRadius: "999px",
    verticalAlign: "0.1em",
    cursor: "pointer",
  },
  "body.is-mobile & .cm-choice-keep": { padding: "4px 12px" },
  ".cm-choice-raw": { background: "hsl(var(--h) 75% 55% / 0.16)" },
});

export const choiceMarks: Extension = [choices, choiceLook];

/** The next place to choose after `pos` (from the top again after the last). */
export function nextChoice(view: EditorView) {
  const all = choicesIn(view.state.doc.toString());
  if (!all.length) return false;
  const pos = view.state.selection.main.head;
  const c = all.find((x) => x.from > pos) ?? all[0];
  view.dispatch({ selection: { anchor: c.from }, effects: EditorView.scrollIntoView(c.from, { y: "center" }) });
  return true;
}

// ── focus mode: everything but the paragraph (or sentence) being written is dimmed ────────────────────────────

export type Dim = "off" | "paragraph" | "sentence";

function sentenceAround(text: string, at: number): [number, number] {
  let a = at;
  while (a > 0 && !/[.!?…]["”»’)]*\s$/.test(text.slice(Math.max(0, a - 3), a))) a--;
  let b = at;
  const m = /[.!?…]["”»’)]*(\s|$)/g;
  m.lastIndex = at;
  const hit = m.exec(text);
  b = hit ? hit.index + hit[0].trimEnd().length : text.length;
  return [a, b];
}

function dimDecos(view: EditorView, how: Dim): DecorationSet {
  if (how === "off") return Decoration.none;
  const st = view.state;
  const head = st.selection.main.head;
  const line = st.doc.lineAt(head);
  const out: Range<Decoration>[] = [];
  const dim = Decoration.mark({ class: "cm-dim" });
  // The paragraph: the line itself (a paragraph of prose is one line).
  let keepFrom = line.from;
  let keepTo = line.to;
  if (how === "sentence" && line.length) {
    const [a, b] = sentenceAround(line.text, head - line.from);
    keepFrom = line.from + a;
    keepTo = line.from + b;
  }
  for (const r of view.visibleRanges) {
    if (r.from < keepFrom) out.push(dim.range(r.from, Math.min(r.to, keepFrom)));
    if (r.to > keepTo) out.push(dim.range(Math.max(r.from, keepTo), r.to));
  }
  return Decoration.set(out.filter((d) => d.from < d.to), true);
}

export function dimming(how: Dim): Extension {
  if (how === "off") return [];
  return [
    ViewPlugin.fromClass(
      class {
        decorations: DecorationSet;
        constructor(v: EditorView) {
          this.decorations = dimDecos(v, how);
        }
        update(u: ViewUpdate) {
          if (u.docChanged || u.selectionSet || u.viewportChanged) this.decorations = dimDecos(u.view, how);
        }
      },
      { decorations: (v) => v.decorations },
    ),
    EditorView.baseTheme({ ".cm-dim": { opacity: "0.32", transition: "opacity 0.2s" } }),
  ];
}

// ── typewriter mode: the line being written stays in the middle of the screen ────────────────────────────────

export const typewriter: Extension = [
  EditorView.updateListener.of((u) => {
    if (!u.selectionSet && !u.docChanged) return;
    if (!u.transactions.some((t) => t.isUserEvent("input") || t.isUserEvent("delete") || t.isUserEvent("select") || t.isUserEvent("move")))
      return;
    const head = u.state.selection.main.head;
    queueMicrotask(() => u.view.dispatch({ effects: EditorView.scrollIntoView(head, { y: "center" }) }));
  }),
  EditorView.theme({ ".cm-content": { paddingTop: "40vh" } }),
];
