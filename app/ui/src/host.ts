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
