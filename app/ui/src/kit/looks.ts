// Looks: whole design languages he can switch between inside the app. 0.43.0 (20 Dec 2026, his pick of round 3 of the
// mockups, "Writing looks, round 3: clean, cozy, analog", with the softer accents he asked for): Lampada (a warm study
// at night), Pagina (the printed page), Schedario (the card catalogue), Grafite (pencil on drawing paper) and Taccuino
// (the black notebook, reworked) replace 0.42.0's Taccuino, Rossa, Stilografica, Quadretti and Cristallo. His rules
// for them: clean but cozy and analog; two or three soft colours per look (pastel or faded accents, folders in the same
// ink as everything); no decoration over or behind the words; the type and the bars carry the look. They share one
// grammar (five type roles, a 20 px phone margin, 44 px controls, three corner sizes each). Each look has light and
// dark and its own settings, kept per look on this device.
//
// A look is CSS only (kit/looks.css): App.svelte puts `data-look` and one `data-<option>` per setting on the page's
// root, and the accent as `--accent`. Nothing about how the app works changes with the look.
import { parseColor, readable } from "./contrast";

export type LookId = "lampada" | "pagina" | "schedario" | "grafite" | "taccuino";

/** The looks before 0.43.0, and the look each one moves to (settings.svelte.ts, on loading): 0.42.0's five, and the
 *  ones before them. Taccuino keeps its id. */
export const OLD_LOOKS: Record<string, LookId> = {
  rossa: "lampada", stilo: "pagina", quadretti: "schedario", cristallo: "grafite",
  classic: "taccuino", rivista: "pagina", lettera: "schedario", fiume: "grafite", pop: "lampada",
};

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
  ["plexserif", "IBM Plex Serif", '"IBM Plex Serif", Georgia, serif'],
  ["plexmono", "IBM Plex Mono", '"IBM Plex Mono", ui-monospace, monospace'],
  ["instrument", "Instrument Serif", '"Instrument Serif", Georgia, serif'],
  ["spectral", "Spectral", '"Spectral", Georgia, serif'],
  ["geist", "Geist", '"Geist Variable", "Geist", system-ui, sans-serif'],
  ["mono", "Mono", 'ui-monospace, "Cascadia Mono", "JetBrains Mono", Menlo, "DejaVu Sans Mono", monospace'],
];
/** 0.45.0: how much bigger each font is drawn so it reads about as big as a plain sans at the same size: its small
 *  letters' height (x-height, a share of the size) brought up towards 0.48, never shrunk, at most +18%. Fonts not
 *  listed (his own) stay as they are. */
const XH: Record<string, number> = {
  literata: 0.47, sourceserif: 0.475, fraunces: 0.48, newsreader: 0.44, cormorant: 0.4, garamond: 0.405, plexserif: 0.516,
  instrument: 0.43, spectral: 0.43, courier: 0.43, elite: 0.45, jost: 0.465,
};
export const fontLift = (id: string): number => Math.round(Math.min(1.18, Math.max(1, 0.48 / (XH[id] ?? 0.48))) * 100) / 100;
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
    // a warm study at night: lamp-lit paper, soft tiles, one pastel clay accent
    id: "lampada",
    name: "Lampada",
    pitch: "A warm study at night: paper the colour of a lamp-lit page, soft rounded tiles, one pastel clay accent.",
    swatch: ["#f5efe4", "#ede5d6", "#c49a84"],
    accents: ["#c49a84", "#9fa88f", "#9b9db3", "#b99a8f", "#ad9f7c"],
    palette: [["Clay", "#b0866f"], ["Sage", "#8c9a7d"], ["Dusk", "#8a8ea8"], ["Rose", "#b08a8a"], ["Wheat", "#ab9468"], ["Moss", "#7f8a62"], ["Plum", "#957a92"], ["Sea", "#78978f"], ["Rust", "#ad7d62"], ["Stone", "#8e877c"]],
    secondaries: ["#8c9a7d", "#8a8ea8", "#ab9468", "#957a92"],
    options: [MODE, ...TEXT("literata", "fraunces", "figtree")],
  },
  {
    // the printed page: type does the work, small capitals, a muted rose-brown for what is open
    id: "pagina",
    name: "Pagina",
    pitch: "The printed page: no boxes or bars, small capitals for moving around, a muted rose-brown for what is open.",
    swatch: ["#fbf7ef", "#1e1a15", "#8e5f54"],
    accents: ["#8e5f54", "#6b7560", "#64708a", "#7d6a85", "#8a7a52"],
    palette: [["Rose-brown", "#9a6c60"], ["Sage", "#7a876b"], ["Slate", "#6f7a90"], ["Heather", "#8a7790"], ["Ochre", "#a08a58"], ["Olive", "#7c7d58"], ["Teal", "#5f8580"], ["Rust", "#a3735a"], ["Rose", "#a07a80"], ["Stone", "#857d72"]],
    secondaries: ["#6b7560", "#64708a", "#8a7a52", "#7d6a85"],
    options: [MODE, ...TEXT("garamond", "garamond", "garamond")],
  },
  {
    // the card catalogue: a manila drawer, folder tabs, index cards with a faded heading line
    id: "schedario",
    name: "Schedario",
    pitch: "The card catalogue: manila folder tabs, the open one joined to the card below, a faded brick line under headings.",
    swatch: ["#fbf8ef", "#e3d6b6", "#b07d6e"],
    accents: ["#b07d6e", "#8a9a84", "#8590a8", "#a08aa3", "#b39d6a"],
    palette: [["Brick", "#a8786a"], ["Sage", "#7f8f78"], ["Ink", "#6f7d98"], ["Heather", "#8f7c95"], ["Manila", "#a8925f"], ["Moss", "#7d855c"], ["Teal", "#66908a"], ["Rust", "#ad7a5c"], ["Rose", "#a8808a"], ["Graphite", "#7f7a72"]],
    secondaries: ["#7f8f78", "#7a86a0", "#a8925f", "#96809a"],
    options: [MODE, ...TEXT("sourceserif", "plexserif", "plex")],
  },
  {
    // pencil on drawing paper: greys only, a pale sage highlighter for what is open, a tall display serif
    id: "grafite",
    name: "Grafite",
    pitch: "Pencil on drawing paper: shades of graphite, a pale sage highlighter for what is open, a tall display serif.",
    swatch: ["#f2f1ed", "#343432", "#9fb293"],
    accents: ["#8ea383", "#7f7e78", "#8e95a8", "#a8928a", "#a39a78"],
    palette: [["Sage", "#88a07c"], ["Graphite", "#77766f"], ["Steel", "#7f8aa0"], ["Clay", "#a8897c"], ["Straw", "#a39670"], ["Moss", "#7d8a66"], ["Lilac", "#958aa3"], ["Sea", "#72958f"], ["Rust", "#a37f68"], ["Rose", "#a3858d"]],
    secondaries: ["#7f8aa0", "#a8897c", "#a39670", "#958aa3"],
    options: [MODE, ...TEXT("spectral", "instrument", "geist")],
  },
  {
    // the black notebook, reworked by the new rules: a soft charcoal cover round an ivory page, a pale taupe
    id: "taccuino",
    name: "Taccuino",
    pitch: "The black notebook, softened: a charcoal cover round an ivory page, italic serif titles, a pale taupe accent.",
    swatch: ["#f4eddf", "#3a3632", "#a89884"],
    accents: ["#a89884", "#8f9a86", "#8c92a6", "#a88f8f", "#a89c76"],
    palette: [["Taupe", "#9c8c78"], ["Sage", "#8a9781"], ["Dusk", "#858ca3"], ["Rose", "#a68a8a"], ["Wheat", "#a6956c"], ["Moss", "#7e8a66"], ["Plum", "#927c90"], ["Sea", "#77948e"], ["Rust", "#a67f68"], ["Slate", "#7e858f"]],
    secondaries: ["#8f9a86", "#8c92a6", "#a89c76", "#927c90"],
    options: [MODE, ...TEXT("newsreader", "newsreader", "figtree")],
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

/** The open look's own colours (Lampada's when unknown). */
export function lookPalette(id: string | undefined): [string, string][] {
  return (LOOKS.find((l) => l.id === id) ?? LOOKS[0]).palette;
}
/** The first of the look's colours no tag uses yet, for a new tag (then none: he picks). */
export function nextPaletteColour(id: string | undefined, used: string[]): string {
  const taken = new Set(used.map((c) => c.toLowerCase()));
  return lookPalette(id).find(([, c]) => !taken.has(c.toLowerCase()))?.[1] ?? "";
}
