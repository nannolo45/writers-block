// 0.37.0 (his ask): the official name of each part of the app, shown in Settings › General › Parts of the app with
// pictures, and the names every label, menu, hint, shortcut and doc must use (docs/NAMES.md says the same).
// The pictures and the spots on them come from scripts/parts-shots.mjs (rerun it after a layout change); a part's
// `id` is its spot there.
import laptop from "../assets/parts/laptop.jpg";
import phoneFiles from "../assets/parts/phone-files.jpg";
import phoneNote from "../assets/parts/phone-note.jpg";
import phonePanels from "../assets/parts/phone-panels.jpg";
import spots from "../assets/parts/parts.json";

export type Part = { id: string; name: string; what: string; key?: string };

/** Every part, by its id; the same name on the laptop and the phone wherever the part is on both. */
export const PARTS: Record<string, Part> = {
  topbar: { id: "topbar", name: "Top bar", what: "Back and forward, the Library tab, the note tabs, your buttons, Settings and the More menu." },
  librarytab: { id: "librarytab", name: "Library tab", what: "The first tab: the Library, your works and what is next.", key: "go.library" },
  notetabs: { id: "notetabs", name: "Note tabs", what: "One per open note. + opens another; drag to move one, right click for more. On the phone, the number in the note's Header.", key: "go.newTab" },
  screenrow: { id: "screenrow", name: "Screen row", what: "The screens you swipe between: Library, Files, Note, Panels (or a work's stages), then the app button (W)." },
  header: { id: "header", name: "Header", what: "The top of a screen: where you are and its own buttons (on the phone, sync, Settings and the More menu end the Screen row)." },
  files: { id: "files", name: "Files", what: "Your notes and folders, shown through a view. Folders is the view of everything.", key: "view.files" },
  views: { id: "views", name: "View switcher", what: "Changes the view shown in Files: Folders, Search, Submissions, your own views.", key: "go.views" },
  viewsbar: { id: "viewsbar", name: "Views bar", what: "The views at the bottom of Files; Views has the rest." },
  folderstb: { id: "folderstb", name: "Folders toolbar", what: "New note, new folder, filter and more, above the list." },
  note: { id: "note", name: "Note", what: "The open note, where you write." },
  texttools: { id: "texttools", name: "Text tools (Aa)", what: "Size, font, marks and highlight of the note's text.", key: "view.text" },
  keyboard: { id: "keyboard", name: "Keyboard toolbar", what: "Formatting and your buttons, above the phone's keyboard." },
  panels: { id: "panels", name: "Panels", what: "What belongs to the open note: Story, Versions, Comments, Links, Bible, Outline, Check, Today and next.", key: "view.panel" },
  paneltabs: { id: "paneltabs", name: "Panel tabs", what: "Change the panel shown. The columns button opens another beside.", key: "view.panelSwitch" },
  panelbar: { id: "panelbar", name: "Panel bar", what: "The panels at the bottom of Panels; long-press and drag to arrange." },
  status: { id: "status", name: "Status line", what: "Saved or not, words and characters, goals, sync." },
  settings: { id: "settings", name: "Settings (⚙)", what: "Everything you can change, in six sections (About last).", key: "app.settings" },
  more: { id: "more", name: "More menu (⋮, W on the phone)", what: "Laptop: quick items, then submenus. Phone: the W button, its dot the sync: Sync, Settings, Import, Tour, Every command. The note's own things are in the ⋯ on its header." },
};

export type Picture = { id: string; name: string; src: string; w: number; h: number; parts: { n: number; part: Part; x: number; y: number }[] };

type Spots = Record<string, { w: number; h: number; spots: Record<string, number[]> }>;
const S = spots as Spots;
const PICS: [string, string, string][] = [
  ["laptop", "Laptop", laptop],
  ["phone-files", "Phone: Files", phoneFiles],
  ["phone-note", "Phone: Note", phoneNote],
  ["phone-panels", "Phone: Panels", phonePanels],
];
/** The order the parts are numbered in, per device: top to bottom, left to right, as the eye goes. */
const ORDER: Record<"laptop" | "phone", string[]> = {
  laptop: ["topbar", "librarytab", "notetabs", "texttools", "settings", "more", "files", "views", "folderstb", "note", "panels", "paneltabs", "status"],
  phone: ["screenrow", "header", "settings", "more", "files", "folderstb", "viewsbar", "note", "status", "keyboard", "panels", "panelbar"],
};

/** The pictures of one device, each part numbered as in ORDER (one number per part, the same on every picture). */
export function pictures(device: "laptop" | "phone"): Picture[] {
  const order = ORDER[device];
  return PICS.filter(([id]) => (device === "laptop" ? id === "laptop" : id.startsWith("phone"))).map(([id, name, src]) => {
    const s = S[id];
    const parts = order.filter((p) => s?.spots[p]).map((p) => ({ n: order.indexOf(p) + 1, part: PARTS[p], x: s.spots[p][0], y: s.spots[p][1] }));
    return { id, name, src, w: s?.w ?? 1, h: s?.h ?? 1, parts };
  });
}
/** The numbered list of one device's parts. */
export const partsOf = (device: "laptop" | "phone") => ORDER[device].map((p, i) => ({ n: i + 1, part: PARTS[p] }));
