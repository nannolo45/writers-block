// Comments in the text (Note Comments 1.2.0's `editor.ts`, carried over): the commented words tinted in their
// category's colour, a small bubble where a comment sits at a point, resolved ones faded. CodeMirror moves the marks
// with the typing, so they stay on their words; tapping one opens its comment in the Comments panel.
import { StateEffect, StateField, type EditorState } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";

/** One comment as drawn in the editor. */
export interface Mark {
  id: string;
  from: number;
  to: number; // equal to `from` for a comment at a point
  color: string;
  closed: boolean; // resolved or dismissed: drawn faded
}

export const setMarks = StateEffect.define<Mark[]>();

function rgba(hex: string, alpha: number): string {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) return `rgba(136,136,136,${alpha})`;
  return `rgba(${parseInt(m[1], 16)},${parseInt(m[2], 16)},${parseInt(m[3], 16)},${alpha})`;
}

/** The little bubble shown where a comment sits at the cursor rather than on a selection. */
class PointWidget extends WidgetType {
  constructor(
    readonly id: string,
    readonly color: string,
    readonly closed: boolean,
  ) {
    super();
  }
  eq(other: PointWidget) {
    return other.id === this.id && other.color === this.color && other.closed === this.closed;
  }
  toDOM() {
    const el = document.createElement("span");
    el.className = "nc-point" + (this.closed ? " nc-closed" : "");
    el.setAttribute("data-comment-id", this.id);
    el.style.setProperty("--nc-color", this.color);
    el.setAttribute("aria-label", "Comment");
    return el;
  }
  ignoreEvent() {
    return false; // let clicks through to our handler
  }
}

function build(marks: Mark[]): DecorationSet {
  const ranges = marks.map((m) =>
    m.from === m.to
      ? Decoration.widget({ widget: new PointWidget(m.id, m.color, m.closed), side: 1, id: m.id }).range(m.from)
      : Decoration.mark({
          class: "nc-hl" + (m.closed ? " nc-closed" : ""),
          attributes: {
            "data-comment-id": m.id,
            style: `background-color:${rgba(m.color, m.closed ? 0.12 : 0.28)};border-bottom:2px solid ${rgba(m.color, m.closed ? 0.35 : 0.9)};`,
          },
          id: m.id,
        }).range(m.from, m.to),
  );
  return Decoration.set(ranges, true);
}

/**
 * Holds the comment decorations. Between our own updates, CodeMirror moves them along with
 * your edits, so highlights stay glued to their text while you type.
 */
export const marksField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, tr) {
    value = value.map(tr.changes);
    for (const e of tr.effects) if (e.is(setMarks)) value = build(e.value);
    return value;
  },
  provide: (f) => EditorView.decorations.from(f),
});

/** Where each comment currently sits in this editor. */
export function readMarks(state: EditorState): { id: string; from: number; to: number }[] {
  const out: { id: string; from: number; to: number }[] = [];
  state.field(marksField).between(0, state.doc.length, (from, to, value) => {
    out.push({ id: value.spec.id as string, from, to });
  });
  return out;
}

/** Tapping or clicking a commented word or a bubble opens that comment. */
export function commentClicks(open: (id: string) => void) {
  return EditorView.domEventHandlers({
    click(e) {
      const el = (e.target as HTMLElement | null)?.closest?.("[data-comment-id]");
      const id = el?.getAttribute("data-comment-id");
      if (!id) return false;
      open(id);
      return false; // the cursor still goes where the tap was
    },
  });
}

export const commentLook = EditorView.theme({
  ".nc-hl": { borderRadius: "2px", cursor: "pointer" },
  ".nc-hl.nc-closed": { opacity: "0.85" },
  ".nc-point": {
    display: "inline-block",
    width: "0.62em",
    height: "0.62em",
    margin: "0 1px",
    borderRadius: "50% 50% 50% 0",
    background: "var(--nc-color)",
    verticalAlign: "0.45em",
    cursor: "pointer",
  },
  ".nc-point.nc-closed": { opacity: "0.35" },
});
