// Talking to the Rust side. In a plain browser (Playwright tests, `npm run dev`) there is no Tauri, so the
// calls answer with clear stand-ins instead of failing.
import { invoke } from "@tauri-apps/api/core";

export const inTauri = typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export interface AppInfo {
  version: string;
  os: string;
  arch: string;
}

export interface ScanResult {
  path: string;
  files: number;
  folders: number;
  markdown: number;
  bytes: number;
  list_ms: number;
  read_ms: number;
  errors: string[];
}

export async function appInfo(): Promise<AppInfo> {
  return inTauri ? invoke<AppInfo>("app_info") : { version: "0.0.1 (browser)", os: "browser", arch: "-" };
}

export async function defaultVault(): Promise<string> {
  return inTauri ? invoke<string>("default_vault") : "/storage/emulated/0/Documents/Vault";
}

export async function spikeScan(path: string, read: boolean): Promise<ScanResult> {
  if (!inTauri) throw new Error("Spike 1 runs only inside the app (no file access in a browser).");
  return invoke<ScanResult>("spike_scan", { path, read });
}

// The folder chooser (kit/FolderPicker.svelte).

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

// In a plain browser (screen tests at phone width), a small pretend phone so the chooser can be tried.
const PRETEND: Record<string, string[]> = {
  "/storage/emulated/0": ["Android", "DCIM", "Documents", "Download", "Music"],
  "/storage/emulated/0/Documents": ["Lavoro", "Vault"],
  "/storage/emulated/0/Documents/Vault": ["Corso", "Racconti", "Romanzo"],
  "/storage/emulated/0/Documents/Vault/Racconti": ["Il faro", "La barca"],
};
const PRETEND_VAULTS = new Set(["/storage/emulated/0/Documents/Vault"]);

function pretendListing(path: string): FolderListing {
  // Above the phone's storage Android refuses, as on a real phone.
  if (path === "/storage" || path === "/storage/emulated" || path === "/") throw new Error("Android does not let apps read this folder. Start from Phone or an SD card above.");
  const names = PRETEND[path] ?? [];
  const folders = names.map((n) => ({ name: n, path: `${path}/${n}`, is_vault: PRETEND_VAULTS.has(`${path}/${n}`) }));
  const cut = path.lastIndexOf("/");
  return { path, parent: cut > 0 ? path.slice(0, cut) : "/", folders, notes: names.length ? 0 : 3, is_vault: PRETEND_VAULTS.has(path) };
}

export async function folderRoots(): Promise<FolderItem[]> {
  return inTauri ? invoke<FolderItem[]>("folder_roots") : [{ name: "Phone", path: "/storage/emulated/0", is_vault: false }, { name: "SD card 1A2B-3C4D", path: "/storage/1A2B-3C4D", is_vault: false }];
}

export async function listFolders(path: string): Promise<FolderListing> {
  return inTauri ? invoke<FolderListing>("list_folders", { path }) : pretendListing(path);
}
