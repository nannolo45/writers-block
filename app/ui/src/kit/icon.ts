// Lucide icons by name ("folder-plus"), the set Obsidian uses, so the icons he chose for his views show as in the
// plugin. A Svelte action: <span use:icon={"clock"}></span>.
// 0.27.1: each look draws them its own way. 0.43.0: Taccuino keeps Lucide; Lampada and Schedario use Phosphor's regular
// drawings of the same names, Pagina and Grafite its light ones (kit/icons/, made by scripts/look-icons.mjs), loaded when the look is.
import { createElement, icons } from "lucide";

const pascal = (name: string) => name.replace(/(^|-)([a-z0-9])/g, (_, __, c: string) => c.toUpperCase());

const SETS: Record<string, () => Promise<{ default: Record<string, string> }>> = {
  lampada: () => import("./icons/regular"),
  pagina: () => import("./icons/light"),
  schedario: () => import("./icons/regular"),
  grafite: () => import("./icons/light"),
};
let set: Record<string, string> | null = null;
let setLook = "";
const live = new Set<() => void>();

/** The look whose icons to draw (App.svelte calls it whenever the look changes); icons on screen redraw. */
export function setIconLook(look: string) {
  if (look === setLook) return;
  setLook = look;
  const load = SETS[look];
  if (!load) {
    set = null;
    live.forEach((f) => f());
    return;
  }
  void load().then((m) => {
    if (setLook !== look) return;
    set = m.default;
    live.forEach((f) => f());
  });
}

/** 0.45.1 (his note: the toolbar's icons were still too small): every icon follows Menu text size, and a bit more
 *  on the phone (App.svelte sets --icon-k). */
function sized(svg: SVGElement, size: number) {
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.style.width = svg.style.height = `calc(${size}px * var(--icon-k, 1))`;
  svg.style.flex = "none";
}
export function iconNode(name: string, size = 16): SVGElement | null {
  const drawn = set?.[name];
  if (drawn) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 256 256");
    svg.setAttribute("fill", "currentColor");
    sized(svg, size);
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("class", "ph");
    svg.innerHTML = drawn;
    return svg;
  }
  const node = (icons as Record<string, Parameters<typeof createElement>[0]>)[pascal(name)];
  if (!node) return null;
  const svg = createElement(node);
  sized(svg, size);
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

/** `use:icon={"clock"}`, or with a size: `use:icon={["clock", 24]}`. */
export function icon(el: HTMLElement, name: string | [string, number]) {
  let last = "";
  let cur = name;
  const draw = (v: string | [string, number]) => {
    cur = v;
    const [n, size] = Array.isArray(v) ? v : [v, 16];
    // Never redraw the same icon: an SVG swapped under a finger ends its touch (a drag on the phone stopped dead).
    const key = `${n}|${size}|${set && set[n] ? setLook : ""}`;
    if (key === last) return;
    last = key;
    el.replaceChildren();
    const svg = n ? iconNode(n, size) : null;
    if (svg) el.appendChild(svg);
  };
  const again = () => draw(cur);
  live.add(again);
  draw(name);
  return { update: draw, destroy: () => live.delete(again) };
}
