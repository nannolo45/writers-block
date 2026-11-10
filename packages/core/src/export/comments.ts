// Carried over unchanged from Note Export 1.1.0 (src/comments.ts).
import { resolveAnchor, type Anchor } from "./anchor";
import type { Block, Holder, Inline, Remark, Reply } from "./model";
import { holdersOf } from "./parse";

export interface ThreadIn {
  id: string;
  category: string;
  status: string;
  author: string;
  created: string;
  text: string;
  anchor: Anchor;
  replies: { author: string; created: string; text: string }[];
}
export interface CatIn {
  id: string;
  name: string;
  color: string;
}
export interface StatusIn {
  id: string;
  name: string;
  closed: boolean;
}

/** The commented text without Markdown symbols, for showing next to a comment. */
export function plain(s: string): string {
  return s
    .replace(/!?\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
    .replace(/!?\[\[([^\]]*)\]\]/g, "$1")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*(>\s?)+/gm, "")
    .replace(/(\*\*|__|~~|==|`)/g, "")
    .replace(/(^|[^\w*])[*_]([^*_\n]+)[*_](?=[^\w*]|$)/g, "$1$2")
    .replace(/\s+/g, " ")
    .trim();
}

export function buildRemarks(doc: string, threads: ThreadIn[], cats: CatIn[], statuses: StatusIn[], includeClosed: boolean): Remark[] {
  const out: Remark[] = [];
  for (const t of threads) {
    const st = statuses.find((s) => s.id === t.status);
    const closed = !!st?.closed;
    if (closed && !includeClosed) continue;
    const pos = resolveAnchor(doc, t.anchor);
    let from = pos?.from ?? 0;
    let to = pos?.to ?? 0;
    if (pos) {
      // leave out spaces and line ends at the edges, so a comment never starts or ends in the gap between paragraphs
      const raw = doc.slice(from, to);
      const lead = raw.length - raw.trimStart().length;
      from += lead;
      to = Math.max(from, to - (raw.length - raw.trimEnd().length));
      if (raw.trim() === "" && raw.length) to = from;
    }
    const cat = cats.find((c) => c.id === t.category);
    out.push({
      id: t.id,
      n: 0,
      category: cat?.name ?? t.category,
      color: cat?.color ?? "#7c8aa5",
      status: st?.name ?? t.status,
      closed,
      author: t.author,
      created: t.created,
      text: t.text,
      replies: t.replies.map((r): Reply => ({ author: r.author, created: r.created, text: r.text })),
      quote: plain(pos ? doc.slice(from, to) : t.anchor.quote),
      from,
      to,
      found: !!pos,
    });
  }
  out.sort((a, b) => (a.found === b.found ? (a.found ? a.from - b.from || a.to - b.to : +new Date(a.created) - +new Date(b.created)) : a.found ? -1 : 1));
  out.forEach((r, i) => (r.n = i + 1));
  return out;
}

function posOf(x: Inline): number | undefined {
  return x.t === "text" || x.t === "img" ? x.from : x.t === "br" ? x.at : undefined;
}

function insertAt(h: Holder, off: number, mark: Inline) {
  const inl = h.inl;
  let idx = inl.length;
  for (let j = 0; j < inl.length; j++) {
    const x = inl[j];
    const pos = posOf(x);
    if (pos === undefined) continue;
    if (x.t === "text" && pos < off && off < pos + x.s.length) {
      const cut = off - pos;
      const { s, from, ...rest } = x;
      inl.splice(j, 1, { ...rest, t: "text", s: s.slice(0, cut), from }, { ...rest, t: "text", s: s.slice(cut), from: from + cut });
      idx = j + 1;
      break;
    }
    if (pos >= off) {
      idx = j;
      break;
    }
  }
  inl.splice(idx, 0, mark);
}

/** Put start / end markers into the text where each comment begins and ends. */
export function placeMarkers(blocks: Block[], remarks: Remark[]) {
  const hs = holdersOf(blocks);
  if (!hs.length) return;
  const startOf = (off: number) => {
    const i = hs.findIndex((h) => h.to >= off);
    return i < 0 ? hs.length - 1 : i;
  };
  const endOf = (off: number) => {
    let r = 0;
    hs.forEach((h, i) => {
      if (h.from <= off) r = i;
    });
    return r;
  };
  const jobs: { h: Holder; off: number; mark: Inline }[] = [];
  for (const r of remarks) {
    if (!r.found) continue;
    const point = r.from === r.to;
    const si = startOf(r.from);
    const ei = Math.max(si, endOf(r.to));
    jobs.push({ h: hs[si], off: r.from, mark: { t: "mark", kind: point ? "point" : "start", id: r.id } });
    if (!point) jobs.push({ h: hs[ei], off: r.to, mark: { t: "mark", kind: "end", id: r.id } });
  }
  // ends first, so that at the same spot an end lands before a start
  const rank = (m: Inline) => (m.t === "mark" && m.kind === "end" ? 0 : 1);
  jobs.sort((a, b) => rank(a.mark) - rank(b.mark));
  for (const j of jobs) insertAt(j.h, j.off, j.mark);
}
