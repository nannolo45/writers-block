// Carried over from Story Planner 2.0.0 (`src/manuscript.ts`) as it is (PLAN, section 6, "Story planning and editing").
// A short story or a poem kept in one note, cut into blocks by small hidden lines (Obsidian comments):
//
//   %% sp:b1k · La luce %%              a block starts; its text follows
//   %% sp:b2x crossed · Il bollettino %% a crossed-out block: its text is kept, hidden (between %% lines)
//   %% sp:/ %%                          the block ends: what follows is not in a block yet
//   %% sp:extra · … %%                  below: set-aside blocks and written branches, all hidden
//
// The marks are hidden in reading view and in exports, and they move with the text when it is edited by hand.
// Everything here is plain text work, tested in Node.

export interface Manuscript {
  front: string; // the note's properties (--- … ---), kept as they are
  lead: string; // text before the first block
  order: string[]; // blocks of the story, in the note's order
  crossed: string[];
  extra: { id: string; kind: "aside" | "branch" }[];
  body: Record<string, string>;
  tail: Record<string, string>; // text after a block that is not in a block yet; it travels with the block
  titles: Record<string, string>; // as written in the marks (used only for blocks the plan does not know)
}

const MARK = /^\s*%%\s*sp:(\/|[A-Za-z0-9_-]+)((?:\s+(?:crossed|aside|branch))*)\s*(?:·\s*([^%]*?))?\s*%%\s*$/;

export function isMark(line: string) {
  return MARK.test(line);
}
const trimBlank = (lines: string[]) => {
  let a = 0,
    b = lines.length;
  while (a < b && !lines[a].trim()) a++;
  while (b > a && !lines[b - 1].trim()) b--;
  return lines.slice(a, b).join("\n");
};

export function emptyManuscript(): Manuscript {
  return { front: "", lead: "", order: [], crossed: [], extra: [], body: {}, tail: {}, titles: {} };
}

export function parse(text: string): Manuscript {
  const m = emptyManuscript();
  let src = text.replace(/\r\n/g, "\n");
  const fm = /^---\n[\s\S]*?\n---(?:\n|$)/.exec(src);
  if (fm) {
    m.front = fm[0].endsWith("\n") ? fm[0] : fm[0] + "\n";
    src = src.slice(fm[0].length);
  }
  const lines = src.split("\n");
  const buf: Record<string, string[]> = { lead: [] };
  let target = "lead";
  let inExtra = false;
  let last = ""; // the last story block, for text found right after the divider
  const seen = new Set<string>();
  const put = (key: string) => (buf[key] = buf[key] ?? []);
  for (let i = 0; i < lines.length; i++) {
    const mm = MARK.exec(lines[i]);
    if (!mm) {
      put(target).push(lines[i]);
      continue;
    }
    let id = mm[1];
    const flags = (mm[2] || "").trim().split(/\s+/).filter(Boolean);
    if (id === "/") {
      if (target.startsWith("b:")) target = "t:" + target.slice(2);
      continue;
    }
    if (id === "extra") {
      inExtra = true;
      target = last ? "t:" + last : "lead";
      continue;
    }
    while (seen.has(id)) id = id + "x"; // a mark copied by hand: a block of its own
    seen.add(id);
    if (mm[3]) m.titles[id] = mm[3].trim();
    const extraKind = flags.includes("branch") ? "branch" : flags.includes("aside") || inExtra ? "aside" : null;
    if (extraKind) m.extra.push({ id, kind: extraKind });
    else {
      m.order.push(id);
      last = id;
      if (flags.includes("crossed")) m.crossed.push(id);
    }
    // a hidden body: the next non-empty line opens a comment (%% or <!--) that closes on a line of its own
    let j = i + 1;
    while (j < lines.length && !lines[j].trim()) j++;
    const open = j < lines.length ? lines[j].trim() : "";
    if ((open === "%%" || open === "<!--") && (extraKind || flags.includes("crossed"))) {
      const close = open === "%%" ? "%%" : "-->";
      let k = j + 1;
      while (k < lines.length && lines[k].trim() !== close) k++;
      buf["b:" + id] = lines.slice(j + 1, k);
      i = k;
      target = extraKind ? "t:" + (last || id) : "t:" + id;
      if (extraKind && !last) target = "lead";
      continue;
    }
    target = "b:" + id;
    put(target);
  }
  m.lead = trimBlank(buf.lead ?? []);
  for (const [k, v] of Object.entries(buf)) {
    if (k.startsWith("b:")) m.body[k.slice(2)] = trimBlank(v);
    if (k.startsWith("t:")) {
      const t = trimBlank(v);
      if (t) m.tail[k.slice(2)] = t;
    }
  }
  for (const id of [...m.order, ...m.extra.map((e) => e.id)]) if (m.body[id] === undefined) m.body[id] = "";
  return m;
}

const cleanTitle = (t: string) => t.replace(/%/g, "").replace(/\s+/g, " ").trim();
export const markLine = (id: string, flags: string[], title: string) => `%% sp:${id}${flags.length ? " " + flags.join(" ") : ""}${title ? " · " + cleanTitle(title) : ""} %%`;
const hidden = (t: string) => (t.includes("%%") ? `<!--\n${t}\n-->` : `%%\n${t}\n%%`);

export function serialize(m: Manuscript, titleOf: (id: string) => string): string {
  const parts: string[] = [];
  if (m.lead.trim()) parts.push(m.lead.trim());
  for (const id of m.order) {
    const crossed = m.crossed.includes(id);
    const body = (m.body[id] ?? "").trim();
    parts.push(markLine(id, crossed ? ["crossed"] : [], titleOf(id)) + (body ? "\n" + (crossed ? hidden(body) : body) : ""));
    const tail = (m.tail[id] ?? "").trim();
    if (tail) parts.push("%% sp:/ %%\n" + tail);
  }
  const extra = m.extra.filter((e) => (m.body[e.id] ?? "").trim());
  if (extra.length) {
    parts.push("%% sp:extra · Below: set aside and branches, not part of the story %%");
    for (const e of extra) parts.push(markLine(e.id, [e.kind], titleOf(e.id)) + "\n" + hidden((m.body[e.id] ?? "").trim()));
  }
  return m.front + parts.join("\n\n") + "\n";
}

/** Paragraphs (or stanzas): text split at blank lines. */
export function paragraphs(text: string): string[] {
  return text
    .replace(/\r\n/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((p) => p.replace(/^\n+|\n+$/g, ""))
    .filter((p) => p.trim());
}
export const joinParas = (ps: string[]) => ps.join("\n\n");

/** The text of a note without its properties and without Obsidian comments: what a reader sees. */
export function readable(text: string): string {
  return text.replace(/^---\n[\s\S]*?\n---\n?/, "").replace(/%%[\s\S]*?%%/g, "").replace(/<!--[\s\S]*?-->/g, "").trim();
}
/** Splits a note's text into its properties and its body. */
export function splitFront(text: string): { front: string; body: string } {
  const fm = /^---\n[\s\S]*?\n---(?:\n|$)/.exec(text.replace(/\r\n/g, "\n"));
  return fm ? { front: fm[0].endsWith("\n") ? fm[0] : fm[0] + "\n", body: text.slice(fm[0].length) } : { front: "", body: text };
}

/**
 * Where a piece of text cut out of a source becomes a new block. The source is a block's text, the loose text after
 * a block (its tail), or the loose text at the start. Paragraphs a..b become the new block.
 * Returns the new texts and where the new block goes in the order (null when the selection is the whole block).
 */
export function carve(m: Manuscript, src: { kind: "body" | "tail" | "lead"; id: string }, a: number, b: number, newId: string): { m: Manuscript; at: number } | null {
  const text = src.kind === "lead" ? m.lead : src.kind === "body" ? m.body[src.id] ?? "" : m.tail[src.id] ?? "";
  const ps = paragraphs(text);
  if (!ps.length || a < 0 || b >= ps.length || a > b) return null;
  const before = joinParas(ps.slice(0, a));
  const sel = joinParas(ps.slice(a, b + 1));
  const after = joinParas(ps.slice(b + 1));
  const n: Manuscript = { ...m, order: [...m.order], body: { ...m.body }, tail: { ...m.tail } };
  const k = m.order.indexOf(src.id);
  if (src.kind === "lead") {
    n.lead = before;
    n.body[newId] = sel;
    if (after) n.tail[newId] = after;
    n.order.splice(0, 0, newId);
    return { m: n, at: 0 };
  }
  if (src.kind === "tail") {
    n.tail[src.id] = before;
    if (!before) delete n.tail[src.id];
    n.body[newId] = sel;
    if (after) n.tail[newId] = after;
    n.order.splice(k + 1, 0, newId);
    return { m: n, at: k + 1 };
  }
  if (!before && !after) return null; // already a block of its own
  if (!before) {
    // the start of a block: the new block comes first, the rest stays the old block
    n.body[newId] = sel;
    n.body[src.id] = after;
    n.order.splice(k, 0, newId);
    return { m: n, at: k };
  }
  // the middle or the end: before stays the block, the selection follows, what is after is loose
  n.body[src.id] = before;
  n.body[newId] = sel;
  const oldTail = n.tail[src.id];
  delete n.tail[src.id];
  const t = [after, oldTail].filter((x) => x && x.trim()).join("\n\n");
  if (t) n.tail[newId] = t;
  n.order.splice(k + 1, 0, newId);
  return { m: n, at: k + 1 };
}
