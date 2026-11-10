// Lucide icons by name ("folder-plus"), the set Obsidian uses, so the icons he chose for his views show as in the
// plugin. A Svelte action: <span use:icon={"clock"}></span>.
import { createElement, icons } from "lucide";

const pascal = (name: string) => name.replace(/(^|-)([a-z0-9])/g, (_, __, c: string) => c.toUpperCase());

export function iconNode(name: string, size = 16): SVGElement | null {
  const node = (icons as Record<string, Parameters<typeof createElement>[0]>)[pascal(name)];
  if (!node) return null;
  const svg = createElement(node);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  return svg;
}

/** `use:icon={"clock"}`, or with a size: `use:icon={["clock", 24]}`. */
export function icon(el: HTMLElement, name: string | [string, number]) {
  let last = "";
  const draw = (v: string | [string, number]) => {
    const [n, size] = Array.isArray(v) ? v : [v, 16];
    // Never redraw the same icon: an SVG swapped under a finger ends its touch (a drag on the phone stopped dead).
    if (`${n}|${size}` === last) return;
    last = `${n}|${size}`;
    el.replaceChildren();
    const svg = n ? iconNode(n, size) : null;
    if (svg) el.appendChild(svg);
  };
  draw(name);
  return { update: draw };
}
