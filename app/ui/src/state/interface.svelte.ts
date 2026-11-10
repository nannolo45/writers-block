// His arrangement of the interface that follows him to every device (APP_DESIGN, section 6): the buttons of the
// note header, on the laptop and on the phone. Kept in the vault as `_app/interface.md` (the usual shape: one line,
// then one JSON block), so the sync carries it; a sync merges it by fields. The file list's toolbar stays in
// File Organizer's own file, where Obsidian reads it too.
import { readDataBlock, writeDataFile, type Change } from "@wb/core";
import { ws } from "./workspace.svelte";

export const INTERFACE = "_app/interface.md";
/** At most this many header buttons: the phone's header never breaks (File Organizer's rule). */
export const HEADER_MAX = { laptop: 8, phone: 4 };

export interface InterfaceData {
  header: { laptop: string[]; phone: string[] };
}
const DEFAULT: InterfaceData = { header: { laptop: [], phone: [] } };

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

  private save() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(async () => {
      this.timer = null;
      const p = ws.platform;
      if (!p) return;
      const text = writeDataFile("Your arrangement of Writer’s Block's buttons (the note header). Change it in the app: Settings › Buttons.", $state.snapshot(this.data));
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
  } catch {
    // unreadable: the defaults, and the file is left as it is until he changes something
  }
  return out;
}

export const iface = new InterfaceState();
