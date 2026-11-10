// Imports into the vault (Phase 6): Scrivener projects (Scrivener Importer 1.0.0, carried over) and Word files (new).
// Everything goes through the Platform, so it is written safely and the sync and Obsidian see it.
import type { Platform } from "../platform";
import { cleanName, type Sink } from "./scrivener/scrivener";
import type { MemFile } from "./scrivener/memio";
import type { DocxDocument } from "./docx";
import { makeAnchor } from "../comments/anchor";
import type { CommentStore } from "../comments/store";

export * as scrivener from "./scrivener/scrivener";
export { memoryIO, type MemFile } from "./scrivener/memio";
export { readZip } from "./scrivener/zip";
export { readDocx, type DocxDocument, type DocxPart, type DocxComment } from "./docx";

/** Scrivener Importer's Sink on the Platform. `exists` must answer at once, so the vault's paths are read first. */
export async function vaultSink(p: Platform): Promise<Sink & { written: string[] }> {
  const have = new Set((await p.list("", true)).map((e) => e.path.toLowerCase()));
  const written: string[] = [];
  return {
    written,
    exists: (path) => have.has(path.toLowerCase()),
    async write(path, text) {
      await p.write(path, text);
      have.add(path.toLowerCase());
      written.push(path);
    },
    async writeBinary(path, data) {
      await p.writeBytes(path, data);
      have.add(path.toLowerCase());
      written.push(path);
    },
  };
}

/** A `.scriv` folder that is inside the vault, as the files Scrivener Importer's memoryIO reads. */
export async function filesOf(p: Platform, folder: string): Promise<Map<string, MemFile>> {
  const out = new Map<string, MemFile>();
  for (const e of await p.list(folder, true)) {
    if (e.kind !== "file") continue;
    const data = await p.readBytes(e.path);
    if (data) out.set(e.path, { data, mtime: e.mtime });
  }
  return out;
}

/** A free name in `folder`: "Name.md", else "Name (2).md"… */
function freePath(have: Set<string>, folder: string, name: string, ext = ".md"): string {
  for (let n = 1; ; n++) {
    const path = `${folder ? folder + "/" : ""}${name}${n > 1 ? ` (${n})` : ""}${ext}`;
    if (!have.has(path.toLowerCase())) return path;
  }
}

export interface DocxWritten {
  /** The note (one part) or the folder (chapters) made. */
  path: string;
  folder: boolean;
  notes: string[];
  comments: number;
}

/**
 * Writes a read Word document into `where`: one note named after it, or (several parts) a folder named after it
 * with a note per chapter, numbered so they keep their order ("01 Capitolo uno.md"). Its comments become the app's
 * comments (Note Comments' files), with their replies and whether they were resolved. Never overwrites a note.
 */
export async function writeDocx(p: Platform, d: DocxDocument, where: string, comments: CommentStore | null, fallbackAuthor = ""): Promise<DocxWritten> {
  const have = new Set((await p.list("", true)).map((e) => e.path.toLowerCase()));
  const name = cleanName(d.title) || "Imported";
  const notes: string[] = [];
  let count = 0;
  let path: string;
  let folder = false;
  const put = async (target: string, part: DocxDocument["parts"][number]) => {
    const made = await p.create(target, part.text);
    have.add(made.toLowerCase());
    notes.push(made);
    if (!comments) return;
    for (const c of part.comments) {
      const t = await comments.addThread(made, makeAnchor(part.text, c.from, c.to), "general", c.author || fallbackAuthor, c.text || "(no text)");
      for (const r of c.replies) await comments.addReply(made, t.id, r.author || fallbackAuthor, r.text);
      if (c.resolved) await comments.updateThread(made, t.id, { status: comments.closedStatusId() ?? "resolved" });
      count++;
    }
  };
  if (d.parts.length <= 1) {
    path = freePath(have, where, name);
    await put(path, d.parts[0] ?? { title: name, text: "", comments: [] });
  } else {
    folder = true;
    path = freePath(have, where, name, "");
    await p.mkdir(path);
    const width = String(d.parts.length).length < 2 ? 2 : String(d.parts.length).length;
    let i = 0;
    for (const part of d.parts) {
      i++;
      await put(`${path}/${String(i).padStart(width, "0")} ${cleanName(part.title) || "Untitled"}.md`, part);
    }
  }
  return { path, folder, notes, comments: count };
}
