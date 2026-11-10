// Carried over from Scrivener Importer 1.0.0 (src/rtf.ts); only type-only imports changed.
/**
 * Rich Text Format to Markdown, for the RTF that Scrivener writes. Keeps paragraphs, bold, italic,
 * strike-through, bulleted and numbered lists, links, and headings (guessed from larger text).
 * Pictures, comments and footnotes are not carried over.
 */

export interface RtfOptions {
  /** Where a link to this address should point inside the vault, as a note name; null for an ordinary link. */
  internalLink?: (url: string) => string | null;
  headings?: boolean;
}

interface Run {
  text: string;
  b: boolean;
  i: boolean;
  s: boolean;
  fs: number;
  href?: string;
}
interface Para {
  runs: Run[];
  list?: { marker: string; level: number };
  ilvl: number;
}
interface State {
  b: boolean;
  i: boolean;
  s: boolean;
  fs: number;
  uc: number;
  skip: boolean;
  capture: boolean; // collecting text of a field instruction instead of printing it
  list: boolean; // inside \listtext
  href?: string;
}

const SKIP = new Set([
  "fonttbl", "colortbl", "stylesheet", "info", "listtable", "listoverridetable", "expandedcolortbl", "pict",
  "header", "footer", "headerl", "headerr", "headerf", "footerl", "footerr", "footerf", "themedata",
  "colorschememapping", "datastore", "latentstyles", "rsidtbl", "generator", "xmlnstbl", "filetbl", "revtbl",
  "private", "mmathPr", "wgrffmtfilter", "background", "shppict", "nonshppict", "object", "bkmkstart", "bkmkend",
  "footnote", "annotation", "atnid", "atnauthor", "pgptbl", "pnseclvl", "fldtype",
]);

const SYMBOLS: Record<string, string> = {
  emdash: "—", endash: "–", lquote: "‘", rquote: "’", ldblquote: "“", rdblquote: "”", bullet: "•",
  enspace: " ", emspace: " ", qmspace: " ", tab: " ", zwj: "", zwnj: "", ltrmark: "", rtlmark: "",
};

function byteDecoder(cp: number): (b: number) => string {
  const label = cp === 10000 ? "macintosh" : `windows-${cp}`;
  let dec: TextDecoder | null = null;
  try {
    dec = new TextDecoder(label);
  } catch {
    dec = null;
  }
  return (b) => (b < 0x80 || !dec ? String.fromCharCode(b) : dec.decode(new Uint8Array([b])));
}

function escapeInline(s: string): string {
  return s.replace(/[\\*_`$~\[\]]/g, "\\$&").replace(/%%/g, "%\\%");
}

export function rtfToMarkdown(rtf: string, opts: RtfOptions = {}): string {
  const stack: State[] = [];
  let st: State = { b: false, i: false, s: false, fs: 24, uc: 1, skip: false, capture: false, list: false };
  const paras: Para[] = [];
  let cur: Para = { runs: [], ilvl: 0 };
  let skipChars = 0;
  let decode = byteDecoder(1252);
  let fieldInst = "";
  let fieldUrl: string | undefined;
  let listBuf = "";
  let first = true;

  const out = (text: string) => {
    if (!text) return;
    if (st.skip) return;
    if (st.capture) {
      fieldInst += text;
      return;
    }
    if (st.list) {
      listBuf += text;
      return;
    }
    const last = cur.runs[cur.runs.length - 1];
    if (last && last.b === st.b && last.i === st.i && last.s === st.s && last.fs === st.fs && last.href === st.href) last.text += text;
    else cur.runs.push({ text, b: st.b, i: st.i, s: st.s, fs: st.fs, href: st.href });
  };
  const plain = (c: string) => {
    if (skipChars > 0) {
      skipChars--;
      return;
    }
    out(c);
  };
  const endPara = () => {
    if (st.skip) return;
    paras.push(cur);
    cur = { runs: [], ilvl: 0 };
  };

  const n = rtf.length;
  let i = 0;
  while (i < n) {
    const c = rtf[i];
    if (c === "{") {
      stack.push(st);
      st = { ...st };
      i++;
      // a group that starts with \* is a destination we may not understand
      if (rtf.startsWith("\\*", i)) {
        const m = /^\\\*\s*\\([a-z]+)/i.exec(rtf.slice(i, i + 40));
        if (m && m[1] === "fldinst") {
          st.capture = true;
          fieldInst = "";
        } else st.skip = true;
      }
    } else if (c === "}") {
      if (st.capture && !stack[stack.length - 1].capture) {
        const m = /HYPERLINK\s+"([^"]*)"/i.exec(fieldInst) ?? /HYPERLINK\s+(\S+)/i.exec(fieldInst);
        fieldUrl = m ? m[1] : undefined;
      }
      if (st.list && !stack[stack.length - 1].list) {
        const marker = listBuf.replace(/[\t\u00a0]+/g, " ").trim();
        cur.list = { marker, level: cur.ilvl };
        listBuf = "";
      }
      st = stack.pop() ?? st;
      i++;
    } else if (c === "\\") {
      const d = rtf[i + 1];
      if (d === undefined) break;
      if (d === "\\" || d === "{" || d === "}") {
        plain(d);
        i += 2;
      } else if (d === "\n" || d === "\r") {
        endPara();
        i += 2;
        if (d === "\r" && rtf[i] === "\n") i++;
      } else if (d === "'") {
        const hex = rtf.slice(i + 2, i + 4);
        i += 4;
        if (skipChars > 0) skipChars--;
        else out(decode(parseInt(hex, 16) || 63));
      } else if (d === "~") {
        plain("\u00a0");
        i += 2;
      } else if (d === "_") {
        plain("‑");
        i += 2;
      } else if (d === "-" || d === "|" || d === ":") {
        i += 2;
      } else if (/[a-zA-Z]/.test(d)) {
        let j = i + 1;
        while (j < n && /[a-zA-Z]/.test(rtf[j])) j++;
        const name = rtf.slice(i + 1, j);
        let k = j;
        if (rtf[k] === "-") k++;
        while (k < n && rtf[k] >= "0" && rtf[k] <= "9") k++;
        const param = k > j ? parseInt(rtf.slice(j, k), 10) : undefined;
        i = rtf[k] === " " ? k + 1 : k; // one space after a control word belongs to it
        const on = param === undefined || param !== 0;
        switch (name) {
          case "par":
            endPara();
            break;
          case "line":
            out("\u2028");
            break;
          case "pard":
            cur.list = undefined;
            cur.ilvl = 0;
            break;
          case "plain":
            st.b = st.i = st.s = false;
            break;
          case "b":
            st.b = on;
            break;
          case "i":
            st.i = on;
            break;
          case "strike":
          case "striked":
            st.s = on;
            break;
          case "fs":
            if (param !== undefined) st.fs = param;
            break;
          case "ilvl":
            cur.ilvl = param ?? 0;
            break;
          case "uc":
            st.uc = param ?? 1;
            break;
          case "ansicpg":
            if (param) decode = byteDecoder(param);
            break;
          case "mac":
            decode = byteDecoder(10000);
            break;
          case "u": {
            if (param !== undefined) {
              const code = param < 0 ? param + 65536 : param;
              if (skipChars > 0) skipChars--;
              out(String.fromCharCode(code));
              skipChars = st.uc;
            }
            break;
          }
          case "listtext":
            st.list = true;
            listBuf = "";
            break;
          case "fldrslt":
            st.href = fieldUrl;
            break;
          case "field":
            fieldUrl = undefined;
            break;
          default:
            if (SKIP.has(name)) st.skip = true;
            else if (name in SYMBOLS) plain(SYMBOLS[name]);
        }
      } else {
        i += 2;
      }
    } else if (c === "\n" || c === "\r") {
      i++;
    } else {
      // a run of ordinary text
      let j = i;
      while (j < n && rtf[j] !== "\\" && rtf[j] !== "{" && rtf[j] !== "}" && rtf[j] !== "\n" && rtf[j] !== "\r") j++;
      const chunk = rtf.slice(i, j);
      if (skipChars > 0) {
        const drop = Math.min(skipChars, chunk.length);
        skipChars -= drop;
        out(chunk.slice(drop));
      } else out(chunk);
      i = j;
    }
    first = false;
  }
  void first;
  if (cur.runs.length) paras.push(cur);
  return render(paras, opts);
}

function render(paras: Para[], opts: RtfOptions): string {
  // The body size is the font size most of the text uses; clearly larger, short, uniform paragraphs become headings.
  const sizes = new Map<number, number>();
  for (const p of paras) for (const r of p.runs) sizes.set(r.fs, (sizes.get(r.fs) ?? 0) + r.text.length);
  let body = 24;
  let best = -1;
  for (const [fs, count] of sizes) if (count > best) ((best = count), (body = fs));

  const lines: { text: string; kind: "para" | "list" | "empty"; ordered?: boolean }[] = [];
  for (const p of paras) {
    const text = inline(p.runs, opts);
    const visible = text.replace(/\u2028/g, "").trim();
    if (!visible) {
      lines.push({ text: "", kind: "empty" });
      continue;
    }
    const clean = text.replace(/^[ \u00a0]+/, "").replace(/[ \u00a0]+$/, "").replace(/\u2028/g, "  \n");
    if (p.list) {
      const ordered = /^\d+[.)]?$/.test(p.list.marker) || /^[a-zA-Z][.)]$/.test(p.list.marker);
      const num = /^\d+/.exec(p.list.marker)?.[0] ?? "1";
      lines.push({ text: `${"    ".repeat(p.list.level)}${ordered ? `${num}. ` : "- "}${clean}`, kind: "list", ordered });
      continue;
    }
    let line = clean;
    if (opts.headings !== false && p.runs.length) {
      const sz = p.runs[0].fs;
      const uniform = p.runs.every((r) => r.fs === sz);
      if (uniform && sz >= body * 1.25 && visible.length <= 120 && !visible.includes("\u2028")) {
        const level = sz >= body * 1.8 ? 1 : sz >= body * 1.45 ? 2 : 3;
        // headings carry their own emphasis; drop a full-line bold
        line = `${"#".repeat(level)} ${clean.replace(/^\*\*(.*)\*\*$/, "$1")}`;
        lines.push({ text: line, kind: "para" });
        continue;
      }
    }
    // keep a paragraph from turning into a list, heading or quote by accident
    line = line.replace(/^([#>])/, "\\$1").replace(/^([-+*])(\s)/, "\\$1$2").replace(/^(\d+)([.)])(\s)/, "$1\\$2$3");
    lines.push({ text: line, kind: "para" });
  }
  // blank lines between paragraphs, none between items of a list, and no runs of blank lines
  const out: string[] = [];
  let prev: "para" | "list" | "empty" | null = null;
  let prevOrdered: boolean | undefined;
  for (const l of lines) {
    if (l.kind === "empty") {
      prev = prev === null ? null : "empty";
      continue;
    }
    if (out.length) {
      const sameList = l.kind === "list" && prev === "list" && l.ordered === prevOrdered;
      if (!sameList) out.push("");
    }
    out.push(l.text);
    prev = l.kind;
    prevOrdered = l.ordered;
  }
  return out.join("\n").trim();
}

function inline(runs: Run[], opts: RtfOptions): string {
  let result = "";
  let i = 0;
  while (i < runs.length) {
    const href = runs[i].href;
    let j = i;
    while (j < runs.length && runs[j].href === href) j++;
    const piece = runs.slice(i, j).map(styled).join("");
    result += href ? link(piece, href, opts) : piece;
    i = j;
  }
  return result;
}

function link(text: string, href: string, opts: RtfOptions): string {
  const t = text.trim();
  if (!t) return text;
  if (/^scrivcmt:/i.test(href)) return text; // a comment marker: keep the text only
  const internal = opts.internalLink?.(href);
  if (internal) return `[[${internal}|${t.replace(/[\[\]|]/g, "")}]]`;
  if (/^(https?:|mailto:)/i.test(href)) return `[${t}](${href.replace(/\)/g, "%29").replace(/ /g, "%20")})`;
  return text;
}

function styled(r: Run): string {
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.text) as RegExpExecArray;
  const [, lead, core, trail] = m;
  if (!core) return r.text;
  let t = escapeInline(core);
  if (r.s) t = `~~${t}~~`;
  if (r.b && r.i) t = `***${t}***`;
  else if (r.b) t = `**${t}**`;
  else if (r.i) t = `*${t}*`;
  return lead + t + trail;
}
