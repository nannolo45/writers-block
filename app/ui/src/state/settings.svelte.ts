// This device's settings: kept on the device (Rust writes settings.json in the app's own folder), not in the vault,
// so the laptop and the phone can each have their own text size and theme.
import { host } from "../host";
import { isPhone } from "../device";
import { OLD_LOOKS } from "../kit/looks";
import type { Kind, QuoteStyle, Today } from "@wb/core";

export type Theme = "system" | "paper" | "evening" | "night";
export type LineWidth = "narrow" | "medium" | "wide" | "full";
export type Font = "serif" | "sans" | "mono";
export type Mode = "live" | "source";

export type TileLayout = "columns" | "rows" | "grid";
export interface TilesSaved {
  files: string[];
  layout: TileLayout;
  folded: string[];
  /** Link groups for scrolling together: a path (or "@main", the main note) → its group's number. */
  groups: Record<string, number>;
}

export interface Settings {
  vault: string | null;
  /** The look (kit/looks.ts): Classic (the themes below), Fiume, Rivista or Studio Pop. */
  look: string;
  /** Each look's own settings on this device (accent, light or dark, layout choices), by look. */
  lookPrefs: Record<string, Record<string, string>>;
  /** Laptop app: the window's own buttons (close, minimise, maximise) from the system, or the app's on the left or
   *  the right of its top bar (0.24.1). */
  windowButtons: "system" | "left" | "right";
  theme: Theme;
  textSize: number;
  lineWidth: LineWidth;
  font: Font;
  /** How notes open: live preview (Markdown marks hidden away from the cursor) or source (every mark shown). */
  mode: Mode;
  /** Days the local history keeps old texts. */
  keepDays: number;
  /** Open notes, in order, and the one shown. */
  tabs: string[];
  active: string | null;
  /** Folders open in the file list. */
  expanded: string[];
  /** Laptop: the file list beside the note. */
  sidebar: boolean;
  /** The views (Folders, his views, Search, Submissions…) in his order (0.26): the first `served` are a tap away on
   *  the phone; on the laptop Ctrl+1–9 follow the switcher's list. Ids not in it go last, in the default order. */
  viewOrder: string[];
  served: number;
  /** 0.26.2: the genre tags an earlier version wrote wrongly were repaired once. */
  tagKindsFixed: boolean;
  /** 0.27.1: the laptop's column widths in px, dragged or set with the arrow keys (0: the look's own). */
  colFiles: number;
  colSide: number;
  /** 0.27.2: more panels open beside the first on the laptop (their names: versions, comments…) and their width. */
  extraPanels: string[];
  colExtra: number;
  /** Focus mode: dim all but the paragraph or sentence being written. */
  focusDim: "off" | "paragraph" | "sentence";
  /** Keep the line being written in the middle of the screen. */
  typewriter: boolean;
  /** The app's own spelling check (Rust, wb-spell), and the languages it checks. */
  spelling: boolean;
  languages: string[];
  /** Words shorter than this are not checked; words in capitals or mixed case (iPhone) are left alone. */
  minLength: number;
  skipCaps: boolean;
  skipMixed: boolean;
  /** What "Check my note" looks for. */
  checks: Kind[];
  /** 0.28.0: Check shows one finding at a time (false) or all of them in a list (true). */
  checkAll: boolean;
  /** 0.28.0: the Library's "Today and next" column: its blocks in his order, and the ones hidden. */
  todayOrder: string[];
  /** 0.34.0 (his ask): the Library's sections, in his order, and the ones he took away. */
  libraryOrder: string[];
  libraryHidden: string[];
  /** 0.28.3: the phone's panel bar, in his order (long press and drag). */
  panelOrder: string[];
  /** 0.29.2: the bottom bars' look on the phone: the open item tinted (quiet) or filled with the accent (bold). */
  bars: "quiet" | "bold";
  /** 0.29.3: the bottom bars (views, panels) as items side by side ("tabs") or one big button for the open one ("one"). */
  barLayout: "tabs" | "one";
  /** 0.36.2 (his ask: where do I change how many are shown?): the panel tabs shown at once, side by side, on the
   *  phone and the laptop (0: as many as fit); the rest wait under More. */
  panelTabs: number;
  todayHidden: string[];
  /** 0.30.0: the size of the whole interface in percent (0: Auto, fitted to the screen). The laptop zooms the window;
   *  the phone scales the page. */
  uiScale: number;
  /** 0.45.0: the size of the text in menus, lists and labels, in percent (Settings › Look › Text and size). */
  menuText: number;
  /** 0.45.2: where the slim Folders toolbar sits: a row on top, or a column on the left or right of the list. */
  filesBar: "top" | "left" | "right";
  /** 0.37.0: the note's zoom in percent (100: the text size as chosen), from Ctrl+scroll, a pinch or Ctrl+Alt+=/-/0. */
  noteZoom: number;
  /** 0.30.0: weight (300–700, 0: the look's own) and italic of each font: "write", "headline", "ui". */
  fontStyle: Record<string, { w: number; i: boolean }>;
  /** 0.30.0: the colour of ==highlighted== text ("" : the look's own). */
  highlight: string;
  /** Quotes, dashes and ellipses while typing. */
  typography: boolean;
  /** Italian quotes: « » or “ ”. */
  quotesIt: QuoteStyle;
  /** Words to write each day (0: no goal). */
  dailyGoal: number;
  /** Words written today, per note (Today in core/writing/goals). */
  today: Today;
  /** Spelling settings taken over from Obsidian's Spelling and Dictionary, once. */
  spellAdopted: boolean;
  /** The story open last (its folder, or its note for a short story or a poem). */
  story: string | null;
  /** Story Planner's choices on this device: the manuscript beside Edit, where the story bar sits, the time line,
   *  the versions display, crossed-out text struck or folded. */
  storyUi: StoryUi;
  /** The order of the screens on the phone (Settings › Screens): a note's row and a story's row. */
  noteRow: string[];
  /** The Library's Inbox (Phase 8): the folder where quick notes and what other apps share go. */
  inbox: string;
  /** Before 0.10: one row for a story; replaced by a row per mode (`modeRows`). Kept so nothing he set is lost. */
  storyRow: string[];
  /** The phone's row in each mode of a work (Phase 4C, decision 2): at most four screens. */
  modeRows: Record<string, string[]>;
  /** Poem mode: line numbers, syllables per line, rhymes (also on for every note of a poem story). */
  poemMode: boolean;
  /** The binder on the phone shown as a table (status, words and synopsis per chapter) instead of a list. */
  binderTable: boolean;
  /** Notes tiled beside the main note (Notes tiling, rebuilt): which, how laid out, folded, scrolling linked. */
  tiles: TilesSaved;
  /** Tile layouts he saved by name. */
  tileLayouts: { name: string; files: string[]; layout: TileLayout }[];
  /** A novel's versions keep only the chapters that changed (off while Obsidian still opens the vault). */
  storyChangedOnly: boolean;
  /** File Organizer's own settings on this device (its `data.json` in Obsidian), taken over once. */
  fo: FoSettings;
  foAdopted: boolean;
  /** His own shortcuts (Settings › Shortcuts), by command id; "" means none. Missing: the command's default. */
  shortcuts: Record<string, string>;
  /** The work open last (Phase 4C), and what he was doing with it. */
  work: string | null;
  workMode: string;
  /** Where the laptop opened last: the Library or a note. */
  centre: "library" | "note";
  /** Renaming or moving a note rewrites the links to it (Phase 5). */
  updateLinks: boolean;
  /** 0.44.0: a note opened from Files, the Library or a link gets a tab of its own (off: it takes the open tab's place). */
  newTabs: boolean;
  /** Where pasted and dropped pictures go: a folder from the vault's top ("" = beside the note). */
  attachments: string;
  /** The story bible: names of its people and places marked faintly in the text, with a card (off by default). */
  markNames: boolean;
  /** His name on comments and versions (Note Comments' and Note Versions' "Your name", taken over once). */
  author: string;
  /** 0.39.0: look for a newer release on GitHub when the app opens (Settings › General › App, Updates). */
  updateCheck: boolean;
  /** 0.41.0: the tour of the app was offered on this device (after the first setup, or once to an older install). */
  tourSeen: boolean;
  commentsAdopted: boolean;
  /** Comments: show only open ones, or all (resolved ones faded). */
  commentFilter: "open" | "all";
  /** Automatic versions: when a note is changed after a pause this long (hours), the text from before is kept. */
  autoVersions: boolean;
  autoGapHours: number;
  /** Export as…: the vault folder exports go to, the last format, and whether comments go with them. */
  exportFolder: string;
  exportFormat: "docx" | "pdf" | "md";
  exportComments: boolean;
  exportResolved: boolean;
  /** Compile…: the last format and page size chosen. */
  compileFormat: "pdf" | "epub" | "docx" | "md";
  compileSize: "a5" | "pocket" | "us-trade" | "a4" | "letter";
}

/** What a row of the file list shows beside the name (File Organizer's "Show info"). */
export interface RowInfo {
  tags: boolean; // the tag pills
  star: boolean; // the ★
  note: boolean; // in Recent views: when, and where
  folder: boolean; // the folder, in filtered lists and under "Starred"
  modified: boolean; // when a note was last changed
  wrap: boolean; // long names, tags and the rest wrap onto more lines instead of being cut with …
}
export interface FoSettings {
  rowInfo: RowInfo;
  /** Pixels per level of folders. */
  indent: number;
  /** A small label beside folders that sort themselves ("Edited ↓"). */
  sortLabels: boolean;
  /** A short name under each tab icon above the list. */
  tabNames: boolean;
  /** 0.26.2: what a folder's tag passes to what is inside, unless the tag says otherwise. */
  tagsPass: "none" | "direct" | "all";
  /** 0.28.0: the file list as rows (a tree) or as a grid of tiles, one folder at a time. */
  layout: "list" | "grid";
  /** What counts as a note being modified, for sorting ("edit", "open", "comment", "version"). */
  modifiedRules: { kind: "open" | "edit" | "comment" | "version"; join: "and" | "or" }[];
}
export const FO_DEFAULTS: FoSettings = {
  rowInfo: { tags: true, star: true, note: true, folder: false, modified: false, wrap: true },
  indent: 24,
  sortLabels: true,
  tabNames: true,
  tagsPass: "all",
  layout: "list",
  modifiedRules: [{ kind: "edit", join: "or" }],
};

export interface StoryUi {
  showMs: boolean;
  lane: "top" | "side";
  tl: "line" | "tracks" | "chart";
  vui: "list" | "strip";
  fold: boolean;
  /** The Board: the story bar (Line) or columns (Phase 6B), and how the columns are grouped. */
  layout?: "line" | "columns";
  groupBy?: "beat" | "act" | "plotline" | "chapter";
}
export const NOTE_ROW = ["files", "note", "panels"];
export const STORY_ROW = ["files", "plan", "map", "manuscript", "board", "revision", "versions", "panels"];
export const MODE_ROWS: Record<string, string[]> = {
  plan: ["binder", "plan", "map", "panels"],
  write: ["binder", "note", "panels"],
  edit: ["binder", "manuscript", "pane", "panels"],
  order: ["binder", "order", "panels"],
  submit: ["binder", "note", "submissions"],
  publish: ["binder", "book", "booksettings"],
};

export const DEFAULTS: Settings = {
  vault: null,
  look: "lampada",
  lookPrefs: {},
  windowButtons: "system",
  theme: "system",
  textSize: isPhone ? 17 : 18,
  lineWidth: "medium",
  font: "serif",
  mode: "live",
  keepDays: 30,
  tabs: [],
  active: null,
  expanded: [],
  sidebar: true,
  viewOrder: [],
  served: 4,
  tagKindsFixed: false,
  colFiles: 0,
  colSide: 0,
  extraPanels: [],
  colExtra: 0,
  focusDim: "paragraph",
  typewriter: false,
  spelling: true,
  languages: ["en", "it"],
  minLength: 2,
  skipCaps: true,
  skipMixed: true,
  checks: ["spelling", "repeat", "forms", "tense", "spacing"],
  checkAll: false,
  todayOrder: [],
  libraryOrder: [],
  libraryHidden: [],
  panelOrder: [],
  bars: "quiet",
  barLayout: "tabs",
  panelTabs: 0,
  todayHidden: [],
  uiScale: 0,
  menuText: 110,
  filesBar: "top",
  noteZoom: 100,
  fontStyle: {},
  highlight: "",
  typography: true,
  quotesIt: "guillemets",
  dailyGoal: 0,
  today: { day: "", start: {}, now: {} },
  spellAdopted: false,
  story: null,
  storyUi: { showMs: true, lane: "top", tl: "line", vui: "list", fold: false },
  noteRow: NOTE_ROW,
  inbox: "Inbox",
  storyRow: STORY_ROW,
  modeRows: structuredClone(MODE_ROWS),
  poemMode: false,
  binderTable: false,
  tiles: { files: [], layout: typeof document !== "undefined" && document.body?.classList.contains("is-mobile") ? "rows" : "columns", folded: [], groups: {} },
  tileLayouts: [],
  storyChangedOnly: false,
  fo: structuredClone(FO_DEFAULTS),
  foAdopted: false,
  shortcuts: {},
  work: null,
  workMode: "write",
  centre: "note",
  updateLinks: true,
  newTabs: false,
  attachments: "Attachments",
  markNames: false,
  author: "",
  updateCheck: true,
  tourSeen: false,
  commentsAdopted: false,
  commentFilter: "all",
  autoVersions: true,
  autoGapHours: 24,
  exportFolder: "Exports",
  exportFormat: "docx",
  exportComments: true,
  exportResolved: false,
  compileFormat: "pdf",
  compileSize: "a5",
};

export const settings: Settings = $state({ ...DEFAULTS });

let loaded = false;
let timer: ReturnType<typeof setTimeout> | null = null;

export async function loadSettings() {
  try {
    const raw = JSON.parse(await host.settingsRead()) as Partial<Settings>;
    for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      const v = raw[k];
      const ok =
        k === "vault" || k === "active" || k === "story"
          ? v === null || typeof v === "string"
          : v !== undefined && typeof v === typeof DEFAULTS[k] && Array.isArray(v) === Array.isArray(DEFAULTS[k]);
      if (ok) (settings as unknown as Record<string, unknown>)[k] = v;
    }
    settings.storyUi = { ...DEFAULTS.storyUi, ...settings.storyUi };
    settings.tiles = { ...structuredClone(DEFAULTS.tiles), ...settings.tiles };
    // The themes of 0.8 and before: Light and Sepia are Paper now, Dark is Night (his choice is kept, renamed).
    const oldTheme = (raw as { theme?: string }).theme;
    if (oldTheme === "light" || oldTheme === "sepia") settings.theme = "paper";
    else if (oldTheme === "dark") settings.theme = "night";
    // 0.42.0: the five looks of before are gone; each moves to the new look nearest to it (kit/looks.ts), keeping
    // light or dark (Classic's Paper, Evening and Night as the new look's Light or Dark).
    if (OLD_LOOKS[settings.look]) {
      const was = settings.look;
      const to = OLD_LOOKS[was];
      const mode = was === "classic" ? (settings.theme === "system" ? "system" : settings.theme === "paper" ? "light" : "dark") : (settings.lookPrefs?.[was]?.mode ?? "system");
      settings.look = to;
      if (!settings.lookPrefs?.[to]) settings.lookPrefs = { ...settings.lookPrefs, [to]: { mode } };
    }
    // 0.43.0: Taccuino was reworked with soft colours; 0.42.0's black, ribbon red and inks no longer suit it
    const tp = settings.lookPrefs?.taccuino;
    if (tp && ["#2b2724", "#7a2e24", "#2f4b6e", "#4d5b3a", "#8a6a2f"].includes((tp.accent ?? "").toLowerCase())) delete tp.accent;
    if (tp && ["#7a2e24", "#2f4b6e", "#5d6b3e", "#8a6a2f"].includes((tp.accent2 ?? "").toLowerCase())) delete tp.accent2;
    settings.fo = { ...structuredClone(FO_DEFAULTS), ...settings.fo, rowInfo: { ...FO_DEFAULTS.rowInfo, ...settings.fo?.rowInfo } };
    // 0.30.0 (his note: a note inside a folder did not look inside it): the old default step of 18px becomes 24, so a
    // note's icon sits under its folder's name.
    if (settings.fo.indent === 18) settings.fo.indent = 24;
    // A row always holds every screen once (a newer version may add one).
    const fix = (row: string[], all: string[]) => [...row.filter((x, i) => all.includes(x) && row.indexOf(x) === i), ...all.filter((x) => !row.includes(x))];
    settings.noteRow = fix(settings.noteRow, NOTE_ROW);
    settings.storyRow = fix(settings.storyRow, STORY_ROW);
    settings.modeRows = Object.fromEntries(Object.entries(MODE_ROWS).map(([m, row]) => [m, fix(settings.modeRows?.[m] ?? row, row)]));
  } catch {
    // A broken settings file: start from the defaults (the vault is not touched).
  }
  loaded = true;
}

/** Saves a moment after the last change. */
export function saveSettings() {
  if (!loaded) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void host.settingsWrite(JSON.stringify($state.snapshot(settings)));
  }, 300);
}

/** Saves now (closing the app, leaving it on the phone). */
export async function saveSettingsNow() {
  if (!loaded) return;
  if (timer) clearTimeout(timer);
  timer = null;
  await host.settingsWrite(JSON.stringify($state.snapshot(settings)));
}

/** 0.34.0: the Library's sections, in the usual order. Inbox, This week and Everything else are the phone's: on the
 *  laptop they are in the right column. */
export const LIBRARY_SECTIONS: { id: string; name: string; icon: string; phone?: boolean }[] = [
  { id: "recent", name: "Pick up where you left off", icon: "clock" },
  { id: "inbox", name: "Inbox", icon: "inbox", phone: true },
  { id: "works", name: "Your works", icon: "library" },
  { id: "board", name: "Note Board", icon: "layout-dashboard" },
  { id: "world", name: "Out in the world", icon: "send" },
  { id: "week", name: "This week", icon: "bar-chart-3", phone: true },
  { id: "files", name: "Everything else", icon: "folder", phone: true },
];
export function libraryOrder(): string[] {
  const known = LIBRARY_SECTIONS.map((b) => b.id);
  const mine = (settings.libraryOrder ?? []).filter((id) => known.includes(id));
  return [...mine, ...known.filter((id) => !mine.includes(id))];
}
/** Moves a section before another (null: to the end), keeping the rest of his order. */
export function moveLibrarySection(id: string, before: string | null) {
  const o = libraryOrder().filter((x) => x !== id);
  const at = before ? o.indexOf(before) : -1;
  o.splice(at < 0 ? o.length : at, 0, id);
  settings.libraryOrder = o;
  saveSettings();
}

/** 0.28.0: the blocks of "Today and next", in the usual order. */
export const TODAY_BLOCKS: { id: string; name: string; icon: string }[] = [
  { id: "words", name: "Words today", icon: "pen-line" },
  { id: "waiting", name: "Waiting to hear", icon: "send" },
  { id: "longest", name: "Longest wait", icon: "clock" },
  { id: "inbox", name: "Inbox", icon: "inbox" },
  { id: "week", name: "This week", icon: "bar-chart-3" },
  { id: "streak", name: "Days in a row", icon: "flame" },
  { id: "heat", name: "The last twelve weeks", icon: "grid" },
];
/** His order, with any block he has not placed yet at its usual place at the end. */
export function todayOrder(): string[] {
  const known = TODAY_BLOCKS.map((b) => b.id);
  const mine = (settings.todayOrder ?? []).filter((id) => known.includes(id));
  return [...mine, ...known.filter((id) => !mine.includes(id))];
}
