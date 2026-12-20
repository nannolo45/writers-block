// The open vault: its file list, the open notes (tabs) and their sessions, and the short messages shown at the
// bottom. The screens read this; the editor component keeps each tab's CodeMirror state.
import type { FormatKind } from "../editor/format";
import { writing } from "./writing.svelte";
import { submissions } from "./submissions.svelte";
import { organizer } from "./organizer.svelte";
import { comments } from "./comments.svelte";
import { versionsState } from "./versions.svelte";
import { iface } from "./interface.svelte";
import { noteBoard } from "./board.svelte";
import { NoteSession, moveVersions, nameOf, parentOf, isHidden, type Change, type Entry, type Platform, type SaveState } from "@wb/core";
import { host } from "../host";
import { settings, saveSettings, type RowInfo, type FoSettings } from "./settings.svelte";

export interface TabInfo {
  path: string;
  state: SaveState;
  error: string;
}

export interface Toast {
  id: number;
  text: string;
  action?: { label: string; run: () => void };
}

/** "Racconti/Il faro.md" → "Il faro". */
export const titleOf = (path: string) => nameOf(path).replace(/\.md$/i, "");
export const isNote = (path: string) => /\.md$/i.test(path);

/** Hooks the editor sets, so text that changed outside reaches the tab's CodeMirror state. */
export interface EditorHooks {
  reloaded(path: string, text: string): void;
  moved(from: string, to: string): void;
  focusTitle(): void;
  /** Jump to the next place where sync kept both texts. */
  nextChoice(): void;
  /** Select a stretch of the open note and show it. */
  select(from: number, to: number): void;
  /** Make changes in the open note, as one undo step. */
  apply(changes: { from: number; to: number; insert: string }[], label: string): void;
  /** The open note's text in the editor. */
  text(): string | null;
  /** Find and replace in the open note. */
  find(): void;
  /** The open note's selection, or null when no note is shown. */
  selection(): { from: number; to: number } | null;
  /** Scroll the open note so a place shows near the top, without moving the cursor or the focus. */
  scrollTo(pos: number): void;
  /** Draw the open note again (Story Planner's block heads changed). */
  redraw(): void;
  /** Bold, italic, a heading, a list… on the selection (the keyboard toolbar, Ctrl/Cmd+B and I). */
  format(kind: FormatKind): void;
  undo(): void;
  redo(): void;
}

let toastId = 0;

class Workspace {
  platform: Platform | null = null;
  root = $state("");
  name = $state("");
  ready = $state(false);
  /** The file list: from the saved list at first, then from the vault itself. */
  entries: Entry[] = $state.raw([]);
  /** True while the vault is being walked in the background. */
  checking = $state(false);
  tabs: TabInfo[] = $state([]);
  active: string | null = $state(null);
  /** 0.44.0: the tabs closed lately, the newest last (Reopen the closed tab, like a browser). */
  closedTabs: string[] = $state([]);
  toasts: Toast[] = $state([]);
  /** The open note as a reader counts it (core/readers): words, characters, and words selected. */
  stats = $state({ words: 0, characters: 0, selected: 0, choices: 0, goal: null as number | null, poem: "" });
  /** A note whose title should be selected as soon as it shows (a new note: typing names it). */
  wantTitle: string | null = $state(null);
  /** 0.45.0: a new tab is open with nothing in it yet: the note area shows views/NewTab.svelte's choices. */
  blankTab = $state(false);
  hooks: EditorHooks = { reloaded() {}, moved() {}, focusTitle() {}, nextChoice() {}, select() {}, apply() {}, text: () => null, find() {}, selection: () => null, scrollTo() {}, redraw() {}, format() {}, undo() {}, redo() {} };
  /** Something in the vault was changed by the author (saved, made, renamed, trashed): the sync is told. */
  changed: () => void = () => {};
  /** The author worked on a note: opened it, or a save of his typing (the Recent log and "Last modified" listen). */
  worked: (path: string, kind: "open" | "edit") => void = () => {};
  /** A path moved by the app or from outside (the file list's order and looks follow). */
  followMove: (from: string, to: string) => void = () => {};
  /** Renames that update links (state/links): asked before the app moves something, told after. */
  linkMover: { before(path: string): Promise<unknown>; after(plan: unknown, from: string, to: string): Promise<void> } | null = null;
  private async linksBefore(path: string): Promise<unknown> {
    if (!settings.updateLinks || !this.linkMover) return null;
    return this.linkMover.before(path).catch(() => null);
  }
  /** A note's comments and versions (`_comments`, `_versions`) go with it when the app renames or moves it. */
  dataMovers: ((from: string, to: string) => Promise<void>)[] = [
    async (from, to) => {
      versionsState.moved(from, to);
      if (await moveVersions(this.platform!, from, to)) this.changed();
    },
    async (from, to) => {
      await comments.store?.noteRenamed(from, to);
    },
  ];
  private carryData(from: string, to: string) {
    const notes = this.entries.filter((e) => e.kind === "file" && isNote(e.path) && (e.path === to || e.path.startsWith(to + "/"))).map((e) => e.path);
    void (async () => {
      for (const q of notes) {
        const old = from + q.slice(to.length);
        for (const m of this.dataMovers) await m(old, q).catch((e) => this.say(`What belongs to “${titleOf(q)}” could not all follow it: ${e instanceof Error ? e.message : e}`));
      }
    })();
  }
  private linksAfter(plan: unknown, from: string, to: string) {
    if (plan && this.linkMover) void this.linkMover.after(plan, from, to).catch((e) => this.say(`The links could not all be updated: ${e instanceof Error ? e.message : e}`));
  }
  private sessions = new Map<string, NoteSession>();
  private opening = new Map<string, Promise<NoteSession>>();
  private stopWatch: (() => void) | null = null;
  private refreshTimer: ReturnType<typeof setTimeout> | null = null;

  // ── messages ──────────────────────────────────────────────────────────────────────────────────────────────

  say(text: string, action?: Toast["action"], ms = 5000) {
    const id = ++toastId;
    this.toasts = [...this.toasts, { id, text, action }];
    setTimeout(() => this.dismiss(id), ms);
  }

  dismiss(id: number) {
    this.toasts = this.toasts.filter((t) => t.id !== id);
  }

  // ── the vault ─────────────────────────────────────────────────────────────────────────────────────────────

  async open(root: string) {
    await this.closeAll();
    this.stopWatch?.();
    this.ready = false;
    const { opened, platform } = await host.openVault(root);
    this.platform = platform;
    this.root = opened.root;
    this.name = opened.name;
    this.entries = opened.entries;
    for (const r of opened.recovered) {
      this.say(
        r.how === "restored"
          ? `Text typed in “${titleOf(r.path)}” before the app closed was put back.`
          : `“${titleOf(r.path)}” changed while the app was closed; the text typed here before is in its History.`,
        undefined,
        9000,
      );
    }
    this.stopWatch = platform.watch((c) => this.onChange(c));
    void writing.opened(platform).then(() => this.adoptSpelling());
    void submissions.opened(platform);
    void comments.opened(platform, (t) => this.say(t));
    versionsState.opened(platform, (t) => this.say(t));
    void organizer.opened(platform);
    void noteBoard.opened(platform, (t) => this.say(t));
    void iface.load();
    if (settings.vault !== opened.root) {
      // Another vault: its notes, not the last one's.
      settings.vault = opened.root;
      settings.tabs = [];
      settings.active = null;
      settings.expanded = [];
      settings.foAdopted = false;
      this.closedTabs = [];
    }
    void this.adoptOrganizer();
    void host.keepDays(settings.keepDays);
    this.tabs = settings.tabs.map((path) => ({ path, state: "saved", error: "" }));
    this.active = settings.active && settings.tabs.includes(settings.active) ? settings.active : (settings.tabs[0] ?? null);
    this.ready = true;
    saveSettings();
    // The screen is up from the saved list; now walk the vault itself.
    void this.refresh();
  }

  /** Walks the vault again (in the background: about 2 s on a phone). */
  async refresh() {
    if (!this.platform) return;
    this.checking = true;
    try {
      this.entries = await host.listAll();
      // Notes left open last time but gone since: their tabs close.
      const exists = new Set(this.entries.map((e) => e.path));
      for (const t of [...this.tabs]) if (!exists.has(t.path) && !this.sessions.get(t.path)?.unsaved) this.dropTab(t.path);
    } catch (e) {
      this.say(`The vault could not be read: ${e instanceof Error ? e.message : e}`);
    } finally {
      this.checking = false;
    }
  }

  private refreshSoon(ms = 1200) {
    if (this.refreshTimer) clearTimeout(this.refreshTimer);
    this.refreshTimer = setTimeout(() => {
      this.refreshTimer = null;
      void this.refresh();
    }, ms);
  }

  /** Back to the front (phone): changes may have been missed while away. */
  async checkAgain() {
    if (!this.platform) return;
    for (const s of this.sessions.values()) await s.onChange({ type: "modified", path: s.path });
    await this.refresh();
  }

  /** The first time: the languages and checks chosen in Obsidian's Spelling and Dictionary, if it is there. */
  private async adoptSpelling() {
    if (settings.spellAdopted || !this.platform) return;
    settings.spellAdopted = true;
    try {
      const raw = await this.platform.read(".obsidian/plugins/spell-dict/data.json");
      if (raw) {
        const d = JSON.parse(raw) as { enabled?: boolean; languages?: string[]; minLength?: number; skipCaps?: boolean; skipMixed?: boolean; checks?: string[] };
        const langs = (d.languages ?? []).map((l) => l.split("-")[0]).filter((l) => ["en", "it", "de"].includes(l));
        if (langs.length) settings.languages = [...new Set(langs)];
        if (typeof d.enabled === "boolean") settings.spelling = d.enabled;
        if (typeof d.minLength === "number") settings.minLength = d.minLength;
        if (typeof d.skipCaps === "boolean") settings.skipCaps = d.skipCaps;
        if (typeof d.skipMixed === "boolean") settings.skipMixed = d.skipMixed;
        if (Array.isArray(d.checks)) settings.checks = d.checks.filter((k) => ["spelling", "repeat", "forms", "tense", "spacing"].includes(k)) as typeof settings.checks;
        writing.languagesChanged();
      }
    } catch {
      // No plugin settings, or unreadable: the defaults stay.
    }
    saveSettings();
  }

  /** The first time: how File Organizer shows the list on this device (its settings in Obsidian), if it is there. */
  async adoptOrganizer() {
    if (settings.foAdopted || !this.platform) return;
    settings.foAdopted = true;
    try {
      const raw = await this.platform.read(".obsidian/plugins/file-organizer/data.json");
      if (raw) {
        const d = JSON.parse(raw) as { rowInfo?: Partial<RowInfo>; indent?: number; showSortLabels?: boolean; tabNames?: boolean; modifiedRules?: FoSettings["modifiedRules"]; expanded?: string[] };
        const fo = settings.fo;
        if (d.rowInfo && typeof d.rowInfo === "object") for (const k of Object.keys(fo.rowInfo) as (keyof RowInfo)[]) if (typeof d.rowInfo[k] === "boolean") fo.rowInfo[k] = d.rowInfo[k]!;
        if (typeof d.indent === "number" && d.indent >= 4 && d.indent <= 40) fo.indent = d.indent;
        if (typeof d.showSortLabels === "boolean") fo.sortLabels = d.showSortLabels;
        if (typeof d.tabNames === "boolean") fo.tabNames = d.tabNames;
        if (Array.isArray(d.modifiedRules) && d.modifiedRules.length) fo.modifiedRules = d.modifiedRules.filter((r) => r && ["open", "edit", "comment", "version"].includes(r.kind)).map((r) => ({ kind: r.kind, join: r.join === "and" ? "and" : "or" }));
        if (Array.isArray(d.expanded) && !settings.expanded.length) settings.expanded = d.expanded.filter((x) => typeof x === "string");
      }
    } catch {
      // No plugin settings, or unreadable: the defaults stay (the plugin's own defaults).
    }
    saveSettings();
  }

  /** Others told when a note is opened (its text then) and when the author's typing is saved (its text now). */
  openFollowers: ((path: string, text: string) => void)[] = [(path, text) => void versionsState.noteOpened(path, text)];
  savedFollowers: ((path: string, text: string) => void)[] = [(path, text) => void versionsState.saved(path, text)];

  /** Others that follow every change in the vault (Story Planner). */
  private followers = new Set<(c: Change) => void>();
  follow(fn: (c: Change) => void) {
    this.followers.add(fn);
    return () => this.followers.delete(fn);
  }

  private onChange(c: Change) {
    writing.changed(c);
    submissions.changed(c);
    comments.changed(c);
    organizer.changed(c);
    iface.changed(c);
    noteBoard.changed(c);
    for (const fn of this.followers) fn(c);
    for (const s of [...this.sessions.values()]) void s.onChange(c);
    // The list follows at once where it can, and is checked against the vault a moment later.
    const list = this.entries;
    if (c.type === "deleted") {
      this.entries = list.filter((e) => e.path !== c.path && !e.path.startsWith(c.path + "/"));
    } else if (c.type === "renamed") {
      this.entries = list.map((e) =>
        e.path === c.from ? { ...e, path: c.path } : e.path.startsWith(c.from + "/") ? { ...e, path: c.path + e.path.slice(c.from.length) } : e,
      );
    } else if (c.type === "created" && !list.some((e) => e.path === c.path)) {
      this.entries = [...list, { path: c.path, kind: isNote(c.path) || c.path.includes(".") ? "file" : "folder", size: 0, mtime: Date.now() }];
    }
    if (c.type !== "modified") this.refreshSoon();
  }

  // ── notes and tabs ────────────────────────────────────────────────────────────────────────────────────────

  /** The open note's session, opening it if needed. */
  session(path: string): Promise<NoteSession> {
    const s = this.sessions.get(path);
    if (s) return Promise.resolve(s);
    let p = this.opening.get(path);
    if (!p) {
      p = NoteSession.open(this.platform!, path).then((s) => {
        s.listen((e) => {
          const at = s.path;
          const tab = this.tabs.find((t) => t.path === at);
          switch (e.type) {
            case "state":
              if (tab) {
                tab.state = e.state;
                tab.error = e.error ?? "";
              }
              if (e.state === "saved") {
                this.changed();
                this.worked(at, "edit");
                for (const fn of this.savedFollowers) fn(at, s.text);
              }
              if (e.state === "failed") this.say(`“${titleOf(at)}” could not be saved: ${e.error}. Your text is kept; it will be tried again.`);
              break;
            case "reloaded":
              this.hooks.reloaded(at, e.text);
              for (const fn of this.reloadFollowers) fn(at, e.text);
              break;
            case "both-changed":
              this.say(`“${titleOf(at)}” was also changed outside the app. Your typing was kept; the other text is in its History.`, undefined, 9000);
              break;
            case "renamed": {
              const old = [...this.sessions].find(([, v]) => v === s)?.[0];
              if (old && old !== e.path) this.moved(old, e.path);
              break;
            }
            case "deleted":
              this.say(`“${titleOf(at)}” was deleted or moved outside the app.`);
              this.dropTab(at);
              break;
          }
        });
        this.sessions.set(path, s);
        this.opening.delete(path);
        for (const fn of this.openFollowers) fn(path, s.text);
        return s;
      });
      this.opening.set(path, p);
    }
    return p;
  }

  /** Notes shown in tiles beside the main note (state/tiles): their sessions stay open while they are tiled. */
  held = new Set<string>();
  /** Told when a note's text changed outside and nothing was unsaved here (the tiles show it). */
  reloadFollowers = new Set<(path: string, text: string) => void>();
  /** Told when an open note moved (the tiles follow). */
  movedFollowers = new Set<(from: string, to: string) => void>();
  /** A tile let go of its note: its session closes (or is dropped, when the note is gone), unless a tab still has it. */
  async release(path: string, gone = false) {
    this.held.delete(path);
    if (this.tabs.some((t) => t.path === path)) return;
    const s = this.sessions.get(path);
    if (s) {
      this.sessions.delete(path);
      if (gone) s.discard();
      else await s.close();
    }
  }

  sessionNow(path: string): NoteSession | undefined {
    return this.sessions.get(path);
  }

  /**
   * Opens a note. A note already open is shown in its tab. Otherwise it takes the place of the note in the current
   * tab (that one is saved and closed), or gets a tab of its own with `newTab` (Ctrl/Cmd+click, middle click, a new
   * note) or when nothing is open.
   */
  openNote(path: string, newTab = false) {
    // 0.44.0: Settings › General › "Notes open in a new tab" (a browser's way: the note open before stays in its tab)
    newTab ||= settings.newTabs;
    this.blankTab = false;
    if (!this.tabs.some((t) => t.path === path)) {
      const i = this.tabs.findIndex((t) => t.path === this.active);
      const tab: TabInfo = { path, state: "saved", error: "" };
      if (newTab || i < 0) this.tabs = [...this.tabs, tab];
      else {
        const old = this.active!;
        this.tabs = [...this.tabs.slice(0, i + 1), tab, ...this.tabs.slice(i + 1)];
        this.active = path;
        void this.closeTab(old, false);
      }
    }
    this.active = path;
    this.worked(path, "open");
    // Its folders open in the file list, so the note can be seen there.
    const folders: string[] = [];
    for (let p = parentOf(path); p; p = parentOf(p)) folders.push(p);
    if (folders.some((f) => !settings.expanded.includes(f))) settings.expanded = [...new Set([...settings.expanded, ...folders])];
    this.remember();
  }

  /** Closes a note's tab (its text saved first). `keep`: it can be reopened with Reopen the closed tab. */
  async closeTab(path: string, keep = true) {
    if (keep && this.tabs.some((t) => t.path === path)) this.closedTabs = [...this.closedTabs.filter((p) => p !== path), path].slice(-20);
    const s = this.held.has(path) ? undefined : this.sessions.get(path);
    if (s) {
      await s.close();
      this.sessions.delete(path);
    }
    this.dropTab(path);
  }

  private dropTab(path: string) {
    const s = this.held.has(path) ? undefined : this.sessions.get(path);
    if (s) {
      s.discard();
      this.sessions.delete(path);
    }
    const i = this.tabs.findIndex((t) => t.path === path);
    if (i < 0) return;
    this.tabs = this.tabs.filter((t) => t.path !== path);
    if (this.active === path) this.active = this.tabs[Math.min(i, this.tabs.length - 1)]?.path ?? null;
    this.remember();
  }

  /** 0.44.0: a tab dragged to another place (before `before`; null: the last). */
  moveTab(path: string, before: string | null) {
    const t = this.tabs.find((x) => x.path === path);
    if (!t || path === before) return;
    const rest = this.tabs.filter((x) => x.path !== path);
    const i = before === null ? -1 : rest.findIndex((x) => x.path === before);
    rest.splice(i < 0 ? rest.length : i, 0, t);
    this.tabs = rest;
    this.remember();
  }

  /** Every tab but this one closes (Close the other tabs). */
  async closeOthers(path: string) {
    for (const t of this.tabs.filter((x) => x.path !== path)) await this.closeTab(t.path);
    if (this.tabs.some((t) => t.path === path)) this.openNote(path);
  }

  /** The tabs after this one close (Close the tabs to the right). */
  async closeAfter(path: string) {
    const i = this.tabs.findIndex((t) => t.path === path);
    for (const t of this.tabs.slice(i + 1)) await this.closeTab(t.path);
  }

  /** The tab closed last opens again (one still in the vault). */
  reopenClosed(): boolean {
    const exists = new Set(this.entries.map((e) => e.path));
    while (this.closedTabs.length) {
      const p = this.closedTabs[this.closedTabs.length - 1];
      this.closedTabs = this.closedTabs.slice(0, -1);
      if (exists.has(p)) {
        this.openNote(p, true);
        return true;
      }
    }
    return false;
  }

  private remember() {
    settings.tabs = this.tabs.map((t) => t.path);
    settings.active = this.active;
    saveSettings();
  }

  /** A path moved (renamed by the app or from outside): tabs, sessions and the editor follow. */
  private moved(from: string, to: string) {
    const map = (p: string) => (p === from ? to : p.startsWith(from + "/") ? to + p.slice(from.length) : p);
    for (const [p, s] of [...this.sessions]) {
      const q = map(p);
      if (q !== p) {
        this.sessions.delete(p);
        this.sessions.set(q, s);
        if (s.path !== q) s.path = q;
        this.hooks.moved(p, q);
        if (this.held.delete(p)) this.held.add(q);
        for (const fn of this.movedFollowers) fn(p, q);
      }
    }
    for (const t of this.tabs) t.path = map(t.path);
    if (this.active) this.active = map(this.active);
    settings.expanded = settings.expanded.map(map);
    this.remember();
    this.followMove(from, to);
    for (const fn of this.pathFollowers) fn(from, to);
  }
  /** Told when the app renamed or moved a file or folder (canvases' file cards follow). */
  pathFollowers = new Set<(from: string, to: string) => void>();

  /**
   * Moves a note or folder to another path (the file list's drag and "Move to…"). Open notes are saved first and
   * follow. Fails, saying why, if the path is taken. Returns the new path.
   */
  async moveTo(path: string, to: string): Promise<string> {
    for (const s of this.sessions.values()) if (s.path === path || s.path.startsWith(path + "/")) await s.flush();
    const plan = await this.linksBefore(path);
    const done = await this.platform!.rename(path, to);
    const made = parentOf(done);
    this.entries = this.entries.map((e) =>
      e.path === path ? { ...e, path: done } : e.path.startsWith(path + "/") ? { ...e, path: done + e.path.slice(path.length) } : e,
    );
    // folders made for it (the archive keeps the path) show at once
    const have = new Set(this.entries.map((e) => e.path));
    const add: Entry[] = [];
    for (let p = made; p && !have.has(p); p = parentOf(p)) add.push({ path: p, kind: "folder", size: 0, mtime: Date.now() });
    if (add.length) this.entries = [...this.entries, ...add];
    this.moved(path, done);
    this.carryData(path, done);
    this.changed();
    this.linksAfter(plan, path, done);
    return done;
  }

  async flushAll() {
    await organizer.flush().catch(() => {});
    await Promise.all([...this.sessions.values()].map((s) => s.flush().catch(() => {})));
  }

  async closeAll() {
    await Promise.all([...this.sessions.values()].map((s) => s.close().catch(() => {})));
    this.sessions.clear();
  }

  // ── making, renaming, deleting ────────────────────────────────────────────────────────────────────────────

  freeName(folder: string, base: string, ext: string): string {
    const taken = new Set(this.entries.map((e) => e.path.toLowerCase()));
    const at = (n: number) => `${folder ? folder + "/" : ""}${base}${n > 1 ? ` (${n})` : ""}${ext}`;
    let n = 1;
    while (taken.has(at(n).toLowerCase())) n++;
    return at(n);
  }

  async newNote(folder = ""): Promise<string> {
    const path = await this.platform!.create(this.freeName(folder, "Untitled", ".md"), "");
    if (!this.entries.some((e) => e.path === path)) this.entries = [...this.entries, { path, kind: "file", size: 0, mtime: Date.now() }];
    // The title is selected so typing names the note.
    this.wantTitle = path;
    this.openNote(path, true);
    this.changed();
    return path;
  }

  async newFolder(folder = ""): Promise<string> {
    const path = await this.platform!.mkdir(this.freeName(folder, "New folder", ""));
    if (!this.entries.some((e) => e.path === path)) this.entries = [...this.entries, { path, kind: "folder", size: 0, mtime: Date.now() }];
    if (folder && !settings.expanded.includes(folder)) settings.expanded = [...settings.expanded, folder];
    saveSettings();
    return path;
  }

  /** A folder with this name, or "name (2)" if it is taken. */
  async newFolderNamed(path: string): Promise<string> {
    const made = await this.platform!.mkdir(this.freeName(parentOf(path), nameOf(path), ""));
    if (!this.entries.some((e) => e.path === made)) this.entries = [...this.entries, { path: made, kind: "folder", size: 0, mtime: Date.now() }];
    return made;
  }

  /** Renames a note or folder to `name` (a note keeps its .md). Returns the new path, or null if nothing changed. */
  async rename(path: string, name: string): Promise<string | null> {
    const entry = this.entries.find((e) => e.path === path);
    const folder = entry?.kind === "folder";
    let clean = name.replace(/[/\\]/g, " ").replace(/\s+/g, " ").trim();
    if (!clean) return null;
    // a file keeps its extension (a note its .md, a canvas its .canvas) when the new name has none of its own
    const ext = folder ? "" : (path.match(/\.[^./]+$/)?.[0] ?? "");
    if (ext && !clean.toLowerCase().endsWith(ext.toLowerCase())) clean += ext;
    const parent = parentOf(path);
    const to = parent ? `${parent}/${clean}` : clean;
    if (to === path) return null;
    for (const s of this.sessions.values()) if (s.path === path || s.path.startsWith(path + "/")) await s.flush();
    try {
      const plan = await this.linksBefore(path);
      const done = await this.platform!.rename(path, to);
      this.entries = this.entries.map((e) =>
        e.path === path ? { ...e, path: done } : e.path.startsWith(path + "/") ? { ...e, path: done + e.path.slice(path.length) } : e,
      );
      this.moved(path, done);
      this.carryData(path, done);
      this.changed();
      this.linksAfter(plan, path, done);
      return done;
    } catch (e) {
      this.say(String(e instanceof Error ? e.message : e).replace(/^Already exists: (.*)$/, "There is already a note or folder called “$1”."));
      return null;
    }
  }

  async trash(path: string) {
    for (const s of [...this.sessions.values()]) {
      if (s.path === path || s.path.startsWith(path + "/")) {
        await s.flush();
        this.dropTab(s.path);
      }
    }
    for (const t of [...this.tabs]) if (t.path === path || t.path.startsWith(path + "/")) this.dropTab(t.path);
    const where = await this.platform!.trash(path);
    this.entries = this.entries.filter((e) => e.path !== path && !e.path.startsWith(path + "/"));
    this.changed();
    this.say(`“${titleOf(path)}” moved to the trash.`, {
      label: "Undo",
      run: async () => {
        const back = await this.platform!.rename(where, path);
        await this.refresh();
        if (isNote(back)) this.openNote(back);
      },
    });
  }

  /** Puts an older text back. The current text is kept in the history first. */
  async restore(path: string, text: string) {
    const s = this.sessions.get(path);
    if (s) await s.flush();
    await host.writeBecause(path, text, "before restoring");
    if (s) await s.onChange({ type: "modified", path });
    this.changed();
    this.say(`An older text of “${titleOf(path)}” was put back. The text before it is in History.`);
  }

  /** Every open note saved now. */
  saveAll() {
    return this.flushAll();
  }

  /** A note written outside the editor (Find › Replace all): an open note reads it again. */
  async reloadIfOpen(path: string) {
    const s = this.sessions.get(path);
    if (s) await s.onChange({ type: "modified", path });
  }

  visibleEntries(): Entry[] {
    return this.entries.filter((e) => !isHidden(e.path));
  }
}

export const ws = new Workspace();
