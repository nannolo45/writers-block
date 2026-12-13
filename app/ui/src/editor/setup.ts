// The writing view's CodeMirror set-up: Markdown, undo, the keys, the look, live preview or source.
import { linkTools, type LinkHost } from "./links";
import { bibleMarks, type BibleHost } from "./bible";
import { Compartment, EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap, placeholder, drawSelection } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage, markdownKeymap } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { tags as t } from "@lezer/highlight";
import { linkClicks, mode, type LinkOpener } from "./live";
import { choiceMarks, dimming, typewriter, type Dim } from "./tools";
import { spelling, type SpellHost } from "./spell";
import { typing, type TypingHost } from "./typing";
import { search, searchKeymap, openSearchPanel } from "@codemirror/search";
import { hiddenRanges } from "@wb/core";
import { poemSlot } from "./poem";
import { marksField, commentClicks, commentLook } from "./comments";
import { diffField, diffLook } from "./versions";

const prose = HighlightStyle.define([
  { tag: t.heading, fontWeight: "var(--title-wt, 650)" },
  { tag: t.emphasis, fontStyle: "italic" },
  { tag: t.strong, fontWeight: "var(--write-wt-b, 700)" },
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
  // Find and replace in the note (Ctrl/Cmd+F, Ctrl/Cmd+H): a bar along the top, in the app's look.
  ".cm-panels": { backgroundColor: "var(--bg-2)", color: "var(--text)", fontFamily: "var(--ui-font, system-ui)", fontSize: "13px" },
  ".cm-panels-top": { borderBottom: "1px solid var(--line)" },
  ".cm-search": { display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px", padding: "8px 36px 8px 10px", position: "relative" },
  ".cm-search br": { flexBasis: "100%", height: "0" },
  ".cm-search input.cm-textfield": { height: "30px", fontSize: "14px", minWidth: "150px", flex: "1 1 160px", maxWidth: "320px" },
  ".cm-search label": { display: "inline-flex", alignItems: "center", gap: "4px", fontSize: "12px", color: "var(--muted)" },
  ".cm-search .cm-button": { height: "30px", padding: "0 10px", borderRadius: "999px", border: "1px solid var(--line)", background: "var(--bg)", color: "var(--text)", backgroundImage: "none", textTransform: "none" },
  ".cm-search button[name=close]": { position: "absolute", top: "6px", right: "8px", border: "0", background: "transparent", fontSize: "20px", color: "var(--muted)", cursor: "pointer" },
  "body.is-mobile & .cm-search input.cm-textfield": { height: "38px", flexBasis: "100%", maxWidth: "none" },
  "body.is-mobile & .cm-search .cm-button": { height: "38px" },
  ".cm-searchMatch": { backgroundColor: "color-mix(in srgb, var(--accent) 22%, transparent)", borderRadius: "2px" },
  ".cm-searchMatch-selected": { backgroundColor: "color-mix(in srgb, var(--accent) 45%, transparent)" },
});

/** The search bar's words, as the app says them. */
const words = EditorState.phrases.of({
  Find: "Find",
  Replace: "Replace with",
  next: "Next",
  previous: "Previous",
  all: "All",
  "match case": "Match case",
  "by word": "Whole word",
  regexp: "Pattern",
  replace: "Replace",
  "replace all": "Replace all",
  close: "Close",
  "current match": "this one",
  "on line": "on line",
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
  /** Opens what a tapped link points to (editor/live.ts). */
  openLink: LinkOpener;
  spell: SpellHost;
  typing: TypingHost;
  /** The app's own spelling is on: the webview's is switched off so words are not underlined twice. */
  ownSpelling(): boolean;
  /** `[[` autocomplete, pictures shown and pasted (editor/links.ts). */
  links: LinkHost;
  /** Names from the story bible (editor/bible.ts). */
  bible: BibleHost;
  /** A commented word or bubble was tapped (editor/comments.ts). */
  openComment(id: string): void;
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
    words,
    typing(h.typing),
    search({ top: true }),
    keymap.of([...markdownKeymap, ...searchKeymap, { key: "Mod-h", run: openSearchPanel }, ...defaultKeymap.filter((k) => k.key !== "Mod-i") /* Ctrl/Cmd+I is Italic (commands) */, ...historyKeymap, indentWithTab]),
    markdown({ base: markdownLanguage, addKeymap: false }),
    syntaxHighlighting(prose),
    EditorView.lineWrapping,
    EditorView.contentAttributes.of({ "aria-label": "Note text", spellcheck: h.ownSpelling() ? "false" : "true", autocorrect: "on", autocapitalize: "sentences" }),
    spelling(h.spell),
    placeholder("Write here…"),
    look,
    modeSlot.of(mode(live)),
    choiceMarks,
    toolsSlot.of(tools(toolOptions)),
    poemSlot.of([]),
    linkClicks(h.openLink),
    linkTools(h.links),
    bibleMarks(h.bible),
    marksField,
    commentClicks((id) => h.openComment(id)),
    commentLook,
    diffField,
    diffLook,
    EditorView.updateListener.of((u) => {
      if (u.docChanged) h.onText(u.state.doc.toString());
      if (u.selectionSet || u.docChanged) h.onSelection();
    }),
  ];
}
