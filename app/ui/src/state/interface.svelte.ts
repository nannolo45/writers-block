// His arrangement of the interface that follows him to every device (APP_DESIGN, section 6): the buttons of the
// note header, on the laptop and on the phone, and the toolbar above the phone's keyboard (Phase 8). Kept in the vault as `_app/interface.md` (the usual shape: one line,
// then one JSON block), so the sync carries it; a sync merges it by fields. The file list's toolbar stays in
// File Organizer's own file, where Obsidian reads it too.
import { readDataBlock, writeDataFile, type Change } from "@wb/core";
import { ws } from "./workspace.svelte";

export const INTERFACE = "_app/interface.md";
/** At most this many header buttons: the phone's header never breaks (File Organizer's rule). */
export const HEADER_MAX = { laptop: 8, phone: 4 };

/** The toolbar above the phone's keyboard as it starts: the formatting buttons, Make block (shown only in a story),
 *  undo and redo. Commands that don't apply at the moment are left out of the bar. */
export const KEYBOARD_DEFAULT = ["view.text", "format.bold", "format.italic", "note.comment", "format.heading", "format.list", "format.link", "work.makeBlock", "edit.undo", "edit.redo"];

/** 0.30.0: a font he added (Settings › Look › Text › Add a font): a file kept in the vault's `_app/fonts/` (so every
 *  device has it), or a font installed on the device, by its name. */
export interface MyFont {
  id: string;
  name: string;
  file?: string;
  /** 0.30.0: a font downloaded by name: its files, one per style, weight and alphabet. */
  files?: { file: string; style: string; weight: string; range?: string }[];
}

export interface InterfaceData {
  header: { laptop: string[]; phone: string[] };
  keyboard: string[];
  fonts: MyFont[];
  /** Buttons a newer version put in his toolbar once (he can take them out again). */
  added: string[];
}
const DEFAULT: InterfaceData = { header: { laptop: [], phone: [] }, keyboard: [...KEYBOARD_DEFAULT], fonts: [], added: ["view.text", "note.comment"] };
/** 0.30.0: Text tools (Aa) goes first in the toolbar above the keyboard, once, also for an arrangement made before. */
const NEW_KEYS = ["view.text", "note.comment"];

class InterfaceState {
  data: InterfaceData = $state(structuredClone(DEFAULT));
  private raw: string | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;

  async load() {
    const p = ws.platform;
    if (!p) return;
    const text = await p.read(INTERFACE).catch(() => null);
    this.raw = text;
    this.data = parse(text);
  }

  changed(c: Change) {
    if (c.path !== INTERFACE || c.type === "deleted") return;
    void ws.platform?.read(INTERFACE).then((text) => {
      if (text === null || text === this.raw) return; // our own write
      this.raw = text;
      this.data = parse(text);
    });
  }

  setHeader(where: "laptop" | "phone", ids: string[]) {
    this.data.header[where] = ids.slice(0, HEADER_MAX[where]);
    this.save();
  }

  setFonts(fonts: MyFont[]) {
    this.data.fonts = fonts;
    this.save();
  }

  setKeyboard(ids: string[]) {
    this.data.keyboard = [...new Set(ids)];
    this.save();
  }

  private save() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      this.timer = null;
      const p = ws.platform;
      if (!p) return;
      const text = writeDataFile("Your arrangement of Writer’s Block's buttons (the note header, the toolbar above the phone's keyboard). Change it in the app: Settings › Buttons.", $state.snapshot(this.data));
      this.raw = text;
      await p.mkdir("_app").catch(() => {});
      await p.write(INTERFACE, text);
    }, 300);
  }
}

function parse(text: string | null): InterfaceData {
  const out = structuredClone(DEFAULT);
  if (!text) return out;
  try {
    const d = readDataBlock(text) as Partial<InterfaceData> | null;
    const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    if (d?.header) {
      out.header.laptop = ids(d.header.laptop).slice(0, HEADER_MAX.laptop);
      out.header.phone = ids(d.header.phone).slice(0, HEADER_MAX.phone);
    }
    if (Array.isArray(d?.keyboard)) out.keyboard = ids(d.keyboard);
    out.added = ids(d?.added);
    for (const k of NEW_KEYS)
      if (!out.added.includes(k)) {
        // 0.36.1 (his ask): Comment goes in once, after Italic (in sight, not under More), else at the end
        if (!out.keyboard.includes(k)) {
          const at = k === "note.comment" ? out.keyboard.indexOf("format.italic") : -1;
          if (k === "view.text") out.keyboard.unshift(k);
          else if (at >= 0) out.keyboard.splice(at + 1, 0, k);
          else out.keyboard.push(k);
        }
        out.added.push(k);
      }
    if (Array.isArray(d?.fonts))
      out.fonts = d.fonts.filter((f): f is MyFont => !!f && typeof f.id === "string" && typeof f.name === "string" && (f.file === undefined || typeof f.file === "string") && (f.files === undefined || Array.isArray(f.files)));
  } catch {
    // unreadable: the defaults, and the file is left as it is until he changes something
  }
  return out;
}

export const iface = new InterfaceState();
