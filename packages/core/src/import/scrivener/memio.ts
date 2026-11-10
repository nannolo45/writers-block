// Carried over from Scrivener Importer 1.0.0 (src/memio.ts); only type-only imports changed.
import type { DirEntry, IO } from "./scrivener";

/** A project held in memory (from a .zip, or copied from a folder inside the vault). Paths use "/". */
export interface MemFile {
  data: Uint8Array;
  mtime: number;
}

const norm = (p: string) => p.replace(/\\/g, "/").replace(/\/+/g, "/").replace(/\/$/, "");

export function memoryIO(files: Map<string, MemFile>): IO {
  const all = [...files.keys()];
  return {
    read: (p) => files.get(norm(p))?.data ?? null,
    list(p): DirEntry[] | null {
      const dir = norm(p);
      const prefix = dir ? dir + "/" : "";
      const out = new Map<string, DirEntry>();
      for (const k of all) {
        if (!k.startsWith(prefix)) continue;
        const rest = k.slice(prefix.length);
        const slash = rest.indexOf("/");
        const name = slash < 0 ? rest : rest.slice(0, slash);
        if (!name) continue;
        if (slash >= 0) out.set(name, { name, dir: true, mtime: 0 });
        else if (!out.has(name)) out.set(name, { name, dir: false, mtime: files.get(k)!.mtime });
      }
      return out.size ? [...out.values()] : null;
    },
    join: (...parts) => norm(parts.filter(Boolean).join("/")),
    dirname: (p) => {
      const n = norm(p);
      const i = n.lastIndexOf("/");
      return i < 0 ? "" : n.slice(0, i);
    },
    basename: (p) => {
      const n = norm(p);
      return n.slice(n.lastIndexOf("/") + 1);
    },
  };
}
