// Tag colours stay as he chose them; each theme only lightens or darkens a colour where it would be hard to read on
// that theme's page (APP_DESIGN, section 7). WCAG's contrast ratio: 4.5 for text, 3 for icons and bars.

type RGB = [number, number, number];

export function parseColor(c: string): RGB | null {
  const s = c.trim();
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(s);
  if (m) {
    let h = m[1];
    if (h.length === 3) h = [...h].map((x) => x + x).join("");
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  m = /^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/i.exec(s);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

function lum([r, g, b]: RGB): number {
  const f = (v: number) => {
    const x = v / 255;
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

export function ratio(a: RGB, b: RGB): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const hex = (c: RGB) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");

/** The colour itself when it reads well enough on `bg`; otherwise the same hue made darker (light page) or lighter
 *  (dark page), just enough. Colours it cannot read are returned unchanged. */
export function readable(color: string, bg: string, min = 4.5): string {
  const c = parseColor(color);
  const b = parseColor(bg);
  if (!c || !b || ratio(c, b) >= min) return color;
  const towards: RGB = lum(b) > 0.4 ? [0, 0, 0] : [255, 255, 255];
  for (let t = 0.05; t <= 1; t += 0.05) {
    const m: RGB = [0, 1, 2].map((i) => c[i] + (towards[i] - c[i]) * t) as RGB;
    if (ratio(m, b) >= min) return hex(m);
  }
  return hex(towards);
}
