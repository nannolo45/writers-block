// 0.29.2 (his ask): the phone's launcher icon follows the look's accent. The icons are made for a fixed set of
// colours (launcherColours.json, scripts/android-icons.mjs); a custom accent takes the nearest one.
import COLOURS from "./launcherColours.json";

function rgb(c: string): [number, number, number] | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(c.trim());
  if (m) { const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  const r = /rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/i.exec(c);
  return r ? [+r[1], +r[2], +r[3]] : null;
}

/** The launcher alias for an accent ("Icon0" … ), or null when the colour can't be read. */
export function launcherFor(accent: string): string | null {
  const a = rgb(accent);
  if (!a) return null;
  let best = 0;
  let bestD = Infinity;
  COLOURS.forEach((c, i) => {
    const b = rgb(c)!;
    // a weighted distance, close enough to how far apart two colours look
    const d = 2 * (a[0] - b[0]) ** 2 + 4 * (a[1] - b[1]) ** 2 + 3 * (a[2] - b[2]) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  });
  return `Icon${best}`;
}
