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

export function icon(el: HTMLElement, name: string) {
  const draw = (n: string) => {
    el.replaceChildren();
    const svg = n ? iconNode(n) : null;
    if (svg) el.appendChild(svg);
  };
  draw(name);
  return { update: draw };
}
