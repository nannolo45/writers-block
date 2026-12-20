// Talking to the device. Inside the app, everything goes to Rust (src-tauri/src/lib.rs, same shapes as here).
// In a plain browser (Playwright screen tests, `npm run dev`) there is no Tauri: the same calls run against a
// vault in memory (MemoryPlatform from the core) with a small history, so every screen can be tried at phone and
// laptop size without a device.
import { links, MemoryPlatform, type Change, type Entry, type Platform } from "@wb/core";
import { DEMO_VAULT, bigVault } from "./demo";

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

// The shapes that cross to Rust are generated from Rust (`bindings.ts`, PLAN section 4, rule 6): a field renamed
// there fails the type check here. "_Serialize" is what Rust sends, "_Deserialize" what it accepts.
import { commands, events } from "./bindings";
import type * as B from "./bindings";

export type AppInfo = B.AppInfo;
export type SharedItem = B.SharedItem;
export type FolderItem = B.FolderItem;
export type FolderListing = B.FolderListing_Serialize;
export type Recovered = B.RecoveredOut;
export type Opened = B.Opened;
export type Kept = B.KeptOut;

// ── find in the vault (crates/vault/src/find.rs) ─────────────────────────────────────────────────────────────

export type FindQuery = B.Query_Serialize;
export type Found = B.Found;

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

export type AskMode = B.AskMode;
export type SyncSettings = B.Settings_Serialize;
export type SyncInfo = B.SyncInfo_Serialize;
export type DeviceIn = B.DeviceIn_Deserialize;
export type RepoInfo = B.RepoInfo;
export type SyncMode = B.Mode;
export type SyncRun = B.RunIn_Deserialize;
export type BackupInfo = B.BackupInfo;
export type BackupDone = B.BackupDone_Serialize;
export type RestoreItem = Omit<B.RestoreItem, "kind"> & { kind: "new" | "changed" };
export type PlanView = B.PlanView;
export type MergeReport = B.MergeReport_Serialize;
export type SyncStats = B.Stats_Serialize;
export type SyncProgress = B.Progress;

export type LinkIndex = links.LinkIndex;
export type IndexStatus = B.IndexStatus;

/** Publish's preview: a laid-out book (`book_layout`). */
export interface BookLayout {
  pages: number;
  width: number;
  height: number;
  /** Each chapter marker's number and the page it is on, from 0. */
  marks: [number, number][];
}
let demoBook: string[] = [];

export interface Host {
  readonly inApp: boolean;
  /** The open vault's index (crates/index; in the browser, the same answers from memory). */
  index: LinkIndex;
  /** The index is built or brought up to date (once after opening the vault, again after a rebuild). */
  onIndexReady(fn: (s: IndexStatus) => void): void;
  /** Builds the index again from nothing. */
  indexRebuild(): Promise<void>;
  info(): Promise<AppInfo>;
  defaultVault(): Promise<string>;
  folderRoots(): Promise<FolderItem[]>;
  listFolders(path: string): Promise<FolderListing>;
  /** First setup: makes a new folder for the vault; returns its path. */
  makeFolder(path: string): Promise<string>;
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
  /** The window's frame: the system's (true) or none, the app drawing its own buttons (false). */
  windowFrame(system: boolean): Promise<void>;
  /** 0.30.0: the laptop window's zoom (1 = 100%), the whole interface bigger or smaller. */
  uiZoom(scale: number): Promise<void>;
  /** The app's own window buttons. Close asks to close, so the app saves first (onCloseRequested). */
  windowAction(a: "minimize" | "maximize" | "close"): Promise<void>;
  /** Opens a web or mail address in the device's browser or mail app. */
  openWeb(url: string): Promise<void>;
  /** Export as… PDF: Typst markup and its pictures, typeset by Rust (crates/typeset) and written into the vault. */
  exportPdf(path: string, source: string, files: Map<string, Uint8Array>): Promise<void>;
  /** Opens a file of the vault (an export) in the device's own app for it. */
  openFile(path: string): Promise<void>;
  /** Publish's preview: lays the book's markup out (kept by Rust) and says its pages and where its chapters start. */
  bookLayout(source: string, files: Map<string, Uint8Array>): Promise<BookLayout>;
  /** One page of the book last laid out, as SVG (from 0). */
  bookPage(page: number): Promise<string>;
  syncGet(): Promise<SyncInfo>;
  /** `token` only when a new one was typed: it is never sent back to the screen. */
  syncSet(settings: SyncSettings, token?: string): Promise<SyncInfo>;
  syncCheck(settings: SyncSettings, token?: string): Promise<RepoInfo>;
  syncFromObsidian(): Promise<SyncInfo>;
  /** Device sync (Phase 10): the storage folder on his NAS. */
  deviceSet(input: DeviceIn): Promise<SyncInfo>;
  deviceCheck(input: DeviceIn): Promise<string>;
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
  /** What Android's share sheet and the "New note" shortcut brought since the last call (Phase 8), taken once. */
  sharedTake(): Promise<SharedItem[]>;
  /** 0.29.2: the phone's launcher icon to show next (Android only; elsewhere nothing happens). */
  launcherIcon(name: string): Promise<void>;
}

// ── inside the app ──────────────────────────────────────────────────────────────────────────────────────────

class TauriPlatform implements Platform {
  readonly device: string;
  constructor(device: string) {
    this.device = device;
  }
  read(path: string) {
    return commands.vaultRead(path);
  }
  async readBytes(path: string) {
    const b = await commands.vaultReadBytes(path);
    return b === null ? null : fromBase64(b);
  }
  async write(path: string, text: string) {
    await commands.vaultWrite(path, text, null);
  }
  async writeBytes(path: string, bytes: Uint8Array) {
    await commands.vaultWriteBytes(path, toBase64(bytes));
  }
  create(path: string, text: string) {
    return commands.vaultCreate(path, text);
  }
  mkdir(path: string) {
    return commands.vaultMkdir(path);
  }
  rename(from: string, to: string) {
    return commands.vaultRename(from, to);
  }
  trash(path: string) {
    return commands.vaultTrash(path);
  }
  async erase(path: string) {
    await commands.vaultErase(path);
  }
  list(folder = "", deep = true): Promise<Entry[]> {
    return commands.vaultList(folder, deep);
  }
  stat(path: string): Promise<Entry | null> {
    return commands.vaultStat(path);
  }
  watch(onChange: (c: Change) => void) {
    let stop: (() => void) | null = null;
    let stopped = false;
    void events.vaultChange.listen((e) => onChange(e.payload as Change)).then((un) => {
      if (stopped) un();
      else stop = un;
    });
    return () => {
      stopped = true;
      stop?.();
    };
  }
  journal(path: string, text: string | null, seq: number) {
    void commands.journal(path, text, seq).catch(() => {});
  }
}

function fromBase64(b: string): Uint8Array {
  const s = atob(b);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}
function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const tauriIndex: LinkIndex = {
  status: () => commands.indexStatus(),
  search: (q) => commands.indexSearch(q),
  links: (path) => commands.indexLinks(path),
  names: () => commands.indexNames(),
  headings: (path) => commands.indexHeadings(path),
  linkers: (targets) => commands.indexLinkers(targets),
  mentions: (names, folder) => commands.indexMentions(names, folder),
  hashtags: () => commands.indexHashtags(),
};

const tauriHost: Host = {
  inApp: true,
  index: tauriIndex,
  onIndexReady(fn) {
    void events.indexReady.listen((e) => fn(e.payload));
  },
  indexRebuild: async () => void (await commands.indexRebuild()),
  info: () => commands.appInfo(),
  defaultVault: () => commands.defaultVault(),
  folderRoots: () => commands.folderRoots(),
  listFolders: (path) => commands.listFolders(path),
  makeFolder: (path) => commands.makeFolder(path),
  async openVault(root) {
    const opened = await commands.vaultOpen(root);
    const info = await commands.appInfo();
    return { opened, platform: new TauriPlatform(info.os === "android" ? "phone" : info.os) };
  },
  listAll: () => commands.vaultList("", true),
  writeBecause: async (path, text, reason) => void (await commands.vaultWrite(path, text, reason)),
  historyList: (path) => commands.historyList(path),
  historyRead: (id) => commands.historyRead(id),
  keepDays: (days) => commands.historyKeepDays(days),
  settingsRead: () => commands.settingsRead(),
  settingsWrite: async (text) => void (await commands.settingsWrite(text)),
  onCloseRequested(fn) {
    void events.closeRequested.listen(() => fn());
  },
  quit: () => commands.appQuit(),
  async openWeb(url) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  },
  exportPdf: async (path, source, files) => void (await commands.exportPdf(path, source, [...files].map(([name, bytes]) => ({ name, base64: toBase64(bytes) })))),
  openFile: async (path) => void (await commands.openFile(path)),
  async bookLayout(source, files) {
    const l = await commands.bookLayout(source, [...files].map(([name, bytes]) => ({ name, base64: toBase64(bytes) })));
    return { ...l, width: l.width ?? 420, height: l.height ?? 595 };
  },
  bookPage: async (page) => await commands.bookPage(page),
  async windowFrame(system) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    await getCurrentWindow().setDecorations(system);
  },
  async uiZoom(scale) {
    const { getCurrentWebview } = await import("@tauri-apps/api/webview");
    await getCurrentWebview().setZoom(scale);
  },
  async windowAction(a) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();
    if (a === "minimize") await w.minimize();
    else if (a === "maximize") await w.toggleMaximize();
    else await w.close();
  },
  async fullScreen(on) {
    const { getCurrentWindow } = await import("@tauri-apps/api/window");
    const w = getCurrentWindow();
    await w.setFullscreen(on);
    return w.isFullscreen();
  },
  syncGet: () => commands.syncGet(),
  syncSet: (settings, token) => commands.syncSet(settings, token ?? null),
  syncCheck: (settings, token) => commands.syncCheck(settings, token ?? null),
  syncFromObsidian: () => commands.syncFromObsidian(),
  deviceSet: (input) => commands.deviceSet(input),
  deviceCheck: (input) => commands.deviceCheck(input),
  spellWarm: (langs) => commands.spellWarm(langs),
  spellCheck: (words, langs) => commands.spellCheck(words, langs),
  spellSuggest: (word, langs) => commands.spellSuggest(word, langs),
  vaultFind: (query) => commands.vaultFind(query),
  syncRun: (input) => commands.syncRun(input),
  backupInfo: () => commands.backupInfo(),
  backupNow: () => commands.backupNow(-new Date().getTimezoneOffset()),
  backupRestorePlan: () => commands.backupRestorePlan() as Promise<RestoreItem[]>,
  backupRestore: (paths) => commands.backupRestore(paths),
  sharedTake: () => commands.sharedTake(),
  launcherIcon: async (name) => {
    await commands.launcherIcon(name);
  },
  onSyncProgress(fn) {
    void events.syncProgress.listen((e) => fn(e.payload));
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

const pretendShared: SharedItem[] = [];
if (typeof window !== "undefined" && !inTauri) Object.assign(window, { wbShare: (item: Partial<SharedItem>) => pretendShared.push({ kind: "share", subject: null, text: "", at: Date.now(), ...item }) });

function browserHost(): Host {
  let mem: MemoryPlatform | null = null;
  let memIndex: links.MemoryIndex | null = null;
  const ready: ((s: IndexStatus) => void)[] = [];
  const buildIndex = async () => {
    memIndex = new links.MemoryIndex(mem!);
    const s = await memIndex.refresh();
    for (const f of ready) f(s);
  };
  // Asked before a vault is open: empty answers.
  const idx = (): LinkIndex => memIndex ?? new links.MemoryIndex(new MemoryPlatform("browser"));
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
    index: {
      status: () => idx().status(),
      search: (q) => idx().search(q),
      links: (p) => idx().links(p),
      names: () => idx().names(),
      headings: (p) => idx().headings(p),
      linkers: (t) => idx().linkers(t),
      mentions: (n, f) => idx().mentions(n, f),
      hashtags: () => idx().hashtags(),
    },
    onIndexReady(fn) {
      ready.push(fn);
    },
    indexRebuild: () => buildIndex(),
    info: async () => ({ version: "browser", os: "browser", arch: "-" }),
    defaultVault: async () => "/storage/emulated/0/Documents/Vault",
    folderRoots: async () => [
      { name: "Phone", path: "/storage/emulated/0", is_vault: false },
      { name: "SD card 1A2B-3C4D", path: "/storage/1A2B-3C4D", is_vault: false },
    ],
    listFolders: async (path) => pretendListing(path),
    makeFolder: async (path) => path,
    async openVault(root) {
      // `?big=2900`: the demo vault and that many more notes, the size of his own (the speed pass, tests/ui/speed.spec.ts)
      const big = Number(new URLSearchParams(location.search).get("big") ?? 0);
      mem = new MemoryPlatform("browser", big > 0 ? { ...DEMO_VAULT, ...bigVault(big) } : DEMO_VAULT);
      // Keep the old text before every write, as Rust's vault does.
      const write = mem.writeBytes.bind(mem);
      mem.writeBytes = async (path, bytes) => {
        const old = await mem!.read(path);
        if (old !== null && old !== new TextDecoder().decode(bytes)) keep(path, old, reason ?? "before saving");
        reason = null;
        return write(path, bytes);
      };
      (window as unknown as { wbVault: MemoryPlatform }).wbVault = mem; // for screen tests
      // In the app the index is built by Rust on its own thread; with the large vault, the stand-in waits until the
      // screen is up, so the speed pass times the screen's own work.
      if (big > 0) setTimeout(() => void buildIndex(), 2500);
      else void buildIndex();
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
    async openWeb(url) {
      (window as unknown as { __opened?: string[] }).__opened = [...((window as unknown as { __opened?: string[] }).__opened ?? []), url];
      window.open(url, "_blank", "noopener");
    },
    // No Typst in the browser: the screen tests get a stand-in PDF holding the markup, so they can read what was made.
    async exportPdf(path, source, files) {
      const text = `%PDF-1.7 (browser stand-in; ${files.size} pictures)\n${source}`;
      await mem!.writeBytes(path, new TextEncoder().encode(text));
    },
    // No Typst in the browser either: a stand-in layout with a page for the front matter and one per chapter marker,
    // each page drawn as SVG with its number and what starts there, so the screen tests can follow the preview.
    async bookLayout(source) {
      const marks = [...source.matchAll(/#wbchapter\((".*?"), \[#(".*?")\][^\n]*?, mark: (\d+)\)/g)].map((m) => ({ label: JSON.parse(m[1]) as string, title: JSON.parse(m[2]) as string, n: Number(m[3]) }));
      const front = (source.match(/^#page\(/gm) ?? []).length;
      demoBook = [...Array.from({ length: front }, (_, i) => `Front ${i + 1}`), ...marks.map((m) => `${m.label ? m.label + " · " : ""}${m.title}`)];
      if (!demoBook.length) demoBook = ["(empty)"];
      const wide = /paper: "a4"|paper: "us-letter"/.test(source);
      return { pages: demoBook.length, width: wide ? 595 : 420, height: wide ? 842 : 595, marks: marks.map((m, i) => [m.n, front + i] as [number, number]) };
    },
    async bookPage(page) {
      const t = (demoBook[page] ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
      return `<svg viewBox="0 0 420 595" width="420pt" height="595pt" xmlns="http://www.w3.org/2000/svg"><rect width="420" height="595" fill="#fff"/><text x="210" y="200" text-anchor="middle" font-size="18" data-page="${page + 1}">${t}</text><text x="210" y="570" text-anchor="middle" font-size="9">${page + 1}</text></svg>`;
    },
    async openFile(path) {
      (window as unknown as { __opened?: string[] }).__opened = [...((window as unknown as { __opened?: string[] }).__opened ?? []), path];
    },
    async windowFrame() {},
    async uiZoom() {},
    async windowAction() {},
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
    syncGet: async () => ({ ...pretendSync, settings: { ...pretendSync.settings }, device: { ...pretendSync.device } }),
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
    async deviceSet(input) {
      const d = pretendSync.device;
      Object.assign(d, { on: input.on, address: input.address.trim().replace(/\/+$/, ""), user: input.user.trim() });
      if (input.nas_password) d.has_nas_password = true;
      if (input.sync_password) d.has_sync_password = true;
      if (input.device != null) pretendSync.settings.device = input.device.trim();
      pretendSync.configured = d.on ? !!d.address && d.has_sync_password : pretendSync.has_token && /^[\w.-]+\/[\w.-]+$/.test(pretendSync.settings.repo);
      return this.syncGet();
    },
    async deviceCheck(input) {
      if (!/^https?:\/\//.test(input.address.trim())) throw new Error("The address must start with http:// or https://.");
      if (!input.sync_password && !pretendSync.device.has_sync_password) throw new Error("Choose a sync password first (the same on every device).");
      return "Connected. The storage folder is ready; this device will be the first in it.";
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
    // The screen tests share text as Android would: window.wbShare({ kind, subject, text }).
    async sharedTake() {
      return pretendShared.splice(0);
    },
    async launcherIcon() {},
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
  device: { on: false, address: "", user: "", has_nas_password: false, has_sync_password: false },
};
export const host: Host = inTauri ? tauriHost : browserHost();

// Kept for the folder chooser (kit/FolderPicker.svelte).
export const folderRoots = () => host.folderRoots();
export const listFolders = (path: string) => host.listFolders(path);
