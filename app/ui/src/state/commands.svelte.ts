// One list of commands behind every menu, button and shortcut (APP_DESIGN, section 6). A command has an id, his name
// for it, a group, when it applies, a default shortcut and what it does. The ⋯ menu, the palette (Ctrl/Cmd+K) and
// Settings › Shortcuts are all built from this list, so hiding a button never hides a feature, and a shortcut he
// changes works everywhere at once.
import { settings, saveSettings } from "./settings.svelte";

export type Group = "Note" | "View" | "Work" | "Tools" | "Files" | "Go" | "App";
export const GROUPS: Group[] = ["Note", "View", "Work", "Tools", "Files", "Go", "App"];

export interface Command {
  id: string;
  /** His name for it, as menus show it. */
  name: string;
  /** A Lucide icon, for when he puts it in the note header (Settings › Buttons). */
  icon?: string;
  group: Group;
  /** The shortcut it starts with ("Mod+Shift+F"; Mod is Ctrl, or Cmd on a Mac). */
  keys?: string;
  /** Also these (Ctrl/Cmd+P opens the palette as in Obsidian, beside Ctrl/Cmd+K). */
  alsoKeys?: string[];
  /** When it applies (a note is open, the note is part of a story…). Missing: always. */
  when?: () => boolean;
  /** A tick in menus (Typewriter mode on…). */
  on?: () => boolean;
  /** A name that depends on the moment ("Open its story" or "Plan this story"). */
  label?: () => string;
  danger?: boolean;
  /** Runs even while typing in a text field other than the note (Escape-like keys, the palette). */
  anywhere?: boolean;
  /** Not in the ⋯ menu (still in the palette and Settings › Shortcuts). */
  noMenu?: boolean;
  run: () => unknown;
}

export const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** A key press as written in a shortcut: "Mod+Shift+F", "Mod+,", "F11", "Mod+Alt+ArrowLeft". */
export function comboOf(e: KeyboardEvent): string | null {
  const k = e.key;
  if (k === "Control" || k === "Shift" || k === "Alt" || k === "Meta" || k === "AltGraph" || k === "Dead" || k === "Unidentified") return null;
  let key: string;
  if (/^Key[A-Z]$/.test(e.code)) key = e.code.slice(3);
  else if (/^Digit\d$/.test(e.code)) key = e.code.slice(5);
  else if (k === " ") key = "Space";
  else if (k.length === 1) key = k.toUpperCase();
  else key = k;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push("Mod");
  if (e.altKey) parts.push("Alt");
  // Shift counts for letters, digits and named keys; for symbols it is part of the symbol ("?" is Shift+/).
  if (e.shiftKey && (key.length > 1 || /[A-Z0-9]/.test(key))) parts.push("Shift");
  parts.push(key);
  return parts.join("+");
}

const NICE: Record<string, string> = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Enter: "Enter", Escape: "Esc", Space: "Space", Backspace: "⌫", Delete: "Del", Tab: "Tab" };
/** A shortcut as people read it: "Ctrl+Shift+F" (or "⌘⇧F" on a Mac). */
export function pretty(keys: string | null | undefined): string {
  if (!keys) return "";
  // "Mod++": the + key itself (Italian keyboards have it without Shift)
  const plus = keys.endsWith("++");
  const parts = (plus ? keys.slice(0, -2) : keys).split("+").filter(Boolean);
  const key = plus ? "+" : parts.pop()!;
  const k = NICE[key] ?? key;
  if (isMac) return parts.map((p) => (p === "Mod" ? "⌘" : p === "Alt" ? "⌥" : p === "Shift" ? "⇧" : p)).join("") + k;
  return [...parts.map((p) => (p === "Mod" ? "Ctrl" : p)), k].join("+");
}

class Commands {
  /** Every command, in the order registered (menus keep it within each group). */
  list: Command[] = $state.raw([]);

  /** Adds or replaces commands by id. Returns a function that takes them away again. */
  register(cmds: Command[]) {
    const ids = new Set(cmds.map((c) => c.id));
    this.list = [...this.list.filter((c) => !ids.has(c.id)), ...cmds];
    return () => (this.list = this.list.filter((c) => !ids.has(c.id) || !cmds.includes(c)));
  }

  get(id: string) {
    return this.list.find((c) => c.id === id);
  }

  /** The shortcut a command has now: his own if he set one ("" means none), otherwise its default. */
  keysOf(c: Command | string): string {
    const cmd = typeof c === "string" ? this.get(c) : c;
    if (!cmd) return "";
    const mine = settings.shortcuts[cmd.id];
    return mine !== undefined ? mine : (cmd.keys ?? "");
  }
  allKeysOf(c: Command): string[] {
    const main = this.keysOf(c);
    return [main, ...(settings.shortcuts[c.id] === undefined ? (c.alsoKeys ?? []) : [])].filter(Boolean);
  }

  applies(c: Command) {
    try {
      return !c.when || c.when();
    } catch {
      return false;
    }
  }
  nameOf(c: Command) {
    return c.label ? c.label() : c.name;
  }

  run(id: string) {
    const c = this.get(id);
    if (c && this.applies(c)) void c.run();
  }

  /** The command another one's shortcut would clash with, if any. */
  takenBy(keys: string, except?: string): Command | undefined {
    if (!keys) return undefined;
    return this.list.find((c) => c.id !== except && this.allKeysOf(c).includes(keys));
  }

  setKeys(id: string, keys: string) {
    const c = this.get(id);
    if (!c) return;
    // A shortcut belongs to one command: whoever had it gives it up.
    for (const o of this.list) if (o.id !== id && this.allKeysOf(o).includes(keys)) settings.shortcuts[o.id] = "";
    if (keys === (c.keys ?? "")) delete settings.shortcuts[id];
    else settings.shortcuts[id] = keys;
    settings.shortcuts = { ...settings.shortcuts };
    saveSettings();
  }
  resetKeys(id?: string) {
    if (id) delete settings.shortcuts[id];
    else for (const k of Object.keys(settings.shortcuts)) delete settings.shortcuts[k];
    settings.shortcuts = { ...settings.shortcuts };
    saveSettings();
  }

  /** A key press: runs the command it belongs to, if one applies now. True when one ran. */
  handle(e: KeyboardEvent): boolean {
    if (e.defaultPrevented || e.isComposing) return false;
    const combo = comboOf(e);
    if (!combo) return false;
    const t = e.target as HTMLElement | null;
    const inField = !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT") && !t.closest(".cm-editor");
    const plain = !combo.includes("Mod") && !/(^|\+)F\d+$/.test(combo) && combo !== "Escape";
    for (const c of this.list) {
      if (!this.allKeysOf(c).includes(combo)) continue;
      if (!this.applies(c)) continue;
      if (inField && !c.anywhere && !combo.includes("Mod")) continue;
      if (plain && t?.closest?.(".cm-editor")) continue; // plain keys belong to the text
      e.preventDefault();
      e.stopPropagation();
      void c.run();
      return true;
    }
    return false;
  }
}

export const commands = new Commands();
