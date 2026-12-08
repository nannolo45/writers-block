// Looks (8 Dec 2026): whole design languages he can switch between inside the app, to try each before committing to
// one. Classic is the look of 0.19 (Paper, Evening, Night). Fiume, Rivista and Pop are three of the ten directions
// he picked from the design exploration. Each look has its own settings (accent, light or dark, layout choices),
// kept per look on this device, so switching back and forth keeps what he tried in each.
//
// A look is CSS only (kit/looks.css): App.svelte puts `data-look` and one `data-<option>` per setting on the page's
// root, and the accent as `--accent`. Nothing about how the app works changes with the look.
import { parseColor, readable } from "./contrast";

export type LookId = "classic" | "fiume" | "rivista" | "pop";

export interface LookOption {
  id: string;
  label: string;
  /** [value, label]; the first is the default. */
  choices: [string, string][];
  /** Shown only on the phone or only on the laptop. */
  only?: "phone" | "laptop";
}

export interface LookDef {
  id: LookId;
  name: string;
  pitch: string;
  /** Three colours for the picker's small preview: page, card, accent. */
  swatch: [string, string, string];
  /** The look's own accent, then a few others that suit it. */
  accents: string[];
  options: LookOption[];
}

const MODE: LookOption = { id: "mode", label: "Light or dark", choices: [["system", "Same as the device"], ["light", "Light"], ["dark", "Dark"]] };

export const LOOKS: LookDef[] = [
  {
    id: "classic",
    name: "Classic",
    pitch: "The look so far: warm paper, Fraunces titles, Literata text.",
    swatch: ["#f6f0e6", "#fffaf2", "#b8743a"],
    accents: [],
    options: [],
  },
  {
    id: "fiume",
    name: "Fiume",
    pitch: "Graphite on cool grey and one violet. The Library flows like a river; notes open as sheets.",
    swatch: ["#eef0f4", "#ffffff", "#6d4aff"],
    accents: ["#6d4aff", "#2f6bff", "#0f9d8a", "#e0475b", "#d9822b"],
    options: [
      MODE,
      { id: "write", label: "Writing font", choices: [["manrope", "Manrope"], ["literata", "Literata"], ["mono", "Mono"]] },
      { id: "tone", label: "Grey", choices: [["cool", "Cool"], ["warm", "Warm"], ["ink", "Ink (darker bars)"]] },
      { id: "nav", label: "Screen names", only: "phone", choices: [["top", "Chips on top"], ["bottom", "Bar at the bottom"]] },
      { id: "library", label: "Library", choices: [["river", "A river"], ["cards", "Cards"]] },
      { id: "sheet", label: "The note", only: "laptop", choices: [["sheet", "A sheet beside the lists"], ["flat", "Flat, edge to edge"]] },
      { id: "density", label: "Spacing", choices: [["comfy", "Comfortable"], ["compact", "Compact"], ["airy", "Airy"]] },
    ],
  },
  {
    id: "rivista",
    name: "Rivista",
    pitch: "A literary magazine: Playfair headlines, Source Serif text, tracked small caps and hairline rules.",
    swatch: ["#fbf9f3", "#ffffff", "#1f5c3f"],
    accents: ["#1f5c3f", "#9b2226", "#1d3557", "#7a4b94", "#1b1b1b"],
    options: [
      MODE,
      { id: "write", label: "Writing font", choices: [["sourceserif", "Source Serif"], ["literata", "Literata"], ["jost", "Jost"]] },
      { id: "paper", label: "Paper", choices: [["ivory", "Ivory"], ["white", "White"], ["newsprint", "Newsprint"]] },
      { id: "nav", label: "Screen names", only: "phone", choices: [["pill", "Floating pill at the bottom"], ["top", "A rule on top"]] },
      { id: "headline", label: "Headlines", choices: [["playfair", "Playfair Display"], ["serif", "Source Serif"], ["caps", "Jost small caps"]] },
      { id: "library", label: "Library", choices: [["covers", "Covers"], ["contents", "A table of contents"]] },
      { id: "rules", label: "Rules", choices: [["hairline", "Hairline"], ["double", "Double"], ["none", "None"]] },
    ],
  },
  {
    id: "pop",
    name: "Studio Pop",
    pitch: "Rounded candy blocks on a soft colour, Bricolage Grotesque, a big bottom bar with icons.",
    swatch: ["#efe9ff", "#ffffff", "#ff4f8b"],
    accents: ["#ff4f8b", "#7b5cff", "#00a88f", "#ff7a1a", "#1d8cff"],
    options: [
      MODE,
      { id: "write", label: "Writing font", choices: [["dmsans", "DM Sans"], ["literata", "Literata"], ["bricolage", "Bricolage Grotesque"]] },
      { id: "bg", label: "Background", choices: [["lilac", "Lilac"], ["mint", "Mint"], ["peach", "Peach"], ["sky", "Sky"], ["cream", "Cream"]] },
      { id: "nav", label: "Screen names", only: "phone", choices: [["icons", "Bottom bar, icons and names"], ["iconsonly", "Bottom bar, icons only"], ["top", "Blocks on top"]] },
      { id: "corners", label: "Corners", choices: [["round", "Round"], ["soft", "Soft"], ["blob", "Very round"]] },
      { id: "candy", label: "Works", choices: [["candy", "A colour each"], ["plain", "All white"]] },
      { id: "panels", label: "Panels", only: "laptop", choices: [["float", "Floating cards"], ["flat", "Flat"]] },
    ],
  },
];

export const lookOf = (id: string): LookDef => LOOKS.find((l) => l.id === id) ?? LOOKS[0];

/** A look's settings with the defaults filled in. */
export function prefsOf(id: string, saved: Record<string, Record<string, string>> | undefined): Record<string, string> {
  const def = lookOf(id);
  const mine = saved?.[id] ?? {};
  const out: Record<string, string> = { accent: def.accents.includes(mine.accent) || parseColor(mine.accent ?? "") ? mine.accent : (def.accents[0] ?? "") };
  for (const o of def.options) out[o.id] = o.choices.some(([v]) => v === mine[o.id]) ? mine[o.id] : o.choices[0][0];
  return out;
}

/** The accent's companions, from the accent and the page: as text and filled buttons (4.5:1 on the page), its soft
 *  fill behind pressed pills, and the selection. */
export function accentSet(accent: string, page: string, dark: boolean) {
  const ink = readable(accent, page, 4.5);
  return {
    "--accent": accent,
    "--accent-ink": ink,
    "--accent-soft": `color-mix(in srgb, ${accent} ${dark ? 28 : 16}%, ${page})`,
    "--select": `color-mix(in srgb, ${accent} ${dark ? 38 : 24}%, ${page})`,
  };
}

/** A steady number from a path, for Pop's colour per work. */
export function hueOf(path: string, n = 6): number {
  let h = 0;
  for (const ch of path) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % n;
}
