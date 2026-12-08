// Formatting the note's text, for the toolbar above the phone's keyboard and the shortcuts (Ctrl/Cmd+B, I…).
// Each one is a single undo step and keeps the selection on the same words. Bold and italic take their marks away
// again when the selection already has them, as Obsidian does; the line ones (heading, list, quote) work on every
// line the selection touches.
import { EditorSelection, type ChangeSpec } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";

export type FormatKind = "bold" | "italic" | "strike" | "highlight" | "heading" | "list" | "task" | "quote" | "link";

const MARKS: Partial<Record<FormatKind, string>> = { bold: "**", italic: "*", strike: "~~", highlight: "==" };

/** Wraps each selection in `mark`, or unwraps it when the marks are already there (inside or just outside). */
function toggleMark(view: EditorView, mark: string) {
  const n = mark.length;
  const doc = view.state.doc;
  view.dispatch(
    view.state.changeByRange((r) => {
      const inner = doc.sliceString(r.from, r.to);
      // **word** selected with its marks
      if (inner.length >= 2 * n && inner.startsWith(mark) && inner.endsWith(mark) && !(mark === "*" && inner.startsWith("**") && !inner.startsWith("***"))) {
        return { changes: [{ from: r.from, to: r.from + n }, { from: r.to - n, to: r.to }], range: EditorSelection.range(r.from, r.to - 2 * n) };
      }
      // word selected, the marks just outside it
      const before = doc.sliceString(Math.max(0, r.from - n), r.from);
      const after = doc.sliceString(r.to, Math.min(doc.length, r.to + n));
      const single = mark === "*" ? doc.sliceString(Math.max(0, r.from - 2), r.from) !== "**" || doc.sliceString(Math.max(0, r.from - 3), r.from) === "***" : true;
      if (before === mark && after === mark && single) {
        return { changes: [{ from: r.from - n, to: r.from }, { from: r.to, to: r.to + n }], range: EditorSelection.range(r.from - n, r.to - n) };
      }
      // an empty selection inside a word: the whole word
      let from = r.from;
      let to = r.to;
      if (r.empty) {
        const w = view.state.wordAt(r.head);
        if (w) {
          from = w.from;
          to = w.to;
        }
      }
      if (from === to) return { changes: { from, insert: mark + mark }, range: EditorSelection.cursor(from + n) };
      return { changes: [{ from, insert: mark }, { from: to, insert: mark }], range: EditorSelection.range(from + n, to + n) };
    }),
    { userEvent: "input.format" },
  );
}

/** The lines the selection touches, each once. */
function linesOf(view: EditorView) {
  const doc = view.state.doc;
  const seen = new Set<number>();
  const out: { from: number; text: string }[] = [];
  for (const r of view.state.selection.ranges) {
    for (let n = doc.lineAt(r.from).number; n <= doc.lineAt(r.to).number; n++) {
      if (seen.has(n)) continue;
      seen.add(n);
      const l = doc.line(n);
      out.push({ from: l.from, text: l.text });
    }
  }
  return out;
}

/** A prefix on every line (list, task, quote), or off again when every line already has it. */
function toggleLinePrefix(view: EditorView, test: RegExp, prefix: string) {
  const lines = linesOf(view).filter((l, _i, all) => all.length === 1 || l.text.trim() !== "");
  const allHave = lines.every((l) => test.test(l.text));
  const changes: ChangeSpec[] = lines.map((l) => {
    const m = test.exec(l.text);
    if (m) return allHave ? { from: l.from + m[1].length, to: l.from + m[0].length } : [];
    // a list line becoming a task, or a task becoming a list: replace the old prefix
    const other = /^(\s*)([-*+] \[[ xX]\] |[-*+] |\d+[.)] |> )/.exec(l.text);
    if (other && prefix !== "> " && !other[2].startsWith(">")) return { from: l.from + other[1].length, to: l.from + other[0].length, insert: prefix };
    return { from: l.from, insert: prefix };
  });
  view.dispatch({ changes, userEvent: "input.format" });
}

/** Heading: none → ## → ### → none, on the cursor's line. */
function cycleHeading(view: EditorView) {
  const line = view.state.doc.lineAt(view.state.selection.main.head);
  const m = /^(#{1,6}) /.exec(line.text);
  const change = m ? (m[1].length >= 3 ? { from: line.from, to: line.from + m[0].length, insert: "" } : { from: line.from, insert: "#" }) : { from: line.from, insert: "## " };
  view.dispatch({ changes: change, userEvent: "input.format" });
}

/** [[ ]] around the selection (or an empty pair), so the link suggestions open. */
function wikiLink(view: EditorView) {
  view.dispatch(
    view.state.changeByRange((r) => {
      if (r.empty) return { changes: { from: r.from, insert: "[[]]" }, range: EditorSelection.cursor(r.from + 2) };
      return { changes: [{ from: r.from, insert: "[[" }, { from: r.to, insert: "]]" }], range: EditorSelection.range(r.from + 2, r.to + 2) };
    }),
    { userEvent: "input.format" },
  );
}

export function format(view: EditorView, kind: FormatKind) {
  const mark = MARKS[kind];
  if (mark) toggleMark(view, mark);
  else if (kind === "heading") cycleHeading(view);
  else if (kind === "list") toggleLinePrefix(view, /^(\s*)[-*+] (?!\[[ xX]\] )/, "- ");
  else if (kind === "task") toggleLinePrefix(view, /^(\s*)[-*+] \[[ xX]\] /, "- [ ] ");
  else if (kind === "quote") toggleLinePrefix(view, /^(\s*)> /, "> ");
  else if (kind === "link") wikiLink(view);
  view.focus();
}
