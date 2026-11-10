// Talking to the device. Inside the app, everything goes to Rust (src-tauri/src/lib.rs, same shapes as here).
// In a plain browser (Playwright screen tests, `npm run dev`) there is no Tauri: the same calls run against a
// vault in memory (MemoryPlatform from the core) with a small history, so every screen can be tried at phone and
// laptop size without a device.
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { MemoryPlatform, type Change, type Entry, type Platform } from "@wb/core";
import { DEMO_VAULT } from "./demo";

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface AppInfo {
  version: string;
  os: string;
  arch: string;
}

export interface FolderItem {
  name: string;
  path: string;
  is_vault: boolean;
}

export interface FolderListing {
  path: string;
  parent: string | null;
  folders: FolderItem[];
  notes: number;
  is_vault: boolean;
}

export interface Recovered {
  path: string;
  /** "restored": put back into the note; "kept": the note had changed meanwhile, the text is in its history. */
  how: "restored" | "kept";
}

export interface Opened {
  root: string;
  name: string;
  /** The file list as last seen on this device; empty the first time. */
  entries: Entry[];
  recovered: Recovered[];
}

export interface Kept {
  id: number;
  at: number;
  reason: string;
  size: number;
}

// ── find in the vault (crates/vault/src/find.rs) ─────────────────────────────────────────────────────────────

export interface FindQuery {
  text: string;
  match_case: boolean;
  whole_word: boolean;
}
export interface Found {
  files: { path: string; hits: { line: number; from: number; to: number }[]; lines: [number, string, number][] }[];
  total: number;
  more: boolean;
}

/** The same search as Rust's, for the browser and for checking a note's own hits. */
export function hitsIn(line: string, q: FindQuery): [number, number][] {
  if (!q.text) return [];
  const fold = (x: string) => (q.match_case ? x : x.toLowerCase());
  const hay = fold(line);
  const needle = fold(q.text);
  const word = /[\p{L}\p{N}_']/u;
  const out: [number, number][] = [];
  let i = hay.indexOf(needle);
  while (i >= 0) {
    const j = i + needle.length;
    if (!q.whole_word || ((i === 0 || !word.test(line[i - 1])) && (j === line.length || !word.test(line[j])))) {
      out.push([i, j]);
      i = hay.indexOf(needle, j);
    } else i = hay.indexOf(needle, i + 1);
  }
  return out;
}

// ── sync (src-tauri/src/sync.rs; crates/sync) ──────────────────────────────────────────────────────────────

export type AskMode = "always" | "rules" | "never";
export interface SyncSettings {
  repo: string;
  branch: string;
  /** This device's name in commit messages and conflict versions ("Laptop", "Phone"). */
  device: string;
  exclude: string;
  include: string;
  use_trash: boolean;
  ask_mode: AskMode;
  ask_match: "any" | "all";
  ask_rules: unknown[];
  /** Automatic syncing off (the button still works). */
  paused: boolean;
}
export interface SyncInfo {
  settings: SyncSettings;
  has_token: boolean;
  configured: boolean;
  running: boolean;
  last: { at: number; ok: boolean; text: string } | null;
  /** Simple GitHub Sync's settings are in this vault, ready to take over. */
  obsidian: boolean;
  /** Files known from the last sync (0: never synced on this device). */
  known: number;
}
export interface RepoInfo {
  full_name: string;
  default_branch: string;
  private: boolean;
  can_push: boolean;
}
export type SyncMode = "both" | "pull" | "push";
export interface SyncRun {
  mode?: SyncMode;
  recheck?: boolean;
  /** Make one side exactly like the other (pull: this device like GitHub; push: GitHub like this device). */
  repair?: boolean;
  /** Only say what would happen. */
  preview?: boolean;
  approved?: { paths: string[]; excluded: string[] };
  offset_min?: number;
  /** File Organizer's tags of each file, for the ask rules on tags (only when one needs them). */
  tags?: Record<string, string[]>;
}
export interface BackupInfo {
  at: number;
  device: string;
  files: number;
}
export interface BackupDone {
  files: number;
  updated: number;
  removed: number;
  at: number;
  skipped: string | null;
}
export interface RestoreItem {
  path: string;
  kind: "new" | "changed";
}
export interface PlanView {
  send: [string, "new" | "changed" | "copy"][];
  send_delete: string[];
  receive: [string, "new" | "changed" | "copy"][];
  receive_delete: string[];
}
export interface MergeReport {
  path: string;
  with: string;
  how: "words" | "blocks" | "fields";
  conflicts: number;
  version: string | null;
}
export interface SyncStats {
  pulled: number;
  pushed: number;
  deleted: number;
  copies: number;
  merged: MergeReport[];
  failed: [string, string][];
  files: { pulled: string[]; pushed: string[]; deleted: string[] };
  warnings: string[];
  renamed: string[];
  held: PlanView;
  view: PlanView;
  head: string;
  prev: string;
}
export interface SyncProgress {
  stage: "checking" | "receiving" | "sending";
  pull: number;
  push: number;
  text: string;
}

export interface Host {
  readonly inApp: boolean;
  info(): Promise<AppInfo>;
  defaultVault(): Promise<string>;
  folderRoots(): Promise<FolderItem[]>;
  listFolders(path: string): Promise<FolderListing>;
  openVault(root: string): Promise<{ opened: Opened; platform: Platform }>;
  /** The whole vault, walked now (slow on a phone: run it in the background). */
  listAll(): Promise<Entry[]>;
  writeBecause(path: string, text: string, reason: string): Promise<void>;
  historyList(path: string): Promise<Kept[]>;
  historyRead(id: number): Promise<string>;
  keepDays(days: number): Promise<void>;
  settingsRead(): Promise<string>;
  settingsWrite(text: string): Promise<void>;
  /** The window is closing: save, then call `quit`. */
  onCloseRequested(fn: () => void): void;
  quit(): Promise<void>;
  /** The window fills the screen (true) or not; returns what it is now. */
  fullScreen(on: boolean): Promise<boolean>;
  syncGet(): Promise<SyncInfo>;
  /** `token` only when a new one was typed: it is never sent back to the screen. */
  syncSet(settings: SyncSettings, token?: string): Promise<SyncInfo>;
  syncCheck(settings: SyncSettings, token?: string): Promise<RepoInfo>;
  syncFromObsidian(): Promise<SyncInfo>;
  /** Spelling (crates/spell): read dictionaries ahead, check words, suggest. */
  spellWarm(langs: string[]): Promise<void>;
  spellCheck(words: string[], langs: string[]): Promise<boolean[]>;
  spellSuggest(word: string, langs: string[]): Promise<string[]>;
  /** Find in every note of the vault (crates/vault, find.rs). */
  vaultFind(query: FindQuery): Promise<Found>;
  syncRun(input: SyncRun): Promise<SyncStats>;
  onSyncProgress(fn: (p: SyncProgress) => void): void;
  /** Backup and restore: a copy of what is synced, in `_sync-backup/` on GitHub. */
  backupInfo(): Promise<BackupInfo | null>;
  backupNow(): Promise<BackupDone>;
  backupRestorePlan(): Promise<RestoreItem[]>;
  backupRestore(paths: string[]): Promise<{ restored: number; failed: [string, string][] }>;
}

// ── inside the app ──────────────────────────────────────────────────────────────────────────────────────────

class TauriPlatform implements Platform {
  readonly device: string;
  constructor(device: string) {
    this.device = device;
  }
  read(path: string) {
    return invoke<string | null>("vault_read", { path });
  }
  async readBytes(path: string) {
    const t = await this.read(path);
    return t === null ? null : new TextEncoder().encode(t);
  }
  write(path: string, text: string) {
    return invoke<void>("vault_write", { path, text });
  }
  writeBytes(path: string, bytes: Uint8Array) {
    return this.write(path, new TextDecoder().decode(bytes));
  }
  create(path: string, text: string) {
    return invoke<string>("vault_create", { path, text });
  }
  mkdir(path: string) {
    return invoke<string>("vault_mkdir", { path });
  }
  rename(from: string, to: string) {
    return invoke<string>("vault_rename", { from, to });
  }
  trash(path: string) {
    return invoke<string>("vault_trash", { path });
  }
  erase(path: string) {
    return invoke<void>("vault_erase", { path });
  }
  list(folder = "", deep = true) {
    return invoke<Entry[]>("vault_list", { folder, deep });
  }
  stat(path: string) {
    return invoke<Entry | null>("vault_stat", { path });
  }
  watch(onChange: (c: Change) => void) {
    let stop: (() => void) | null = null;
    let stopped = false;
    void listen<Change>("vault-change", (e) => onChange(e.payload)).then((un) => {
      if (stopped) un();
      else stop = un;
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }
  journal(path: string, text: string | null, seq: number) {
    void invoke("journal", { path, text, seq }).catch(() => {});
  }
}

const tauriHost: Host = {
  inApp: true,
  info: () => invoke<AppInfo>("app_info"),
  defaultVault: () => invoke<string>("default_vault"),
  folderRoots: () => invoke<FolderItem[]>("folder_roots"),
  listFolders: (path) => invoke<FolderListing>("list_folders", { path }),
  async openVault(root) {
    const opened = await invoke<Opened>("vault_open", { root });
    const info = await invoke<AppInfo>("app_info");
    return { opened, platform: new TauriPlatform(info.os === "android" ? "phone" : info.os) };
  },
  listAll: () => invoke<Entry[]>("vault_list", { folder: "", deep: true }),
  writeBecause: (path, text, reason) => invoke<void>("vault_write", { path, text, reason }),
  historyList: (path) => invoke<Kept[]>("history_list", { path }),
  historyRead: (id) => invoke<string>("history_read", { id }),
  keepDays: (days) => invoke<void>("history_keep_days", { days }),
  settingsRead: () => invoke<string>("settings_read"),
  settingsWrite: (text) => invoke<void>("settings_write", { text }),
  onCloseRequested(fn) {
    void listen("close-requested", () => fn());
  },
  quit: () => invoke<void>("app_quit"),
  async fullScreen(on) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();
    await w.setFullscreen(on);
    return w.isFullscreen();
  },
  syncGet: () => invoke<SyncInfo>("sync_get"),
  syncSet: (settings, token) => invoke<SyncInfo>("sync_set", { settings, token: token ?? null }),
  syncCheck: (settings, token) => invoke<RepoInfo>("sync_check", { settings, token: token ?? null }),
  syncFromObsidian: () => invoke<SyncInfo>("sync_from_obsidian"),
  spellWarm: (langs) => invoke<void>("spell_warm", { langs }),
  spellCheck: (words, langs) => invoke<boolean[]>("spell_check", { words, langs }),
  spellSuggest: (word, langs) => invoke<string[]>("spell_suggest", { word, langs }),
  vaultFind: (query) => invoke<Found>("vault_find", { query }),
  syncRun: (input) => invoke<SyncStats>("sync_run", { input }),
  backupInfo: () => invoke<BackupInfo | null>("backup_info"),
  backupNow: () => invoke<BackupDone>("backup_now", { offsetMin: -new Date().getTimezoneOffset() }),
  backupRestorePlan: () => invoke<RestoreItem[]>("backup_restore_plan"),
  backupRestore: (paths) => invoke<{ restored: number; failed: [string, string][] }>("backup_restore", { paths }),
  onSyncProgress(fn) {
    void listen<SyncProgress>("sync-progress", (e) => fn(e.payload));
  },
};

// ── in a plain browser ──────────────────────────────────────────────────────────────────────────────────────

// A small pretend phone for the folder chooser.
const PRETEND: Record<string, string[]> = {
  "/storage/emulated/0": ["Android", "DCIM", "Documents", "Download", "Music"],
  "/storage/emulated/0/Documents": ["Lavoro", "Vault"],
  "/storage/emulated/0/Documents/Vault": ["Corso", "Racconti", "Romanzo"],
  "/storage/emulated/0/Documents/Vault/Racconti": ["Il faro", "La barca"],
};
const PRETEND_VAULTS = new Set(["/storage/emulated/0/Documents/Vault"]);

function pretendListing(path: string): FolderListing {
  if (path === "/storage" || path === "/storage/emulated" || path === "/") throw new Error("Android does not let apps read this folder. Start from Phone or an SD card above.");
  const names = PRETEND[path] ?? [];
  const folders = names.map((n) => ({ name: n, path: `${path}/${n}`, is_vault: PRETEND_VAULTS.has(`${path}/${n}`) }));
  const cut = path.lastIndexOf("/");
  return { path, parent: cut > 0 ? path.slice(0, cut) : "/", folders, notes: names.length ? 0 : 3, is_vault: PRETEND_VAULTS.has(path) };
}

function browserHost(): Host {
  let mem: MemoryPlatform | null = null;
  const kept: (Kept & { path: string; text: string })[] = [];
  let nextId = 1;
  let reason: string | null = null;
  const keep = (path: string, text: string, reason: string) => {
    const newest = kept.filter((k) => k.path === path).at(-1);
    if (newest?.text === text) return;
    kept.push({ id: nextId++, path, at: Date.now(), reason, size: text.length, text });
  };
  const SETTINGS = "wb.settings";
  return {
    inApp: false,
    info: async () => ({ version: "browser", os: "browser", arch: "-" }),
    defaultVault: async () => "/storage/emulated/0/Documents/Vault",
    folderRoots: async () => [
      { name: "Phone", path: "/storage/emulated/0", is_vault: false },
      { name: "SD card 1A2B-3C4D", path: "/storage/1A2B-3C4D", is_vault: false },
    ],
    listFolders: async (path) => pretendListing(path),
    async openVault(root) {
      mem = new MemoryPlatform("browser", DEMO_VAULT);
      // Keep the old text before every write, as Rust's vault does.
      const write = mem.writeBytes.bind(mem);
      mem.writeBytes = async (path, bytes) => {
        const old = await mem!.read(path);
        if (old !== null && old !== new TextDecoder().decode(bytes)) keep(path, old, reason ?? "before saving");
        reason = null;
        return write(path, bytes);
      };
      (window as unknown as { wbVault: MemoryPlatform }).wbVault = mem; // for screen tests
      return { opened: { root, name: root.split("/").pop() || root, entries: [], recovered: [] }, platform: mem };
    },
    listAll: async () => (mem ? mem.list() : []),
    async writeBecause(path, text, why) {
      reason = why;
      await mem!.write(path, text);
    },
    historyList: async (path) => kept.filter((k) => k.path === path).reverse().map(({ id, at, reason, size }) => ({ id, at, reason, size })),
    historyRead: async (id) => kept.find((k) => k.id === id)?.text ?? "",
    keepDays: async () => {},
    settingsRead: async () => {
      try {
        return localStorage.getItem(SETTINGS) ?? "{}";
      } catch {
        return "{}";
      }
    },
    settingsWrite: async (text) => {
      try {
        localStorage.setItem(SETTINGS, text);
      } catch {}
    },
    onCloseRequested() {},
    quit: async () => {},
    async fullScreen(on) {
      try {
        if (on) await document.documentElement.requestFullscreen();
        else if (document.fullscreenElement) await document.exitFullscreen();
      } catch {
        // the browser may refuse (no user gesture): nothing changes
      }
      return !!document.fullscreenElement;
    },
    // A pretend GitHub for the screen tests: settings kept in memory, a sync that receives one note the first time.
    syncGet: async () => ({ ...pretendSync, settings: { ...pretendSync.settings } }),
    async syncSet(settings, token) {
      pretendSync.settings = { ...settings };
      if (token) pretendSync.has_token = true;
      pretendSync.configured = pretendSync.has_token && /^[\w.-]+\/[\w.-]+$/.test(settings.repo);
      return this.syncGet();
    },
    async syncCheck(settings) {
      if (!/^[\w.-]+\/[\w.-]+$/.test(settings.repo)) throw new Error("Write the repository as owner/name, for example tom/notes.");
      return { full_name: settings.repo, default_branch: "main", private: true, can_push: true };
    },
    async syncFromObsidian() {
      pretendSync.settings = { ...pretendSync.settings, repo: "tom/notes", branch: "main", device: pretendSync.settings.device || "phone" };
      pretendSync.has_token = true;
      pretendSync.configured = true;
      pretendSync.known = 2894;
      return this.syncGet();
    },
    async syncRun(input) {
      if (!pretendSync.configured) throw new Error("Sync is not set up yet: add the repository and the token in Settings › Sync.");
      for (const stage of ["checking", "receiving", "sending"] as const) {
        progress?.({ stage, pull: stage === "checking" ? 0 : 1, push: stage === "sending" ? 1 : 0, text: "" });
        await new Promise((r) => setTimeout(r, 120));
      }
      const empty: PlanView = { send: [], send_delete: [], receive: [], receive_delete: [] };
      const first = !pretendRuns++ && !input.preview;
      if (first && mem) await mem.write("Received from GitHub.md", "A note written on another device.\n");
      const stats: SyncStats = {
        pulled: first ? 1 : 0, pushed: 0, deleted: 0, copies: 0, merged: first ? [{ path: "Racconti/Il faro.md", with: "Laptop", how: "words", conflicts: 1, version: "Edit on Laptop, 9 Nov" }] : [],
        failed: [], files: { pulled: first ? ["Received from GitHub.md"] : [], pushed: [], deleted: [] }, warnings: [], renamed: [],
        held: empty, view: input.preview ? { ...empty, receive: [["Racconti/Il faro.md", "changed"]], receive_delete: ["Old note.md"] } : empty, head: "c2", prev: "c1",
      };
      if (!input.preview) pretendSync.last = { at: Date.now(), ok: true, text: first ? "1 received, 1 merged" : "Up to date" };
      return stats;
    },
    onSyncProgress(fn) {
      progress = fn;
    },
    // A pretend backup on the pretend GitHub: what the vault held when it was made.
    async backupInfo() {
      return pretendBackup ? { at: pretendBackup.at, device: pretendSync.settings.device || "phone", files: pretendBackup.files.size } : null;
    },
    async backupNow() {
      if (!pretendSync.configured) throw new Error("Sync is not set up yet: add the repository and the token in Settings › Sync.");
      const files = new Map<string, string>();
      for (const e of mem ? await mem.list() : []) if (e.kind === "file" && !e.path.startsWith(".")) files.set(e.path, (await mem!.read(e.path)) ?? "");
      const updated = [...files].filter(([p, t]) => pretendBackup?.files.get(p) !== t).length;
      const removed = pretendBackup ? [...pretendBackup.files.keys()].filter((p) => !files.has(p)).length : 0;
      pretendBackup = { at: Date.now(), files };
      return { files: files.size, updated, removed, at: pretendBackup.at, skipped: null };
    },
    async backupRestorePlan() {
      if (!pretendBackup) throw new Error("There is no backup on GitHub yet.");
      const out: RestoreItem[] = [];
      for (const [p, t] of pretendBackup.files) {
        const here = mem ? await mem.read(p) : null;
        if (here === null) out.push({ path: p, kind: "new" });
        else if (here !== t) out.push({ path: p, kind: "changed" });
      }
      return out;
    },
    async backupRestore(paths) {
      let restored = 0;
      for (const p of paths) {
        const t = pretendBackup?.files.get(p);
        if (t === undefined || !mem) continue;
        const here = await mem.read(p);
        if (here !== null && here !== t) await mem.write(`_trash/${p}`, here);
        await mem.write(p, t);
        restored++;
      }
      return { restored, failed: [] };
    },
    // A pretend speller: a few known slips, for the screen tests.
    async spellWarm() {},
    async spellCheck(words) {
      return words.map((w) => !(w.toLowerCase() in PRETEND_WRONG) && !/xq/i.test(w));
    },
    async spellSuggest(word) {
      return PRETEND_WRONG[word.toLowerCase()] ?? [];
    },
    async vaultFind(q) {
      const files: Found["files"] = [];
      let total = 0;
      for (const e of mem ? await mem.list() : []) {
        if (e.kind !== "file" || !e.path.endsWith(".md") || e.path.split("/").some((s) => s.startsWith("_"))) continue;
        const text = (await mem!.read(e.path)) ?? "";
        const hits: Found["files"][number]["hits"] = [];
        const lines: [number, string, number][] = [];
        text.split("\n").forEach((line, n) => {
          const h = hitsIn(line, q);
          if (!h.length) return;
          const a = Math.max(0, h[0][0] - 60);
          lines.push([n, line.slice(a, h[0][0] + 100), a]);
          for (const [from, to] of h) hits.push({ line: n, from, to });
        });
        if (hits.length) {
          files.push({ path: e.path, hits, lines });
          total += hits.length;
        }
      }
      return { files, total, more: false };
    },
  };
}

const PRETEND_WRONG: Record<string, string[]> = { teh: ["the", "tea", "ten"], recieve: ["receive"], "perchè": ["perché"], notet: ["notte", "note"] };

let progress: ((p: SyncProgress) => void) | null = null;
let pretendRuns = 0;
let pretendBackup: { at: number; files: Map<string, string> } | null = null;
const pretendSync: SyncInfo = {
  settings: { repo: "", branch: "main", device: "", exclude: "", include: "", use_trash: true, ask_mode: "never", ask_match: "any", ask_rules: [], paused: false },
  has_token: false,
  configured: false,
  running: false,
  last: null,
  obsidian: true,
  known: 0,
};
export const host: Host = inTauri ? tauriHost : browserHost();

// Kept for the folder chooser (kit/FolderPicker.svelte).
export const folderRoots = () => host.folderRoots();
export const listFolders = (path: string) => host.listFolders(path);
