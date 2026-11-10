// A picture of the vault as an address the screen can show (Blob URLs, made once per picture and dropped when the
// file changes). Used for covers in the Library and on a work's home; the editor keeps its own for pictures in notes.
import { ws } from "../state/workspace.svelte";

export const PICTURE = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;

const made = new Map<string, Promise<string | null>>();
let following = false;

export function pictureUrl(path: string | null | undefined): Promise<string | null> {
  if (!path || !ws.platform) return Promise.resolve(null);
  if (!following) {
    following = true;
    ws.follow((c) => {
      for (const k of [c.path, c.type === "renamed" ? c.from : ""]) {
        const old = made.get(k);
        if (old) {
          made.delete(k);
          void old.then((u) => u && URL.revokeObjectURL(u));
        }
      }
    });
  }
  let p = made.get(path);
  if (!p) {
    p = ws
      .platform!.readBytes(path)
      .then((b) => (b ? URL.createObjectURL(new Blob([b as BlobPart], /\.svg$/i.test(path) ? { type: "image/svg+xml" } : {})) : null))
      .catch(() => null);
    made.set(path, p);
  }
  return p;
}

/** `<img use:picture={path}>`: shows the vault's picture; hides the image while there is none. */
export function picture(img: HTMLImageElement, path: string | null | undefined) {
  let want = path;
  const show = (p: string | null | undefined) => {
    want = p;
    img.hidden = true;
    void pictureUrl(p).then((u) => {
      if (want !== p) return;
      if (u) {
        img.src = u;
        img.hidden = false;
      }
    });
  };
  show(path);
  return { update: show };
}
