// This device's settings: kept on the device (Rust writes settings.json in the app's own folder), not in the vault,
// so the laptop and the phone can each have their own text size and theme.
import { host } from "../host";
import { isPhone } from "../device";

export type Theme = "system" | "light" | "dark" | "sepia";
export type LineWidth = "narrow" | "medium" | "wide" | "full";
export type Font = "serif" | "sans" | "mono";
export type Mode = "live" | "source";

export interface Settings {
  vault: string | null;
  theme: Theme;
  textSize: number;
  lineWidth: LineWidth;
  font: Font;
  /** How notes open: live preview (Markdown marks hidden away from the cursor) or source (every mark shown). */
  mode: Mode;
  /** Days the local history keeps old texts. */
  keepDays: number;
  /** Open notes, in order, and the one shown. */
  tabs: string[];
  active: string | null;
  /** Folders open in the file list. */
  expanded: string[];
  /** Laptop: the file list beside the note. */
  sidebar: boolean;
  /** Focus mode: dim all but the paragraph or sentence being written. */
  focusDim: "off" | "paragraph" | "sentence";
  /** Keep the line being written in the middle of the screen. */
  typewriter: boolean;
}

export const DEFAULTS: Settings = {
  vault: null,
  theme: "system",
  textSize: isPhone ? 17 : 18,
  lineWidth: "medium",
  font: "serif",
  mode: "live",
  keepDays: 30,
  tabs: [],
  active: null,
  expanded: [],
  sidebar: true,
  focusDim: "paragraph",
  typewriter: false,
};

export const settings: Settings = $state({ ...DEFAULTS });

let loaded = false;
let timer: ReturnType<typeof setTimeout> | null = null;

export async function loadSettings() {
  try {
    const raw = JSON.parse(await host.settingsRead()) as Partial<Settings>;
    for (const k of Object.keys(DEFAULTS) as (keyof Settings)[]) {
      const v = raw[k];
      const ok =
        k === "vault" || k === "active"
          ? v === null || typeof v === "string"
          : v !== undefined && typeof v === typeof DEFAULTS[k] && Array.isArray(v) === Array.isArray(DEFAULTS[k]);
      if (ok) (settings as unknown as Record<string, unknown>)[k] = v;
    }
  } catch {
    // A broken settings file: start from the defaults (the vault is not touched).
  }
  loaded = true;
}

/** Saves a moment after the last change. */
export function saveSettings() {
  if (!loaded) return;
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void host.settingsWrite(JSON.stringify($state.snapshot(settings)));
  }, 300);
}

/** Saves now (closing the app, leaving it on the phone). */
export async function saveSettingsNow() {
  if (!loaded) return;
  if (timer) clearTimeout(timer);
  timer = null;
  await host.settingsWrite(JSON.stringify($state.snapshot(settings)));
}
