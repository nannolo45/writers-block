// 0.30.0 (his ask: "adding new fonts to a theme"): fonts he adds himself, beside the bundled ones. A font file is kept
// in the vault's `_app/fonts/` so the sync takes it to every device; a font installed on a device is used by its
// name. Either shows in every font list of Settings › Look › Text and of the note's Text tools.
import { iface, type MyFont } from "../state/interface.svelte";
import { ws } from "../state/workspace.svelte";
import { setMyFonts } from "./looks";

export const FONT_DIR = "_app/fonts";
const loaded = new Set<string>();

/** Registers the files of his fonts with the page (once each), and tells the font lists about them. */
export async function loadMyFonts(list: MyFont[]) {
  setMyFonts(list);
  const p = ws.platform;
  if (!p) return;
  for (const f of list) {
    for (const x of f.files ?? []) {
      if (loaded.has(x.file)) continue;
      try {
        const bytes = await p.readBytes(x.file);
        if (!bytes) continue;
        const face = new FontFace(`WB ${f.name.replace(/"/g, "")}`, bytes.slice().buffer as ArrayBuffer, { style: x.style, weight: x.weight, ...(x.range ? { unicodeRange: x.range } : {}) });
        await face.load();
        document.fonts.add(face);
        loaded.add(x.file);
      } catch {
        // a broken file: that style falls back
      }
    }
    if (!f.file || loaded.has(f.file)) continue;
    try {
      const bytes = await p.readBytes(f.file);
      if (!bytes) continue;
      const face = new FontFace(`WB ${f.name.replace(/"/g, "")}`, bytes.slice().buffer as ArrayBuffer);
      await face.load();
      document.fonts.add(face);
      loaded.add(f.file);
    } catch {
      // a broken file: the font falls back to the system's
    }
  }
}

/** Adds a font from a file chosen on the device (.ttf, .otf, .woff, .woff2). Returns its id. */
export async function addFontFile(file: File): Promise<string | null> {
  const p = ws.platform;
  if (!p) return null;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const name = file.name.replace(/\.(ttf|otf|woff2?|ttc)$/i, "").replace(/[-_]+/g, " ").trim() || "My font";
  try {
    const face = new FontFace(`WB ${name}`, bytes.slice().buffer as ArrayBuffer);
    await face.load(); // not a font: nothing is kept
    document.fonts.add(face);
  } catch {
    return null;
  }
  const safe = file.name.replace(/[\\/:*?"<>|]/g, " ");
  const path = `${FONT_DIR}/${safe}`;
  await p.writeBytes(path, bytes);
  loaded.add(path);
  const id = "my:" + safe.toLowerCase();
  iface.setFonts([...iface.data.fonts.filter((f) => f.id !== id), { id, name, file: path }]);
  setMyFonts(iface.data.fonts);
  return id;
}

/** Adds a font installed on this device, by its name. */
export function addFontByName(name: string): string | null {
  const n = name.trim();
  if (!n) return null;
  const id = "sys:" + n.toLowerCase();
  iface.setFonts([...iface.data.fonts.filter((f) => f.id !== id), { id, name: n }]);
  setMyFonts(iface.data.fonts);
  return id;
}

export function removeFont(id: string) {
  const f = iface.data.fonts.find((x) => x.id === id);
  iface.setFonts(iface.data.fonts.filter((x) => x.id !== id));
  setMyFonts(iface.data.fonts);
  if (f?.file) void ws.platform?.trash(f.file).catch(() => {});
  for (const x of f?.files ?? []) void ws.platform?.trash(x.file).catch(() => {});
}

/** Fonts to download with one tap (Google Fonts, free to use), the first ones suited to writing. */
export const SUGGESTED = ["EB Garamond", "Lora", "Crimson Pro", "Libre Baskerville", "Merriweather", "Courier Prime", "Special Elite", "IBM Plex Serif", "Cormorant Garamond", "Spectral", "Inter", "Work Sans"];

/** 0.30.0 (his ask: "a way to add fonts, ideally with a one button download"): downloads a font from Google Fonts by
 *  its name (regular, bold, italic and bold italic, Latin letters with accents), keeps its files in `_app/fonts/` so
 *  every device has it, and adds it to every font list. Returns its id, or an error to show. */
export async function downloadFont(name: string): Promise<{ id: string } | { error: string }> {
  const p = ws.platform;
  const n = name.trim().replace(/\s+/g, " ");
  if (!p || !n) return { error: "Type the font's name." };
  const fam = encodeURIComponent(n).replace(/%20/g, "+");
  let css = "";
  for (const axes of [":ital,wght@0,400;0,700;1,400;1,700", ":wght@400;700", ""]) {
    try {
      const r = await fetch(`https://fonts.googleapis.com/css2?family=${fam}${axes}`);
      if (r.ok) {
        css = await r.text();
        break;
      }
    } catch {
      return { error: "No connection to Google Fonts. Try again when you are online." };
    }
  }
  if (!css) return { error: `Google Fonts has no font called “${n}”. Check the name on fonts.google.com.` };
  const faces: { style: string; weight: string; url: string; range?: string; subset: string }[] = [];
  // Each @font-face, with the alphabet named in the comment before it when Google splits the font (only Latin kept)
  for (const m of css.matchAll(/(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g)) {
    const body = m[2];
    const url = /src:\s*url\(([^)]+)\)/.exec(body)?.[1];
    const subset = m[1] ?? "all";
    if (!url || (m[1] && subset !== "latin" && subset !== "latin-ext")) continue;
    faces.push({
      subset,
      style: /font-style:\s*(\w+)/.exec(body)?.[1] ?? "normal",
      weight: /font-weight:\s*([\d ]+)/.exec(body)?.[1]?.trim() ?? "400",
      url,
      range: /unicode-range:\s*([^;]+);/.exec(body)?.[1]?.trim(),
    });
  }
  if (!faces.length) return { error: `“${n}” has no Latin letters to download.` };
  const dir = `${FONT_DIR}/${n.replace(/[\\/:*?"<>|]/g, " ")}`;
  const files: { file: string; style: string; weight: string; range?: string }[] = [];
  for (const f of faces) {
    try {
      const bytes = new Uint8Array(await (await fetch(f.url)).arrayBuffer());
      const ext = /\.(woff2|woff|ttf|otf)(\?|$)/.exec(f.url)?.[1] ?? "woff2";
      const file = `${dir}/${f.style}-${f.weight.replace(/\s+/g, "-")}-${f.subset}.${ext}`;
      await p.writeBytes(file, bytes);
      const face = new FontFace(`WB ${n.replace(/"/g, "")}`, bytes.slice().buffer as ArrayBuffer, { style: f.style, weight: f.weight, ...(f.range ? { unicodeRange: f.range } : {}) });
      await face.load();
      document.fonts.add(face);
      loaded.add(file);
      files.push({ file, style: f.style, weight: f.weight, range: f.range });
    } catch {
      // one style missing: the others still work
    }
  }
  if (!files.length) return { error: "The download did not work. Try again." };
  const id = "dl:" + n.toLowerCase();
  iface.setFonts([...iface.data.fonts.filter((f) => f.id !== id), { id, name: n, files }]);
  setMyFonts(iface.data.fonts);
  return { id };
}
