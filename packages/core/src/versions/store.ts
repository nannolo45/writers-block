// Adding a version to a note, as Note Versions 1.8.0's `store.add` does it: one small file per version in
// `_versions/<note path with / as __>/<id>.md`, a name no other version of the note has, and `order` above the others.
// Used by Submissions to keep the text as sent, by the Versions panel and by automatic versions (Phase 6).
import type { Platform } from "../platform";
import { parseVersion, serializeVersion, uniqueName } from "./format";
import type { Version } from "./types";

export const VERSIONS = "_versions";

/** A note's folder name: its path with "/" made safe (Note Versions' `key`). */
export const versionKey = (notePath: string) => notePath.replace(/\//g, "__");
export const versionDir = (notePath: string) => `${VERSIONS}/${versionKey(notePath)}`;

/** Note Versions' `uid`: the time in base 36, then five random characters. */
export const versionId = (now = Date.now(), rnd = Math.random()) => now.toString(36) + rnd.toString(36).slice(2, 7).padEnd(5, "0");

/** Every version of a note that can be read (files that cannot are left alone). */
export async function listVersions(p: Platform, notePath: string): Promise<Version[]> {
  const dir = versionDir(notePath);
  const out: Version[] = [];
  for (const e of await p.list(dir, false).catch(() => [])) {
    if (e.kind !== "file" || !e.path.endsWith(".md") || e.path.endsWith("/_folders.md")) continue;
    const text = await p.read(e.path);
    const v = text === null ? null : parseVersion(text);
    if (v) out.push(v);
  }
  return out;
}

/** Saves the text as a new version of the note and returns it. */
export async function addVersion(p: Platform, notePath: string, name: string, description: string, content: string, author = ""): Promise<Version> {
  const list = await listVersions(p, notePath);
  const now = new Date().toISOString();
  const top = list.reduce((m, v) => Math.max(m, v.order), 0);
  const v: Version = {
    id: versionId(),
    name: uniqueName(name, list.map((x) => x.name)),
    note: description,
    author,
    created: now,
    modified: now,
    order: Math.max(Date.now(), top + 1),
    content,
    folder: "",
  };
  await p.write(`${versionDir(notePath)}/${v.id}.md`, serializeVersion(v, notePath));
  return v;
}

/** One version of a note, by id; null when it is gone. */
export async function readVersion(p: Platform, notePath: string, id: string): Promise<Version | null> {
  const text = await p.read(`${versionDir(notePath)}/${id}.md`);
  return text === null ? null : parseVersion(text);
}

/** Changes a version's name, description, star or text, as Note Versions' `store.update` does. */
export async function updateVersion(p: Platform, notePath: string, id: string, patch: { name?: string; note?: string; star?: boolean; content?: string }): Promise<Version | null> {
  const v = await readVersion(p, notePath, id);
  if (!v) return null;
  if (patch.name !== undefined) {
    const others = (await listVersions(p, notePath)).filter((x) => x.id !== id).map((x) => x.name);
    v.name = uniqueName(patch.name, others);
  }
  if (patch.note !== undefined) v.note = patch.note;
  if (patch.star !== undefined) {
    if (patch.star) v.star = true;
    else delete v.star;
  }
  if (patch.content !== undefined) v.content = patch.content;
  v.modified = new Date().toISOString();
  await p.write(`${versionDir(notePath)}/${v.id}.md`, serializeVersion(v, notePath));
  return v;
}

/** Moves a version to the trash (the plugin's "Delete" does the same with Obsidian's trash). */
export async function removeVersion(p: Platform, notePath: string, id: string): Promise<void> {
  const path = `${versionDir(notePath)}/${id}.md`;
  if (await p.stat(path)) await p.trash(path);
}

/**
 * A note was renamed or moved by the app: its versions go with it, as Note Versions does on a rename in Obsidian.
 * Left alone when the new name already has versions (they came by sync). True when something moved.
 */
export async function moveVersions(p: Platform, from: string, to: string): Promise<boolean> {
  const a = versionDir(from);
  const b = versionDir(to);
  if (a === b || !(await p.stat(a)) || (await p.stat(b))) return false;
  await p.rename(a, b);
  return true;
}
