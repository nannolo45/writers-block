// What the Canvas does to a canvas, and where its arrows run. Pure: the screen (views/Canvas) calls these and saves.
import type { Canvas, CanvasEdge, CanvasNode, Side } from "./format";

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface Point {
  x: number;
  y: number;
}

export const inside = (outer: Rect, inner: Rect) =>
  inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.width <= outer.x + outer.width && inner.y + inner.height <= outer.y + outer.height;

export const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The nodes a group holds, as Obsidian counts them: every other node lying wholly inside it. */
export function childrenOf(c: Canvas, group: CanvasNode): CanvasNode[] {
  return c.nodes.filter((n) => n !== group && inside(group, n));
}

/** The nodes that move when these are dragged: the nodes, and what their groups hold. */
export function movingWith(c: Canvas, ids: Iterable<string>): Set<string> {
  const out = new Set<string>();
  const add = (n: CanvasNode) => {
    if (out.has(n.id)) return;
    out.add(n.id);
    if (n.type === "group") for (const k of childrenOf(c, n)) add(k);
  };
  for (const id of ids) {
    const n = c.nodes.find((x) => x.id === id);
    if (n) add(n);
  }
  return out;
}

export function moveNodes(c: Canvas, ids: Set<string>, dx: number, dy: number) {
  for (const n of c.nodes)
    if (ids.has(n.id)) {
      n.x = Math.round(n.x + dx);
      n.y = Math.round(n.y + dy);
    }
}

/** Removes nodes, and the arrows to and from them. */
export function removeNodes(c: Canvas, ids: Set<string>) {
  c.nodes = c.nodes.filter((n) => !ids.has(n.id));
  c.edges = c.edges.filter((e) => !ids.has(e.id) && !ids.has(e.fromNode) && !ids.has(e.toNode));
}

/** Sets a field, keeping its place among the others; `undefined` removes it. */
export function setField<T extends CanvasNode | CanvasEdge>(o: T, key: string, value: unknown) {
  if (value === undefined || value === "") delete (o as Record<string, unknown>)[key];
  else (o as Record<string, unknown>)[key] = value;
}

/** A group goes behind everything (first in the list); other nodes go on top (last). */
export function addNode(c: Canvas, n: CanvasNode) {
  if (n.type === "group") c.nodes.unshift(n);
  else c.nodes.push(n);
}

/** File nodes follow a note or folder renamed or moved (as Obsidian's canvases do). True when something changed. */
export function renameFile(c: Canvas, from: string, to: string): boolean {
  let changed = false;
  for (const n of c.nodes) {
    if (n.type !== "file" || typeof n.file !== "string") continue;
    if (n.file === from) n.file = to;
    else if (n.file.startsWith(from + "/")) n.file = to + n.file.slice(from.length);
    else continue;
    changed = true;
  }
  return changed;
}

export function bounds(nodes: Rect[]): Rect | null {
  if (!nodes.length) return null;
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity;
  for (const n of nodes) {
    x0 = Math.min(x0, n.x);
    y0 = Math.min(y0, n.y);
    x1 = Math.max(x1, n.x + n.width);
    y1 = Math.max(y1, n.y + n.height);
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** The topmost node under a point (groups only where nothing else is). */
export function nodeAt(c: Canvas, p: Point): CanvasNode | null {
  const hit = (n: CanvasNode) => p.x >= n.x && p.x <= n.x + n.width && p.y >= n.y && p.y <= n.y + n.height;
  for (let i = c.nodes.length - 1; i >= 0; i--) if (c.nodes[i].type !== "group" && hit(c.nodes[i])) return c.nodes[i];
  for (let i = c.nodes.length - 1; i >= 0; i--) if (hit(c.nodes[i])) return c.nodes[i];
  return null;
}

// ── arrows ──────────────────────────────────────────────────────────────────────────────────────────────────────

export function anchor(n: Rect, side: Side): Point {
  switch (side) {
    case "top":
      return { x: n.x + n.width / 2, y: n.y };
    case "bottom":
      return { x: n.x + n.width / 2, y: n.y + n.height };
    case "left":
      return { x: n.x, y: n.y + n.height / 2 };
    default:
      return { x: n.x + n.width, y: n.y + n.height / 2 };
  }
}

/** The side of a node nearest a point (where a dragged arrow lands). */
export function sideNear(n: Rect, p: Point): Side {
  const d: [Side, number][] = [
    ["top", Math.abs(p.y - n.y)],
    ["bottom", Math.abs(p.y - (n.y + n.height))],
    ["left", Math.abs(p.x - n.x)],
    ["right", Math.abs(p.x - (n.x + n.width))],
  ];
  return d.sort((a, b) => a[1] - b[1])[0][0];
}

/** Sides for an arrow that names none: the pair facing each other. */
export function facingSides(a: Rect, b: Rect): [Side, Side] {
  const dx = b.x + b.width / 2 - (a.x + a.width / 2);
  const dy = b.y + b.height / 2 - (a.y + a.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ["right", "left"] : ["left", "right"];
  return dy >= 0 ? ["bottom", "top"] : ["top", "bottom"];
}

const NORMAL: Record<Side, Point> = { top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

export interface EdgeShape {
  from: Point;
  to: Point;
  fromSide: Side;
  toSide: Side;
  /** SVG path data, a curve leaving and reaching each side straight on. */
  d: string;
  /** Where the label sits: the curve's middle. */
  mid: Point;
}

/** Where an arrow runs, or null when one of its ends is not on the canvas. */
export function edgeShape(c: Canvas, e: CanvasEdge, byId?: Map<string, CanvasNode>): EdgeShape | null {
  const a = byId ? byId.get(e.fromNode) : c.nodes.find((n) => n.id === e.fromNode);
  const b = byId ? byId.get(e.toNode) : c.nodes.find((n) => n.id === e.toNode);
  if (!a || !b) return null;
  const [fs, ts] = facingSides(a, b);
  return curve(anchor(a, e.fromSide ?? fs), e.fromSide ?? fs, anchor(b, e.toSide ?? ts), e.toSide ?? ts);
}

export function curve(from: Point, fromSide: Side, to: Point, toSide: Side | null): EdgeShape {
  const dist = Math.hypot(to.x - from.x, to.y - from.y);
  const k = Math.min(150, Math.max(30, dist * 0.4));
  const n1 = NORMAL[fromSide];
  const c1 = { x: from.x + n1.x * k, y: from.y + n1.y * k };
  const n2 = toSide ? NORMAL[toSide] : { x: 0, y: 0 };
  const c2 = { x: to.x + n2.x * k, y: to.y + n2.y * k };
  const r = (v: number) => Math.round(v * 10) / 10;
  const d = `M ${r(from.x)} ${r(from.y)} C ${r(c1.x)} ${r(c1.y)}, ${r(c2.x)} ${r(c2.y)}, ${r(to.x)} ${r(to.y)}`;
  // a cubic Bézier at t = ½
  const mid = { x: (from.x + 3 * c1.x + 3 * c2.x + to.x) / 8, y: (from.y + 3 * c1.y + 3 * c2.y + to.y) / 8 };
  return { from, to, fromSide, toSide: toSide ?? fromSide, d, mid };
}

/**
 * The part of a note a file card shows when it names one (`subpath`): "#Heading" from that heading to the next one of
 * the same or a higher level; "#^id" the paragraph carrying that block id; the whole note otherwise or when not found.
 */
export function sectionOf(md: string, subpath: string | undefined): string {
  if (!subpath || !subpath.startsWith("#")) return md;
  const lines = md.split("\n");
  if (subpath.startsWith("#^")) {
    const id = subpath.slice(2);
    const i = lines.findIndex((l) => new RegExp(`\\s\\^${id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`).test(l));
    if (i < 0) return md;
    let a = i;
    while (a > 0 && lines[a - 1].trim()) a--;
    return lines.slice(a, i + 1).join("\n").replace(/\s\^[\w-]+\s*$/, "");
  }
  const want = subpath.slice(1).split("#").pop()!.trim().toLowerCase();
  const i = lines.findIndex((l) => /^#{1,6}\s/.test(l) && l.replace(/^#+\s*/, "").trim().toLowerCase() === want);
  if (i < 0) return md;
  const level = lines[i].match(/^#+/)![0].length;
  let j = i + 1;
  while (j < lines.length && !(/^#{1,6}\s/.test(lines[j]) && lines[j].match(/^#+/)![0].length <= level)) j++;
  return lines.slice(i, j).join("\n").trim();
}
