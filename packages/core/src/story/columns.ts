// The Board's Columns layout (APP_DESIGN 5.5, Phase 6B): the story's blocks in columns by beat, act, plotline or
// chapter. A card is a block, so moving it to another column changes the block: to a beat's or an act's column it takes
// that beat's place in the shape of the story (`at`); to a plotline's column it joins that plotline. Its place in the
// column is its place in the story's order. Chapters: a novel's chapters as columns and their sections as cards (a
// section moves only inside its chapter, as on the story bar).
import { type Framework, frameworkById, nearestBeat } from "./frameworks";
import { type Block, type Plan, sectionsIn, storyBlocks } from "./plan";

export type GroupBy = "beat" | "act" | "plotline" | "chapter";

export interface Column {
  key: string;
  title: string;
  color?: string;
  blocks: Block[];
}

/** Three acts by where a block falls in the story: the first quarter, the middle half, the last quarter. */
export const ACTS = [
  { key: "1", title: "Act I", from: 0, to: 0.25 },
  { key: "2", title: "Act II", from: 0.25, to: 0.75 },
  { key: "3", title: "Act III", from: 0.75, to: 1.0001 },
];
export const actOf = (at: number) => ACTS.find((a) => at >= a.from && at < a.to)?.key ?? (at < 0 ? "1" : "3");

/** The ways the board can be grouped for this story (chapters only when it has some cut into sections). */
export function groupings(p: Plan): GroupBy[] {
  const out: GroupBy[] = ["beat", "act", "plotline"];
  if (p.blocks.some((b) => b.parent)) out.push("chapter");
  return out;
}

export function columnsOf(p: Plan, by: GroupBy, fw: Framework = frameworkById(p.framework)): Column[] {
  const story = storyBlocks(p).filter((b) => !b.crossed);
  switch (by) {
    case "beat":
      return fw.beats.map((bt, i) => ({ key: String(i), title: bt.name, blocks: story.filter((b) => nearestBeat(fw, b.at) === i) }));
    case "act":
      return ACTS.map((a) => ({ key: a.key, title: a.title, blocks: story.filter((b) => actOf(b.at) === a.key) }));
    case "plotline": {
      const cols: Column[] = p.lanes.map((l) => ({ key: l.id, title: l.name, color: l.color, blocks: story.filter((b) => b.lane === l.id) }));
      const none = story.filter((b) => !b.lane || !p.lanes.some((l) => l.id === b.lane));
      return [...cols, { key: "", title: "No plotline", blocks: none }];
    }
    case "chapter":
      return story.map((ch) => ({ key: ch.id, title: ch.title, blocks: sectionsIn(p, ch.id).filter((s) => !s.crossed && !s.aside) }));
  }
}

/**
 * A block moved to a column (beat, act or plotline), before another block of the story or at the end of the column.
 * Returns the new plan; the same plan when nothing changes.
 */
export function moveToColumn(p: Plan, id: string, by: Exclude<GroupBy, "chapter">, key: string, before: string | null, fw: Framework = frameworkById(p.framework)): Plan {
  const b = p.blocks.find((x) => x.id === id);
  if (!b || !p.order.includes(id)) return p;
  let patch: Partial<Block> = {};
  if (by === "beat") {
    const i = Number(key);
    if (fw.beats[i] && nearestBeat(fw, b.at) !== i) patch = { at: fw.beats[i].at };
  } else if (by === "act") {
    const a = ACTS.find((x) => x.key === key);
    if (a && actOf(b.at) !== key) {
      // the act's first beat, or its middle when it has none
      const bt = fw.beats.find((x) => x.at >= a.from && x.at < a.to);
      patch = { at: bt ? bt.at : (a.from + Math.min(1, a.to)) / 2 };
    }
  } else if (by === "plotline") {
    const lane = key || null;
    if ((b.lane ?? null) !== lane) patch = { lane };
  }
  const moved: Block = { ...b, ...patch };
  const blocks = p.blocks.map((x) => (x.id === id ? moved : x));
  // its place in the order: before the block named, or after the last block of the column (or where its point goes)
  const rest = p.order.filter((o) => o !== id);
  let at: number;
  if (before && before !== id && rest.includes(before)) at = rest.indexOf(before);
  else {
    const q = { ...p, blocks, order: rest };
    const col = columnsOf(q, by, fw).find((c) => c.key === key)?.blocks ?? [];
    const last = col.filter((x) => x.id !== id).at(-1);
    if (last) at = rest.indexOf(last.id) + 1;
    else {
      // an empty column: after the last block whose point is not later
      at = 0;
      rest.forEach((o, k) => {
        const x = blocks.find((y) => y.id === o);
        if (x && x.at <= moved.at) at = k + 1;
      });
    }
  }
  const order = [...rest.slice(0, at), id, ...rest.slice(at)];
  if (!Object.keys(patch).length && order.join() === p.order.join()) return p;
  return { ...p, blocks, order };
}
