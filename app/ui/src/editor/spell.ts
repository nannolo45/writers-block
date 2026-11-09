// Spelling in the editor: words not in the note's dictionaries get a wavy line. The words of the visible lines are
// asked of Rust's speller in one batch (answers are remembered), a moment after typing stops; the word being typed is
// left alone until it is finished. What readers never see (properties, hidden %% text, Story Planner's marks) and
// what is not prose (code, links, addresses, tags) is never checked: the same rules as "Check my note".
import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, ViewPlugin, type DecorationSet, type ViewUpdate } from "@codemirror/view";
import { proseLines, readerMask, wordsIn, type CachedSpeller, type Rules } from "@wb/core";

export interface SpellHost {
  speller: CachedSpeller;
  /** The languages for this note (empty: no checking). */
  langs(text: string): string[];
  rules(): Rules;
  /** A word was right-clicked (laptop): show its suggestions. */
  menu(word: string, from: number, to: number, x: number, y: number): void;
}

export interface Miss {
  from: number;
  to: number;
  word: string;
}

const setMisses = StateEffect.define<Miss[]>();

const misses = StateField.define<Miss[]>({
  create: () => [],
  update(v, tr) {
    for (const e of tr.effects) if (e.is(setMisses)) return e.value;
    if (!tr.docChanged) return v;
    // Until the next check, the marks move with the text; a word being changed loses its mark.
    const out: Miss[] = [];
    for (const m of v) {
      let touched = false;
      tr.changes.iterChangedRanges((a, b) => {
        if (a <= m.to && b >= m.from) touched = true;
      });
      if (touched) continue;
      out.push({ ...m, from: tr.changes.mapPos(m.from), to: tr.changes.mapPos(m.to) });
    }
    return out;
  },
});

const mark = Decoration.mark({ class: "cm-misspelled" });
const decos = EditorView.decorations.compute([misses], (st) => Decoration.set(st.field(misses).map((m) => mark.range(m.from, m.to)), true));

/** The misspelled word at a position, if any. */
export function missAt(view: EditorView, pos: number): Miss | null {
  return view.state.field(misses, false)?.find((m) => pos >= m.from && pos <= m.to) ?? null;
}

/** Ask again (a word was added to the dictionary, a language changed). */
export function recheck(view: EditorView) {
  view.plugin(checker)?.schedule(view, 0, true);
}

let host: SpellHost | null = null;

const checker = ViewPlugin.fromClass(
  class {
    timer: ReturnType<typeof setTimeout> | null = null;
    run = 0;
    lastTyped = -1;
    constructor(view: EditorView) {
      this.schedule(view, 50);
    }
    update(u: ViewUpdate) {
      if (u.docChanged) {
        const typed = u.transactions.some((t) => t.isUserEvent("input.type"));
        this.lastTyped = typed ? u.state.selection.main.head : -1;
        this.schedule(u.view, 400);
      } else if (u.viewportChanged) this.schedule(u.view, 150);
      else if (u.selectionSet && this.lastTyped >= 0) {
        // The cursor left the word being typed: it can be checked now.
        this.lastTyped = -1;
        this.schedule(u.view, 50);
      }
    }
    schedule(view: EditorView, ms: number, fresh = false) {
      if (this.timer) clearTimeout(this.timer);
      this.timer = setTimeout(() => {
        this.timer = null;
        void this.check(view, fresh);
      }, ms);
    }
    async check(view: EditorView, _fresh: boolean) {
      const h = host;
      if (!h) return;
      const my = ++this.run;
      const st = view.state;
      const text = st.doc.toString();
      const langs = h.langs(text);
      if (!langs.length) {
        if (st.field(misses).length) view.dispatch({ effects: setMisses.of([]) });
        return;
      }
      const masked = readerMask(text);
      const lines = masked.split("\n");
      const prose = proseLines(text.split("\n"));
      const rules = h.rules();
      const found: Miss[] = [];
      const head = st.selection.main.head;
      for (const r of view.visibleRanges) {
        const a = st.doc.lineAt(r.from).number;
        const b = st.doc.lineAt(r.to).number;
        for (let n = a; n <= b; n++) {
          if (!prose[n - 1]) continue;
          const line = st.doc.line(n);
          for (const w of wordsIn(lines[n - 1], rules)) {
            const from = line.from + w.from;
            const to = line.from + w.to;
            if (this.lastTyped >= 0 && head >= from && head <= to) continue; // still being typed
            found.push({ from, to, word: w.word });
          }
        }
      }
      const ok = await h.speller.check(
        found.map((f) => f.word),
        langs,
      );
      if (my !== this.run || view.state.doc !== st.doc) return;
      view.dispatch({ effects: setMisses.of(found.filter((_, i) => !ok[i])) });
    }
    destroy() {
      if (this.timer) clearTimeout(this.timer);
    }
  },
);

const menu = EditorView.domEventHandlers({
  contextmenu(e, view) {
    if (!host || document.body.classList.contains("is-mobile")) return false;
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    if (pos === null) return false;
    const m = missAt(view, pos);
    if (!m) return false;
    e.preventDefault();
    host.menu(m.word, m.from, m.to, e.clientX, e.clientY);
    return true;
  },
});

const look = EditorView.baseTheme({
  ".cm-misspelled": {
    textDecoration: "underline wavy",
    textDecorationColor: "var(--bad, #c0392b)",
    textDecorationThickness: "1px",
    textUnderlineOffset: "3px",
    textDecorationSkipInk: "none",
  },
});

/** The spelling extension; `h` is the app's (one speller for every editor). */
export function spelling(h: SpellHost): Extension {
  host = h;
  return [misses, decos, checker, menu, look];
}
