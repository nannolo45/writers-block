// The writing view's CodeMirror set-up: Markdown, undo, the keys, the look, live preview or source.
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, placeholder, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage, markdownKeymap } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { linkClicks, mode } from "./live";
import { choiceMarks, dimming, typewriter, type Dim } from "./tools";
import { hiddenRanges } from "@wb/core";

const prose = HighlightStyle.define([
  { tag: t.heading, fontWeight: "650" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strong, fontWeight: "700" },
  { tag: t.strikethrough, textDecoration: "line-through", color: "var(--muted)" },
  { tag: t.link, color: "var(--accent)" },
  { tag: t.url, color: "var(--muted)" },
  { tag: t.monospace, fontFamily: "var(--mono)", fontSize: "0.88em" },
  { tag: t.quote, fontStyle: "italic" },
  { tag: [t.processingInstruction, t.meta, t.contentSeparator], color: "var(--muted)" },
]);

const look = EditorView.theme({
  "&": { color: "var(--text)", backgroundColor: "transparent" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--editor-font)", fontSize: "var(--text-size)", lineHeight: "1.65", overflow: "visible" },
  ".cm-content": { maxWidth: "var(--line-width)", margin: "0 auto", padding: "4px 0 40vh", caretColor: "var(--accent)" },
  ".cm-line": { padding: "0 2px" },
  ".cm-cursor": { borderLeftColor: "var(--accent)", borderLeftWidth: "2px" },
  "&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": { backgroundColor: "var(--select) !important" },
  ".cm-placeholder": { color: "var(--muted)", fontStyle: "italic" },
});

export const modeSlot = new Compartment();
/** Focus mode's dimming and typewriter scrolling, changed while writing. */
export const toolsSlot = new Compartment();

export interface ToolOptions {
  dim: Dim;
  typewriter: boolean;
}
export function tools(o: ToolOptions): Extension {
  return [dimming(o.dim), o.typewriter ? typewriter : []];
}
let toolOptions: ToolOptions = { dim: "off", typewriter: false };
export function setToolOptions(o: ToolOptions) {
  toolOptions = o;
}

export interface EditorHandlers {
  onText(text: string): void;
  onSelection(): void;
  openLink(target: string, newTab: boolean): void;
}

/** Where a reader's text starts: past the properties and any hidden marks at the top, so they stay folded. */
export function firstVisible(text: string): number {
  let pos = 0;
  const blank = () => {
    while (pos < text.length && /\s/.test(text[pos])) pos++;
  };
  for (const h of hiddenRanges(text)) {
    blank();
    if (h.from > pos) break;
    pos = Math.max(pos, h.to);
  }
  blank();
  return Math.min(pos, text.length);
}

/** A new editor state for one note, the cursor where the reader's text starts. */
export function noteState(text: string, live: boolean, h: EditorHandlers): EditorState {
  return EditorState.create({ doc: text, selection: { anchor: firstVisible(text) }, extensions: extensions(live, h) });
}

function extensions(live: boolean, h: EditorHandlers): Extension {
  return [
    history(),
    // Phones keep their own selection handles: CodeMirror draws the selection only on the laptop.
    document.body.classList.contains("is-mobile") ? [] : drawSelection(),
    keymap.of([...markdownKeymap, ...defaultKeymap, ...historyKeymap, indentWithTab]),
    markdown({ base: markdownLanguage, addKeymap: false }),
    syntaxHighlighting(prose),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ spellcheck: "true", autocorrect: "on", autocapitalize: "sentences" }),
    placeholder("Write here…"),
    look,
    modeSlot.of(mode(live)),
    choiceMarks,
    toolsSlot.of(tools(toolOptions)),
    linkClicks(h.openLink),
    EditorView.updateListener.of((u) => {
      if (u.docChanged) h.onText(u.state.doc.toString());
      if (u.selectionSet || u.docChanged) h.onSelection();
    }),
  ];
}
