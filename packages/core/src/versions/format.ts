// Carried over from Note Versions 1.8.0 (`src/format.ts`) as it is: the app writes versions exactly as the plugin does,
// so Obsidian and the app read each other's (PLAN, section 6, "Versions", Phase 2 for the format).
import type { Folder, Version } from "./types";

/**
 * A version is stored as a small .md file: a readable header, then the data as JSON in one fenced block.
 * Backticks inside the data are written as `, so nothing in a note can end the block early.
 */
export function serializeVersion(v: Version, notePath: string): string {
  const json = JSON.stringify({ format: 1, notePath, ...v }, null, 1).replace(/`/g, "\\u0060");
  const title = v.name.replace(/\s+/g, " ").trim() || "Version";
  return `# ${title}\n\nA saved version of "${notePath.replace(/\s+/g, " ")}". Managed by the Note Versions plugin: edit it from the panel, not by hand.\n\n\`\`\`json\n${json}\n\`\`\`\n`;
}

export function parseVersion(text: string): Version | null {
  const m = text.match(/```json\n([\s\S]*?)\n```/);
  if (!m) return null;
  try {
    const d = JSON.parse(m[1]);
    if (!d || typeof d.id !== "string" || typeof d.content !== "string") return null;
    const created = typeof d.created === "string" ? d.created : new Date(0).toISOString();
    return {
      id: d.id,
      name: typeof d.name === "string" ? d.name : "Version",
      note: typeof d.note === "string" ? d.note : "",
      author: typeof d.author === "string" ? d.author : "",
      created,
      modified: typeof d.modified === "string" ? d.modified : created,
      order: typeof d.order === "number" && isFinite(d.order) ? d.order : Date.parse(created) || 0,
      content: d.content,
      folder: typeof d.folder === "string" ? d.folder : "",
      ...(d.star === true ? { star: true } : {}),
      ...(typeof d.color === "string" && /^#[0-9a-f]{6}$/i.test(d.color) ? { color: d.color } : {}),
    };
  } catch {
    return null;
  }
}

/** The folders of one note: a small file next to its versions. */
export function serializeFolders(folders: Folder[], notePath: string): string {
  const json = JSON.stringify({ format: 1, notePath, folders }, null, 1).replace(/`/g, "\\u0060");
  return `# Folders\n\nThe version folders of "${notePath.replace(/\s+/g, " ")}". Managed by the Note Versions plugin.\n\n\`\`\`json\n${json}\n\`\`\`\n`;
}

export function parseFolders(text: string): Folder[] | null {
  const m = text.match(/```json\n([\s\S]*?)\n```/);
  if (!m) return null;
  try {
    const d = JSON.parse(m[1]);
    if (!d || !Array.isArray(d.folders)) return null;
    return d.folders
      .filter((f: { id?: unknown; name?: unknown }) => typeof f?.id === "string" && typeof f?.name === "string")
      .map((f: Folder & { color?: unknown }) => ({ id: f.id, name: f.name, ...(typeof f.color === "string" && /^#[0-9a-f]{6}$/i.test(f.color) ? { color: f.color } : {}) }));
  } catch {
    return null;
  }
}

/**
 * A name no other version has: if it is taken, a number in parentheses is added, like an operating system does for files:
 * "Draft" -> "Draft (1)" -> "Draft (2)". A name that already ends in a number in parentheses goes up from there.
 */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const used = new Set([...taken].map((t) => t.trim().toLowerCase()));
  const base = name.trim() || "Version";
  if (!used.has(base.toLowerCase())) return base;
  const m = /^(.*?)\s*\((\d+)\)\s*$/.exec(base);
  const stem = m && m[1].trim() ? m[1].trim() : base;
  for (let n = m && m[1].trim() ? parseInt(m[2], 10) + 1 : 1; ; n++) {
    const cand = `${stem} (${n})`;
    if (!used.has(cand.toLowerCase())) return cand;
  }
}

/**
 * The name to suggest for the next version, based on the current one: "V1" -> "V2", "Draft 9" -> "Draft 10",
 * "New idea" -> "New idea 2". Skips names already taken.
 */
export function nextName(name: string, taken: Iterable<string> = []): string {
  const used = new Set([...taken].map((t) => t.trim().toLowerCase()));
  const base = name.trim() || "Version";
  const m = /^(.*?)(\d+)\s*$/.exec(base);
  let prefix: string;
  let n: number;
  let width = 0;
  if (m) {
    prefix = m[1];
    n = parseInt(m[2], 10) + 1;
    width = m[2].length > 1 && m[2].startsWith("0") ? m[2].length : 0; // keep "v01" -> "v02"
  } else {
    prefix = `${base} `;
    n = 2;
  }
  for (;;) {
    const cand = `${prefix}${width ? String(n).padStart(width, "0") : n}`;
    if (!used.has(cand.toLowerCase())) return cand;
    n++;
  }
}
