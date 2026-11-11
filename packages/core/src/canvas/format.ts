/**
 * JSON Canvas 1.0 (https://jsoncanvas.org), the format of Obsidian's `.canvas` files, read and written exactly as
 * Obsidian does (APP_DESIGN 5.5, Phase 6B): the file is JSON with a tab before each line, one node or edge per line,
 * no space after a colon, and no newline at the end:
 *
 *     {
 *     	"nodes":[
 *     		{"id":"754a8ef995f366bc","type":"group","x":-300,"y":-460,"width":610,"height":200,"label":"JSON Canvas"},
 *     		{"id":"8132d4d894c80022","type":"file","file":"readme.md","x":-280,"y":-200,"width":570,"height":560}
 *     	],
 *     	"edges":[
 *     		{"id":"6fa11ab87f90b8af","fromNode":"754a8ef995f366bc","fromSide":"right","toNode":"8132d4d894c80022"}
 *     	]
 *     }
 *
 * Every node and edge keeps the fields it came with, in their order, including fields this app does not know (other
 * apps and plugins add their own); so a canvas made in Obsidian and saved here unchanged is the same file, byte for
 * byte. New nodes get Obsidian's order (id, type, its content, x, y, width, height, then the rest).
 */

export type Side = "top" | "right" | "bottom" | "left";
export type End = "none" | "arrow";
export type NodeType = "text" | "file" | "link" | "group";

export interface CanvasNode {
  id: string;
  type: NodeType | string;
  x: number;
  y: number;
  width: number;
  height: number;
  /** A preset "1"…"6" or "#rrggbb". */
  color?: string;
  /** type "text": Markdown. */
  text?: string;
  /** type "file": a vault path. */
  file?: string;
  /** type "file": "#Heading" or "#^block". */
  subpath?: string;
  /** type "link". */
  url?: string;
  /** type "group". */
  label?: string;
  background?: string;
  backgroundStyle?: "cover" | "ratio" | "repeat" | string;
  [other: string]: unknown;
}

export interface CanvasEdge {
  id: string;
  fromNode: string;
  fromSide?: Side;
  /** Defaults to "none". */
  fromEnd?: End;
  toNode: string;
  toSide?: Side;
  /** Defaults to "arrow". */
  toEnd?: End;
  color?: string;
  label?: string;
  [other: string]: unknown;
}

export interface Canvas {
  /** Back to front: the last node is drawn on top. */
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  /** Top-level fields other than nodes and edges, kept as they were. */
  extra: Record<string, unknown>;
}

export class CanvasError extends Error {}

/** Obsidian's six preset colours, by number (its light theme; the app maps them to its own tokens). */
export const PRESETS: Record<string, { name: string; hex: string }> = {
  "1": { name: "Red", hex: "#e93147" },
  "2": { name: "Orange", hex: "#ec7500" },
  "3": { name: "Yellow", hex: "#e0ac00" },
  "4": { name: "Green", hex: "#08b94e" },
  "5": { name: "Cyan", hex: "#00bfbc" },
  "6": { name: "Purple", hex: "#7852ee" },
};

/** The colour to draw: a preset's, a hex as it is, or null for none. */
export function colorOf(c: string | undefined): string | null {
  if (!c) return null;
  if (PRESETS[c]) return PRESETS[c].hex;
  return /^#[0-9a-f]{3,8}$/i.test(c) ? c : null;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);

/**
 * Reads a canvas. An empty file is an empty canvas (Obsidian makes new canvases empty). Nodes without an id, and edges
 * whose ends are not on the canvas, are left out of what is drawn but never lost: they are kept and written back.
 */
export function parseCanvas(text: string): Canvas {
  if (!text.trim()) return { nodes: [], edges: [], extra: {} };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new CanvasError(`This canvas is not valid JSON: ${e instanceof Error ? e.message : e}`);
  }
  if (!isObj(raw)) throw new CanvasError("This canvas is not a JSON object.");
  const extra: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(raw)) if (k !== "nodes" && k !== "edges") extra[k] = v;
  const nodes = (Array.isArray(raw.nodes) ? raw.nodes : []).filter(isObj).map((n) => {
    // The object itself is kept (its key order is the file's); missing sizes are filled only for drawing.
    const node = n as CanvasNode;
    if (typeof node.id !== "string") node.id = String(node.id ?? "");
    node.x = num(node.x, 0);
    node.y = num(node.y, 0);
    node.width = num(node.width, 250);
    node.height = num(node.height, 60);
    return node;
  });
  const edges = (Array.isArray(raw.edges) ? raw.edges : []).filter(isObj) as CanvasEdge[];
  return { nodes, edges, extra };
}

/** Writes a canvas as Obsidian does. */
export function writeCanvas(c: Canvas): string {
  const list = (items: unknown[]) => (items.length ? `[\n${items.map((i) => `\t\t${JSON.stringify(i)}`).join(",\n")}\n\t]` : "[]");
  const parts = [`\t"nodes":${list(c.nodes)}`, `\t"edges":${list(c.edges)}`];
  for (const [k, v] of Object.entries(c.extra)) parts.push(`\t${JSON.stringify(k)}:${JSON.stringify(v)}`);
  return `{\n${parts.join(",\n")}\n}`;
}

/** A new id, 16 hex characters as Obsidian makes them, not used on this canvas. */
export function newId(c: Canvas, rand: () => number = Math.random): string {
  const used = new Set([...c.nodes.map((n) => n.id), ...c.edges.map((e) => e.id)]);
  for (;;) {
    let id = "";
    for (let i = 0; i < 16; i++) id += Math.floor(rand() * 16).toString(16);
    if (!used.has(id)) return id;
  }
}

/** A node in Obsidian's key order. */
export function makeNode(c: Canvas, n: { type: NodeType; x: number; y: number; width: number; height: number; text?: string; file?: string; subpath?: string; url?: string; label?: string; color?: string }, rand?: () => number): CanvasNode {
  const out: Record<string, unknown> = { id: newId(c, rand), type: n.type };
  if (n.type === "text") out.text = n.text ?? "";
  if (n.type === "file") {
    out.file = n.file ?? "";
    if (n.subpath) out.subpath = n.subpath;
  }
  if (n.type === "link") out.url = n.url ?? "";
  Object.assign(out, { x: Math.round(n.x), y: Math.round(n.y), width: Math.round(n.width), height: Math.round(n.height) });
  if (n.type === "group" && n.label !== undefined) out.label = n.label;
  if (n.color) out.color = n.color;
  return out as CanvasNode;
}

/** An edge in Obsidian's key order. */
export function makeEdge(c: Canvas, e: { fromNode: string; fromSide?: Side; toNode: string; toSide?: Side; label?: string; color?: string }, rand?: () => number): CanvasEdge {
  const out: Record<string, unknown> = { id: newId(c, rand), fromNode: e.fromNode };
  if (e.fromSide) out.fromSide = e.fromSide;
  out.toNode = e.toNode;
  if (e.toSide) out.toSide = e.toSide;
  if (e.color) out.color = e.color;
  if (e.label) out.label = e.label;
  return out as CanvasEdge;
}
