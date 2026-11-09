// Small drawing helpers shared by the views: one look for buttons, chips and blocks everywhere.
import { setIcon } from "./dom";
import { type Block, LANE_PAPER, type Lane, type Plan, numberOf, sectionNumber, sectionsIn } from "@wb/core/src/story/index";

export const NS = "http://www.w3.org/2000/svg";

export function el<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, cls = "", text?: string): HTMLElementTagNameMap[K] {
  const e = parent.createEl(tag, { cls });
  if (text !== undefined) e.textContent = text;
  if (tag === "button") e.setAttribute("type", "button");
  return e;
}
export function btn(parent: HTMLElement, cls: string, text: string, onClick: (e: MouseEvent) => void, icon?: string): HTMLButtonElement {
  const b = el(parent, "button", cls);
  if (icon) setIcon(b.createSpan({ cls: "sp-ico" }), icon);
  if (text) b.createSpan({ text });
  b.addEventListener("click", onClick);
  return b;
}
/** A row of buttons where one is chosen. */
export function seg<T extends string>(parent: HTMLElement, opts: [T, string, string?][], value: T, pick: (v: T) => void, cls = ""): HTMLElement {
  const s = parent.createDiv({ cls: "sp-seg " + cls });
  for (const [v, t, icon] of opts) {
    const b = btn(s, "sp-segbtn" + (v === value ? " is-on" : ""), t, () => pick(v), icon);
    b.setAttribute("aria-pressed", String(v === value));
  }
  return s;
}
export function svg(parent: Element, tag: string, attrs: Record<string, string | number>): SVGElement {
  const e = document.createElementNS(NS, tag) as SVGElement;
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  parent.appendChild(e);
  return e;
}

/** A block's colour and paper, from its plotline. */
export function laneOf(p: Plan, b: Block): Lane | null {
  return p.lanes.find((l) => l.id === b.lane) ?? null;
}
export function paperOf(p: Plan, b: Block): { color: string; paper: string } {
  const k = p.lanes.findIndex((l) => l.id === b.lane);
  return k < 0 ? { color: "var(--text-faint)", paper: LANE_PAPER[0] } : { color: p.lanes[k].color, paper: LANE_PAPER[k % LANE_PAPER.length] };
}
/** The same look for a block everywhere: paper when written, dashed when not written yet, lilac for a branch, struck through when crossed out. */
export function paper(e: HTMLElement, p: Plan, b: Block, written: boolean) {
  const { color, paper: bg } = paperOf(p, b);
  e.addClass("sp-paper");
  e.style.setProperty("--lane", color);
  e.style.setProperty("--paper", bg);
  e.toggleClass("is-planned", !written && !b.branchOf);
  e.toggleClass("is-branch", !!b.branchOf);
  e.toggleClass("is-crossed", b.crossed);
  e.toggleClass("is-aside", !!b.aside && !b.branchOf);
  e.dataset.block = b.id;
}
/** The small round mark in front of a block's title: its number, ⑂ for a branch, × when crossed out. */
export function mark(parent: HTMLElement, p: Plan, b: Block) {
  const n = numberOf(p, b.id);
  const m = parent.createSpan({ cls: "sp-mark", text: b.crossed ? "×" : b.parent ? sectionNumber(p, b.id) || "§" : b.branchOf ? "⑂" : b.aside ? "–" : String(n) });
  m.toggleClass("is-sec", !!b.parent);
  m.toggleClass("is-x", b.crossed);
  m.toggleClass("is-br", !!b.branchOf);
  return m;
}

/** A chapter's sections badge (novels, chapters cut into blocks): "§ 3", open or closed. */
export function sectionsBadge(parent: HTMLElement, p: Plan, b: Block, open: boolean, toggle: () => void) {
  const n = sectionsIn(p, b.id).length;
  if (!n || b.parent) return null;
  const s = btn(parent, "sp-badge sp-badge-sec" + (open ? " is-on" : ""), `§ ${n}`, () => undefined);
  s.title = open ? "Close the chapter's sections" : "Open the chapter's sections";
  s.addEventListener("pointerdown", (e) => {
    e.stopPropagation();
    toggle();
  });
  return s;
}

/** Follows a pointer from a press to its release, on laptop and phone alike. `moved` is false for a plain tap. */
export function follow(e: PointerEvent, target: HTMLElement | SVGElement, h: { move?: (dx: number, dy: number, ev: PointerEvent) => void; up?: (moved: boolean, ev: PointerEvent) => void }, slop = 5) {
  const sx = e.clientX,
    sy = e.clientY;
  let moved = false;
  try {
    target.setPointerCapture(e.pointerId);
  } catch {
    /* not every element can capture: the events still come while the pointer is over it */
  }
  const mv = (ev: PointerEvent) => {
    const dx = ev.clientX - sx,
      dy = ev.clientY - sy;
    if (!moved && Math.hypot(dx, dy) > slop) moved = true;
    if (moved) h.move?.(dx, dy, ev);
  };
  const up = (ev: PointerEvent) => {
    target.removeEventListener("pointermove", mv as any);
    target.removeEventListener("pointerup", up as any);
    target.removeEventListener("pointercancel", up as any);
    h.up?.(moved, ev);
  };
  target.addEventListener("pointermove", mv as any);
  target.addEventListener("pointerup", up as any);
  target.addEventListener("pointercancel", up as any);
}
/** A point inside a scrolling area, in that area's own coordinates. */
export function localPoint(area: HTMLElement, ev: { clientX: number; clientY: number }) {
  const r = area.getBoundingClientRect();
  return { x: ev.clientX - r.left + area.scrollLeft, y: ev.clientY - r.top + area.scrollTop };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const f1 = (v: number) => v.toFixed(1);
/** A curved arrow from one box to another, and its head. */
export function arrowPath(a: Rect, b: Rect): { d: string; head: string } {
  const ca = [a.x + a.w / 2, a.y + a.h / 2],
    cb = [b.x + b.w / 2, b.y + b.h / 2];
  const dx = cb[0] - ca[0],
    dy = cb[1] - ca[1];
  const edge = (r: Rect, c: number[], ex: number, ey: number) => {
    const t = Math.min((r.w / 2 + 4) / Math.abs(ex || 1e-6), (r.h / 2 + 4) / Math.abs(ey || 1e-6));
    return [c[0] + ex * t, c[1] + ey * t];
  };
  const s = edge(a, ca, dx, dy),
    en = edge(b, cb, -dx, -dy);
  const len = Math.hypot(en[0] - s[0], en[1] - s[1]) || 1;
  const nx = -(en[1] - s[1]) / len,
    ny = (en[0] - s[0]) / len;
  const c = [(s[0] + en[0]) / 2 + nx * len * 0.18, (s[1] + en[1]) / 2 + ny * len * 0.18];
  const tl = Math.hypot(en[0] - c[0], en[1] - c[1]) || 1;
  const ux = (en[0] - c[0]) / tl,
    uy = (en[1] - c[1]) / tl;
  return {
    d: `M ${f1(s[0])} ${f1(s[1])} Q ${f1(c[0])} ${f1(c[1])} ${f1(en[0])} ${f1(en[1])}`,
    head: `M ${f1(en[0])} ${f1(en[1])} L ${f1(en[0] - ux * 11 - uy * 5.5)} ${f1(en[1] - uy * 11 + ux * 5.5)} L ${f1(en[0] - ux * 11 + uy * 5.5)} ${f1(en[1] - uy * 11 - ux * 5.5)} Z`,
  };
}
