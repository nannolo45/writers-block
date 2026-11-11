// Pictures shown in a note (Blob addresses, made once per picture and dropped when the file changes), and files
// pasted or dropped into a note, saved in the vault. Shared by the main editor and the tiles beside it.
import { ws } from "../state/workspace.svelte";
import { settings } from "../state/settings.svelte";
import { links } from "../state/links.svelte";

const pictures = new Map<string, Promise<string | null>>();
let following = false;

export function picture(target: string, from: string): Promise<string | null> {
  if (!following) {
    following = true;
    ws.follow((c) => {
      for (const k of [c.path, c.type === "renamed" ? c.from : ""]) {
        const old = pictures.get(k);
        if (old) {
          pictures.delete(k);
          void old.then((u) => u && URL.revokeObjectURL(u));
        }
      }
    });
  }
  const path = links.resolve(target, from);
  if (!path) return Promise.resolve(null);
  let p = pictures.get(path);
  if (!p) {
    p = ws.platform!.readBytes(path).then((b) => {
      if (!b) return null;
      const type = /\.svg$/i.test(path) ? "image/svg+xml" : "";
      return URL.createObjectURL(new Blob([b as BlobPart], type ? { type } : {}));
    });
    pictures.set(path, p);
  }
  return p;
}

const stamp = () => new Date().toISOString().replace(/\D/g, "").slice(0, 14);

/** Saves a pasted or dropped file for `note`; returns the text to insert (`![[name.png]]`), or null. */
export async function attachFile(note: string, file: File): Promise<string | null> {
  const folder = settings.attachments.trim().replace(/^\/+|\/+$/g, "") || (note.includes("/") ? note.slice(0, note.lastIndexOf("/")) : "");
  const ext = (/\.[^.]+$/.exec(file.name)?.[0] ?? (file.type === "image/jpeg" ? ".jpg" : `.${file.type.split("/")[1] || "png"}`)).toLowerCase();
  const base = file.name && file.name !== "image.png" ? file.name.replace(/\.[^.]+$/, "") : `Pasted image ${stamp()}`;
  const clean = base.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim() || `Pasted image ${stamp()}`;
  const taken = new Set(ws.entries.map((e) => e.path.toLowerCase()));
  let path = "";
  for (let n = 1; ; n++) {
    path = `${folder ? folder + "/" : ""}${clean}${n > 1 ? ` ${n}` : ""}${ext}`;
    if (!taken.has(path.toLowerCase())) break;
  }
  try {
    if (folder && !ws.entries.some((e) => e.path === folder)) await ws.platform!.mkdir(folder).catch(() => {});
    await ws.platform!.writeBytes(path, new Uint8Array(await file.arrayBuffer()));
    await ws.refresh();
  } catch (e) {
    ws.say(`The file could not be saved: ${e instanceof Error ? e.message : e}`);
    return null;
  }
  const target = links.resolver().wikiTarget(path);
  return /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(path) ? `![[${target}]]` : `[[${target}]]`;
}
