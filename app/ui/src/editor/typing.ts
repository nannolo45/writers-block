// Typing helpers: smart typography (core/writing/typography: the language's quotes, apostrophes, dashes, ellipsis,
// guillemets) and paste cleaning (text from Word and web pages arrives as plain Markdown: paragraphs, headings, lists,
// bold, italic and links kept; fonts, colours and Word's hidden markup gone).
//
// Backspace right after a smart change puts back what was typed ("--" stays "--"). Nothing changes inside code or
// in the properties at the top. Ctrl/Cmd+Shift+V pastes plain text, as typed.
import { type Extension, StateEffect, StateField, Prec } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { syntaxTree } from "@codemirror/language";
import { langOf, smartInput, hiddenRanges, grammarLangs, type QuoteStyle } from "@wb/core";

export interface TypingHost {
  on(): boolean;
  langs(text: string): string[];
  quotes(lang: string): QuoteStyle;
}

const remember = StateEffect.define<{ at: number; inserted: string; typed: string } | null>();
const last = StateField.define<{ at: number; inserted: string; typed: string } | null>({
  create: () => null,
  update(v, tr) {
    for (const e of tr.effects) if (e.is(remember)) return e.value;
    return tr.docChanged || tr.selection ? null : v;
  },
});

function inCode(view: EditorView, pos: number): boolean {
  let n = syntaxTree(view.state).resolveInner(pos, -1);
  for (let x: typeof n | null = n; x; x = x.parent) if (/Code|HTML|URL|LinkMark/.test(x.name)) return true;
  return false;
}

function inProperties(view: EditorView, pos: number): boolean {
  const head = view.state.sliceDoc(0, Math.min(view.state.doc.length, 4000));
  const p = hiddenRanges(head).find((h) => h.kind === "properties");
  return !!p && pos <= p.to;
}

export function typing(h: TypingHost): Extension {
  let plainNext = false;
  return [
    last,
    EditorView.inputHandler.of((view, from, to, text) => {
      if (!h.on() || text.length !== 1 || !/["'\-.<>]/.test(text)) return false;
      if (view.state.selection.ranges.length > 1 || inCode(view, from) || inProperties(view, from)) return false;
      const line = view.state.doc.lineAt(from);
      const before = view.state.sliceDoc(line.from, from);
      if ((before.match(/`/g)?.length ?? 0) % 2 === 1) return false; // inside `code` still being typed
      const langs = grammarLangs(h.langs(view.state.sliceDoc(0, Math.min(view.state.doc.length, 2000))));
      const lang = langOf(line.text, langs) ?? langs[0] ?? "en";
      const r = smartInput(before, text, h.quotes(lang));
      if (!r) return false;
      const start = from - r.back;
      const typed = view.state.sliceDoc(start, from) + text;
      view.dispatch({
        changes: { from: start, to, insert: r.insert },
        selection: { anchor: start + r.insert.length },
        userEvent: "input.type",
        effects: remember.of({ at: start + r.insert.length, inserted: r.insert, typed }),
      });
      return true;
    }),
    Prec.high(
      keymap.of([
        {
          key: "Backspace",
          run(view) {
            const l = view.state.field(last, false);
            const sel = view.state.selection.main;
            if (!l || !sel.empty || sel.head !== l.at) return false;
            const from = l.at - l.inserted.length;
            if (view.state.sliceDoc(from, l.at) !== l.inserted) return false;
            view.dispatch({ changes: { from, to: l.at, insert: l.typed }, selection: { anchor: from + l.typed.length }, userEvent: "delete.backward", effects: remember.of(null) });
            return true;
          },
        },
        {
          key: "Mod-Shift-v",
          run() {
            plainNext = true;
            setTimeout(() => (plainNext = false), 400);
            return false; // let the browser paste
          },
        },
      ]),
    ),
    EditorView.domEventHandlers({
      paste(e, view) {
        const data = e.clipboardData;
        if (!data) return false;
        const html = data.getData("text/html");
        const plain = data.getData("text/plain");
        let text: string | null = null;
        if (plainNext || !html) {
          if (!plain) return false;
          const cleaned = cleanPlain(plain);
          if (cleaned === plain && !plainNext) return false;
          text = cleaned;
        } else text = htmlToMarkdown(html) || cleanPlain(plain);
        plainNext = false;
        e.preventDefault();
        view.dispatch(view.state.replaceSelection(text), { userEvent: "input.paste", scrollIntoView: true });
        return true;
      },
    }),
  ];
}

/** Plain text: Windows line ends, no-break and zero-width spaces, spaces at line ends. */
export function cleanPlain(t: string): string {
  return t
    .replace(/\r\n?/g, "\n")
    .replace(/[  ]/g, " ")
    .replace(/[​‌‍﻿]/g, "")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n");
}

/** A Word or web page fragment as Markdown. */
export function htmlToMarkdown(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("style, script, meta, link, title, xml, o\\:p").forEach((n) => n.remove());
  const blocks: string[] = [];
  let cur = "";
  const flush = () => {
    const t = cur.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
    if (t) blocks.push(t);
    cur = "";
  };
  const styleOf = (el: HTMLElement) => (el.getAttribute("style") ?? "").toLowerCase();
  const isBold = (el: HTMLElement) => /^(b|strong)$/i.test(el.tagName) || /font-weight:\s*(bold|[6-9]00)/.test(styleOf(el));
  const isItalic = (el: HTMLElement) => /^(i|em|cite)$/i.test(el.tagName) || /font-style:\s*italic/.test(styleOf(el));
  const inline = (n: Node): string => {
    if (n.nodeType === 3) return (n.textContent ?? "").replace(/[  ]/g, " ").replace(/[​﻿]/g, "").replace(/\s+/g, " ");
    if (n.nodeType !== 1) return "";
    const el = n as HTMLElement;
    const tag = el.tagName.toLowerCase();
    if (tag === "br") return "\n";
    if (/mso-list:\s*ignore/.test(styleOf(el))) return ""; // Word's own bullet
    let inner = [...el.childNodes].map(inline).join("");
    if (!inner.trim()) return inner;
    if (tag === "a") {
      const href = el.getAttribute("href") ?? "";
      if (/^https?:/.test(href) && href !== inner.trim()) inner = `[${inner.trim()}](${href})`;
    }
    if (/^(s|strike|del)$/.test(tag)) inner = wrap(inner, "~~");
    if (isBold(el)) inner = wrap(inner, "**");
    if (isItalic(el)) inner = wrap(inner, "*");
    return inner;
  };
  const wrap = (s: string, m: string) => {
    const lead = s.match(/^\s*/)![0];
    const tail = s.match(/\s*$/)![0];
    return lead + m + s.trim() + m + tail;
  };
  const block = (n: Node, list: string | null, quote: boolean) => {
    if (n.nodeType !== 1) {
      cur += inline(n);
      return;
    }
    const el = n as HTMLElement;
    const tag = el.tagName.toLowerCase();
    const pre = quote ? "> " : "";
    if (/^h[1-6]$/.test(tag)) {
      flush();
      cur = pre + "#".repeat(Number(tag[1])) + " " + inline(el).trim();
      flush();
    } else if (tag === "ul" || tag === "ol") {
      flush();
      let i = 1;
      for (const c of el.children) {
        if (c.tagName.toLowerCase() !== "li") continue;
        cur = pre + (tag === "ol" ? `${i++}. ` : "- ") + inline(c).trim();
        flush();
      }
    } else if (tag === "blockquote") {
      flush();
      for (const c of el.childNodes) block(c, list, true);
      flush();
    } else if (/^(p|div|section|article|li|tr|pre)$/.test(tag)) {
      flush();
      const wordList = /MsoListParagraph/.test(el.className) || /mso-list:/.test(styleOf(el));
      const t = inline(el).trim().replace(/^[·•◦▪o§\-–]\s+/, "");
      cur = pre + (wordList ? "- " : "") + t;
      flush();
    } else if (/^(table|tbody|thead|body|html|span|font|b|i|em|strong|a|u|s)$/.test(tag) && [...el.children].some((c) => /^(p|div|h[1-6]|ul|ol|table|blockquote)$/i.test(c.tagName))) {
      for (const c of el.childNodes) block(c, list, quote);
    } else cur += inline(el);
  };
  for (const c of doc.body.childNodes) block(c, null, false);
  flush();
  return blocks.join("\n\n");
}
