// Looks: whole design languages he can switch between inside the app. 0.42.0 (20 Dec 2026, his pick of the round 2
// mockups "Writing-tool themes"): five looks, each taken from one real writing object, replace Classic, Fiume, Rivista,
// Studio Pop and Lettera. Taccuino (a black hardcover pocket notebook), Rossa (a red plastic portable typewriter),
// Stilografica (a black and gold fountain pen), Quadretti (an orange top-stapled grid pad) and Cristallo (a clear
// faceted ballpoint). No maker's name or mark appears in the app. They share one grammar (five type roles, a 20 px
// phone margin, 44 px controls, three corner sizes each) and differ in colours, fonts, corners, icons and a few
// details borrowed from the object. Each look has light and dark and its own settings, kept per look on this device.
//
// A look is CSS only (kit/looks.css): App.svelte puts `data-look` and one `data-<option>` per setting on the page's
// root, and the accent as `--accent`. Nothing about how the app works changes with the look.
import { parseColor, readable } from "./contrast";

export type LookId = "taccuino" | "rossa" | "stilo" | "quadretti" | "cristallo";

/** 0.42.0: the looks before it, and the new look each one moves to (settings.svelte.ts, on loading). */
export const OLD_LOOKS: Record<string, LookId> = { classic: "taccuino", rivista: "stilo", lettera: "rossa", fiume: "cristallo", pop: "quadretti" };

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
  ["newsreader", "Newsreader", '"Newsreader Variable", "Newsreader", Georgia, serif'],
  ["figtree", "Figtree", '"Figtree Variable", "Figtree", system-ui, sans-serif'],
  ["archivo", "Archivo", '"Archivo Variable", "Archivo", system-ui, sans-serif'],
  ["cormorant", "Cormorant Garamond", '"Cormorant Garamond Variable", "Cormorant Garamond", Georgia, serif'],
  ["garamond", "EB Garamond", '"EB Garamond Variable", "EB Garamond", Georgia, serif'],
  ["plex", "IBM Plex Sans", '"IBM Plex Sans Variable", "IBM Plex Sans", system-ui, sans-serif'],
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
    // a black hardcover pocket notebook: the page inside the cover, a ribbon, the elastic band, black and ivory
    id: "taccuino",
    name: "Taccuino",
    pitch: "A black hardcover notebook: ivory pages inside a black cover, a ribbon on the open tab, an elastic down the edge.",
    swatch: ["#f2ead7", "#161514", "#2b2724"],
    accents: ["#2b2724", "#7a2e24", "#2f4b6e", "#4d5b3a", "#8a6a2f"],
    palette: [["Ribbon", "#7a2e24"], ["Ink blue", "#2f4b6e"], ["Moss", "#5d6b3e"], ["Ochre", "#a37a2a"], ["Slate", "#5f6773"], ["Plum", "#74506f"], ["Sea", "#3d7471"], ["Rust", "#a4532f"], ["Sand", "#8f7f62"], ["Rose", "#a0626e"]],
    secondaries: ["#7a2e24", "#2f4b6e", "#5d6b3e", "#8a6a2f"],
    options: [MODE, ...TEXT("newsreader", "newsreader", "figtree")],
  },
  {
    // a red plastic portable typewriter: the red case, black keys, orange spool caps
    id: "rossa",
    name: "Rossa",
    pitch: "A red plastic portable typewriter: the red case round the bars, black keys for the open tab, orange spool caps.",
    swatch: ["#faf8f4", "#d8261c", "#f39a2b"],
    accents: ["#d8261c", "#151515", "#f39a2b", "#2a5d8f", "#2e6b45"],
    palette: [["Red", "#d8261c"], ["Spool", "#e08a1e"], ["Key black", "#4a4a4a"], ["Blue", "#2a5d8f"], ["Green", "#2e7d57"], ["Mustard", "#b8901c"], ["Violet", "#7a4f94"], ["Teal", "#2f7f7a"], ["Pink", "#c0507a"], ["Slate", "#5b6878"]],
    secondaries: ["#e08a1e", "#2a5d8f", "#2e7d57", "#7a4f94"],
    options: [MODE, ...TEXT("sourceserif", "archivo", "archivo")],
  },
  {
    // a black and gold fountain pen: black resin, three gold cap rings, cream paper
    id: "stilo",
    name: "Stilografica",
    pitch: "A black and gold fountain pen: black resin bars with three gold rings, small capitals, square corners, cream paper.",
    swatch: ["#f6f2e9", "#0d0d0d", "#c2a15a"],
    accents: ["#b8954a", "#121212", "#1f3a5f", "#6b2a2a", "#2f5a46"],
    palette: [["Gold", "#b8954a"], ["Bordeaux", "#8e3a3a"], ["Navy", "#2f4f7f"], ["Forest", "#3a6b52"], ["Plum", "#76507a"], ["Bronze", "#9a6a3a"], ["Teal", "#2f7470"], ["Olive", "#767a3a"], ["Slate", "#5a6878"], ["Rose", "#a8607a"]],
    secondaries: ["#8e3a3a", "#2f4f7f", "#3a6b52", "#76507a"],
    options: [MODE, ...TEXT("garamond", "cormorant", "jost")],
  },
  {
    // an orange top-stapled grid pad: the orange cover, the violet grid, perforations, stapled sheets
    id: "quadretti",
    name: "Quadretti",
    pitch: "An orange grid pad: the orange cover on top with a perforated edge, a violet grid under everything, stapled sheets.",
    swatch: ["#ffffff", "#f2691c", "#7a72ce"],
    accents: ["#f2691c", "#141414", "#6a5fc8", "#2a6fb0", "#2e7d57"],
    palette: [["Orange", "#e8631a"], ["Violet", "#6a5fc8"], ["Blue", "#2a6fb0"], ["Green", "#2e8a5a"], ["Red", "#c8352b"], ["Yellow", "#c09a10"], ["Teal", "#1f8a8a"], ["Pink", "#c4509a"], ["Brown", "#8a5a3a"], ["Grey", "#6a6a7a"]],
    secondaries: ["#6a5fc8", "#2a6fb0", "#2e8a5a", "#c8352b"],
    options: [MODE, ...TEXT("literata", "dmsans", "dmsans")],
  },
  {
    // a clear faceted ballpoint: frosted plastic, the barrel's facets, the blue cap, blue ink
    id: "cristallo",
    name: "Cristallo",
    pitch: "A clear ballpoint pen: frosted bars with the barrel's facets, hexagon icons, a round blue cap, your words in blue ink.",
    swatch: ["#fbfcfe", "#e8effb", "#1f4fd6"],
    accents: ["#1f4fd6", "#14213f", "#c8352b", "#1f8a5a", "#6a4fc8"],
    palette: [["Cap blue", "#1f4fd6"], ["Red ink", "#c8352b"], ["Green ink", "#1f8a5a"], ["Violet ink", "#6a4fc8"], ["Sky", "#2a8ac8"], ["Orange", "#d4741c"], ["Teal", "#1f8a8a"], ["Pink", "#c4509a"], ["Olive", "#7a7f2e"], ["Graphite", "#5a6478"]],
    secondaries: ["#c8352b", "#1f8a5a", "#6a4fc8", "#d4741c"],
    options: [MODE, ...TEXT("plex", "plex", "plex")],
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

/** A steady number from a path, a colour per work. */
export function hueOf(path: string, n = 6): number {
  let h = 0;
  for (const ch of path) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % n;
}

/** The open look's own colours (Taccuino's when unknown). */
export function lookPalette(id: string | undefined): [string, string][] {
  return (LOOKS.find((l) => l.id === id) ?? LOOKS[0]).palette;
}
/** The first of the look's colours no tag uses yet, for a new tag (then none: he picks). */
export function nextPaletteColour(id: string | undefined, used: string[]): string {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  return lookPalette(id).find(([, c]) => !taken.has(c.toLowerCase()))?.[1] ?? "";
}
