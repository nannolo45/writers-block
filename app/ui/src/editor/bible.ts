// Names from the story bible, marked faintly in the text (Settings › Works › "Mark names from the bible", off by
// default; APP_DESIGN, section 5.4). Whole words, accents and case aside, never in hidden text or code; the longest
// name wins ("Anna Rossi" over "Anna"). Hovering shows who it is; a tap (away from the cursor) opens the Bible tab
// at that entry.
import { type Extension, RangeSetBuilder, StateEffect } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { links as L } from "@wb/core";

export interface BibleName {
  folded: string;
  entry: { path: string; name: string; aliases: string[] };
}

export interface BibleHost {
  names(): BibleName[];
  open(entry: string): void;
}

/** The names changed (the bible was read again, or marking was switched): draw again. */
export const bibleChanged = StateEffect.define<null>();

function build(view: EditorView, h: BibleHost, masked: string): DecorationSet {
  const b = new RangeSetBuilder<Decoration>();
  const names = h.names();
  if (!names.length) return b.finish();
  for (const r of view.visibleRanges) {
    const hay = L.fold(masked.slice(r.from, r.to));
    const marks: [number, number, BibleName][] = [];
    for (const n of names) {
      for (const a of L.wordHits(hay, n.folded)) {
        const z = a + n.folded.length;
        if (L.isWordAt(hay, z)) continue;
        if (marks.some(([x, y]) => a < y && z > x)) continue;
        marks.push([a, z, n]);
      }
    }
    marks.sort((x, y) => x[0] - y[0]);
    for (const [a, z, n] of marks) {
      const who = [n.entry.name, ...n.entry.aliases].join(" · ");
      b.add(r.from + a, r.from + z, Decoration.mark({ class: "cm-bible-name", attributes: { title: who, "data-entry": n.entry.path } }));
    }
  }
  return b.finish();
}

export function bibleMarks(h: BibleHost): Extension {
  const plugin = ViewPlugin.fromClass(
    class {
      decorations: DecorationSet;
      masked: string;
      constructor(v: EditorView) {
        this.masked = L.maskedText(v.state.doc.toString());
        this.decorations = build(v, h, this.masked);
      }
      update(u: ViewUpdate) {
        if (u.docChanged) this.masked = L.maskedText(u.state.doc.toString());
        const told = u.transactions.some((t) => t.effects.some((e) => e.is(bibleChanged)));
        if (u.docChanged || u.viewportChanged || told) this.decorations = build(u.view, h, this.masked);
      }
    },
    { decorations: (v) => v.decorations },
  );
  return [
    plugin,
    EditorView.domEventHandlers({
      click(e, view) {
        const el = (e.target as HTMLElement).closest?.(".cm-bible-name") as HTMLElement | null;
        if (!el || !view.state.selection.main.empty) return false;
        h.open(el.dataset.entry ?? "");
        return false;
      },
    }),
    EditorView.baseTheme({
      ".cm-bible-name": { textDecoration: "underline dotted", textDecorationColor: "color-mix(in srgb, var(--accent) 55%, transparent)", textUnderlineOffset: "3px", cursor: "help" },
    }),
  ];
}
