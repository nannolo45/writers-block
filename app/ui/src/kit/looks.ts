// Looks (8 Dec 2026): whole design languages he can switch between inside the app, to try each before committing to
// one. Classic is the look of 0.19 (Paper, Evening, Night). Fiume, Rivista and Pop are three of the ten directions
// he picked from the design exploration. Each look has its own settings (accent, light or dark, layout choices),
// kept per look on this device, so switching back and forth keeps what he tried in each.
//
// A look is CSS only (kit/looks.css): App.svelte puts `data-look` and one `data-<option>` per setting on the page's
// root, and the accent as `--accent`. Nothing about how the app works changes with the look.
import { parseColor, readable } from "./contrast";

export type LookId = "classic" | "fiume" | "rivista" | "pop" | "lettera";

export interface LookOption {
  id: string;
  label: string;
  /** [value, label]; the first is the default. */
  choices: [string, string][];
  /** Shown only on the phone or only on the laptop. */
  only?: "phone" | "laptop";
  /** 0.33.0: what it changes on screen, said beside it. */
  hint?: string;
}

export interface LookDef {
  id: LookId;
  name: string;
  pitch: string;
  /** Three colours for the picker's small preview: page, card, accent. */
  swatch: [string, string, string];
  /** The look's own accent, then a few others that suit it. */
  accents: string[];
  /** Colours of its own that go together, offered first for tags and colour coding (custom colours after them):
   *  [name, hex]. Mid tones, readable on the light and the dark pages (0.26.2: ten, no near-black). */
  palette: [string, string][];
  /** 0.26.2: the second accent (the first is the default), for what informs rather than what you press: numbers,
   *  progress, counts, kinds, what waits. */
  secondaries: string[];
  options: LookOption[];
}

/** The fonts for writing, the same list in every look (each look starts on its own): [id, name, CSS family]. All
 *  are bundled with the app (main.ts). */
export const FONTS: [string, string, string][] = [
  ["literata", "Literata", '"Literata Variable", "Literata", Georgia, serif'],
  ["sourceserif", "Source Serif", '"Source Serif 4 Variable", "Source Serif 4", Georgia, serif'],
  ["fraunces", "Fraunces", '"Fraunces Variable", "Fraunces", Georgia, serif'],
  ["playfair", "Playfair Display", '"Playfair Display Variable", "Playfair Display", Georgia, serif'],
  ["manrope", "Manrope", '"Manrope Variable", "Manrope", system-ui, sans-serif'],
  ["dmsans", "DM Sans", '"DM Sans Variable", "DM Sans", system-ui, sans-serif'],
  ["nunito", "Nunito Sans", '"Nunito Sans Variable", "Nunito Sans", system-ui, sans-serif'],
  ["jost", "Jost", '"Jost Variable", "Jost", system-ui, sans-serif'],
  ["bricolage", "Bricolage", '"Bricolage Grotesque Variable", "Bricolage Grotesque", system-ui, sans-serif'],
  ["courier", "Courier Prime", '"Courier Prime", "Courier New", ui-monospace, monospace'],
  ["elite", "Special Elite", '"Special Elite", "Courier Prime", "Courier New", monospace'],
  ["mono", "Mono", 'ui-monospace, "Cascadia Mono", "JetBrains Mono", Menlo, "DejaVu Sans Mono", monospace'],
];
/** 0.30.0: the fonts he added (state/interface: a file in the vault, or one installed on the device), in every list. */
let MINE: [string, string, string][] = [];
export function setMyFonts(list: { id: string; name: string; file?: string; files?: unknown[] }[]) {
  MINE = list.map((f) => [f.id, f.name, f.file || f.files?.length ? `"WB ${f.name.replace(/"/g, "")}", system-ui, sans-serif` : `"${f.name.replace(/"/g, "")}", system-ui, sans-serif`]);
}
export const myFonts = (): [string, string][] => MINE.map(([v, l]) => [v, l]);
export const fontFamily = (id: string): string => (MINE.find((f) => f[0] === id) ?? FONTS.find((f) => f[0] === id) ?? FONTS[0])[2];
/** A font option of a look, its own font first (the default). Every look has the same three (0.23): the text you
 *  write, titles and headings, and menus and lists, each from the same list of fonts. */
const fontOption = (id: string, label: string, first: string): LookOption => ({
  id,
  label,
  choices: [...FONTS.filter((f) => f[0] === first), ...FONTS.filter((f) => f[0] !== first)].map(([v, l]) => [v, l]),
});
const TEXT = (write: string, title: string, ui: string): LookOption[] => [
  fontOption("write", "Your writing", write),
  fontOption("headline", "Titles and headings", title),
  fontOption("ui", "Menus and lists", ui),
];
/** Settings shown in Settings › Look › Text rather than with the layout ones. */
export const TEXT_OPTIONS = ["write", "headline", "ui"];
/** Where each font setting shows, said beside it in Settings. */
export const TEXT_WHERE: Record<string, string> = {
  write: "The text of your notes",
  headline: "The app's name, screen titles, note titles, headings",
  ui: "Files, menus, buttons, Settings",
};

const MODE: LookOption = { id: "mode", label: "Light or dark", choices: [["system", "Same as the device"], ["light", "Light"], ["dark", "Dark"]] };

export const LOOKS: LookDef[] = [
  {
    id: "classic",
    name: "Classic",
    pitch: "A bound notebook: lists on an ink-blue cover, your writing on cream paper, copper marks.",
    swatch: ["#f6f0e6", "#fffaf2", "#b8743a"],
    accents: [],
    palette: [["Copper", "#b8743a"], ["Ink blue", "#3b5b92"], ["Moss", "#6b8a3e"], ["Oxblood", "#9c3b47"], ["Ochre", "#c08e22"], ["Sea", "#3f8a8f"], ["Plum", "#7d4f86"], ["Rust", "#c0582f"], ["Slate", "#5f6f7f"], ["Rose", "#b76a7d"]],
    secondaries: ["#3b5b92", "#3f8a8f", "#6b8a3e", "#9c3b47"],
    options: [...TEXT("literata", "fraunces", "nunito")],
  },
  {
    id: "fiume",
    name: "Fiume",
    pitch: "Graphite on cool grey and one violet. The Library flows like a river; notes open as sheets.",
    swatch: ["#eef0f4", "#ffffff", "#6d4aff"],
    accents: ["#6d4aff", "#2f6bff", "#0f9d8a", "#e0475b", "#d9822b"],
    palette: [["Violet", "#6d4aff"], ["Blue", "#2f6bff"], ["Sky", "#1aa0d8"], ["Teal", "#0f9d8a"], ["Green", "#3aa55d"], ["Amber", "#d9822b"], ["Coral", "#e0475b"], ["Magenta", "#c2459e"], ["Indigo", "#4f46e5"], ["Graphite", "#6b7280"]],
    secondaries: ["#0f9d8a", "#d9822b", "#2f6bff", "#e0475b"],
    options: [
      MODE,
      ...TEXT("manrope", "manrope", "manrope"),
      { hint: "the colour of the bars and lists", id: "tone", label: "Grey", choices: [["cool", "Cool"], ["warm", "Warm"], ["ink", "Ink (darker bars)"]] },
      { hint: "how works show in the Library", id: "library", label: "Library", choices: [["river", "A river"], ["cards", "Cards"]] },
      { hint: "the page you write on", id: "sheet", label: "The note", only: "laptop", choices: [["sheet", "A sheet beside the lists"], ["flat", "Flat, edge to edge"]] },
      { hint: "room between rows", id: "density", label: "Spacing", choices: [["comfy", "Comfortable"], ["compact", "Compact"], ["airy", "Airy"]] },
    ],
  },
  {
    id: "rivista",
    name: "Rivista",
    pitch: "Edizione, a literary magazine: italic Playfair headlines, Source Serif text, space instead of rules.",
    swatch: ["#fbf9f3", "#ffffff", "#1f5c3f"],
    accents: ["#1f5c3f", "#9b2226", "#1d3557", "#7a4b94", "#a86b12"],
    palette: [["Forest", "#2e7d57"], ["Crimson", "#b3303a"], ["Navy", "#2c4f86"], ["Plum", "#8a5aa6"], ["Ochre", "#b8811c"], ["Teal", "#2f7f7a"], ["Terracotta", "#b85c38"], ["Olive", "#7a7f2e"], ["Slate", "#5a6b7d"], ["Rose", "#b0607a"]],
    secondaries: ["#b3303a", "#b8811c", "#2c4f86", "#8a5aa6"],
    options: [
      MODE,
      ...TEXT("sourceserif", "playfair", "jost"),
      { hint: "the page behind everything", id: "paper", label: "Paper", choices: [["ivory", "Ivory"], ["white", "White"], ["newsprint", "Newsprint"]] },
      { hint: "how works show in the Library", id: "library", label: "Library", choices: [["contents", "A list of titles"], ["covers", "Covers"]] },
      { hint: "the line over each section", id: "rules", label: "Rules", choices: [["hairline", "Hairline"], ["double", "Double"], ["none", "None"]] },
    ],
  },
  {
    // 0.31.0: his pick from the typewriter mockups (T1 "Lettera"): a typed letter on cream paper, ribbon red and blue.
    id: "lettera",
    name: "Lettera",
    pitch: "An old typewriter: Courier Prime on cream paper, Special Elite titles, ribbon red and a red margin.",
    swatch: ["#f4eedf", "#fbf7ec", "#b3261e"],
    accents: ["#b3261e", "#2a5d8f", "#1f1c17", "#2e6b45", "#8a4f9e"],
    palette: [["Ribbon red", "#b3261e"], ["Ribbon blue", "#2a5d8f"], ["Pine", "#2e6b45"], ["Mustard", "#b08a1e"], ["Violet ink", "#7a4f94"], ["Rust", "#b85a2a"], ["Teal", "#2f7a78"], ["Olive", "#6f7a2c"], ["Slate", "#5b6878"], ["Rose", "#b05a72"]],
    secondaries: ["#2a5d8f", "#2e6b45", "#b08a1e", "#7a4f94"],
    options: [MODE, ...TEXT("courier", "elite", "courier")],
  },
  {
    id: "pop",
    name: "Studio Pop",
    pitch: "Rounded candy blocks on a soft colour, Bricolage Grotesque, a big bottom bar with icons.",
    swatch: ["#efe9ff", "#ffffff", "#ff4f8b"],
    accents: ["#ff4f8b", "#7b5cff", "#00a88f", "#ff7a1a", "#1d8cff"],
    palette: [["Bubblegum", "#ff4f8b"], ["Sky", "#3ec6ff"], ["Lime", "#7fcf3a"], ["Sun", "#f5b82e"], ["Grape", "#8b5cf6"], ["Tangerine", "#ff8a3d"], ["Mint", "#2ec4a0"], ["Coral", "#ff6b6b"], ["Blueberry", "#4f6cff"], ["Orchid", "#d35bd8"]],
    secondaries: ["#3ec6ff", "#f5b82e", "#2ec4a0", "#8b5cf6"],
    options: [
      MODE,
      ...TEXT("dmsans", "bricolage", "dmsans"),
      { hint: "the colour behind the cards", id: "bg", label: "Background", choices: [["lilac", "Lilac"], ["mint", "Mint"], ["peach", "Peach"], ["sky", "Sky"], ["cream", "Cream"]] },
      { hint: "how round buttons and cards are", id: "corners", label: "Corners", choices: [["round", "Round"], ["soft", "Soft"], ["blob", "Very round"]] },
      { hint: "the Library's work cards", id: "candy", label: "Works", choices: [["candy", "A colour each"], ["plain", "All white"]] },
      { hint: "the side panels beside the note", id: "panels", label: "Panels", only: "laptop", choices: [["float", "Floating cards"], ["flat", "Flat"]] },
    ],
  },
];

export const lookOf = (id: string): LookDef => LOOKS.find((l) => l.id === id) ?? LOOKS[0];

/** A look's settings with the defaults filled in. */
export function prefsOf(id: string, saved: Record<string, Record<string, string>> | undefined): Record<string, string> {
  const def = lookOf(id);
  const mine = saved?.[id] ?? {};
  const out: Record<string, string> = {
    accent: def.accents.includes(mine.accent) || parseColor(mine.accent ?? "") ? mine.accent : (def.accents[0] ?? ""),
    accent2: mine.accent2 === "none" || def.secondaries.includes(mine.accent2) || parseColor(mine.accent2 ?? "") ? mine.accent2 : def.secondaries[0],
  };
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

/** The second accent's companions: as text (4.5:1 on the page) and its soft fill. */
export function accent2Set(accent: string, page: string, dark: boolean) {
  // 0.27.1: "none": informative highlights in the page's own text colours
  if (accent === "none") return { "--accent-2": "var(--muted)", "--accent-2-ink": "var(--text)", "--accent-2-soft": "var(--bg-2)" };
  return {
    "--accent-2": accent,
    "--accent-2-ink": readable(accent, page, 4.5),
    "--accent-2-soft": `color-mix(in srgb, ${accent} ${dark ? 26 : 14}%, ${page})`,
  };
}

/** A steady number from a path, for Pop's colour per work. */
export function hueOf(path: string, n = 6): number {
  let h = 0;
  for (const ch of path) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % n;
}

/** The open look's own colours (Classic's when unknown). */
export function lookPalette(id: string | undefined): [string, string][] {
  return (LOOKS.find((l) => l.id === id) ?? LOOKS[0]).palette;
}
/** The first of the look's colours no tag uses yet, for a new tag (then none: he picks). */
export function nextPaletteColour(id: string | undefined, used: string[]): string {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  return lookPalette(id).find(([, c]) => !taken.has(c.toLowerCase()))?.[1] ?? "";
}
