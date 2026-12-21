// Carried over from File Organizer 2.30.1 (`src/format.ts`) as it is.
import type { Category, DirRec, Layout, Look, ToolbarItem, ViewDef, ViewFilter } from "./types";

/**
 * Data lives in small .md files with the data as JSON in one fenced block (Obsidian ignores unknown
 * extensions, so .md keeps them in your sync). Backticks inside the data are written as `.
 */
const wrap = (title: string, intro: string, data: unknown) => {
  const json = JSON.stringify(data, null, 1).replace(/`/g, "\\u0060");
  return `# ${title}\n\n${intro} Managed by the File Organizer plugin: change it from Obsidian, not by hand.\n\n\`\`\`json\n${json}\n\`\`\`\n`;
};

const unwrap = (text: string): any | null => {
  const m = text.match(/```json\n([\s\S]*?)\n```/);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
};

const isStr = (v: unknown): v is string => typeof v === "string";

export function cleanLook(l: any): Look {
  const out: Look = {};
  if (!l || typeof l !== "object") return out;
  if (isStr(l.color) && l.color) out.color = l.color;
  if (isStr(l.icon) && l.icon) out.icon = l.icon;
  const tags: string[] = [];
  if (Array.isArray(l.tags)) for (const t of l.tags) if (isStr(t) && t && !tags.includes(t)) tags.push(t);
  if (!tags.length && isStr(l.cat) && l.cat) tags.push(l.cat); // files saved before tags existed
  if (tags.length) {
    out.tags = tags;
    out.cat = tags[0];
  }
  if (isStr(l.bg) && l.bg) {
    out.bg = l.bg;
    if (typeof l.bgOpacity === "number" && l.bgOpacity >= 5 && l.bgOpacity <= 100) out.bgOpacity = Math.round(l.bgOpacity);
  }
  if (isStr(l.barColor) && l.barColor) out.barColor = l.barColor;
  else if (l.bar === false) out.barColor = "none"; // the old "no bar" switch
  if (l.star === true) out.star = true;
  if (l.noRecent === true || (typeof l.noRecent === "number" && l.noRecent > 0)) out.noRecent = l.noRecent;
  if (l.bold === true) out.bold = true;
  if (l.italic === true) out.italic = true;
  return out;
}

export const lookEmpty = (l: Look | undefined) => !l || Object.keys(l).length === 0;

export function serializeDir(r: DirRec): string {
  return wrap("Order and looks", `The order and appearance of the items in "${r.path.replace(/\s+/g, " ")}".`, {
    format: 1,
    path: r.path,
    order: r.order,
    items: r.items,
    sort: r.sort,
    v: 2,
  });
}

export function parseDir(text: string): DirRec | null {
  const d = unwrap(text);
  if (!d || !isStr(d.path)) return null;
  const items: Record<string, Look> = {};
  if (d.items && typeof d.items === "object") {
    for (const [k, v] of Object.entries(d.items)) {
      const l = cleanLook(v);
      // before version 2 one colour did both the name and the bar
      if (d.v !== 2 && l.color && l.color !== "none" && !l.barColor) l.barColor = l.color;
      if (!lookEmpty(l)) items[k] = l;
    }
  }
  const order = Array.isArray(d.order) ? d.order.filter(isStr) : [];
  const rec: DirRec = { path: d.path, order, items };
  const s = d.sort;
  if (s && (s.key === "manual" || s.key === "name" || s.key === "created" || s.key === "modified" || s.key === "tags")) rec.sort = { key: s.key, desc: s.desc === true };
  return rec;
}

export function serializeCats(cats: Category[], colors: string[] = [], globalSort: "custom" | "obsidian" = "custom", views: ViewDef[] = [], toolbars: Record<string, ToolbarItem[]> = {}, layout: Layout = { order: [], hideMain: false }): string {
  return wrap("Categories", "The categories you can give to files and folders, your saved colours, whether folders follow your own order or Obsidian's, and your sidebar views.", { format: 1, categories: cats, colors, globalSort, views, toolbars, layout });
}

/** The "last X notes" setting of a view; views saved by version 1.1 as a separate kind are read as this too. */
function recentOf(v: any): { recent?: { count: number; mode?: "edit" | "open"; rules?: { kind: "open" | "edit" | "comment" | "version"; join: "and" | "or" }[] } } {
  const r = v.recent ?? (v.kind === "recent" ? { count: v.count, mode: v.mode } : null);
  if (!r) return {};
  const n = typeof r.count === "number" && r.count >= 1 ? Math.min(500, Math.floor(r.count)) : 20;
  const kinds = ["open", "edit", "comment", "version"];
  const rules = Array.isArray(r.rules)
    ? r.rules.filter((x: any) => x && kinds.includes(x.kind)).slice(0, 4).map((x: any) => ({ kind: x.kind, join: x.join === "and" ? "and" : "or" }))
    : [];
  return rules.length ? { recent: { count: n, rules } } : { recent: { count: n, mode: r.mode === "open" ? "open" : "edit" } };
}

export function parseViews(text: string): ViewDef[] | null {
  const d = unwrap(text);
  if (!d || !Array.isArray(d.views)) return null;
  return d.views
    .filter((v: any) => v && isStr(v.id) && isStr(v.name))
    .map((v: any): ViewDef => ({
      id: v.id,
      name: v.name,
      icon: isStr(v.icon) ? v.icon : "folder", // "" means no icon
      ...(isStr(v.color) && /^#[0-9a-f]{6}$/i.test(v.color) ? { color: v.color } : {}),
      roots: Array.isArray(v.roots) ? v.roots.filter(isStr) : [],
      ...(v.builtin === "trash" || v.builtin === "recent" || v.builtin === "archive" ? { builtin: v.builtin } : {}),
      ...(parseFilter(v.filter) ? { filter: parseFilter(v.filter) } : {}),
      ...recentOf(v),
    }));
}

export function parseFilter(f: any): ViewFilter | undefined {
  if (!f || typeof f !== "object") return undefined;
  const out: ViewFilter = {
    tags: Array.isArray(f.tags) ? f.tags.filter(isStr) : [],
    mode: f.mode === "all" ? "all" : "any",
    text: isStr(f.text) ? f.text : "",
  };
  const okKey = (s: any) => s && (s.key === "name" || s.key === "created" || s.key === "modified" || s.key === "tags");
  const list: any[] = Array.isArray(f.sorts) ? f.sorts : f.sort ? [f.sort] : []; // a single "sort" is how earlier versions saved it
  const levels = list.filter(okKey).map((s) => ({ key: s.key, desc: s.desc === true }));
  if (levels.length) out.sorts = levels;
  if (Array.isArray(f.open) && f.open.length) out.open = f.open.filter(isStr);
  return out;
}

export function parseToolbars(text: string): Record<string, ToolbarItem[]> | null {
  const d = unwrap(text);
  if (!d || !d.toolbars || typeof d.toolbars !== "object") return null;
  const out: Record<string, ToolbarItem[]> = {};
  for (const [k, v] of Object.entries(d.toolbars)) {
    if (!Array.isArray(v)) continue;
    out[k] = (v as any[])
      .filter((x) => x && isStr(x.id))
      .map((x): ToolbarItem => ({ id: x.id, on: x.on !== false, size: x.size === "m" || x.size === "l" ? x.size : "s", ...(x.nl === true ? { nl: true } : {}), ...(x.hide === true ? { hide: true } : {}) }));
  }
  return out;
}

export function parseLayout(text: string): Layout | null {
  const d = unwrap(text);
  if (!d || !d.layout || typeof d.layout !== "object") return null;
  return {
    order: Array.isArray(d.layout.order) ? d.layout.order.filter(isStr) : [],
    hideMain: d.layout.hideMain === true,
    ...(Array.isArray(d.layout.hidden) ? { hidden: d.layout.hidden.filter(isStr) } : {}),
    ...(d.layout.adopted === true ? { adopted: true } : {}),
    ...(parseFilter(d.layout.mainFilter) ? { mainFilter: parseFilter(d.layout.mainFilter)! } : {}),
  };
}

export function parseGlobalSort(text: string): "custom" | "obsidian" {
  return unwrap(text)?.globalSort === "obsidian" ? "obsidian" : "custom";
}

export function parseColors(text: string): string[] | null {
  const d = unwrap(text);
  if (!d || !Array.isArray(d.colors)) return null;
  const out: string[] = [];
  for (const c of d.colors) if (isStr(c) && /^#[0-9a-f]{6}$/i.test(c) && !out.includes(c.toLowerCase())) out.push(c.toLowerCase());
  return out;
}

export function parseCats(text: string): Category[] | null {
  const d = unwrap(text);
  if (!d || !Array.isArray(d.categories)) return null;
  return d.categories
    .filter((c: any) => c && isStr(c.id) && isStr(c.name))
    .map((c: any): Category => {
      const num = (v: unknown, lo: number, hi: number) => (typeof v === "number" && isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined);
      const out: Category = { id: c.id, name: c.name, color: isStr(c.color) ? c.color : "" };
      if (isStr(c.text) && c.text) out.text = c.text;
      if (c.colorText === false) out.colorText = false;
      if (c.colorIcon === false) out.colorIcon = false;
      const to = num(c.textOpacity, 0, 100);
      if (to !== undefined && to !== 100) out.textOpacity = to;
      if (isStr(c.bg) && c.bg) out.bg = c.bg;
      const bo = num(c.bgOpacity, 0, 100);
      if (bo) out.bgOpacity = bo;
      if (c.bar === false) out.bar = false;
      if (c.border === "box" || c.border === "title") out.border = c.border;
      const bw = num(c.borderWidth, 1, 6);
      if (bw && bw !== 1) out.borderWidth = bw;
      if (c.extend === "direct" || c.extend === "all" || c.extend === "none") out.extend = c.extend; // "none": said so, not the default
      if (isStr(c.parent) && c.parent && c.parent !== c.id) out.parent = c.parent;
      return out;
    });
}
