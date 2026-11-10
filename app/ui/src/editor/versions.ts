// A version's differences drawn in the note (Note Versions 1.8.0's "compare in the note", `editor.ts`, carried over
// without its labels and menus): what the note has that the version lacks in green, what the version had that the note
// lost shown in place and struck through in red, text that only moved in blue. CodeMirror carries the marks along
// while typing; the editor works them out again a moment after the typing stops.
import { StateEffect, StateField, type Range } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import type { vdiff } from "@wb/core";

type InlineMark = vdiff.InlineMark;

export const setDiff = StateEffect.define<InlineMark[] | null>();

/** Text that is in the version but not in the note: shown where it was. */
class GhostWidget extends WidgetType {
  constructor(
    readonly text: string,
    readonly block: boolean,
    readonly moved: boolean,
  ) {
    super();
  }
  eq(o: GhostWidget) {
    return o.text === this.text && o.block === this.block && o.moved === this.moved;
  }
  toDOM() {
    const el = document.createElement(this.block ? "div" : "span");
    el.className = `nv-ghost ${this.moved ? "nv-m-from" : "nv-m-del"}` + (this.block ? " nv-ghost-block" : "");
    el.textContent = this.text;
    el.setAttribute("aria-label", this.moved ? "Moved from here" : "Not in the note now");
    return el;
  }
  ignoreEvent() {
    return true;
  }
}

function build(marks: InlineMark[], doc: { length: number; sliceString(from: number, to: number): string }): DecorationSet {
  const out: Range<Decoration>[] = [];
  const ghost = (at: number, text: string, block: boolean, moved: boolean) => {
    const widget = new GhostWidget(text, block, moved);
    const lineStart = at === 0 || doc.sliceString(at - 1, at) === "\n";
    if (block && lineStart && at < doc.length) out.push(Decoration.widget({ widget, block: true, side: -1 }).range(at));
    else if (block && at >= doc.length) out.push(Decoration.widget({ widget, block: true, side: 1 }).range(doc.length));
    else out.push(Decoration.widget({ widget, side: -2 }).range(at));
  };
  for (const m of marks) {
    if (m.kind === "add") {
      if (m.to > m.from) out.push(Decoration.mark({ class: "nv-m-add" }).range(m.from, m.to));
    } else if (m.kind === "move") {
      if (m.to > m.from) out.push(Decoration.mark({ class: "nv-m-move" }).range(m.from, m.to));
    } else if (m.kind === "del") ghost(m.at, m.text, m.block, false);
    else ghost(m.at, m.text, m.block, true);
  }
  return Decoration.set(out, true);
}

export const diffField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    value = value.map(tr.changes);
    for (const e of tr.effects) if (e.is(setDiff)) value = e.value ? build(e.value, tr.newDoc) : Decoration.none;
    return value;
  },
  provide: (f) => EditorView.decorations.from(f),
});

export const diffLook = EditorView.theme({
  ".nv-m-add": { backgroundColor: "color-mix(in srgb, #4caf7d 26%, transparent)", borderRadius: "2px" },
  ".nv-m-move": { backgroundColor: "color-mix(in srgb, #5b9bd5 22%, transparent)", fontStyle: "italic", borderRadius: "2px" },
  ".nv-m-del": { color: "#c8463f", textDecoration: "line-through", backgroundColor: "color-mix(in srgb, #e5534b 12%, transparent)", borderRadius: "2px" },
  ".nv-m-from": { color: "#5b9bd5", textDecoration: "line-through", opacity: "0.7" },
  ".nv-ghost-block": { padding: "0 2px", whiteSpace: "pre-wrap" },
});
