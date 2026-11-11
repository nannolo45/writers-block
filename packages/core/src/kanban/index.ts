/**
 * Free boards in columns (APP_DESIGN 5.5, Phase 6B): notes in the Kanban plugin's Markdown (obsidian-kanban by
 * mgmeyers), read and written as the plugin writes them (its `boardToMd`), so Obsidian's Kanban opens the same board:
 *
 *     ---
 *
 *     kanban-plugin: board
 *
 *     ---
 *
 *     ## To do
 *
 *     - [ ] A card
 *     - [ ] A card on two lines
 *     	the second line
 *
 *
 *     ## Done
 *
 *     **Complete**
 *     - [x] Finished
 *
 *
 *     ***
 *
 *     ## Archive
 *
 *     - [x] Put away
 *
 *     %% kanban:settings
 *     ```
 *     {"kanban-plugin":"board"}
 *     ```
 *     %%
 *
 * A column is a `##` heading; its cards are task items; a card's later lines are indented (a tab, or four spaces);
 * **Complete** marks the column whose cards are done. What comes before the first column (the properties) and the
 * settings block are kept exactly. A note whose columns hold anything else (a paragraph, a list without boxes) is
 * read, but shown read-only (`loose`), since writing it back as the plugin does would drop those lines.
 */

export interface Card {
  /** The card's text, lines joined with "\n" (a block id at its end is kept in it). */
  text: string;
  /** The character in its box: " " open, "x" done (others kept as they are). */
  check: string;
}

export interface Lane {
  /** The heading's text as written (a "(5)" limit stays part of it). */
  title: string;
  /** **Complete**: cards moved here are marked done. */
  complete: boolean;
  cards: Card[];
}

export interface KanbanBoard {
  /** Everything before the first column, exactly (the properties block). */
  head: string;
  lanes: Lane[];
  archive: Card[];
  /** The settings block from "%% kanban:settings" to the end, exactly; "" when there is none. */
  settings: string;
  /** How later lines of a card are indented: a tab (Obsidian's default) or four spaces. */
  indent: string;
  /** Lines that are not columns or cards: the board is shown, but changing it would lose them. */
  loose: string[];
}

const FRONT = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;
const ITEM = /^[-*+] \[(.)\] ?(.*)$/;

/** True when a note is a Kanban board: its properties have `kanban-plugin`. */
export function isKanban(text: string): boolean {
  const m = FRONT.exec(text);
  return !!m && /^kanban-plugin:\s*\S/m.test(m[1]);
}

export const COMPLETE = "**Complete**";
export const ARCHIVE_MARK = "***";

export function parseKanban(text: string): KanbanBoard {
  const src = text.replace(/\r\n/g, "\n");
  let body = src;
  let settings = "";
  const si = src.indexOf("%% kanban:settings");
  if (si >= 0) {
    settings = src.slice(si);
    body = src.slice(0, si);
  }
  const lines = body.split("\n");
  // the head: up to the first column heading (after the properties block)
  let i = 0;
  const fm = FRONT.exec(body);
  const after = fm ? fm[0].split("\n").length - (fm[0].endsWith("\n") ? 1 : 0) : 0;
  i = after;
  while (i < lines.length && !/^## /.test(lines[i]) && lines[i].trim() !== ARCHIVE_MARK) i++;
  const head = lines.slice(0, i).join("\n") + (i > 0 ? "\n" : "");
  const lanes: Lane[] = [];
  const archive: Card[] = [];
  const loose: string[] = [];
  let lane: Lane | null = null;
  let inArchive = false;
  let card: Card | null = null;
  let indent = "";
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (l.trim() === ARCHIVE_MARK && !inArchive) {
      inArchive = true;
      lane = null;
      card = null;
      continue;
    }
    if (/^## /.test(l)) {
      card = null;
      if (inArchive) continue; // "## Archive"
      lane = { title: l.slice(3), complete: false, cards: [] };
      lanes.push(lane);
      continue;
    }
    if (!l.trim()) {
      card = null;
      continue;
    }
    if (l === COMPLETE && lane && !inArchive) {
      lane.complete = true;
      continue;
    }
    const m = ITEM.exec(l);
    if (m && (lane || inArchive)) {
      card = { check: m[1], text: m[2] };
      (inArchive ? archive : lane!.cards).push(card);
      continue;
    }
    const cont = /^(\t| {4}| {2,3})(.*)$/.exec(l);
    if (cont && card) {
      if (!indent) indent = cont[1] === "\t" ? "\t" : "    ";
      card.text += "\n" + cont[2];
      continue;
    }
    loose.push(l);
  }
  return { head, lanes, archive, settings, indent: indent || "\t", loose };
}

/** Writes a board as the Kanban plugin's `boardToMd` does. */
export function writeKanban(b: KanbanBoard): string {
  const item = (c: Card) => `- [${c.check}] ${c.text.trim().replace(/\n/g, "\n" + b.indent)}`;
  let out = b.head;
  for (const lane of b.lanes) {
    const lines = [`## ${lane.title.trim().replace(/\n/g, "<br>")}`, ""];
    if (lane.complete) lines.push(COMPLETE);
    for (const c of lane.cards) lines.push(item(c));
    lines.push("", "", "");
    out += lines.join("\n");
  }
  if (b.archive.length) out += [ARCHIVE_MARK, "", "## Archive", "", ...b.archive.map(item)].join("\n");
  if (b.settings) out += "\n\n" + b.settings;
  return out;
}

/** A new board as the plugin makes one, with the columns given. */
export function newKanban(lanes: { title: string; complete?: boolean }[]): string {
  return writeKanban({
    head: "---\n\nkanban-plugin: board\n\n---\n\n",
    lanes: lanes.map((l) => ({ title: l.title, complete: !!l.complete, cards: [] })),
    archive: [],
    settings: '%% kanban:settings\n```\n{"kanban-plugin":"board"}\n```\n%%',
    indent: "\t",
    loose: [],
  });
}

/** Moves a card, within a column or to another; a column marked Complete marks it done, leaving one unmarks it. */
export function moveCard(b: KanbanBoard, from: { lane: number; card: number }, to: { lane: number; card: number }) {
  const src = b.lanes[from.lane];
  const dst = b.lanes[to.lane];
  if (!src || !dst) return;
  const [c] = src.cards.splice(from.card, 1);
  if (!c) return;
  let at = to.card;
  if (from.lane === to.lane && from.card < at) at--;
  dst.cards.splice(Math.max(0, Math.min(at, dst.cards.length)), 0, c);
  if (from.lane !== to.lane) {
    if (dst.complete) c.check = "x";
    else if (src.complete && c.check === "x") c.check = " ";
  }
}

export function moveLane(b: KanbanBoard, from: number, to: number) {
  const [l] = b.lanes.splice(from, 1);
  if (!l) return;
  b.lanes.splice(Math.max(0, Math.min(from < to ? to - 1 : to, b.lanes.length)), 0, l);
}

/** The notes a card links to (`[[Note]]`, `[[Note|shown]]`), by their link text. */
export function cardLinks(text: string): string[] {
  return [...text.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g)].map((m) => m[1].trim());
}
