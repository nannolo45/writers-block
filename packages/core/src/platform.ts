/**
 * The one door between the TypeScript core and the device (PLAN, section 4, rule 3).
 *
 * The core never imports Tauri, the DOM or Node. Everything it needs from the device goes through this
 * interface, which has three implementations:
 * - `TauriPlatform` in the app (Rust's `vault` does the real work: atomic writes, history, trash);
 * - `MemoryPlatform` in tests (memory.ts), a whole vault held in a Map;
 * - a Capacitor one, only if Android ever has to leave Tauri (PLAN, section 3, "The way out").
 *
 * Paths are vault-relative, with `/`, never starting with `/`: "Racconti/Il faro.md".
 */

export type EntryKind = "file" | "folder";

export interface Entry {
  path: string;
  kind: EntryKind;
  /** Size in bytes (0 for folders). */
  size: number;
  /** Last change on this device, ms since 1970 (what the file system says; not "Last modified" in the app's sense). */
  mtime: number;
  /** When it was made, ms since 1970, where the device knows it (otherwise its last change); for "Created" sorting. */
  ctime?: number;
}

export type Change =
  | { type: "created" | "modified"; path: string }
  | { type: "deleted"; path: string }
  | { type: "renamed"; path: string; from: string };

export interface Platform {
  /** A short, stable name for this device ("laptop", "phone"), used in per-device files and version names. */
  readonly device: string;

  /** The note's text, or null when there is no such file. */
  read(path: string): Promise<string | null>;
  readBytes(path: string): Promise<Uint8Array | null>;

  /**
   * Writes the whole file. Never a partial write: the old content stays until the new one is complete, and the
   * old content goes to the local history first. Folders are created as needed.
   */
  write(path: string, text: string): Promise<void>;
  writeBytes(path: string, bytes: Uint8Array): Promise<void>;

  /**
   * Makes a new file and never touches another: if the name is taken a number is added ("Untitled (2).md"), and on
   * Windows a name it cannot store gets look-alike characters. Returns the path written.
   */
  create(path: string, text: string): Promise<string>;

  /** Makes a folder (and those above it). Returns its path (look-alike characters on Windows when needed). */
  mkdir(path: string): Promise<string>;

  /**
   * Renames or moves a file or folder. Fails if `to` exists, so nothing is ever overwritten by a rename. Returns the
   * new path (look-alike characters on Windows when needed).
   */
  rename(from: string, to: string): Promise<string>;

  /** Moves the file or folder to `_trash/` under its own path, never destroys it. Returns where it went. */
  trash(path: string): Promise<string>;

  /**
   * Destroys something that is already in the trash ("Empty the trash"); `_trash` itself empties all of it. Refuses
   * anything outside the trash, so nothing else can ever be destroyed.
   */
  erase(path: string): Promise<void>;

  /** Everything inside `folder` ("" for the whole vault), at any depth unless `deep` is false. */
  list(folder?: string, deep?: boolean): Promise<Entry[]>;

  stat(path: string): Promise<Entry | null>;

  /** Called for every change, from the app or from outside it (Obsidian, sync). Returns a function that stops it. */
  watch(onChange: (c: Change) => void): () => void;

  /**
   * The recovery journal: the editor's text of a note not saved yet, sent every few hundred milliseconds while
   * typing, so a killed app loses at most a moment. `seq` numbers the edit and only grows; a message with a lower
   * number than one already seen is ignored. `text: null` says the note is saved up to `seq`. Never awaited.
   */
  journal(path: string, text: string | null, seq: number): void;
}

/** Hidden data folders of the app and the plugins. Folders starting with `_` or `.` are hidden from the file list. */
export const DATA_FOLDERS = ["_organizer", "_versions", "_comments", "_note-board", "_trash", "_archive", "_dictionary", "_submissions", "_planner", "_works", "_stats", "_app"] as const;

export const TRASH = "_trash";

export function isHidden(path: string): boolean {
  return path.split("/").some((part) => part.startsWith("_") || part.startsWith("."));
}

/** "a/b/c.md" → "a/b"; "c.md" → "". */
export function parentOf(path: string): string {
  const i = path.lastIndexOf("/");
  return i < 0 ? "" : path.slice(0, i);
}

/** "a/b/c.md" → "c.md". */
export function nameOf(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

/** Checks a vault path and returns it unchanged, or throws: no leading `/`, no `..`, no empty parts, `/` only. */
export function checkPath(path: string): string {
  if (path === "" || path.startsWith("/") || path.endsWith("/") || path.includes("\\")) throw new Error(`Not a vault path: ${JSON.stringify(path)}`);
  for (const part of path.split("/")) if (part === "" || part === "." || part === "..") throw new Error(`Not a vault path: ${JSON.stringify(path)}`);
  return path;
}
