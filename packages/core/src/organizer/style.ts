// Carried over from File Organizer 2.30.1 (`src/style.ts`), without the DOM helper `paintDot`.
import type { Category } from "./types";

export const hexToRgba = (hex: string, a: number): string => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return `rgba(128,128,128,${a})`;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export const PALETTE = ["#e5534b", "#e0803a", "#e0a030", "#7bb541", "#3fb27f", "#2fb5b5", "#5b8def", "#7c6fe0", "#b06fd8", "#e06fa8", "#8a8f98"];

export interface Parts {
  accent: string; // the bar colour
  text: string | null;
  bg: string | null;
  bar: boolean;
  icon: boolean; // colour the icon
  border: { color: string; width: number; all: boolean } | null;
}

/** What a category looks like, in ready-to-use CSS colours. */
export function catParts(c: Category): Parts {
  const ta = (c.textOpacity ?? 100) / 100;
  const ba = (c.bgOpacity ?? 0) / 100;
  return {
    accent: c.color,
    text: c.colorText === false || !(c.text || c.color) ? null : hexToRgba((c.text || c.color)!, ta),
    bg: ba > 0 && (c.bg || c.color) ? hexToRgba((c.bg || c.color)!, ba) : null,
    bar: c.bar !== false && !!c.color,
    icon: c.colorIcon !== false,
    border: (c.border === "box" || c.border === "title") && c.color ? { color: c.color, width: c.borderWidth ?? 1, all: c.border === "box" } : null,
  };
}
