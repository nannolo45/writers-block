// Carried over unchanged from Note Versions 1.8.0 (src/diff.ts): line, word and in-text differences, moves found.
/** Line and word differences between two texts (Myers' algorithm), plus the grouping the compare view draws. */

export type Kind = "eq" | "del" | "ins";
export interface Op {
  kind: Kind;
  a: number; // index in the old sequence (eq, del)
  b: number; // index in the new sequence (eq, ins)
}

const MAX_EDITS = 3000; // beyond this a pair of texts is just "different"; keeps memory and time bounded

/** Shortest edit script from a to b. */
export function diffSeq(a: string[], b: string[]): Op[] {
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const ops: Op[] = [];
  for (let i = 0; i < start; i++) ops.push({ kind: "eq", a: i, b: i });
  for (const o of myers(a.slice(start, endA), b.slice(start, endB))) {
    ops.push({ kind: o.kind, a: o.a + start, b: o.b + start });
  }
  for (let i = 0; i < a.length - endA; i++) ops.push({ kind: "eq", a: endA + i, b: endB + i });
  return ops;
}

function myers(a: string[], b: string[]): Op[] {
  const n = a.length;
  const m = b.length;
  if (!n && !m) return [];
  if (!n) return b.map((_, j) => ({ kind: "ins" as Kind, a: 0, b: j }));
  if (!m) return a.map((_, i) => ({ kind: "del" as Kind, a: i, b: 0 }));

  const max = Math.min(n + m, MAX_EDITS);
  const v = new Int32Array(2 * max + 3); // v[k + max + 1] = furthest x on diagonal k
  const at = (k: number) => k + max + 1;
  const trace: Int32Array[] = []; // per d: the part of v that step d reads, k in [-d-1, d+1]
  let done = -1;
  for (let d = 0; d <= max && done < 0; d++) {
    trace.push(v.slice(at(-d - 1), at(d + 1) + 1));
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[at(k - 1)] < v[at(k + 1)]) ? v[at(k + 1)] : v[at(k - 1)] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[at(k)] = x;
      if (x >= n && y >= m) {
        done = d;
        break;
      }
    }
  }
  if (done < 0) {
    // Too different to align cheaply: everything old is removed, everything new is added.
    return [
      ...a.map((_, i) => ({ kind: "del" as Kind, a: i, b: 0 })),
      ...b.map((_, j) => ({ kind: "ins" as Kind, a: n, b: j })),
    ];
  }

  const out: Op[] = [];
  let x = n;
  let y = m;
  for (let d = done; d >= 0; d--) {
    const snap = trace[d];
    const get = (k: number) => snap[k + d + 1];
    const k = x - y;
    const prevK = k === -d || (k !== d && get(k - 1) < get(k + 1)) ? k + 1 : k - 1;
    const prevX = get(prevK);
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      out.push({ kind: "eq", a: x - 1, b: y - 1 });
      x--;
      y--;
    }
    if (d > 0) {
      if (x === prevX) out.push({ kind: "ins", a: x, b: y - 1 });
      else out.push({ kind: "del", a: x - 1, b: y });
    }
    x = prevX;
    y = prevY;
  }
  return out.reverse();
}

export function splitLines(text: string): string[] {
  if (text === "") return [];
  return text.replace(/\r\n/g, "\n").split("\n");
}

export interface Stats {
  added: number;
  removed: number;
}

export function diffStats(oldText: string, newText: string): Stats {
  if (oldText === newText) return { added: 0, removed: 0 };
  let added = 0;
  let removed = 0;
  for (const o of diffSeq(splitLines(oldText), splitLines(newText))) {
    if (o.kind === "ins") added++;
    else if (o.kind === "del") removed++;
  }
  return { added, removed };
}

// ---------- what the compare view draws ----------

export interface Seg {
  text: string;
  changed: boolean;
}
export interface Line {
  no: number; // 1-based line number in its own text
  text: string;
  segs?: Seg[]; // word-level highlights, when this line has a close counterpart
  same?: boolean; // every word of this line is also in the other text (it was only moved or split)
}
export type Block = { type: "eq"; lines: { oldNo: number; newNo: number; text: string }[] } | { type: "chg"; del: Line[]; ins: Line[] };

const TOKEN = /[\p{L}\p{N}_]+|\s+|[^\p{L}\p{N}_\s]/gu;

/** The words of two similar lines in order, each as kept, removed or added; null if the lines are too different for that to help. */
export function wordOps(oldLine: string, newLine: string): { text: string; kind: Kind }[] | null {
  if (oldLine.length > 2000 || newLine.length > 2000) return null;
  const a = oldLine.match(TOKEN) ?? [];
  const b = newLine.match(TOKEN) ?? [];
  const ops = diffSeq(a, b);
  // Judge similarity by real words only: shared spaces say nothing about whether the lines are alike.
  const words = (s: string[]) => s.filter((x) => /\S/.test(x)).length;
  const same = ops.filter((o) => o.kind === "eq" && /\S/.test(a[o.a])).length;
  if (same / Math.max(words(a), words(b), 1) < 0.4) return null;
  return ops.map((o) => ({ text: o.kind === "ins" ? b[o.b] : a[o.a], kind: o.kind }));
}

/** Highlight which words differ between two lines; null if they are too different for that to help. */
export function wordSegs(oldLine: string, newLine: string): { old: Seg[]; new: Seg[] } | null {
  const ops = wordOps(oldLine, newLine);
  if (!ops) return null;
  const old: Seg[] = [];
  const nw: Seg[] = [];
  const push = (list: Seg[], text: string, changed: boolean) => {
    const last = list[list.length - 1];
    if (last && last.changed === changed) last.text += text;
    else list.push({ text, changed });
  };
  for (const o of ops) {
    if (o.kind !== "ins") push(old, o.text, o.kind === "del");
    if (o.kind !== "del") push(nw, o.text, o.kind === "ins");
  }
  return { old, new: nw };
}


/** The pieces of one side of a word-level difference, cut into lines, each piece marked changed or not. */
function lineSegs(ops: { text: string; kind: Kind }[], side: "old" | "new"): Seg[][] {
  const lines: Seg[][] = [[]];
  for (const o of ops) {
    if (o.kind === (side === "old" ? "ins" : "del")) continue;
    const changed = o.kind !== "eq" && /\S/.test(o.text);
    o.text.split("\n").forEach((part, i) => {
      if (i > 0) lines.push([]);
      if (!part) return;
      const cur = lines[lines.length - 1];
      const last = cur[cur.length - 1];
      if (last && last.changed === changed) last.text += part;
      else cur.push({ text: part, changed });
    });
  }
  return lines;
}

/** Group a line diff into unchanged stretches and changed blocks (removed lines, then added lines). */
export function buildBlocks(oldText: string, newText: string): Block[] {
  const a = splitLines(oldText);
  const b = splitLines(newText);
  const ops = diffSeq(a, b);
  const blocks: Block[] = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i].kind === "eq") {
      const lines: { oldNo: number; newNo: number; text: string }[] = [];
      while (i < ops.length && ops[i].kind === "eq") {
        lines.push({ oldNo: ops[i].a + 1, newNo: ops[i].b + 1, text: a[ops[i].a] });
        i++;
      }
      blocks.push({ type: "eq", lines });
    } else {
      const del: Line[] = [];
      const ins: Line[] = [];
      while (i < ops.length && ops[i].kind !== "eq") {
        if (ops[i].kind === "del") del.push({ no: ops[i].a + 1, text: a[ops[i].a] });
        else ins.push({ no: ops[i].b + 1, text: b[ops[i].b] });
        i++;
      }
      // Compare the whole removed stretch with the whole added stretch word by word, so a paragraph that was split,
      // joined or had a paragraph added inside it is not shown as removed and added again.
      const wops = del.length && ins.length ? blockOps(del.map((l) => l.text).join("\n"), ins.map((l) => l.text).join("\n")) : null;
      const real = (s: string) => /\S/.test(s);
      const oldWords = wops ? wops.filter((o) => o.kind !== "ins" && real(o.text)).length : 0;
      const newWords = wops ? wops.filter((o) => o.kind !== "del" && real(o.text)).length : 0;
      const kept = wops ? wops.filter((o) => o.kind === "eq" && real(o.text)).length : 0;
      if (wops && kept / Math.max(oldWords, newWords, 1) >= 0.4) {
        const fill = (lines: Line[], side: "old" | "new") => {
          const per = lineSegs(wops, side);
          lines.forEach((l, k) => {
            const segs = per[k] ?? [];
            l.same = !segs.some((s) => s.changed && real(s.text));
            if (segs.length) l.segs = segs;
          });
        };
        fill(del, "old");
        fill(ins, "new");
      } else {
        // Not alike enough for that: pair them up by position, the k-th removed line with the k-th added line.
        for (let k = 0; k < Math.min(del.length, ins.length); k++) {
          const w = wordSegs(del[k].text, ins[k].text);
          if (w) {
            del[k].segs = w.old;
            ins[k].segs = w.new;
          }
        }
      }
      blocks.push({ type: "chg", del, ins });
    }
  }
  return blocks;
}

// ---------- the same differences, as marks inside one text (the note in the editor) ----------

export type InlineMark =
  | { kind: "add"; from: number; to: number; raw?: RawPlace } // text that is in the note but not in the reference
  | { kind: "del"; at: number; text: string; block: boolean; raw?: RawPlace } // text that is in the reference but not in the note
  | { kind: "move"; from: number; to: number; link?: number } // text of the note that the reference has too, but somewhere else
  | { kind: "movedFrom"; at: number; text: string; block: boolean; link?: number }; // where the reference has text that the note has moved elsewhere (link: the pair it belongs to)

/** Where a paragraph sat inside a stretch too long to compare word by word: which stretch, and how far into it (0 to 1). */
export interface RawPlace {
  blk: number;
  pos: number;
}

const MAX_TOKENS = 8000; // a changed stretch longer than this is compared line by line instead

/** Number of real words in a run of tokens. */
const wordCount = (toks: { text: string }[]) => toks.filter((t) => /\S/.test(t.text)).length;

/**
 * Word-level difference between two stretches of text (which may span several lines and paragraphs), as runs of
 * unchanged, removed and added pieces. Short matches between two changes (a lone "the") are folded into the
 * changes, so a rewritten sentence reads as one change rather than a scatter of tiny ones. Null if too long.
 */
export function blockOps(oldText: string, newText: string): { text: string; kind: Kind }[] | null {
  const a = oldText.match(TOKEN) ?? [];
  const b = newText.match(TOKEN) ?? [];
  if (a.length + b.length > MAX_TOKENS) return null;
  const ops = diffSeq(a, b).map((o) => ({ text: o.kind === "ins" ? b[o.b] : a[o.a], kind: o.kind }));
  // fold short equal runs that sit between two changes of real words into the changes
  const hasWords = (from: number, dir: 1 | -1) => {
    for (let k = from; k >= 0 && k < ops.length && ops[k].kind !== "eq"; k += dir) if (/\S/.test(ops[k].text)) return true;
    return false;
  };
  const out: { text: string; kind: Kind }[] = [];
  let i = 0;
  while (i < ops.length) {
    if (ops[i].kind !== "eq") {
      out.push(ops[i++]);
      continue;
    }
    let j = i;
    while (j < ops.length && ops[j].kind === "eq") j++;
    const run = ops.slice(i, j);
    if (i > 0 && j < ops.length && wordCount(run) < 3 && hasWords(i - 1, -1) && hasWords(j, 1)) {
      for (const r of run) out.push({ text: r.text, kind: "del" });
      for (const r of run) out.push({ text: r.text, kind: "ins" });
    } else for (const r of run) out.push(r);
    i = j;
  }
  return out;
}

/** The part of [from, to) of `text` without blank space at either end, or null if nothing else is there. */
function trimmed(text: string, from: number, to: number): [number, number] | null {
  while (from < to && /\s/.test(text[from])) from++;
  while (to > from && /\s/.test(text[to - 1])) to--;
  return from < to ? [from, to] : null;
}

/**
 * Differences between a reference text and the note as it is now, positioned in the note:
 * what the note has that the reference lacks (ranges to colour) and what the reference has that the note lacks
 * (text to show at that spot). Changed stretches are compared word by word across lines, so a paragraph that was
 * split by a new one in the middle shows only the new paragraph as a difference; blank lines alone are never marked.
 */
export function inlineMarks(ref: string, doc: string, moves = true): InlineMark[] {
  if (ref === doc) return [];
  const marks = rawMarks(ref, doc);
  return moves ? detectMoves(marks, doc) : marks;
}

const MOVE_MIN_WORDS = 4; // shorter pieces are not recognised as moved: a lone phrase turning up elsewhere is more likely new
const MOVE_LOOSE = 0.6; // for long chunks: how much must be found when the chunk was also reworked
const MOVE_SIMILAR = 0.85; // how much of the smaller chunk must be found in the other for it to count as the same chunk, moved

const nWords = (t: string) => (t.match(TOKEN) ?? []).filter((w) => /\S/.test(w)).length;
const norm = (t: string) => t.replace(/\s+/g, " ").trim();

/**
 * Find chunks that were removed in one place and added in another without being changed (or changed only a little)
 * and turn the pair into a "moved" mark. Words changed inside a moved chunk are still marked as added or deleted.
 */
function detectMoves(marks: InlineMark[], doc: string): InlineMark[] {
  const dels = marks.filter((m): m is Extract<InlineMark, { kind: "del" }> => m.kind === "del" && nWords(m.text) >= MOVE_MIN_WORDS);
  if (!dels.length) return marks;
  // Candidates for where a removed chunk went: each added range alone, and also runs of neighbouring added ranges
  // (only blank space between them), for a chunk of several paragraphs that was moved together.
  type Group = { from: number; to: number; list: InlineMark[]; raw?: RawPlace };
  const singles: Group[] = [];
  for (const m of marks) if (m.kind === "add") singles.push({ from: m.from, to: m.to, list: [m], raw: m.raw });
  const groups: Group[] = [...singles];
  for (let i = 0; i < singles.length; i++) {
    let j = i;
    while (j + 1 < singles.length && !singles[j].raw && !singles[j + 1].raw && /^\s*$/.test(doc.slice(singles[j].to, singles[j + 1].from))) j++;
    if (j > i) groups.push({ from: singles[i].from, to: singles[j].to, list: singles.slice(i, j + 1).flatMap((x) => x.list) });
  }
  const usedAdds = new Set<InlineMark>();
  const gone = new Set<InlineMark>();
  const out: InlineMark[] = [];
  const found = new Map<InlineMark, InlineMark[]>();
  let tries = 0;
  let linkId = 0; // each moved chunk gets a number, shared by where it was and where it is, so one can lead to the other
  const wordsOf = (t: string) => (t.match(TOKEN) ?? []).filter((w) => /\S/.test(w)).map((w) => w.toLowerCase());
  const gsets = new Map<Group, Set<string>>();
  const resolve = (d: Extract<InlineMark, { kind: "del" }>): InlineMark[] => {
    const dn = norm(d.text);
    const dwords = wordsOf(d.text);
    const dset = new Set(dwords);
    const dw = dwords.length;
    let best: { g: Group; sim: number; text: string; exact: boolean; gw: number } | null = null;
    for (const g of groups) {
      if (g.list.some((a) => usedAdds.has(a)) || (!d.raw && d.at >= g.from && d.at <= g.to)) continue; // a change in place is an edit, not a move
      const text = doc.slice(g.from, g.to);
      let sim = 0;
      let gw = 0;
      if (norm(text) === dn) {
        sim = 1;
        gw = dw;
      } else {
        const gwords = wordsOf(text);
        gw = gwords.length;
        if (gw < MOVE_MIN_WORDS) continue;
        // cheap test first: the texts must share most of the words of the smaller one, or they are not worth a full comparison
        let gset = gsets.get(g);
        if (!gset) gsets.set(g, (gset = new Set(gwords)));
        const inD = gwords.filter((w) => dset.has(w)).length;
        const inG = dwords.filter((w) => gset!.has(w)).length;
        if (inD < 0.5 * gw && inG < 0.5 * dw) continue;
        if (++tries > 3000) continue;
        const ta = d.text.match(TOKEN) ?? [];
        const tb = text.match(TOKEN) ?? [];
        if (ta.length + tb.length > MAX_TOKENS) continue;
        const kept = diffSeq(ta, tb).filter((o) => o.kind === "eq" && /\S/.test(ta[o.a])).length;
        // the smaller of the two must be (almost) all in the other: a paragraph split in two, one half moved, still counts
        // long chunks may have been reworked a good deal as well as moved
        sim = kept >= MOVE_MIN_WORDS ? kept / Math.min(dw, gw) : 0;
        if (Math.min(dw, gw) >= 15 && sim >= MOVE_LOOSE) sim = Math.max(sim, MOVE_SIMILAR);
      }
      // the best match wins; if two are about as good, the smaller one (a single paragraph, not a run of them)
      if (sim >= MOVE_SIMILAR && (!best || sim > best.sim + 0.03 || (sim >= best.sim - 0.03 && gw < best.gw))) best = { g, sim, text, exact: norm(text) === dn, gw };
      if (sim === 1 && norm(text) === dn) break;
    }
    if (!best) return [d];
    for (const a of best.g.list) usedAdds.add(a);
    for (const a of best.g.list) gone.add(a);
    const link = ++linkId;
    const parts: InlineMark[] = [];
    // a paragraph that sits in about the same place in a long stretch was reworked there, not moved
    const inPlace = !!d.raw && !!best.g.raw && d.raw.blk === best.g.raw.blk && Math.abs(d.raw.pos - best.g.raw.pos) < 0.2;
    if (best.exact && inPlace) {
      // identical and in place: nothing to mark
    } else if (best.exact) {
      parts.push({ kind: "movedFrom", at: d.at, text: d.text, block: d.block, link });
      const r = trimmed(doc, best.g.from, best.g.to);
      if (r) parts.push({ kind: "move", from: r[0], to: r[1], link });
    } else {
      const ops = blockOps(d.text, best.text);
      if (!ops) {
        for (const a of best.g.list) usedAdds.delete(a);
        for (const a of best.g.list) gone.delete(a);
        return [d];
      }
      const real = (k: number) => ops[k].kind === "eq" && /\S/.test(ops[k].text);
      // The moved stretch is the biggest run of matching words plus the runs close to it on either side. A few
      // common words that happen to match far away (in the tail of a long old chunk, say) do not stretch it.
      const runs: { from: number; to: number; words: number; gapOld: number; gapNew: number }[] = [];
      let gapOld = 0;
      let gapNew = 0;
      for (let k = 0; k < ops.length; ) {
        if (ops[k].kind !== "eq") {
          if (/\S/.test(ops[k].text)) {
            if (ops[k].kind === "del") gapOld++;
            else gapNew++;
          }
          k++;
          continue;
        }
        const start = k;
        let words = 0;
        while (k < ops.length && ops[k].kind === "eq") {
          if (real(k)) words++;
          k++;
        }
        if (words) runs.push({ from: start, to: k - 1, words, gapOld, gapNew });
        gapOld = 0;
        gapNew = 0;
      }
      if (!runs.length) {
        for (const a of best.g.list) usedAdds.delete(a);
        for (const a of best.g.list) gone.delete(a);
        return [d];
      }
      const GAP = 25; // words that may separate two runs of the same moved stretch
      const core = runs.reduce((m, r, i) => (r.words > runs[m].words ? i : m), 0);
      let lo = core;
      let hi = core;
      while (lo > 0 && runs[lo].gapOld <= GAP && runs[lo].gapNew <= GAP) lo--;
      while (hi < runs.length - 1 && runs[hi + 1].gapOld <= GAP && runs[hi + 1].gapNew <= GAP) hi++;
      const first = runs[lo].from;
      const last = runs[hi].to;
      // where the matched stretch begins and ends in the old text
      let oldPos = 0;
      let oldStart = 0;
      let oldEnd = 0;
      ops.forEach((o, k) => {
        if (k === first) oldStart = oldPos;
        if (o.kind !== "ins") oldPos += o.text.length;
        if (k === last) oldEnd = oldPos;
      });
      // old text before and after the moved stretch stays plainly deleted, the stretch itself is "moved from here"
      const before = d.text.slice(0, oldStart);
      const mid = d.text.slice(oldStart, oldEnd);
      const after = d.text.slice(oldEnd);
      parts.push(...rem(before, d.at));
      if (!inPlace) parts.push({ kind: "movedFrom", at: d.at, text: mid.trim(), block: /\n/.test(mid.trim()), link });
      parts.push(...rem(after, d.at));
      // keep the edits inside the moved chunk: unchanged stretches are "moved", the rest stays added or deleted
      let pos = best.g.from;
      let runStart = pos;
      const closeRun = (end: number) => {
        const r = trimmed(doc, runStart, end);
        if (r && !inPlace) parts.push({ kind: "move", from: r[0], to: r[1], link });
      };
      for (let k = 0; k < ops.length; ) {
        if (ops[k].kind === "eq") {
          pos += ops[k].text.length;
          k++;
          continue;
        }
        closeRun(pos);
        const start = pos;
        const outside = k < first || k > last; // old text outside the moved stretch is deleted where it was, not here
        let lost = "";
        while (k < ops.length && ops[k].kind !== "eq") {
          if (ops[k].kind === "del") lost += ops[k].text;
          else pos += ops[k].text.length;
          k++;
        }
        if (!outside && lost.trim()) parts.push({ kind: "del", at: start, text: lost.trim(), block: /\n/.test(lost.trim()) });
        const r = trimmed(doc, start, pos);
        if (r) parts.push({ kind: "add", from: r[0], to: r[1] });
        runStart = pos;
      }
      closeRun(pos);
    }
    return parts;
  };
  // what is left of a chunk after its moved stretch is taken out may itself have been moved somewhere else
  const rem = (text: string, at: number): InlineMark[] => {
    const t = text.trim();
    if (!t) return [];
    const dm: Extract<InlineMark, { kind: "del" }> = { kind: "del", at, text: t, block: /\n/.test(t) };
    return nWords(t) >= MOVE_MIN_WORDS ? resolve(dm) : [dm];
  };
  for (const d of [...dels].sort((x, y) => y.text.length - x.text.length)) {
    const r = resolve(d);
    if (r.length === 1 && r[0] === d) continue;
    gone.add(d);
    found.set(d, r);
  }
  if (!found.size) return marks;
  for (const m of marks) {
    if (!gone.has(m)) out.push(m);
    else if (found.has(m)) out.push(...found.get(m)!);
  }
  // the moved-to marks hang off the removed chunk's entry: they are in the order of the old text, so sort by place
  return out.sort((x, y) => place(x) - place(y));
}

const place = (m: InlineMark) => (m.kind === "del" || m.kind === "movedFrom" ? m.at : m.from);

function rawMarks(ref: string, doc: string): InlineMark[] {
  const a = splitLines(ref);
  const b = doc.split("\n");
  const starts: number[] = [];
  let off = 0;
  for (const l of b) {
    starts.push(off);
    off += l.length + 1;
  }
  // Blank lines take no part in the comparison: they are not text, and letting them line up with each other
  // can pair paragraphs that have nothing to do with each other.
  const ia: number[] = [];
  const ib: number[] = [];
  a.forEach((l, k) => /\S/.test(l) && ia.push(k));
  b.forEach((l, k) => /\S/.test(l) && ib.push(k));
  const ops = diffSeq(ia.map((k) => a[k]), ib.map((k) => b[k])).map((o) => ({ kind: o.kind, a: o.kind === "ins" ? -1 : ia[o.a], b: o.kind === "del" ? -1 : ib[o.b] }));
  const marks: InlineMark[] = [];
  const addLine = (k: number) => {
    const r = trimmed(doc, starts[k], starts[k] + b[k].length);
    if (r) marks.push({ kind: "add", from: r[0], to: r[1] });
  };
  let blk = 0;
  let i = 0;
  while (i < ops.length) {
    if (ops[i].kind === "eq") {
      i++;
      continue;
    }
    const del: number[] = [];
    const ins: number[] = [];
    while (i < ops.length && ops[i].kind !== "eq") {
      if (ops[i].kind === "del") del.push(ops[i].a);
      else ins.push(ops[i].b);
      i++;
    }
    // the whole stretch, blank lines between its lines included
    const lost = del.length ? a.slice(del[0], del[del.length - 1] + 1).join("\n") : "";
    const next = i < ops.length ? starts[ops[i].b] : doc.length; // where the note carries on after this change
    const at = ins.length ? starts[ins[0]] : next;

    if (!ins.length) {
      if (lost.trim()) marks.push({ kind: "del", at, text: lost.trim(), block: true });
    } else if (!del.length) {
      for (const k of ins) addLine(k);
    } else {
      const base = starts[ins[0]];
      const newText = doc.slice(base, starts[ins[ins.length - 1]] + b[ins[ins.length - 1]].length);
      const words = blockOps(lost, newText);
      if (!words) {
        // too long to compare word by word: keep the paragraphs apart, so each can be matched on its own later
        blk++;
        const dl = del.map((k) => a[k]);
        dl.forEach((t, n) => {
          if (t.trim()) marks.push({ kind: "del", at, text: t.trim(), block: true, raw: { blk, pos: (n + 0.5) / dl.length } });
        });
        ins.forEach((k, n) => {
          const r = trimmed(doc, starts[k], starts[k] + b[k].length);
          if (r) marks.push({ kind: "add", from: r[0], to: r[1], raw: { blk, pos: (n + 0.5) / ins.length } });
        });
      } else {
        // each run of changes: what was lost there (one piece) and what the note has instead (one range)
        let pos = base;
        let k = 0;
        while (k < words.length) {
          if (words[k].kind === "eq") {
            pos += words[k].text.length;
            k++;
            continue;
          }
          const start = pos;
          let gone = "";
          let end = pos;
          while (k < words.length && words[k].kind !== "eq") {
            if (words[k].kind === "del") gone += words[k].text;
            else end += words[k].text.length;
            k++;
          }
          pos = end;
          if (gone.trim()) marks.push({ kind: "del", at: start, text: gone.trim(), block: /\n/.test(gone.trim()) });
          const r = trimmed(doc, start, end);
          if (r) marks.push({ kind: "add", from: r[0], to: r[1] });
        }
      }
    }
  }
  return marks;
}

/** A plain-text report on how the move detection saw a comparison, to be sent along when a move is missed. */
export function moveReport(ref: string, doc: string): string {
  const marks = rawMarks(ref, doc);
  const words = (t: string) => (t.match(TOKEN) ?? []).filter((w) => /\S/.test(w));
  const dels = marks.filter((m): m is Extract<InlineMark, { kind: "del" }> => m.kind === "del" && nWords(m.text) >= MOVE_MIN_WORDS);
  const groups: { from: number; to: number; raw?: RawPlace }[] = [];
  for (const m of marks) {
    if (m.kind !== "add") continue;
    const g = groups[groups.length - 1];
    if (g && !g.raw && !m.raw && /^\s*$/.test(doc.slice(g.to, m.from))) g.to = m.to;
    else groups.push({ from: m.from, to: m.to, raw: m.raw });
  }
  const gs = groups.filter((g) => nWords(doc.slice(g.from, g.to)) >= MOVE_MIN_WORDS);
  const out: string[] = [];
  const final = inlineMarks(ref, doc);
  const count = (k: string) => final.filter((m) => m.kind === k).length;
  out.push(`Note Versions move report. Text sizes: reference ${ref.length}, note ${doc.length}.`);
  out.push(`Marks before move detection: ${marks.filter((m) => m.kind === "del").length} removed, ${marks.filter((m) => m.kind === "add").length} added. Candidates: ${dels.length} removed chunks and ${gs.length} added chunks of ${MOVE_MIN_WORDS}+ words.`);
  out.push(`After: ${count("movedFrom")} moved-from, ${count("move")} moved-to, ${count("del")} removed, ${count("add")} added.`);
  const pick = [...dels].sort((x, y) => y.text.length - x.text.length).slice(0, 5);
  const cut = (t: string) => (t.length > 1400 ? t.slice(0, 1400) + " […]" : t);
  const used = new Set<(typeof gs)[number]>();
  for (const [i, d] of pick.entries()) {
    out.push("", `=== REMOVED CHUNK ${i + 1} (${nWords(d.text)} words, at ${d.at}${d.raw ? ", from a long stretch" : ""}) ===`, cut(d.text));
    const ta = d.text.match(TOKEN) ?? [];
    const scored = gs.map((g) => {
      const text = doc.slice(g.from, g.to);
      const tb = text.match(TOKEN) ?? [];
      const tooLong = ta.length + tb.length > MAX_TOKENS;
      const kept = tooLong ? 0 : diffSeq(ta, tb).filter((o) => o.kind === "eq" && /\S/.test(ta[o.a])).length;
      return { g, text, kept, tooLong, gw: words(text).length, inPlace: !d.raw && d.at >= g.from && d.at <= g.to };
    });
    scored.sort((x, y) => y.kept - x.kept);
    for (const s of scored.slice(0, 2)) {
      const sim = s.kept / Math.max(1, Math.min(nWords(d.text), s.gw));
      out.push(`--- best match: added chunk (${s.gw} words) shares ${s.kept} words, similarity ${sim.toFixed(2)}${s.tooLong ? " (too long to compare)" : ""}${s.inPlace ? " (sits where the removal is: counted as an edit in place)" : ""} ---`);
      if (!used.has(s.g)) out.push(cut(s.text));
      used.add(s.g);
    }
  }
  return out.join("\n");
}
