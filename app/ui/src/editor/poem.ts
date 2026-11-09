// Poem mode (PLAN, Phase 7, step 7): the poem's line numbers in the margin (blank lines and hidden text not
// counted), the syllables of each line at its end with its rhyme letter, and the rhyming words in one colour per
// rhyme. The counting is core/writing/poem: Italian metric syllables with synalepha, English (and German) by vowels.
import { Compartment, RangeSetBuilder, StateField, type Extension, type EditorState } from "@codemirror/state";
import { Decoration, EditorView, GutterMarker, WidgetType, gutter, type DecorationSet } from "@codemirror/view";
import { hiddenRanges, readPoem, type Poem, type PoemLang } from "@wb/core";

export const poemSlot = new Compartment();

/** The poem as the text reads now; lines hidden from readers (properties, comments, marks) left out. */
function poemOf(state: EditorState, lang: PoemLang): Poem {
  const text = state.doc.toString();
  const hiddenLines = new Set<number>();
  for (const h of hiddenRanges(text)) {
    const a = state.doc.lineAt(h.from).number - 1;
    const b = state.doc.lineAt(Math.max(h.from, h.to - 1)).number - 1;
    for (let l = a; l <= b; l++) {
      const line = state.doc.line(l + 1);
      // A line is hidden when the hidden stretch covers all of its text.
      if (h.from <= line.from + (line.text.length - line.text.trimStart().length) && h.to >= line.to) hiddenLines.add(l);
    }
  }
  return readPoem(text, lang, (l) => hiddenLines.has(l));
}

class Count extends WidgetType {
  constructor(
    readonly syl: number,
    readonly rhyme: string,
    readonly k: number,
  ) {
    super();
  }
  eq(o: Count) {
    return o.syl === this.syl && o.rhyme === this.rhyme && o.k === this.k;
  }
  toDOM() {
    const s = document.createElement("span");
    s.className = "cm-poem-count";
    s.title = "Syllables in this line, and its rhyme";
    s.textContent = String(this.syl);
    if (this.rhyme) {
      const r = document.createElement("span");
      r.className = `cm-poem-rhyme cm-rhyme-${this.k % 6}`;
      r.textContent = this.rhyme;
      s.append(" ", r);
    }
    return s;
  }
}

class Num extends GutterMarker {
  constructor(readonly n: number) {
    super();
  }
  eq(o: Num) {
    return o.n === this.n;
  }
  toDOM() {
    return document.createTextNode(String(this.n));
  }
}

interface Drawn {
  poem: Poem;
  deco: DecorationSet;
  nums: Map<number, number>; // editor line number (1-based) -> the poem's line number
}

function draw(state: EditorState, lang: PoemLang): Drawn {
  const poem = poemOf(state, lang);
  const b = new RangeSetBuilder<Decoration>();
  const nums = new Map<number, number>();
  const order = new Map<string, number>();
  for (const l of poem.lines) {
    const line = state.doc.line(l.line + 1);
    nums.set(l.line + 1, l.n);
    const k = l.rhyme ? (order.get(l.rhyme) ?? order.set(l.rhyme, order.size).get(l.rhyme)!) : 0;
    if (l.rhyme && l.word) b.add(line.from + l.word.from, line.from + l.word.to, Decoration.mark({ class: `cm-rhyme cm-rhyme-${k % 6}` }));
    b.add(line.to, line.to, Decoration.widget({ widget: new Count(l.syllables, l.rhyme, k), side: 1 }));
  }
  return { poem, deco: b.finish(), nums };
}

/** Poem mode for a note in a language ("it", "en" or "de"); `onPoem` hears the poem each time it changes. */
export function poemTools(lang: PoemLang, onPoem: (p: Poem) => void = () => {}): Extension {
  const field = StateField.define<Drawn>({
    create: (s) => {
      const d = draw(s, lang);
      onPoem(d.poem);
      return d;
    },
    update: (d, tr) => {
      if (!tr.docChanged) return d;
      const n = draw(tr.state, lang);
      onPoem(n.poem);
      return n;
    },
    provide: (f) => EditorView.decorations.from(f, (d) => d.deco),
  });
  return [
    field,
    gutter({
      class: "cm-poem-gutter",
      lineMarker: (view, line) => {
        const n = view.state.field(field).nums.get(view.state.doc.lineAt(line.from).number);
        return n ? new Num(n) : null;
      },
      lineMarkerChange: (u) => u.docChanged,
    }),
    EditorView.editorAttributes.of({ class: "is-poem" }),
  ];
}

/** The note's language for poem mode: the first of its languages that the tools know, Italian otherwise. */
export function poemLang(langs: string[]): PoemLang {
  for (const l of langs) if (l === "it" || l === "en" || l === "de") return l;
  return "it";
}
