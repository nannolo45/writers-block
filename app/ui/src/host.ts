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
  };
}
export const host: Host = inTauri ? tauriHost : browserHost();

// Kept for the folder chooser (kit/FolderPicker.svelte).
export const folderRoots = () => host.folderRoots();
export const listFolders = (path: string) => host.listFolders(path);
