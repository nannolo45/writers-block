<script lang="ts">
  // The app's frame (APP_DESIGN, section 5). Laptop: the top bar (the file list switch, back and forward, the note
  // tabs, the panel switch, ⋯), on the left where you are (Files, his views, Search, Submissions…), in the centre the
  // note or the story, on the right what belongs to the open note (Versions, Outline, Check), and the status line
  // (words, goals, Live/Source, sync). Phone: the screen strip (kit/ScreenStrip): Files · Note · Panels in a row, one
  // swipe per screen, Settings over them; Android's back button goes back along the screens visited.
  // Every action is a command (state/commands): the ⋯ menu, the palette (Ctrl/Cmd+K) and the shortcuts come from
  // that one list. The frame never scrolls as a page, and a solid band sits under the phone's status bar.
  import { onMount, untrack } from "svelte";
  import { updates } from "./state/updates.svelte";
  import { host, type AppInfo } from "./host";
  import { MARK_W, MARK_B } from "./kit/wbMark";
  import { launcherFor } from "./kit/launcher";
  import { settings, loadSettings, saveSettings, saveSettingsNow } from "./state/settings.svelte";
  import { ws, titleOf, isNote } from "./state/workspace.svelte";
  import Setup from "./views/Setup.svelte";
  import Tabs from "./views/Tabs.svelte";
  import Tour, { type TourStep } from "./kit/Tour.svelte";
  import { PARTS } from "./kit/parts";
  import Menu, { type MenuItem } from "./kit/Menu.svelte";
  import Dialog from "./kit/Dialog.svelte";
  import Palette from "./kit/Palette.svelte";
  import Switcher from "./kit/Switcher.svelte";
  import Links from "./views/Links.svelte";
  import Bible from "./views/Bible.svelte";
  import TagMove from "./views/TagMove.svelte";
  import { bible } from "./state/bible.svelte";
  import { links } from "./state/links.svelte";
  import Files from "./views/Files.svelte";
  import Editor from "./views/Editor.svelte";
  import Settings from "./views/Settings.svelte";
  import Versions from "./views/Versions.svelte";
  import Story from "./views/Story.svelte";
  import Comments from "./views/Comments.svelte";
  import ExportAs from "./views/ExportAs.svelte";
  import Import from "./views/Import.svelte";
  import Compile from "./views/Compile.svelte";
  import Book from "./views/Book.svelte";
  import BookSettings from "./views/BookSettings.svelte";
  import { comments } from "./state/comments.svelte";
  import Outline, { headingsOf } from "./views/Outline.svelte";
  import SyncPanel from "./views/SyncPanel.svelte";
  import Check from "./views/Check.svelte";
  import { submissions } from "./state/submissions.svelte";
  import { writing } from "./state/writing.svelte";
  import { organizer } from "./state/organizer.svelte";
  import { withGoal, parentOf } from "@wb/core";
  import ScreenStrip, { type StripScreen } from "./kit/ScreenStrip.svelte";
  import Splitter from "./kit/Splitter.svelte";
  import { setIconLook } from "./kit/icon";
  import { LOOKS, lookOf, prefsOf, accentSet, accent2Set, fontFamily, fontLift } from "./kit/looks";
  import { applyScale, scaleOf, stepScale } from "./kit/uiScale";
  import { attachNoteZoom, onZoomShown, zoomOf, zoomReset, zoomStep } from "./kit/noteZoom";
  import { loadMyFonts } from "./kit/myFonts";
  import TextTools from "./views/TextTools.svelte";
  import { ui } from "./state/ui.svelte";
  import { sync } from "./state/sync.svelte";
  import SyncDot from "./kit/SyncDot.svelte";
  import { inbox } from "./state/inbox.svelte";
  import { commands, pretty, GROUPS, type Command } from "./state/commands.svelte";
  import { planner } from "./story/controller.svelte";
  import StoryPane from "./story/StoryPane.svelte";
  import { storyName } from "@wb/core/src/story/index";
  import { icon } from "./kit/icon";
  import { iface } from "./state/interface.svelte";
  import { works } from "./state/works.svelte";
  import Library from "./views/Library.svelte";
  import { noteBoard } from "./state/board.svelte";
  import { tiles } from "./state/tiles.svelte";
  import Tiled from "./views/Tiled.svelte";
  import WorkHome from "./views/WorkHome.svelte";
  import Submissions from "./views/Submissions.svelte";
  import NewWork from "./views/NewWork.svelte";
  import Canvas from "./views/Canvas.svelte";
  import { canvases, isCanvas } from "./state/canvas.svelte";
  import Columns from "./views/Columns.svelte";
  import { boards } from "./state/kanban.svelte";
  import { kindItems, modeItems, makeItItems, chipText } from "./views/workMenus";
  import { MODE_NAMES, kindName, type Mode } from "@wb/core/src/works/kinds";
  import { views } from "./state/views.svelte";

  const phone = document.body.classList.contains("is-mobile");
  // Laptop: what the middle shows (the note, the story or Settings), and the panel beside it.
  /** Laptop: the Library zoomed into the open view (his own views only), or null for everything. */
  const libScope = $derived(phone ? null : views.scopeOf(views.current));
  let screen: "note" | "settings" | "story" | "library" | "home" | "canvas" = $state("note");
  type PanelTab = "story" | "versions" | "comments" | "links" | "bible" | "outline" | "check" | "today" | "book" | "booksettings";
  let panelTab: PanelTab = $state("outline");
  // 0.26: on the laptop the right column is always there: the panels beside a note, Today and next beside the Library.
  let panelOpen = $state(!document.body.classList.contains("is-mobile"));
  /** Versions opens with "Every save on this device" unfolded (History of this note). */
  let historyFirst = $state(false);
  // Phone: the screens visited, newest last; one browser history entry per screen above the first, so Android's
  // back gesture walks back along them.
  // A note's row, or a story's when the open note is part of the open story (PLAN, section 7, "The rows"); the
  // order of each is his, in Settings › Screens.
  type Place = string;
  const NAMES: Record<string, string> = { library: "Library", files: "Files", note: "Note", panels: "Panels", plan: "Plan", map: "Map", manuscript: "Manuscript", board: "Board", pane: "Board", order: "Order", revision: "Revision", versions: "Versions", binder: "Binder", submissions: "Submissions", bible: "Bible", book: "Book", booksettings: "Book settings" };
  /** The open work (Phase 4C): its mode decides the phone's row and, on the laptop, what the centre shows. */
  const work = $derived(works.current);
  /** 0.35.0: the story the open note belongs to (or the open work): the Story panel's timeline. */
  const storyWork = $derived.by(() => {
    const w = works.workOf(ws.active) ?? work;
    return w && w.kind !== "notes" && w.kind !== "none" ? w : null;
  });
  /** Ctrl+Shift+1–4: the Story panel opens on that stage of the story's flow, the keyboard in it. */
  function openStage(n: number) {
    if (!storyWork) return;
    const m = works.modesOf(storyWork)[n - 1];
    if (!m) return;
    openPanel("story");
    ui.storyAsk = { stage: m, n: ui.storyAsk.n + 1, at: Date.now() };
  }
  /** Ctrl+Shift+S: into the Story panel, or back to the text from it. */
  function storyFocus() {
    if (document.activeElement?.closest(".story")) {
      document.querySelector<HTMLElement>(".cm-content")?.focus();
      if (phone) show(noteScreen);
      return;
    }
    if (!storyWork) return;
    openPanel("story");
    ui.storyAsk = { stage: "", n: ui.storyAsk.n + 1, at: Date.now() };
  }
  // Plain values, so a plan changing (a drag on the map) does not redraw the story or rebuild the row mid-gesture.
  const workPath = $derived(work?.path ?? null);
  // 0.28.0 (his note: the work's header stayed after switching to another view): another view on the left, or a
  // note from outside the work, leaves the work.
  let leftSeen = ui.left;
  $effect(() => {
    const left = ui.left;
    const active = ws.active;
    untrack(() => {
      const w = workPath;
      const switched = left !== leftSeen;
      leftSeen = left;
      if (!w || left === "~work" || screen === "home" || screen === "story") return;
      const inside = !!active && (active === w || active.startsWith(w + "/"));
      if ((switched && !inside) || (active && !inside)) works.leave();
    });
  });
  const workHasModes = $derived(!!work && works.modesOf(work).length > 0);
  const storyIsWork = $derived(!!workPath && planner.key === workPath);
  const inStory = $derived(storyIsWork && (works.mode === "plan" || works.mode === "edit" || works.mode === "order"));
  $effect(() => {
    planner.inWork = storyIsWork;
    untrack(() => planner.drawSoon());
  });
  /** One row per mode, at most four names (APP_DESIGN 5.2, decision 2); outside a work, the Library and the note's row. */
  const MODE_ROWS = $derived(settings.modeRows as Record<Mode, string[]>);
  // In Plan, a work with a bible shows it in the place of Panels (APP_DESIGN 5.4), keeping the row at four names;
  // Panels' other tabs are about the open note, and stay in Write and Edit.
  const planBible = $derived(!!workPath && works.mode === "plan" && (void ws.entries, bible.shows(null)));
  const ROW: StripScreen[] = $derived(
    (workPath ? (workHasModes ? MODE_ROWS[works.mode].map((id) => (id === "panels" && planBible ? "bible" : id)) : ["binder", "note", "panels"]) : ["library", ...settings.noteRow]).map((id) => ({ id, name: NAMES[id] ?? id })),
  );
  /** The note's screen in the row shown: Note, or Manuscript in Edit. */
  const noteScreen = $derived(work && works.mode === "edit" ? "manuscript" : "note");
  let visited: Place[] = $state(["files"]);
  let skipPop = false;
  const here = $derived(visited[visited.length - 1]);
  const stripAtRaw = $derived(visited.filter((p) => p !== "settings" && p !== "versions" && p !== "canvas").pop() ?? "files");
  /** The screen of the row shown now: the note's screen keeps its place when the row changes. */
  const stripAt = $derived(ROW.some((r) => r.id === stripAtRaw) ? stripAtRaw : stripAtRaw === "note" || stripAtRaw === "manuscript" ? noteScreen : ROW[0].id);
  let info: AppInfo | null = $state(null);
  let started = $state(false);
  let welcome = $state(false);
  let welcomeError = $state("");
  /** 0.41.0: the first setup (views/Setup.svelte) is showing; it stays over the app until its last step is done. */
  let setup = $state(false);
  let start = $state("");
  /** 0.27.2: how wide a column must be for nothing in it to be cut (names, dates, tags): the widest shortfall of any
   *  element cut with "…" or clipped, added to the column's width. */
  function fitWidth(col: HTMLElement | null, min: number, max: number): number | null {
    if (!col) return null;
    let need = 0;
    for (const el of col.querySelectorAll<HTMLElement>("*")) {
      if (el.scrollWidth <= el.clientWidth + 1 || !el.clientWidth) continue;
      const cs = getComputedStyle(el);
      if (cs.overflowX === "auto" || cs.overflowX === "scroll") continue;
      if (cs.textOverflow !== "ellipsis" && cs.overflowX !== "hidden") continue;
      need = Math.max(need, el.scrollWidth - el.clientWidth);
    }
    return Math.round(Math.max(min, Math.min(max, col.getBoundingClientRect().width + need + 8)));
  }
  function fitFiles() {
    const w = fitWidth(document.querySelector<HTMLElement>("aside[data-col=files]"), 200, 520);
    if (w !== null) {
      settings.colFiles = w;
      saveSettings();
    }
  }
  function fitSide() {
    const w = fitWidth(document.querySelector<HTMLElement>("aside[data-col=panels]:not(.extra)"), 240, 720);
    if (w !== null) {
      settings.colSide = w;
      saveSettings();
    }
  }
  function fitExtra() {
    const ws_ = [...document.querySelectorAll<HTMLElement>("aside.side.extra")].map((c) => fitWidth(c, 220, 640) ?? 0);
    if (ws_.length) {
      settings.colExtra = Math.max(...ws_);
      saveSettings();
    }
  }
  // 0.27.1: the file list's width, so the header's left part lines up with it
  let filesW = $state(0);
  let mainW = $state(0);
  let hleftEl: HTMLDivElement | undefined = $state();
  const hleftX = $derived(filesW && hleftEl ? hleftEl.getBoundingClientRect().left : 0);
  let menu: { items: MenuItem[]; x: number; y: number; title?: string; width?: number } | null = $state(null);
  let tabsSheet = $state(false);
  let palette = $state(false);
  // 0.30.0: the note's Text tools (size, font, marks, highlight), from Aa; a second press closes them
  let textTools: { x: number; y: number } | null = $state(null);
  // 0.37.0: the note's zoom: Ctrl/Cmd+scroll and a pinch over a note, and the size shown for a moment after a change
  let zoomPill: number | null = $state(null);
  let zoomPillTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    onZoomShown((z) => {
      zoomPill = z;
      clearTimeout(zoomPillTimer);
      zoomPillTimer = setTimeout(() => (zoomPill = null), 1600);
    });
    return attachNoteZoom(window);
  });
  function uiStep(d: 1 | -1) {
    settings.uiScale = stepScale(scaleOf(settings.uiScale, phone), d);
    saveSettings();
  }
  function toggleTextTools(e?: MouseEvent) {
    if (textTools) {
      textTools = null;
      return;
    }
    const b = ((e?.currentTarget as HTMLElement | undefined) ?? document.querySelector<HTMLElement>(".ttbtn"))?.getBoundingClientRect();
    textTools = { x: b ? b.right - 340 : window.innerWidth - 360, y: b ? b.bottom + 6 : 56 };
  }
  let switcher: boolean | "tab" = $state(false);
  /** "Open a note beside…": the picker that tiles notes beside the main note. */
  let besidePicker = $state(false);
  function layoutMenu() {
    menu = { title: "Open a saved layout", x: window.innerWidth / 2 - 120, y: 80, items: settings.tileLayouts.map((l) => ({ label: l.name, run: () => tiles.openLayout(l.name) })) };
  }
  // A tile opened from a menu: the note's screen shows (on the phone it is where the tiles are).
  $effect(() => {
    if (!tiles.wantShow) return;
    untrack(() => toNote());
  });
  /** Settings opens at this section (Shortcuts…). */
  let settingsAt: string | null = $state(null);

  // ── look ────────────────────────────────────────────────────────────────────────────────────────────────────
  // Line widths in the note's own text size, so the title (larger) lines up with the text.
  const WIDTH = { narrow: 34, medium: 40, wide: 50, full: 0 };
  // The device's own light or dark, for the looks set to "Same as the device".
  let deviceDark = $state(matchMedia("(prefers-color-scheme: dark)").matches);
  // Laptop app: the window's buttons from the system, or the app's own on the left or right of the top bar.
  const winButtons = $derived(host.inApp && !phone && settings.windowButtons !== "system" ? settings.windowButtons : null);
  $effect(() => {
    if (host.inApp && !phone) void host.windowFrame(!winButtons).catch(() => {});
  });
  let lastLauncher = "";
  // The look (kit/looks.ts): its name and each of its settings as data attributes on the root, read by kit/looks.css;
  // its accent and the colours made from it as variables.
  $effect(() => {
    const r = document.documentElement;
    const def = lookOf(settings.look);
    const prefs = prefsOf(def.id, settings.lookPrefs);
    setIconLook(def.id);
    for (const k of Object.keys(r.dataset)) if (k.startsWith("lk")) delete r.dataset[k];
    for (const k of ["--accent", "--accent-ink", "--accent-soft", "--select", "--accent-2", "--accent-2-ink", "--accent-2-soft"]) r.style.removeProperty(k);
    {
      const dark = prefs.mode === "dark" || (prefs.mode === "system" && deviceDark);
      r.dataset.look = def.id;
      r.dataset.theme = dark ? "look-dark" : "look-light";
      if (dark) r.dataset.dark = "";
      else delete r.dataset.dark;
      for (const o of def.options) if (o.id !== "mode") r.dataset["lk" + o.id[0].toUpperCase() + o.id.slice(1)] = prefs[o.id];
      // The screen names are always on top (0.24: the views of Files sit at the bottom, easier to reach).
      r.dataset.lkNav = "top";
      const page = getComputedStyle(r).getPropertyValue("--bg").trim();
      for (const [k, v] of Object.entries(accentSet(prefs.accent, page, dark))) r.style.setProperty(k, v);
    }
    ui.pageBg = getComputedStyle(r).getPropertyValue("--bg").trim() || ui.pageBg;
    // 0.29.2: the phone's launcher icon in this accent (switched when the app goes out of sight)
    if (host.inApp && phone) {
      const alias = launcherFor(prefs.accent);
      if (alias && alias !== lastLauncher) {
        lastLauncher = alias;
        void host.launcherIcon(alias).catch(() => {});
      }
    }
    // 0.26.2: the second accent, in every look (Classic too)
    {
      const page = getComputedStyle(r).getPropertyValue("--bg").trim() || "#ffffff";
      const dark = r.dataset.dark !== undefined;
      for (const [k, v] of Object.entries(accent2Set(prefs.accent2, page, dark))) r.style.setProperty(k, v);
    }
  });
  $effect(() => {
    document.documentElement.dataset.bars = settings.bars === "bold" ? "bold" : "quiet";
  });
  /** Android's font size setting as a factor (1 elsewhere); see scripts/android-activity.mjs. */
  const sysFont = (() => {
    try {
      const z = (window as unknown as { WBFont?: { scale(): number } }).WBFont?.scale();
      return z && z >= 50 && z <= 300 ? z / 100 : 1;
    } catch {
      return 1;
    }
  })();
  $effect(() => {
    const r = document.documentElement;
    // 0.37.0: the note's zoom scales the text and the line width together (kit/noteZoom.ts)
    const prefsK = prefsOf(settings.look, settings.lookPrefs);
    const writeId = settings.lookPrefs?.[settings.look]?.write ?? prefsK.write;
    // 0.45.0: a font drawn small on its body (EB Garamond, Courier…) is drawn a little bigger (kit/looks.ts fontLift)
    // 0.46.1: the phone's own font size (Android's text zoom, switched off in the WebView because it enlarged text
    // after layout and clipped names in the grid) applied here instead, where the layout follows it
    const sys = sysFont;
    const size = Math.round(settings.textSize * zoomOf() * fontLift(writeId) * sys) / 100;
    const menu = ((settings.menuText || 110) / 100) * sys;
    r.style.setProperty("--ui-k", String(Math.round(menu * fontLift(prefsK.ui) * 1000) / 1000));
    r.style.setProperty("--title-k", String(Math.round(menu * fontLift(prefsK.headline) * 1000) / 1000));
    r.style.setProperty("--write-k", String(Math.round(fontLift(writeId) * sys * 1000) / 1000));
    r.style.setProperty("--icon-k", String(Math.round((menu / sys) * (phone ? 1.15 : 1) * 1000) / 1000));
    r.style.setProperty("--text-size", `${size}px`);
    const w = WIDTH[settings.lineWidth];
    r.style.setProperty("--line-width", w ? `${w * size}px` : "100%");
    void loadMyFonts($state.snapshot(iface.data.fonts)); // 0.30.0: his own fonts, before the names are looked up
    const chosen = settings.lookPrefs?.[settings.look]?.write;
    const write = chosen ?? prefsOf(settings.look, settings.lookPrefs).write;
    r.style.setProperty("--editor-font", fontFamily(write));
    // Titles and headings, menus and lists: chosen in Settings › Look › Text, each look starting on its own.
    const prefs = prefsOf(settings.look, settings.lookPrefs);
    r.style.setProperty("--title-font", fontFamily(prefs.headline));
    r.style.setProperty("--font", fontFamily(prefs.ui));
    // 0.30.0: each font's weight and italic (Settings › Look › Text), the look's own when not set
    for (const [slot, pre] of [["write", "write"], ["headline", "title"], ["ui", "ui"]] as const) {
      const st = settings.fontStyle?.[slot];
      // 0.38.1: the variables every weight and italic of that font's CSS reads (fontRoles.ts): its weight, its
      // stronger step (folders, open items, bold in a note), and italic
      const w = st?.w ?? 0;
      const strong = pre === "write" ? Math.min(900, Math.max(700, w + 300)) : pre === "ui" ? Math.min(900, w + 200) : w;
      if (w) { r.style.setProperty(`--${pre}-wt`, String(w)); r.style.setProperty(`--${pre}-wt-b`, String(strong)); }
      else { r.style.removeProperty(`--${pre}-wt`); r.style.removeProperty(`--${pre}-wt-b`); }
      if (st?.i) r.style.setProperty(`--${pre}-it`, "italic");
      else r.style.removeProperty(`--${pre}-it`);
      if (st?.w) r.style.setProperty(`--${pre}-w`, String(st.w));
      else r.style.removeProperty(`--${pre}-w`);
      if (st?.i) r.dataset[`${pre}Italic`] = "";
      else delete r.dataset[`${pre}Italic`];
      if (st?.w) r.dataset[`${pre}Weight`] = "";
      else delete r.dataset[`${pre}Weight`];
    }
    if (settings.highlight) r.style.setProperty("--hl", settings.highlight);
    else r.style.removeProperty("--hl");
    ui.pageBg = getComputedStyle(r).getPropertyValue("--bg").trim() || ui.pageBg;
  });
  // 0.30.0: the interface size (kit/uiScale.ts), again when the window changes size (Auto follows it)
  let winW = $state(window.innerWidth);
  onMount(() => {
    const f = () => (winW = window.innerWidth);
    window.addEventListener("resize", f);
    return () => window.removeEventListener("resize", f);
  });
  $effect(() => {
    void winW;
    applyScale(scaleOf(settings.uiScale, phone), phone);
  });
  // 0.47.1 (his note: Android's Back closed the app): Tauri hands Back to the page. It closes what is open on top
  // (a menu, a sheet), else steps back like the browser's Back (the screen, the setting before); with nothing left
  // to go back to, the app goes to the background (WBApp.leave, scripts/android-activity.mjs).
  function appBack() {
    if (menu) menu = null;
    else if (palette) palette = false;
    else if (tabsSheet) tabsSheet = false;
    else if (ui.syncSheet) ui.syncSheet = false;
    else if (ui.settingsPage || ui.focus || visited.length > 1) {
      const before = visited.length;
      let popped = false;
      const onPop = () => (popped = true);
      window.addEventListener("popstate", onPop, { once: true });
      history.back();
      // the history may hold nothing to go back to (entries made without a tap): step back by hand
      setTimeout(() => {
        window.removeEventListener("popstate", onPop);
        if (!popped && visited.length === before && visited.length > 1) visited = visited.slice(0, -1);
      }, 250);
    } else (window as unknown as { WBApp?: { leave(): void } }).WBApp?.leave();
  }
  onMount(() => {
    if (!phone || !("__TAURI_INTERNALS__" in window)) return;
    let off: (() => void) | undefined;
    import("@tauri-apps/api/app")
      .then(({ onBackButtonPress }) => onBackButtonPress(() => appBack()))
      .then((l) => (off = () => void l.unregister()))
      .catch(() => {});
    return () => off?.();
  });
  // "Same as the device": the page colour follows the device switching between light and dark.
  onMount(() => {
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const f = () => {
      deviceDark = mq.matches;
      ui.pageBg = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim() || ui.pageBg;
    };
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  });

  // ── start ───────────────────────────────────────────────────────────────────────────────────────────────────
  async function openVault(path: string) {
    welcomeError = "";
    try {
      await ws.open(path);
      welcome = false;
      await planner.opened();
      await works.opened(ws.platform!);
      tiles.opened();
      if (!phone && (!ws.active || settings.centre === "library") && !works.open) screen = "library";
      if (phone && !ws.active && !works.open) visited = ["library"];
      // The vault's sync: what GitHub has comes in first, before anything typed here goes out.
      await sync.load();
      sync.auto({ recheck: true });
      void takeShared();
    } catch (e) {
      welcomeError = String(e instanceof Error ? e.message : e).replace(/^Error: /, "");
      welcome = true;
    }
  }

  onMount(async () => {
    await loadSettings();
    info = await host.info();
    start = settings.vault ?? (await host.defaultVault());
    ws.follow((c) => {
      planner.changed(c);
      works.changed(c);
    });
    writing.onWords = () => works.recordSoon();
    if (!host.inApp) Object.assign(window, { wbPlanner: planner, wbHooks: () => ws.hooks, wbSettings: settings, wbCommands: commands, wbSync: sync, wbWorks: works, wbWs: ws }); // for screen tests
    registerCommands();
    boards.start();
    const ask = new URLSearchParams(location.search);
    if (settings.vault) await openVault(settings.vault);
    else if (!host.inApp && !ask.has("setup")) await openVault(start); // the browser's pretend vault
    else welcome = true;
    // a new install (or a vault that no longer opens) gets the first setup; `?setup` shows it in the browser
    if (welcome) setup = true;
    started = true;
    if (!setup && host.inApp && !settings.tourSeen) {
      // 0.41.0: an install from before the tour is offered it once
      ws.say("New: a short tour of the app, one part at a time.", { label: "Take the tour", run: () => startTour() }, 20000);
      settings.tourSeen = true;
      saveSettings();
    } else if (!setup && ask.has("tour")) startTour();
    if (info) updates.start(info.version, info.os);

    ws.changed = () => sync.soon();
    host.onCloseRequested(async () => {
      await ws.flushAll();
      await saveSettingsNow();
      await host.quit();
    });
    // Backgrounding (PLAN, section 7): leaving the app saves everything and sends it; coming back looks at the
    // files again, takes what was shared, and fetches what changed elsewhere, but only after a real absence (a
    // glance at another app does not cost a sync each time, which spares the battery and the data).
    let hiddenAt = 0;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        hiddenAt = Date.now();
        void ws.flushAll();
        void saveSettingsNow();
        sync.auto(); // what was typed goes out before the phone puts the app to sleep
      } else {
        const away = hiddenAt ? Date.now() - hiddenAt : Infinity;
        void takeShared();
        void updates.auto();
        void ws.checkAgain().then(() => {
          if (away >= 60_000) sync.auto({ recheck: true });
        });
      }
    });
    window.addEventListener("pagehide", () => void ws.flushAll());
    window.addEventListener("popstate", () => {
      // A Settings section open as its own page: Back returns to the list of sections.
      if (ui.settingsPage) {
        ui.settingsPage = null;
        return;
      }
      if (phone && ui.focus) {
        ui.focus = false;
        return;
      }
      if (!phone) screen = "note";
      else if (skipPop) skipPop = false;
      else if (visited.length > 1) visited = visited.slice(0, -1);
    });
    document.addEventListener("fullscreenchange", () => (ui.full = !!document.fullscreenElement || ui.full));
  });

  // ── the tour of the app (0.41.0) ─────────────────────────────────────────────────────────────────────────────
  // After the first setup (or from ⋮ › App › Tour of the app, Settings › General › Parts): one stop per part of the
  // app, named as in kit/parts.ts, the app moving to where each part is. kit/Tour.svelte draws it.
  function startTour() {
    if (ui.tour) return;
    menu = null;
    palette = false;
    // Settings closes first: the tour shows the app itself
    if (phone ? here === "settings" : screen === "settings") {
      if (ui.settingsPage) {
        ui.settingsPage = null;
        history.go(-2);
      } else back();
    }
    // the phone's tour walks the usual row (Library, Files, Note, Panels), not a work's stages
    if (phone && workPath) works.leave();
    setTimeout(() => (ui.tour = true), 350);
  }
  $effect(() => {
    if (ui.wantTour) untrack(() => startTour());
  });
  const keyOf = (part: string) => {
    const k = PARTS[part]?.key;
    return k && commands.keysOf(k) ? pretty(commands.keysOf(k)) : undefined;
  };
  const inRow = (id: string) => ROW.some((r) => r.id === id);
  /** The Note and Panels stops need a note: with none open, the newest one opens (outside the app's folders). */
  function tourNote(): boolean {
    if (ws.active) return true;
    const n = ws.entries.filter((e) => e.kind === "file" && isNote(e.path) && !e.path.split("/").some((x) => x.startsWith(".") || x.startsWith("_"))).sort((a, b) => b.mtime - a.mtime)[0];
    if (n) ws.openNote(n.path);
    return !!n;
  }
  /** Phone: move to a screen of the row, or skip the stop when this row has no such screen (a work's row). */
  const onScreen = (id: string) => () => {
    if (!inRow(id)) return false;
    show(id);
  };
  const tourSteps = (): TourStep[] =>
    phone
      ? [
          { title: "A tour of Writer’s Block", text: "A minute, one part at a time. Tap Next, or End tour whenever you like." },
          { title: PARTS.screenrow.name, sel: ".strip .names", before: onScreen("library"), text: "The app is a row of screens: Library, Files, Note and Panels. Swipe sideways, or tap a name, to move between them." },
          { title: "The Library", sel: "[data-screen=library] header.bar ~ *", before: onScreen("library"), text: "Home: Continue writing, your works, goals and what is next. Hold a section and drag it to arrange the Library your way." },
          { title: PARTS.files.name, sel: "[data-screen=files] .files", before: onScreen("files"), text: "Your notes and folders. Tap a folder to open it; hold a row for its menu: move, rename, tags and colour." },
          { title: PARTS.folderstb.name, sel: "[data-screen=files] .files .head", before: onScreen("files"), text: "New note, new folder, filter and more, above the list." },
          { title: PARTS.viewsbar.name, sel: "[data-screen=files] .vbar", before: onScreen("files"), text: "Folders, Search, Submissions and the views you make. Views shows them all; hold one and drag to choose which stay here." },
          { title: PARTS.note.name, sel: "[data-screen=note] .cm-editor", before: () => { tourNote(); return onScreen("note")(); }, text: "Where you write. While you type, the Keyboard toolbar sits above the keyboard with formatting and your own buttons; Aa (Text tools) changes size and font." },
          { title: PARTS.panels.name, sel: "[data-screen=panels] .pbar", before: () => { tourNote(); return onScreen("panels")(); }, text: "What belongs to the open note: Story, Versions, Comments, Links, Outline, Check. The Panel bar changes the panel; hold one and drag to arrange." },
          { title: PARTS.more.name, sel: ".strip .send .appbtn", text: "The W at the end of the Screen row: its dot shows the sync (green when synced). Tap it for Sync, Settings, Import and this tour. The note's own things are in the ⋯ on the note's header." },
          { title: "That is the tour", text: "Settings › General › Parts shows every part with its name. Take the tour again from the More menu (⋮) › App › Tour of the app." },
        ]
      : [
          { title: "A tour of Writer’s Block", text: "A minute, one part at a time. → or Enter for the next stop, ← to go back, Esc ends the tour." },
          { title: PARTS.topbar.name, sel: "header.tabs-bar", text: "Back and forward, the Library tab, a tab for each open note, Text tools, Settings and the More menu. Your own buttons can go here too (Settings › Buttons and keys)." },
          { title: "The Library", keys: keyOf("librarytab"), sel: "section[data-col=note]", before: () => { works.showLibrary(); screen = "library"; }, text: "Home, and the first tab: Continue writing, your works, goals and what is next. Hold a section and drag it to arrange the Library your way." },
          { title: PARTS.files.name, keys: keyOf("files"), sel: "aside[data-col=files]", before: () => { if (!settings.sidebar) { settings.sidebar = true; saveSettings(); } }, text: "Your notes and folders. Click a folder to open it; right-click or hold a row for its menu: move, rename, tags and colour." },
          { title: PARTS.views.name, keys: keyOf("views"), sel: "aside[data-col=files] .vswb", text: "Changes what Files shows: Folders (everything), Search, Submissions, or views you make yourself." },
          { title: PARTS.folderstb.name, sel: "aside[data-col=files] .files .head", text: "New note, new folder, filter and more, above the list." },
          { title: PARTS.note.name, sel: "section[data-col=note]", before: () => { if (tourNote()) screen = "note"; }, text: "Where you write. Each open note has a tab in the Top bar; Ctrl+T opens another. Markdown marks stay out of sight away from the cursor." },
          { title: PARTS.texttools.name, keys: keyOf("texttools"), sel: ".ttbtn", when: () => ws.active || ws.entries.some((e) => isNote(e.path)), before: () => { if (!tourNote()) return false; screen = "note"; }, text: "Size, font, marks, highlight and zoom of the note's text." },
          { title: PARTS.panels.name, keys: keyOf("panels"), sel: "aside[data-col=panels]", before: () => { if (tourNote()) { screen = "note"; panelOpen = true; } }, text: "What belongs to the open note: Story, Versions, Comments, Links, Outline, Check. Beside the Library it shows Today and next." },
          { title: PARTS.status.name, sel: "footer.status", text: "Saved or not, words and characters, goals and sync, at a glance." },
          { title: PARTS.settings.name, keys: keyOf("settings"), sel: "header.tabs-bar .cog", text: "Everything you can change, in five sections, with a search at the top." },
          { title: PARTS.more.name, sel: "header.tabs-bar [title='More menu']", text: `Quick items, then submenus. Every action is also in Commands (${pretty(commands.keysOf("app.palette"))}), and most have a key: More menu › App › Shortcuts.` },
          { title: "That is the tour", text: "Settings › General › Parts shows every part with its name. Take the tour again from the More menu (⋮) › App › Tour of the app." },
        ];

  // ── moving between screens ──────────────────────────────────────────────────────────────────────────────────
  /** Phone: show a screen. Going to one already visited goes back to it, so Back never repeats a screen. */
  function show(p: Place) {
    if (p === here) return;
    const i = visited.lastIndexOf(p);
    if (i >= 0) {
      let k = visited.length - 1 - i;
      if (ui.settingsPage) {
        ui.settingsPage = null;
        k += 1;
      }
      visited = visited.slice(0, i + 1);
      skipPop = true;
      history.go(-k);
    } else {
      visited = [...visited, p];
      history.pushState({ p }, "");
    }
  }
  function back() {
    history.back();
  }
  links.showNote = () => toNote();
  /** 0.45.0: a new tab shows its choices (views/NewTab.svelte), like Obsidian's, instead of a search to fill in. */
  function newTab() {
    ws.blankTab = true;
    toNote();
  }
  function toNote() {
    if (phone) show(noteScreen);
    else if (screen !== "story" || planner.shownView !== "edit" || !planner.shownMs || !inStory) screen = "note";
    settings.centre = "note";
  }
  /** A note opened from the Library or a work's binder: inside a work it opens in Write (or Edit, if he is there). */
  function openFrom(path: string) {
    if (isCanvas(path)) return canvases.open(path);
    // A piece opened from its collection keeps the collection's modes (decision 9), even if it is a work itself.
    const cur = works.current;
    const of = cur?.folder && path.startsWith(cur.path + "/") ? cur : works.workOf(path);
    // In Publish on the laptop the text opens beside the book page, which follows it.
    const keep = works.mode === "write" || works.mode === "edit" || works.mode === "submit" || (works.mode === "publish" && !phone);
    if (of && of.path === works.open && works.modesOf(of).length && !keep) works.mode = "write";
    ws.openNote(path);
    if (!phone && works.mode === "edit" && of?.path === works.open) {
      screen = "story";
      return;
    }
    toNote();
  }
  /** The Library, the home or a mode's screen, when the works ask for it. */
  $effect(() => {
    const w = works.want;
    if (!w.n) return;
    untrack(() => {
      if (w.what === "library") {
        works.leave();
        settings.centre = "library";
        saveSettings();
        if (phone) {
          visited = ["library"];
          history.pushState({ p: "library" }, "");
        } else screen = "library";
      } else if (w.what === "home") {
        if (phone) show("binder");
        else {
          screen = "home";
          if (settings.sidebar) ui.left = "~work";
        }
      } else if (w.what === "mode") {
        const m = works.mode;
        if (phone) show((MODE_ROWS[m].find((x) => x !== "binder") ?? "binder") as Place);
        else {
          screen = m === "plan" || m === "order" || m === "edit" ? "story" : "note";
          if (m === "submit") showLeft("~subs");
          // Publish: the text in the middle, the book page beside it
          if (m === "publish") {
            panelTab = "book";
            panelOpen = true;
          }
        }
      }
    });
  });
  /** A canvas opened (Files, the binder, the quick switcher): the centre on the laptop, over the row on the phone. */
  $effect(() => {
    if (!canvases.want) return;
    untrack(() => {
      if (phone) show("canvas");
      else screen = "canvas";
    });
  });
  /** Where a note is, for the phone's note header: its folders (the last two), or Library at the top. */
  function whereOfNote(path: string): string {
    const dir = parentOf(path);
    return dir ? dir.split("/").slice(-2).join(" › ") : "Library";
  }
  function chipMenu(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const note = ws.active;
    const c = chipText(note);
    const at = { x: r.left, y: r.bottom + 4 };
    if (c.inWork && work) menu = { title: `${work.title}`, ...at, items: modeItems(work, () => setTimeout(() => (menu = { title: "Kind", ...at, items: kindItems(work.path, work.folder) }))) };
    else {
      const of = works.workOf(note);
      if (of) void works.enter(of.path, works.modesOf(of).includes("write") ? "write" : works.modesOf(of)[0]);
      else if (note) menu = { title: "Make it a story", ...at, items: makeItItems(note) };
    }
  }
  /** The left side comes forward: laptop, the file list opens; phone, the Files screen. */
  function showLeft(tab?: string) {
    if (tab) ui.left = tab;
    if (phone) show("files");
    else if (!settings.sidebar) {
      settings.sidebar = true;
      saveSettings();
    }
  }
  $effect(() => {
    if (ui.wantLeft) untrack(() => showLeft());
  });

  // ── back and forward: the notes opened, in order ────────────────────────────────────────────────────────────
  let backList: string[] = $state([]);
  let fwdList: string[] = $state([]);
  let lastActive: string | null = null;
  let navigating = false;
  $effect(() => {
    const a = ws.active;
    untrack(() => {
      if (a === lastActive) return;
      if (!navigating && lastActive && a) {
        backList = [...backList.filter((p) => p !== lastActive), lastActive].slice(-50);
        fwdList = [];
      }
      navigating = false;
      lastActive = a;
    });
  });
  function goBack() {
    const to = backList.at(-1);
    if (!to) return;
    navigating = true;
    backList = backList.slice(0, -1);
    if (ws.active) fwdList = [...fwdList, ws.active];
    ws.openNote(to);
    toNote();
  }
  function goForward() {
    const to = fwdList.at(-1);
    if (!to) return;
    navigating = true;
    fwdList = fwdList.slice(0, -1);
    if (ws.active) backList = [...backList, ws.active];
    ws.openNote(to);
    toNote();
  }

  // ── stories ─────────────────────────────────────────────────────────────────────────────────────────────────
  /** "Plan this story", "Open its story": the story comes forward (laptop: its screen; phone: Plan). */
  $effect(() => {
    if (!planner.wantShow) return;
    if (phone) untrack(() => show(ROW.some((r) => r.id === "plan") ? "plan" : ROW[1]?.id ?? "files"));
    else screen = "story";
  });
  /** Phone: the story moves the strip (Write it → Manuscript, the Versions button → Versions). */
  $effect(() => {
    const w = planner.wantScreen;
    if (w.n && phone) untrack(() => show(w.id));
  });
  $effect(() => {
    planner.phoneAt = stripAt;
    planner.drawSoon();
  });
  /** Laptop: the story's screen shows the editor beside Edit when the manuscript is on. */
  const storyEditor = $derived((screen as string) === "story" && planner.shownView === "edit" && planner.shownMs && !planner.isViewing && (inStory || !work));
  function closeStory() {
    planner.close();
    if (screen === "story") screen = "note";
  }
  function openSettings(at: string | null = null) {
    settingsAt = at;
    if (!at && ui.settingsPage) {
      ui.settingsPage = null;
      history.back();
    }
    if (phone) show("settings");
    else if (screen !== "settings") {
      history.pushState({ p: "settings" }, "");
      screen = "settings";
    }
  }
  /** 0.28.0 (his rule: "clicking it again should close it", everywhere): the cog opens Settings, and closes it. */
  function cog() {
    if (phone ? here === "settings" : screen === "settings") {
      if (!phone && ui.settingsPage) {
        ui.settingsPage = null;
        history.go(-2);
      } else back();
    } else openSettings();
  }
  /** The right column beside a note by default; on the other screens (a story…) only when asked for. */
  let panelHere = $state(false);
  $effect(() => {
    void screen;
    untrack(() => (panelHere = false));
  });
  function openPanel(tab: PanelTab) {
    panelTab = tab;
    panelHere = true;
    if (phone) show("panels");
    else panelOpen = true;
  }
  /** Laptop: the panel's switcher (Ctrl+Shift+P): every panel, the open one ticked. */
  function panelMenu(e?: MouseEvent, idx = -1) {
    const b = ((e?.currentTarget as HTMLElement | undefined) ?? document.querySelector<HTMLElement>(".pswb, .pdtab.on"))?.getBoundingClientRect();
    const cur = idx < 0 ? panelTab : extraPanels[idx];
    // 0.27.1: as wide as its button and right under it; each panel with its icon
    menu = {
      title: "",
      x: b ? b.left : window.innerWidth - 260,
      y: b ? b.bottom + 4 : 90,
      width: b ? Math.round(b.width) : 0,
      items: [
        ...PANEL_TABS.map(([t, label]) => ({ label, icon: PANEL_ICONS[t], on: cur === t, run: () => setPanelAt(idx, t) })),
        ...(idx < 0 && besideChoices.length ? [{ label: "Open another beside ›", icon: "columns-2", sep: true, keys: pretty(commands.keysOf("view.panelBeside")), run: () => setTimeout(() => besideMenu(b)) }] : []),
      ],
    };
  }
  function setPanelAt(idx: number, t: PanelTab) {
    if (idx < 0) {
      panelTab = t;
      panelOpen = true;
      settings.extraPanels = extraPanels.filter((x) => x !== t);
    } else settings.extraPanels = extraPanels.map((x, i) => (i === idx ? t : x)).filter((x, i, all) => all.indexOf(x) === i && (i === idx || x !== t));
    saveSettings();
  }
  function besideMenu(b?: DOMRect) {
    menu = {
      title: "Open beside",
      x: b ? b.left : window.innerWidth - 260,
      y: b ? b.bottom + 4 : 90,
      width: b ? Math.round(b.width) : 0,
      items: besideChoices.map(([t, label]) => ({ label, icon: PANEL_ICONS[t], run: () => addBeside(t) })),
    };
  }
  function addBeside(t: PanelTab) {
    panelOpen = true;
    settings.extraPanels = [...extraPanels, t];
    saveSettings();
    requestAnimationFrame(() => document.querySelectorAll<HTMLElement>("aside[data-col=panels] :is(.pswb, .pdtab.on)")[extraPanels.length]?.focus());
  }
  function closeBeside(idx: number) {
    settings.extraPanels = extraPanels.filter((_, i) => i !== idx);
    saveSettings();
  }
  function closePanel() {
    if (phone) back();
    else panelOpen = false;
  }
  /** "Submit to a magazine…" (the note's menu, the file list): Submissions opens on the left, with its dialog. */
  $effect(() => {
    if (submissions.pending !== null) untrack(() => showLeft("~subs"));
  });

  // ── the right panel: what belongs to the open note ──────────────────────────────────────────────────────────
  /** The Bible tab: novels, and other works once they have a Bible folder. */
  const bibleShows = $derived((void ws.entries, void works.list, bible.shows(ws.active)));
  const headings = $derived.by(() => {
    void ws.stats.characters;
    void ws.active;
    return ws.active ? headingsOf(ws.hooks.text() ?? "") : [];
  });
  const inPublish = $derived(!!work && works.mode === "publish" && !["home", "library"].includes(screen));
  const PANEL_ICONS: Record<string, string> = { story: "git-commit-vertical", book: "book-open", booksettings: "settings-2", versions: "history", comments: "message-square", links: "link", bible: "book-user", outline: "list-tree", check: "spell-check", today: "calendar" };
  const PANEL_TABS = $derived(
    ([...(storyWork ? [["story", "Story"]] : []), ...(inPublish ? [["book", "Book"], ["booksettings", "Book settings"]] : []), ["versions", "Versions"], ["comments", "Comments"], ["links", "Links"], ["bible", "Bible"], ["outline", "Outline"], ["check", "Check"], ["today", "Today and next"]] as [PanelTab, string][]).filter(([t]) => (t !== "outline" || headings.length > 0) && (t !== "bible" || bibleShows)),
  );
  $effect(() => {
    if (!PANEL_TABS.some(([t]) => t === panelTab)) panelTab = "versions";
  });
  // 0.27.2: more panels side by side on the laptop (his ask: Versions beside Comments)
  const extraPanels = $derived((settings.extraPanels ?? []).filter((t) => PANEL_TABS.some(([x]) => x === t)) as PanelTab[]);
  /** 0.28.0 (his note: "this is jumbled"): only the panels beside that fit, with the note kept at least 420px wide;
   *  the others come back when the window is wider. */
  const shownExtras = $derived.by(() => {
    if (!mainW) return extraPanels;
    const room = mainW - (settings.sidebar ? filesW : 0) - 420 - (settings.colSide || 360);
    return extraPanels.slice(0, Math.max(0, Math.floor(room / ((settings.colExtra || 320) + 6))));
  });
  // ── the phone's panel bar (0.28.3): his order, what fits, More for the rest; long press and drag to arrange ──
  const SHORT: Record<string, string> = { today: "Today", booksettings: "Book set." };
  let pbarW = $state(0);
  const pbarAll = $derived.by(() => {
    const order = settings.panelOrder ?? [];
    // the Story tab (0.35.0) comes first until he puts it elsewhere
    const rank = (t: string) => (order.includes(t) ? order.indexOf(t) : t === "story" ? -1 : 100 + PANEL_TABS.findIndex(([x]) => x === t));
    return [...PANEL_TABS].sort((a, b) => rank(a[0]) - rank(b[0]));
  });
  /** 0.36.2: Settings › Look › Bars › Panel tabs at once (0: as many as fit; never more than fit). */
  //   a fit counts More's slot too, so N tabs = N + 1
  const ptabsCap = (fit: number) => (settings.panelTabs ? Math.min(fit, settings.panelTabs + 1) : fit);
  const pbarFit = $derived(ptabsCap(Math.max(3, Math.floor((pbarW || 390) / 68))));
  const pbarShown = $derived(pbarAll.length <= pbarFit ? pbarAll : pbarAll.slice(0, pbarFit - 1));
  const pbarMore = $derived(pbarAll.length <= pbarFit ? [] : pbarAll.slice(pbarFit - 1));
  // 0.30.0: the laptop's panel tabs (Bars: side by side): the open one with its name, the others as icons
  let pdW = $state(0);
  // 0.36.2 (his note: the tabs ran together): each tab is its own slot with room between, so fewer fit
  //   the open tab's name is sized for the widest look (Edizione's spaced capitals), each other tab 44px, More 56px
  const pdOpenW = $derived(52 + 8 * (SHORT[panelTab] ?? PANEL_TABS.find(([t]) => t === panelTab)?.[1] ?? "").length);
  const pdAllFit = $derived(pdOpenW + (pbarAll.length - 1) * 44 <= (pdW || 300));
  const pdFit = $derived(ptabsCap(pdAllFit ? pbarAll.length : Math.max(2, Math.floor(((pdW || 300) - pdOpenW - 56) / 44) + 2)));
  const pdShown = $derived.by(() => {
    if (pbarAll.length <= pdFit) return pbarAll;
    const first = pbarAll.slice(0, pdFit - 1);
    const open = pbarAll.find(([t]) => t === panelTab);
    return open && !first.includes(open) ? [...first.slice(0, -1), open] : first;
  });
  const pdMore = $derived(pbarAll.filter((x) => !pdShown.includes(x)));
  let plift: { id: string; x0: number; dx: number } | null = $state(null);
  let ptimer: ReturnType<typeof setTimeout> | null = null;
  let pjustDragged = false;
  let pstart: { id: string; x: number; y: number; pid: number; el: HTMLElement } | null = null;
  function pdown(e: PointerEvent, id: string) {
    pstart = { id, x: e.clientX, y: e.clientY, pid: e.pointerId, el: e.currentTarget as HTMLElement };
    ptimer = setTimeout(() => {
      if (!pstart) return;
      plift = { id, x0: pstart.x, dx: 0 };
      try { pstart.el.setPointerCapture(pstart.pid); } catch { /* gone */ }
      navigator.vibrate?.(15);
    }, 450);
  }
  function pmove(e: PointerEvent) {
    if (plift) plift.dx = e.clientX - plift.x0;
    else if (pstart && Math.hypot(e.clientX - pstart.x, e.clientY - pstart.y) > 8) pcancel();
  }
  function pup(e: PointerEvent) {
    if (ptimer) clearTimeout(ptimer);
    const l = plift;
    plift = null;
    pstart = null;
    if (!l) return;
    pjustDragged = true;
    const ids: string[] = pbarAll.map(([t]) => t);
    const bar = (e.currentTarget as HTMLElement | null)?.closest("[role=tablist]") ?? document;
    const tabs = [...bar.querySelectorAll<HTMLElement>("[data-ptab]")].filter((x) => x.dataset.ptab !== l.id);
    const before = tabs.find((x) => { const r = x.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
    const rest = ids.filter((t) => t !== l.id);
    const at = before ? rest.indexOf(before.dataset.ptab!) : Math.min(rest.length, tabs.length);
    rest.splice(at < 0 ? rest.length : at, 0, l.id);
    settings.panelOrder = rest;
    saveSettings();
  }
  function pcancel() {
    if (ptimer) clearTimeout(ptimer);
    pstart = null;
    plift = null;
  }
  const besideChoices = $derived(PANEL_TABS.filter(([t]) => t !== panelTab && !extraPanels.includes(t)));
  /** A tap on a commented word, or + Comment from a menu: the Comments panel opens. */
  let seenWant = comments.wantPanel;
  $effect(() => {
    const n = comments.wantPanel;
    if (n !== seenWant) {
      seenWant = n;
      untrack(() => openPanel("comments"));
    }
  });
  /** A comment on the selected words, or at the cursor. */
  function addComment() {
    const doc = ws.hooks.text();
    const sel = ws.hooks.selection();
    if (!ws.active || doc === null || !sel) return;
    comments.start(ws.active, doc, sel);
  }
  /** The next (or previous) comment in the text from the cursor, selected and shown in the panel. */
  function stepComment(d: 1 | -1) {
    const sel = ws.hooks.selection();
    const at = comments.placed.filter((p) => p.at && !comments.store?.isHidden(p.thread.status));
    if (!at.length || !sel) return;
    const pick = d > 0 ? (at.find((p) => p.at!.from > sel.from) ?? at[0]) : ([...at].reverse().find((p) => p.at!.from < sel.from) ?? at[at.length - 1]);
    comments.focusId = pick.thread.id;
    ws.hooks.select(pick.at!.from, pick.at!.to);
    if (panelOpen || phone) openPanel("comments");
  }
  let exporting = $state(false);
  let importing = $state(false);
  let compiling = $state(false);
  /** The open panel tab is always in sight. */
  $effect(() => {
    void panelTab;
    void panelOpen;
    requestAnimationFrame(() => document.querySelector(".pbar .ptab.on")?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  });

  /** Ctrl/Cmd+Alt+← / →: the next screen of the row (phone), or the next column, opened if hidden (laptop). */
  function step(d: 1 | -1) {
    const ids = ROW.map((r) => r.id);
    if (phone) {
      const i = ids.indexOf(stripAt) + d;
      if (i >= 0 && i < ids.length) show(ids[i] as Place);
      return;
    }
    const at = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-col]")?.dataset.col ?? "note";
    const to = ids[ids.indexOf(at) + d];
    if (!to) return;
    if (to === "files" && !settings.sidebar) {
      settings.sidebar = true;
      saveSettings();
    }
    if (to === "panels") {
      panelOpen = true;
      panelHere = true;
    }
    if (to === "note") screen = "note";
    requestAnimationFrame(() => {
      const col = document.querySelector<HTMLElement>(`[data-col="${to}"]`);
      const target =
        to === "note"
          ? col?.querySelector<HTMLElement>(".cm-content")
          : to === "files"
            ? (col?.querySelector<HTMLElement>(".item.active") ?? col?.querySelector<HTMLElement>(".item"))
            : (col?.querySelector<HTMLElement>(".pswb, .pdtab.on") ?? col?.querySelector<HTMLElement>(".pbar .ptab.on"));
      (target ?? col)?.focus();
    });
  }

  /** ← / → on the panel's tabs. */
  function ptabKey(e: KeyboardEvent) {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const i = PANEL_TABS.findIndex(([t]) => t === panelTab);
    panelTab = PANEL_TABS[(i + (e.key === "ArrowLeft" ? -1 : 1) + PANEL_TABS.length) % PANEL_TABS.length][0];
    requestAnimationFrame(() => (phone ? document.querySelector<HTMLElement>(".pbar .ptab.on") : document.querySelector<HTMLElement>(".pswb, .pdtab.on"))?.focus());
  }

  // ── focus mode: only the text ───────────────────────────────────────────────────────────────────────────────
  function toggleFocus() {
    if (!ui.focus) {
      if (phone) {
        show(noteScreen);
        history.pushState({ p: "focus" }, "");
      }
      ui.focus = true;
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".cm-content")?.focus());
    } else if (phone) back();
    else ui.focus = false;
  }
  const FOCUS_ROW: StripScreen[] = $derived([{ id: noteScreen, name: NAMES[noteScreen] }]);

  /** Full screen: the window fills the screen (not focus mode, which hides what is around the text). */
  async function toggleFull() {
    ui.full = await host.fullScreen(!ui.full);
  }

  // ── word goal: the note's property "goal" ───────────────────────────────────────────────────────────────────
  let goalDraft: string | null = $state(null);
  function setGoal(n: number | null) {
    goalDraft = null;
    const old = ws.hooks.text();
    if (old === null) return;
    const next = withGoal(old, n && n > 0 ? Math.round(n) : null);
    // Only the part that differs, so the cursor stays where it is.
    let a = 0;
    while (a < old.length && a < next.length && old[a] === next[a]) a++;
    let b = 0;
    while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
    ws.hooks.apply([{ from: a, to: old.length - b, insert: next.slice(a, next.length - b) }], "input.goal");
  }

  function toggleTypewriter() {
    settings.typewriter = !settings.typewriter;
    saveSettings();
  }
  function toggleMode() {
    settings.mode = settings.mode === "live" ? "source" : "live";
    saveSettings();
  }
  async function closeNote(path: string) {
    await ws.closeTab(path);
    if (phone && !ws.active) back();
  }
  /** The open note's row in Files: its folders opened, scrolled to. */
  /** A folder shown open in Files (the Library's "All in Files"). */
  function openFolder(path: string) {
    settings.expanded = [...new Set([...settings.expanded, path])];
    reveal(path);
  }
  function reveal(path: string) {
    const dirs: string[] = [];
    for (let d = parentOf(path); d; d = parentOf(d)) dirs.push(d);
    settings.expanded = [...new Set([...settings.expanded, ...dirs])];
    saveSettings();
    showLeft("main");
    requestAnimationFrame(() => setTimeout(() => document.querySelector<HTMLElement>(`.files .item[data-path="${CSS.escape(path)}"]`)?.scrollIntoView({ block: "center" }), 50));
  }

  // ── the commands: one list behind the menus, the palette and the shortcuts ──────────────────────────────────
  const hasNote = () => !!ws.active && ws.ready;
  /** The cursor at the end of the open note, for typing at once (a quick note, a shared text). */
  function typeInNote() {
    setTimeout(() => {
      const n = ws.hooks.text()?.length ?? 0;
      ws.hooks.select(n, n);
    }, 250);
  }
  /** New quick note: an empty note in the Inbox, shown with the cursor in it. */
  async function quickNote() {
    if (await inbox.quick()) {
      toNote();
      typeInNote();
    }
  }
  /** What Android's share sheet or the "New note" shortcut brought: into the Inbox, the last one shown. */
  async function takeShared() {
    if (await inbox.takeShared()) {
      toNote();
      typeInNote();
    }
  }
  const storyOf = () => (ws.active ? planner.storyOfNote(ws.active) : null);
  function registerCommands() {
    const list: Command[] = [
      // Note
      { id: "note.new", icon: "file-plus", name: "New note", group: "Note", keys: "Mod+N", when: () => ws.ready, run: async () => { await ws.newNote(); toNote(); } },
      { id: "note.quick", icon: "inbox", name: "New quick note", group: "Note", keys: "Mod+Shift+N", when: () => ws.ready, run: quickNote },
      { id: "note.rename", icon: "pencil", name: "Rename", group: "Note", keys: "F2", when: hasNote, run: () => ws.hooks.focusTitle() },
      { id: "note.reveal", icon: "locate-fixed", name: "Show in Files", group: "Note", when: hasNote, run: () => reveal(ws.active!) },
      { id: "note.versions", icon: "history", name: "Versions of this note", group: "Note", keys: "Mod+Alt+V", when: hasNote, run: () => { historyFirst = false; openPanel("versions"); } },
      { id: "note.history", icon: "clock", name: "History of this note", group: "Note", when: hasNote, run: () => { historyFirst = true; openPanel("versions"); } },
      { id: "note.goal", icon: "target", name: "Word goal…", group: "Note", when: hasNote, label: () => (ws.stats.goal ? `Word goal: ${ws.stats.goal.toLocaleString()}…` : "Word goal…"), run: () => (goalDraft = String(ws.stats.goal ?? "")) },
      { id: "note.comment", icon: "message-square-plus", name: "Comment on the selection", group: "Note", keys: "Mod+Alt+M", when: hasNote, run: addComment },
      { id: "note.comments", icon: "messages-square", name: "Comments", group: "Note", keys: "Mod+Shift+M", when: hasNote, label: () => { const n = comments.openCount(ws.active); return n ? `Comments (${n} open)` : "Comments"; }, run: () => openPanel("comments") },
      { id: "note.nextComment", name: "Next comment", group: "Note", keys: "Mod+Alt+ArrowDown", noMenu: true, when: () => hasNote() && comments.placed.length > 0, run: () => stepComment(1) },
      { id: "note.prevComment", name: "Previous comment", group: "Note", keys: "Mod+Alt+ArrowUp", noMenu: true, when: () => hasNote() && comments.placed.length > 0, run: () => stepComment(-1) },
      { id: "note.export", icon: "file-output", name: "Export as…", group: "Note", keys: "Mod+Shift+E", when: hasNote, run: () => void ws.flushAll().then(() => (exporting = true)) },
      { id: "note.submit", icon: "send", name: "Submit to a magazine…", group: "Note", when: hasNote, run: () => submissions.request(ws.active!) },
      { id: "note.board", icon: "pin", name: "Add to Note Board", group: "Note", when: hasNote, label: () => (noteBoard.has(ws.active!) ? "Remove from the Note Board" : "Add to Note Board"), run: () => (noteBoard.has(ws.active!) ? noteBoard.remove([ws.active!]) : noteBoard.add([ws.active!], ws.entries)) },
      { id: "note.save", name: "Save now", group: "Note", keys: "Mod+S", noMenu: true, when: () => ws.ready, run: () => void ws.flushAll() },
      { id: "note.close", icon: "x", name: "Close note", group: "Note", keys: "Mod+W", when: hasNote, run: () => void closeNote(ws.active!) },
      { id: "note.trash", icon: "trash-2", name: "Move to the trash", group: "Note", danger: true, when: hasNote, run: () => void ws.trash(ws.active!) },
      // View
      { id: "view.mode", icon: "code", name: "Live preview or Source", group: "View", keys: "Mod+E", when: () => ws.ready, label: () => (settings.mode === "live" ? "Show Markdown (Source)" : "Live preview"), run: toggleMode },
      { id: "view.focus", icon: "maximize-2", name: "Focus mode", group: "View", keys: "Mod+Shift+Enter", when: () => ws.ready, on: () => ui.focus, label: () => (ui.focus ? "Leave focus mode" : "Focus mode"), run: toggleFocus },
      { id: "view.text", icon: "a-large-small", name: "Text tools…", group: "View", keys: "Mod+Shift+T", when: () => ws.ready, on: () => !!textTools, run: () => toggleTextTools() },
      { id: "view.typewriter", icon: "type", name: "Typewriter mode", group: "View", keys: "Mod+Alt+T", on: () => settings.typewriter, run: toggleTypewriter },
      { id: "view.poem", icon: "feather", name: "Poem mode", group: "View", when: () => !ws.active || !(planner.isPoem(ws.active) || works.workOf(ws.active)?.kind === "poem"), on: () => settings.poemMode, run: () => { settings.poemMode = !settings.poemMode; saveSettings(); } },
      { id: "view.beside", icon: "columns-2", name: "Open a note beside…", group: "View", keys: "Mod+Alt+B", when: () => ws.ready && !!ws.active, run: () => (besidePicker = true) },
      { id: "view.tileTabs", icon: "layout-grid", name: "Tile all open tabs", group: "View", when: () => ws.tabs.length > 1, run: () => tiles.tileTabs() },
      { id: "view.tilesLink", icon: "link", name: "Link the scrolling of all tiles", group: "View", noMenu: true, when: () => tiles.on, run: () => tiles.linkAll() },
      { id: "view.tilesUnlink", name: "Unlink the scrolling of all tiles", group: "View", noMenu: true, when: () => tiles.on, run: () => tiles.unlinkAll() },
      { id: "view.tilesLayout", icon: "layout-dashboard", name: "Tiles: side by side, stacked or grid", group: "View", noMenu: true, when: () => tiles.on, run: () => tiles.setLayout(tiles.layout === "columns" ? "rows" : tiles.layout === "rows" ? "grid" : "columns") },
      { id: "view.tilesOpenLayout", name: "Open a saved layout…", group: "View", noMenu: true, when: () => settings.tileLayouts.length > 0, run: () => layoutMenu() },
      { id: "view.tilesClose", icon: "x-square", name: "Close all tiles", group: "View", when: () => tiles.on, run: () => tiles.closeAll() },
      { id: "view.full", icon: "fullscreen", name: "Full screen", group: "View", keys: "F11", on: () => ui.full, run: () => void toggleFull() },
      { id: "view.fitColumns", icon: "move-horizontal", name: "Fit the side columns to their names", group: "View", keys: "Mod+Alt+W", when: () => !phone, run: () => { fitFiles(); fitSide(); fitExtra(); } },
      { id: "view.files", icon: "panel-left", name: "Show or hide Files", group: "View", keys: "Mod+\\", when: () => !phone, on: () => settings.sidebar, run: () => { settings.sidebar = !settings.sidebar; saveSettings(); } },
      { id: "view.panel", icon: "panel-right", name: "Show or hide Panels", group: "View", keys: "Mod+Shift+\\", when: () => !phone, on: () => panelOpen && (screen === "note" || panelHere), run: () => { if (panelOpen && (screen === "note" || panelHere)) panelOpen = false; else { panelOpen = true; panelHere = true; } } },
      { id: "view.outline", icon: "list-tree", name: "Outline", group: "View", keys: "Mod+Shift+O", when: () => hasNote() && headings.length > 0, run: () => openPanel("outline") },
      { id: "view.links", icon: "link", name: "Links of this note", group: "View", keys: "Mod+Shift+L", when: hasNote, run: () => openPanel("links") },
      { id: "view.bible", icon: "users", name: "The story bible", group: "View", when: () => hasNote() && bibleShows, run: () => openPanel("bible") },
      // Work
      { id: "work.story", icon: "map", name: "Plan this story", group: "Work", when: hasNote, label: () => (works.workOf(ws.active) ? "Open its story" : "Plan this story…"), run: () => planThis() },
      { id: "work.new", icon: "book-plus", name: "New work…", group: "Work", when: () => ws.ready, run: () => (newWork = true) },
      { id: "work.compile", icon: "book-open-check", name: "Compile…", group: "Work", when: () => !!work?.folder, run: () => void ws.flushAll().then(() => (compiling = true)) },
      { id: "work.kind", icon: "shapes", name: "Kind…", group: "Work", when: () => !!work || hasNote(), run: () => kindMenu() },
      { id: "work.home", icon: "home", name: "The work's home", group: "Work", when: () => !!work, run: () => void works.enter(work!.path) },
      { id: "work.leave", icon: "log-out", name: "Leave the work", group: "Work", when: () => !!work, run: () => works.leave() },
      ...([1, 2, 3, 4] as const).map((n) => ({
        id: `work.mode${n}`,
        name: `Mode ${n}`,
        group: "Work" as const,
        noMenu: true,
        when: () => !!work && works.modesOf(work).length >= n,
        label: () => (work ? MODE_NAMES[works.modesOf(work)[n - 1]] ?? `Mode ${n}` : `Mode ${n}`),
        run: () => void works.setMode(works.modesOf(work!)[n - 1]),
      })),
      // 0.35.0: the Story panel's timeline from the keyboard (his ask with design H)
      { id: "story.focus", icon: "git-commit-vertical", name: "The story's timeline (in and out)", group: "View", keys: "Mod+Shift+S", when: () => !!storyWork, run: storyFocus },
      ...([1, 2, 3, 4] as const).map((n) => ({
        id: `story.stage${n}`,
        name: `Story stage ${n}`,
        group: "View" as const,
        keys: `Mod+Shift+${n}`,
        noMenu: true,
        when: () => !!storyWork && works.modesOf(storyWork).length >= n,
        label: () => (storyWork ? `Story: ${MODE_NAMES[works.modesOf(storyWork)[n - 1]] ?? `stage ${n}`}` : `Story stage ${n}`),
        run: () => openStage(n),
      })),
      // Formatting: the toolbar above the phone's keyboard and the shortcuts; not in ⋯ (still in the palette)
      { id: "format.bold", icon: "bold", name: "Bold", group: "Note", keys: "Mod+B", noMenu: true, when: hasNote, run: () => ws.hooks.format("bold") },
      { id: "format.italic", icon: "italic", name: "Italic", group: "Note", keys: "Mod+I", noMenu: true, when: hasNote, run: () => ws.hooks.format("italic") },
      { id: "format.strike", icon: "strikethrough", name: "Strikethrough", group: "Note", keys: "Mod+Shift+X", noMenu: true, when: hasNote, run: () => ws.hooks.format("strike") },
      { id: "format.highlight", icon: "highlighter", name: "Highlight", group: "Note", keys: "Mod+Shift+H", noMenu: true, when: hasNote, run: () => ws.hooks.format("highlight") },
      { id: "format.heading", icon: "heading", name: "Heading", group: "Note", keys: "Mod+Alt+H", noMenu: true, when: hasNote, run: () => ws.hooks.format("heading") },
      { id: "format.list", icon: "list", name: "Bulleted list", group: "Note", keys: "Mod+Shift+8", noMenu: true, when: hasNote, run: () => ws.hooks.format("list") },
      { id: "format.task", icon: "list-checks", name: "Checklist", group: "Note", keys: "Mod+Shift+9", noMenu: true, when: hasNote, run: () => ws.hooks.format("task") },
      { id: "format.quote", icon: "quote", name: "Quote", group: "Note", keys: "Mod+Alt+Q", noMenu: true, when: hasNote, run: () => ws.hooks.format("quote") },
      { id: "format.link", icon: "link", name: "Link to a note", group: "Note", keys: "Mod+Alt+K", noMenu: true, when: hasNote, run: () => ws.hooks.format("link") },
      { id: "edit.undo", icon: "undo-2", name: "Undo", group: "Note", noMenu: true, when: hasNote, run: () => ws.hooks.undo() },
      { id: "edit.redo", icon: "redo-2", name: "Redo", group: "Note", noMenu: true, when: hasNote, run: () => ws.hooks.redo() },
      { id: "work.makeBlock", icon: "scissors", name: "Make block", group: "Work", keys: "Mod+Shift+B", when: () => hasNote() && !!storyOf(), run: () => void planner.makeBlock() },
      // Tools
      { id: "tools.find", icon: "search", name: "Find in this note", group: "Tools", keys: "Mod+F", when: hasNote, run: () => ws.hooks.find() },
      { id: "tools.findAll", icon: "text-search", name: "Search all notes", group: "Tools", keys: "Mod+Shift+F", when: () => ws.ready, run: () => { showLeft("~search"); requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".find input")?.focus()); } },
      { id: "tools.check", icon: "spell-check", name: "Check my note", group: "Tools", keys: "Mod+Alt+C", when: hasNote, run: () => openPanel("check") },
      { id: "tools.choice", icon: "git-merge", name: "Next place to choose", group: "Tools", when: () => hasNote() && ws.stats.choices > 0, label: () => `Next place to choose (${ws.stats.choices})`, run: () => ws.hooks.nextChoice() },
      { id: "tools.submissions", icon: "send", name: "Submissions", group: "Tools", keys: "Mod+Alt+S", when: () => ws.ready, run: () => showLeft("~subs") },
      { id: "tools.import", icon: "file-input", name: "Import a Word file or Scrivener project…", group: "Tools", when: () => ws.ready, run: () => (importing = true) },
      { id: "tools.tagMove", icon: "tags", name: "Turn #tags into tags…", group: "Tools", when: () => ws.ready && !!organizer.store, run: () => (ui.tagMove = true) },
      // Files
      { id: "files.newBoard", icon: "kanban", name: "New board in columns", group: "Files", when: () => ws.ready, run: () => void boards.create(ws.active ? parentOf(ws.active) : "").then(() => toNote()) },
      { id: "view.boardText", icon: "kanban", name: "Show as a board", group: "View", when: () => boards.isBoard(ws.active), label: () => (boards.shows(ws.active) ? "Show as text" : "Show as a board"), run: () => boards.toggle(ws.active!) },
      { id: "files.newCanvas", icon: "layout-dashboard", name: "New canvas", group: "Files", when: () => ws.ready, run: () => void canvases.create(ws.active ? parentOf(ws.active) : "") },
      { id: "files.newFolder", icon: "folder-plus", name: "New folder", group: "Files", when: () => ws.ready, run: async () => { showLeft("main"); await ws.newFolder(ws.active ? parentOf(ws.active) : ""); } },
      { id: "files.recent", icon: "clock", name: "Recent notes", group: "Files", when: () => ws.ready, run: () => showLeft("~recent") },
      { id: "files.trash", icon: "trash", name: "The trash", group: "Files", when: () => ws.ready, run: () => showLeft("~trash") },
      { id: "files.emptyTrash", icon: "trash", name: "Empty the trash…", group: "Files", when: () => ws.ready, run: () => { showLeft("~trash"); ui.wantEmptyTrash = true; } },
      { id: "files.undo", icon: "undo-2", name: "Undo in Files", group: "Files", when: () => organizer.canUndo, run: () => void organizer.history?.undo() },
      { id: "files.redo", icon: "redo-2", name: "Redo in Files", group: "Files", when: () => organizer.canRedo, run: () => void organizer.history?.redo() },
      // Go
      { id: "go.back", icon: "arrow-left", name: "Back", group: "Go", keys: "Mod+[", alsoKeys: ["Alt+ArrowLeft"], noMenu: true, when: () => backList.length > 0, run: goBack },
      { id: "go.forward", icon: "arrow-right", name: "Forward", group: "Go", keys: "Mod+]", alsoKeys: ["Alt+ArrowRight"], noMenu: true, when: () => fwdList.length > 0, run: goForward },
      { id: "go.files", icon: "folder", name: "Folders", group: "Go", keys: "Mod+Alt+F", noMenu: true, when: () => ws.ready, run: () => showLeft("main") },
      { id: "go.newTab", icon: "plus", name: "New tab", group: "Tools", keys: "Mod+T", anywhere: true, when: () => ws.ready, run: newTab },
      // 0.44.0 (his ask: note tabs like a browser's)
      { id: "tabs.all", icon: "files", name: "All note tabs…", group: "Go", when: () => ws.tabs.length > 0, on: () => tabsSheet, run: () => (tabsSheet = !tabsSheet) },
      { id: "tabs.reopen", icon: "rotate-ccw", name: "Reopen the closed tab", group: "Go", keys: "Mod+Alt+Shift+T", anywhere: true, when: () => ws.closedTabs.length > 0, run: () => { if (ws.reopenClosed()) tabShown(); } },
      { id: "tabs.closeOthers", icon: "x", name: "Close the other tabs", group: "Note", when: () => !!ws.active && ws.tabs.length > 1, run: () => void ws.closeOthers(ws.active!).then(tabShown) },
      { id: "go.switcher", icon: "file-search", name: "Open a note…", group: "Tools", keys: "Mod+O", anywhere: true, when: () => ws.ready, run: () => (switcher = true) },
      { id: "go.openInTab", icon: "file-search", name: "Open a note in a new tab…", group: "Tools", noMenu: true, when: () => ws.ready, run: () => (switcher = "tab") },
      { id: "go.library", icon: "library", name: "Library", group: "Go", keys: "Mod+0", when: () => ws.ready, run: () => { if (!phone) ui.left = "main"; works.showLibrary(); } },
      { id: "go.views", icon: "layout-list", name: "Go to a view…", group: "Go", keys: "Mod+G", when: () => ws.ready && !phone, run: () => { showLeft(); ui.wantViews++; } },
      ...([1, 2, 3, 4, 5, 6, 7, 8, 9] as const).map((n) => ({
        id: `go.view${n}`,
        name: `View ${n}`,
        group: "Go" as const,
        keys: `Mod+${n}`,
        noMenu: true,
        when: () => ws.ready && !phone && views.flat.length >= n,
        label: () => views.flat[n - 1]?.name ?? `View ${n}`,
        run: () => showLeft(views.flat[n - 1].id),
      })),
      { id: "view.panelBeside", icon: "columns-2", name: "Open another panel beside…", group: "View", keys: "Mod+Alt+P", when: () => !phone && hasNote() && besideChoices.length > 0, run: () => { panelOpen = true; requestAnimationFrame(() => besideMenu(document.querySelector<HTMLElement>(".pswb, .pdtab.on")?.getBoundingClientRect())); } },
      { id: "view.panelSwitch", icon: "panel-right", name: "Change the panel…", group: "View", keys: "Mod+Shift+P", when: () => !phone && hasNote(), run: () => { panelOpen = true; requestAnimationFrame(() => panelMenu()); } },
      { id: "go.plan", icon: "map", name: "Plan tab", group: "Go", noMenu: true, when: () => ws.ready, run: () => showLeft("~plan") },
      { id: "go.prevColumn", name: "The screen to the left", group: "Go", keys: "Mod+Alt+ArrowLeft", alsoKeys: ["Shift+F6"], noMenu: true, when: () => ws.ready, run: () => step(-1) },
      { id: "go.nextColumn", name: "The screen to the right", group: "Go", keys: "Mod+Alt+ArrowRight", alsoKeys: ["F6"], noMenu: true, when: () => ws.ready, run: () => step(1) },
      { id: "go.nextTab", name: "Next open note", group: "Go", keys: "Mod+Tab", noMenu: true, when: () => ws.tabs.length > 1, run: () => nextTab(1) },
      { id: "go.prevTab", name: "Previous open note", group: "Go", keys: "Mod+Shift+Tab", noMenu: true, when: () => ws.tabs.length > 1, run: () => nextTab(-1) },
      // App
      { id: "app.palette", icon: "command", name: "Commands…", group: "App", keys: "Mod+K", alsoKeys: ["Mod+P"], anywhere: true, run: () => (palette = true) },
      { id: "app.sync", icon: "refresh-cw", name: "Sync now", group: "App", when: () => sync.configured, run: () => void sync.run() },
      { id: "app.syncPanel", icon: "refresh-cw", name: "Sync…", group: "App", run: () => (ui.syncSheet = true) },
      { id: "app.shortcuts", icon: "keyboard", name: "Shortcuts…", group: "App", keys: "Mod+/", alsoKeys: ["F1"], anywhere: true, run: () => openSettings("shortcuts") },
      { id: "app.parts", icon: "map", name: "Parts of the app…", group: "App", run: () => openSettings("parts") },
      { id: "app.tour", icon: "signpost", name: "Tour of the app", group: "App", when: () => ws.ready, run: () => startTour() },
      { id: "app.settings", icon: "settings", name: "Settings", group: "App", keys: "Mod+,", run: () => openSettings() },
      { id: "app.look", icon: "palette", name: "Change the look…", group: "App", run: lookMenu },
      // 0.30.0: the interface's size and the writing's, from the keyboard
      { id: "app.uiBigger", icon: "zoom-in", name: "Bigger interface", group: "App", keys: "Mod+=", alsoKeys: ["Mod++"], noMenu: true, anywhere: true, run: () => uiStep(1) },
      { id: "app.uiSmaller", icon: "zoom-out", name: "Smaller interface", group: "App", keys: "Mod+-", noMenu: true, anywhere: true, run: () => uiStep(-1) },
      { id: "app.uiAuto", name: "Interface size: Auto", group: "App", noMenu: true, run: () => { settings.uiScale = 0; saveSettings(); } },
      { id: "note.textBigger", name: "Bigger text", group: "Note", noMenu: true, run: () => { settings.textSize = Math.min(28, settings.textSize + 1); saveSettings(); } },
      { id: "note.textSmaller", name: "Smaller text", group: "Note", noMenu: true, run: () => { settings.textSize = Math.max(13, settings.textSize - 1); saveSettings(); } },
      // 0.37.0: the note's zoom (Ctrl+scroll and a pinch do the same); "Mod+Alt+Shift+0" is = on an Italian keyboard
      { id: "note.zoomIn", icon: "zoom-in", name: "Zoom in on the note", group: "View", keys: "Mod+Alt+=", alsoKeys: ["Mod+Alt++", "Mod+Alt+Shift+0"], noMenu: true, run: () => zoomStep(1) },
      { id: "note.zoomOut", icon: "zoom-out", name: "Zoom out of the note", group: "View", keys: "Mod+Alt+-", noMenu: true, run: () => zoomStep(-1) },
      { id: "note.zoomReset", name: "Note zoom back to 100%", group: "View", keys: "Mod+Alt+0", noMenu: true, run: zoomReset },
    ];
    commands.register(list);
  }
  /** Change the look…: the four looks, then Settings › Look for each one's own settings. */
  function lookMenu() {
    menu = {
      title: "Look",
      x: window.innerWidth / 2 - 120,
      y: 80,
      items: [
        ...LOOKS.map((l) => ({ label: `${settings.look === l.id ? "✓ " : ""}${l.name}`, run: () => { settings.look = l.id; saveSettings(); } })),
        { label: "Settings of this look…", run: () => openSettings("look") },
      ],
    };
  }
  /** Plan this story…: into its work if it is one; otherwise asks the kind first (decision 12). */
  function planThis() {
    const a = ws.active;
    if (!a) return;
    const of = works.workOf(a);
    if (of) return void works.enter(of.path, works.modesOf(of).includes("plan") ? "plan" : works.modesOf(of)[0]);
    menu = { title: "Make it a story", x: window.innerWidth - 280, y: 48, items: makeItItems(a) };
  }
  function kindMenu() {
    const path = work?.path ?? ws.active;
    if (!path) return;
    const folder = work ? work.folder : false;
    menu = { title: work ? work.title : "What is it?", x: window.innerWidth - 280, y: 48, items: kindItems(path, folder) };
  }
  let newWork = $state(false);
  function nextTab(d: 1 | -1) {
    const i = ws.tabs.findIndex((t) => t.path === ws.active);
    const n = (i + d + ws.tabs.length) % ws.tabs.length;
    ws.openNote(ws.tabs[n].path);
  }

  /** The ⋯ menu: every command that applies, grouped Note · View · Work · Tools · App, with its shortcut. */
  // The ⋮ menu (8 Dec): short. Search commands, the few things done most to the open note, then one line per group
  // that opens that group's own menu (Note ›, View ›, Work ›, Tools ›), and Sync. Settings has its own cog button.
  const QUICK = ["note.rename", "note.goal", "note.comments", "note.versions", "note.export", "note.submit"];
  const GROUP_NAMES: Record<string, string> = { Note: "This note", Go: "Go to", Files: "Files", View: "View", Work: "The work", Tools: "Tools", App: "App" };
  const menuCmds = (g: string) => commands.list.filter((c) => c.group === g && !c.noMenu && commands.applies(c) && c.id !== "app.palette");
  const asItem = (c: (typeof commands.list)[number], sep = false): MenuItem => ({ label: commands.nameOf(c), run: () => void c.run(), keys: pretty(commands.keysOf(c)), on: c.on?.(), danger: c.danger, sep });
  function groupMenu(g: string, x: number, y: number) {
    const back: MenuItem = { label: "‹ Back", run: () => void setTimeout(() => (menu = { items: menuItems(true, x, y), x, y })) };
    setTimeout(() => (menu = { title: GROUP_NAMES[g] ?? g, items: [back, ...menuCmds(g).map((c, i) => asItem(c, i === 0))], x, y }));
  }
  /** 0.47.0 (his pick B): the phone's one app button opens this menu with sync and Settings on top. */
  let menuApp = false;
  function menuItems(withPalette = false, x = 0, y = 0): MenuItem[] {
    const items: MenuItem[] = [];
    if (withPalette) items.push({ label: "Search commands…", keys: pretty(commands.keysOf("app.palette")), run: () => (palette = true) });
    let first = true;
    // 0.46.1 (his note: on Files these "refer to a single element"): the open note's quick items only while the note is on screen
    const onNote = phone ? here === noteScreen : screen === "note";
    for (const id of onNote ? QUICK : []) {
      const c = commands.get(id);
      if (c && commands.applies(c)) {
        items.push(asItem(c, first));
        first = false;
      }
    }
    first = true;
    for (const g of ["Note", "Go", "Files", "View", "Work", "Tools", "App"]) {
      if (!menuCmds(g).length) continue;
      items.push({ label: `${g === "Note" && !onNote ? "Notes" : GROUP_NAMES[g]} ›`, run: () => groupMenu(g, x, y), sep: first });
      first = false;
    }
    const sp = commands.get("app.syncPanel");
    if (sp) items.push({ label: "Sync…", run: () => void sp.run(), sep: true });
    // 0.32.1 (his question "what about all the shortcuts?"): the full list, always one tap from ⋮
    items.push({ label: "Keyboard shortcuts…", icon: "keyboard", keys: pretty(commands.keysOf("app.shortcuts")), run: () => void commands.run("app.shortcuts"), sep: !sp });
    return items;
  }
  /** Commands by id as menu items, those that apply now. */
  const cmdItems = (ids: string[]): MenuItem[] =>
    ids.flatMap((id) => {
      const c = commands.get(id);
      return c && commands.applies(c) ? [{ ...asItem(c), icon: c.icon }] : [];
    });
  // 0.47.0 (his pick B, then "what do they even do?"): on the phone the W button holds only what has no other home
  // there; the note's own things are in the note header's ⋯; going places, files, views and works stay on screen.
  function appMenu(e: MouseEvent) {
    if (menu && menuApp) {
      menu = null; // a second press closes it (his app-wide rule)
      return;
    }
    menuApp = true;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const items: MenuItem[] = [
      { label: sync.dot ? (/^sync/i.test(sync.word) ? sync.word : `Sync: ${sync.word}`) : "Sync…", icon: "refresh-cw", run: () => (ui.syncSheet = true) },
      { label: "Settings", icon: "settings", run: cog },
      ...cmdItems(["tools.import", "app.tour"]).map((it, i) => ({ ...it, sep: i === 0 })),
      // every other command stays one search away (nothing the phone could do before is lost)
      { label: "Every command…", icon: "command", run: () => (palette = true), sep: true },
    ];
    menu = { title: "Writer’s Block", items, x: r.right - 260, y: r.bottom + 4 };
  }
  const NOTE_MENU = ["note.rename", "note.goal", "note.comments", "note.versions", "note.export", "note.submit"];
  const NOTE_MENU_2 = ["tools.find", "tools.check", "view.focus", "view.typewriter", "view.poem"];
  let menuNote = false;
  function phoneNoteMenu(e: MouseEvent) {
    if (menu && menuNote) {
      menu = null;
      return;
    }
    menuNote = true;
    menuApp = false;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const items = [...cmdItems(NOTE_MENU), ...cmdItems(NOTE_MENU_2).map((it, i) => ({ ...it, sep: i === 0 })), ...cmdItems(["note.trash"]).map((it) => ({ ...it, sep: true }))];
    menu = { title: ws.active ? ws.active.split("/").pop()!.replace(/\.md$/, "") : "This note", items, x: r.right - 260, y: r.bottom + 4 };
  }
  function noteMenu(e: MouseEvent) {
    menuApp = false;
    menuNote = false;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { items: menuItems(true, r.right - 260, r.bottom + 4), x: r.right - 260, y: r.bottom + 4 };
  }

  // ── the laptop's tab bar: tabs shrink, then scroll; the open one is always in sight ─────────────────────────
  let tabsEl: HTMLDivElement | undefined = $state();
  let tabsOverflow = $state(false);
  function tabsWheel(e: WheelEvent) {
    if (!tabsEl || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    tabsEl.scrollLeft += e.deltaY;
    e.preventDefault();
  }
  function measureTabs() {
    if (tabsEl) tabsOverflow = tabsEl.scrollWidth > tabsEl.clientWidth + 1;
  }
  $effect(() => {
    void ws.active;
    void ws.tabs.length;
    requestAnimationFrame(() => {
      measureTabs();
      tabsEl?.querySelector(".tab.on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  });
  function tabsList() {
    tabsSheet = !tabsSheet;
  }
  /** A note tab was picked (the Note tabs list): its note comes forward. */
  function tabShown() {
    if (phone) show(noteScreen);
    else screen = "note";
  }
  /** 0.44.0: a note tab's menu (right click, a hold, Shift+F10), as a browser's. */
  function tabItems(path: string): MenuItem[] {
    const i = ws.tabs.findIndex((t) => t.path === path);
    return [
      { label: "Close", icon: "x", keys: path === ws.active ? commands.keysOf("note.close") : undefined, run: () => void closeNote(path) },
      { label: "Close the other tabs", disabled: ws.tabs.length < 2, run: () => void ws.closeOthers(path).then(tabShown) },
      { label: "Close the tabs to the right", disabled: i >= ws.tabs.length - 1, run: () => void ws.closeAfter(path) },
      { label: "Reopen the closed tab", icon: "rotate-ccw", keys: commands.keysOf("tabs.reopen"), disabled: !ws.closedTabs.length, run: () => ws.reopenClosed() && tabShown(), sep: true },
      ...(path !== ws.active && !phone ? [{ label: "Open beside", icon: "columns-2", run: () => tiles.add([path]) }] : []),
      { label: "All note tabs…", icon: "files", run: () => (tabsSheet = true) },
    ];
  }
  function tabMenu(e: MouseEvent | KeyboardEvent, path: string) {
    e.preventDefault();
    const el = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = e instanceof MouseEvent && e.clientX ? e.clientX : el.left;
    menu = { title: titleOf(path), items: tabItems(path), x, y: el.bottom + 4 };
  }
  // a tab dragged sideways takes another place (mouse or finger; a short move is still a click)
  let tdrag: { path: string; x0: number; dx: number; on: boolean; el: HTMLElement; pid: number } | null = $state(null);
  let tdragged = false;
  function tdown(e: PointerEvent, path: string) {
    if (e.button !== 0 || (e.target as HTMLElement).closest(".x")) return;
    tdrag = { path, x0: e.clientX, dx: 0, on: false, el: e.currentTarget as HTMLElement, pid: e.pointerId };
  }
  function tmove(e: PointerEvent) {
    if (!tdrag) return;
    const dx = e.clientX - tdrag.x0;
    if (!tdrag.on && Math.abs(dx) > 6) {
      tdrag.on = true;
      try { tdrag.el.setPointerCapture(tdrag.pid); } catch { /* gone */ }
    }
    if (tdrag.on) tdrag.dx = dx;
  }
  function tup(e: PointerEvent) {
    const d = tdrag;
    tdrag = null;
    if (!d?.on || !tabsEl) return;
    tdragged = true;
    const rest = [...tabsEl.querySelectorAll<HTMLElement>("[data-tab]")].filter((x) => x.dataset.tab !== d.path);
    const before = rest.find((x) => { const r = x.getBoundingClientRect(); return e.clientX < r.left + r.width / 2; });
    ws.moveTab(d.path, before?.dataset.tab ?? null);
  }
  function tabKey(e: KeyboardEvent, path: string) {
    if (e.key === "Enter") { ws.openNote(path); screen = "note"; }
    else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) tabMenu(e, path);
    else if (e.key === "Delete") void closeNote(path);
    else if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      // Alt+← / →: the focused tab moves
      e.preventDefault();
      const i = ws.tabs.findIndex((t) => t.path === path);
      const to = i + (e.key === "ArrowRight" ? 1 : -1);
      if (to < 0 || to >= ws.tabs.length) return;
      ws.moveTab(path, e.key === "ArrowRight" ? (ws.tabs[to + 1]?.path ?? null) : ws.tabs[to].path);
      requestAnimationFrame(() => tabsEl?.querySelector<HTMLElement>(`[data-tab="${CSS.escape(path)}"]`)?.focus());
    }
  }

  function keys(e: KeyboardEvent) {
    if (ui.focus && e.key === "Escape" && !document.querySelector(".cm-panels, .veil, .dialog-veil")) {
      e.preventDefault();
      toggleFocus();
      return;
    }
    if (!ws.ready && !(e.ctrlKey || e.metaKey)) return;
    if (palette || document.querySelector(".dialog-veil, .veil")) {
      // a dialog or a menu is open: only the palette's own keys
      return;
    }
    commands.handle(e);
  }

  const activeTab = $derived(ws.tabs.find((t) => t.path === ws.active));
  const saveText = $derived(
    !activeTab ? "" : activeTab.state === "saved" ? "Saved" : activeTab.state === "saving" ? "Saving…" : activeTab.state === "failed" ? `Not saved yet: ${activeTab.error}` : "Unsaved",
  );
  /** The sync item of the status line: a dot and a word. */
  const syncState = $derived(sync.dot);
  const syncWord = $derived(sync.word);
</script>

{#snippet winCtl()}
  <div class="winctl" class:left={winButtons === "left"} role="group" aria-label="Window">
    {#if winButtons === "left"}
      <button class="wc close" onclick={() => void host.windowAction("close")} aria-label="Close the window" title="Close"><span use:icon={["x", 16]}></span></button>
      <button class="wc" onclick={() => void host.windowAction("minimize")} aria-label="Minimise" title="Minimise"><span use:icon={["minus", 16]}></span></button>
      <button class="wc" onclick={() => void host.windowAction("maximize")} aria-label="Maximise or restore" title="Maximise"><span use:icon={["square", 13]}></span></button>
    {:else}
      <button class="wc" onclick={() => void host.windowAction("minimize")} aria-label="Minimise" title="Minimise"><span use:icon={["minus", 16]}></span></button>
      <button class="wc" onclick={() => void host.windowAction("maximize")} aria-label="Maximise or restore" title="Maximise"><span use:icon={["square", 13]}></span></button>
      <button class="wc close" onclick={() => void host.windowAction("close")} aria-label="Close the window" title="Close"><span use:icon={["x", 16]}></span></button>
    {/if}
  </div>
{/snippet}

<svelte:window onkeydown={keys} />

<div class="safe-top"></div>

{#if !started}
  <div class="splash muted">Writer’s Block</div>
{:else if setup || welcome}
  <Setup {start} error={welcomeError} opened={!welcome} onvault={async (p) => { await openVault(p); return !welcome; }} onfinish={(tour) => { setup = false; settings.tourSeen = true; saveSettings(); if (tour) startTour(); }} />
{:else if phone}
  <div class="frame">
    <ScreenStrip screens={ui.focus ? FOCUS_ROW : ROW} current={ui.focus ? noteScreen : stripAt} onchange={(id) => show(id as Place)} screen={phoneScreen} end={appButtons} />
    {#if here === "settings"}
      <div class="over">
        <header class="bar"><button class="ghost" onclick={back}>‹ Back</button><strong class="grow">Settings</strong></header>
        <div class="pane"><Settings {info} at={settingsAt} /></div>
      </div>
    {:else if here === "canvas" && canvases.path}
      <div class="over">
        <Canvas path={canvases.path} onback={back} onopen={(p) => { ws.openNote(p); show(noteScreen); }} />
      </div>
    {:else if here === "versions"}
      <!-- the story's versions (the head's Versions button): over the row, as Settings -->
      <div class="over">
        <header class="bar"><button class="ghost" onclick={back}>‹ Back</button><strong class="grow">Versions</strong></header>
        <StoryPane part="versions" />
      </div>
    {/if}
  </div>
{:else}
  <div class="frame" class:focus={ui.focus}>
    {#if ui.focus}<button class="ghost leave-focus" onclick={toggleFocus} title="Ctrl+Shift+Enter or Esc">Leave focus mode</button>{/if}
    <header class="bar tabs-bar" data-tauri-drag-region={winButtons ? "" : undefined}>
      <!-- 0.27.1: back, forward and the Library sit over the file list; the note tabs start where the note column does -->
      <div class="hleft" bind:this={hleftEl} style={filesW && settings.sidebar && !ui.focus ? `width:${Math.max(0, filesW - hleftX)}px` : ""}>
      {#if winButtons === "left"}{@render winCtl()}{/if}
      <button class="ghost icon" onclick={goBack} disabled={!backList.length} aria-label="Back" title="Back ({pretty(commands.keysOf('go.back'))})"><span use:icon={"arrow-left"}></span></button>
      <button class="ghost icon" onclick={goForward} disabled={!fwdList.length} aria-label="Forward" title="Forward ({pretty(commands.keysOf('go.forward'))})"><span use:icon={"arrow-right"}></span></button>
      <!-- 0.26: the Library is the first tab of the row, named after the view it is zoomed into -->
      <div class="libtab" class:on={screen === "library"} role="tab" tabindex="0" aria-selected={screen === "library"} aria-label="Library" title="{libScope ? `The Library, zoomed into ${views.current?.name}` : "The Library"} ({pretty(commands.keysOf('go.library'))})"
        onclick={() => works.showLibrary()} onkeydown={(e) => e.key === "Enter" && works.showLibrary()}>
        <span class="lti" use:icon={["library", 15]}></span><span class="name">Library{#if libScope}<span class="lsc"> · {views.current?.name}</span>{/if}</span>
      </div>
      </div>
      {#if work}
        <span class="muted">›</span>
        <button class="ghost crumb wname" class:on={screen === "home"} onclick={() => void works.enter(work.path)} title="The work's home">{work.title}</button>
        <button class="ghost icon wclose" onclick={() => { works.leave(); if (ui.left === "~work") ui.left = "main"; if (screen === "home" || screen === "story") screen = "note"; }} aria-label="Close the work" title="Close the work"><span use:icon={["x", 14]}></span></button>
        {#if works.modesOf(work).length}
          <div class="modes" role="tablist" aria-label="Modes">
            {#each works.modesOf(work) as m, i (m)}
              <button class="mode" role="tab" class:on={works.mode === m && screen !== "home"} aria-selected={works.mode === m && screen !== "home"} title="{MODE_NAMES[m]}{commands.keysOf(`work.mode${i + 1}`) ? ` (${pretty(commands.keysOf(`work.mode${i + 1}`))})` : ""}" onclick={() => void works.setMode(m)}>{MODE_NAMES[m]}</button>
            {/each}
          </div>
          {#if works.mode === "plan" && screen === "story"}
            <div class="modes sub" role="tablist" aria-label="Plan or Map">
              {#each [["plan", "Plan"], ["map", "Map"]] as [v, t] (v)}<button class="mode" class:on={planner.shownView === v} onclick={() => planner.setUi({ view: v as "plan" | "map" })}>{t}</button>{/each}
            </div>
          {/if}
        {/if}
      {/if}
      {#if planner.key && !(work && planner.key === work.path)}
        <div class="tab story-tab" class:on={screen === "story"} role="tab" tabindex="0" aria-selected={screen === "story"} title="Story: {planner.key}"
          onclick={() => (screen = "story")} onkeydown={(e) => e.key === "Enter" && (screen = "story")}>
          <span class="name">Story · {storyName(planner.key)}</span>
          <button class="x" onclick={(e) => { e.stopPropagation(); closeStory(); }} aria-label="Close the story">×</button>
        </div>
      {/if}
      <div class="tabs" role="tablist" data-tauri-drag-region={winButtons ? "" : undefined} bind:this={tabsEl} onwheel={tabsWheel} onscroll={measureTabs}>
        {#each ws.tabs as t (t.path)}
          <div class="tab" class:on={t.path === ws.active && !ws.blankTab && (screen === "note" || storyEditor)} class:lifted={tdrag?.on && tdrag.path === t.path} role="tab" tabindex="0" aria-selected={t.path === ws.active} data-tab={t.path}
            style={tdrag?.on && tdrag.path === t.path ? `transform:translateX(${tdrag.dx}px)` : ""}
            onclick={() => { if (tdragged) { tdragged = false; return; } ws.openNote(t.path); screen = "note"; }}
            onkeydown={(e) => tabKey(e, t.path)}
            oncontextmenu={(e) => tabMenu(e, t.path)}
            onpointerdown={(e) => tdown(e, t.path)} onpointermove={tmove} onpointerup={tup} onpointercancel={() => (tdrag = null)}
            onauxclick={(e) => e.button === 1 && ws.closeTab(t.path)}
            onmousedown={(e) => e.button === 1 && e.preventDefault()}
            title={t.path}>
            <span class="name">{titleOf(t.path)}</span>
            {#if t.state !== "saved"}<span class="dot" class:bad={t.state === "failed"} title={t.state}>•</span>{/if}
            <button class="x" onclick={(e) => { e.stopPropagation(); void ws.closeTab(t.path); }} aria-label="Close {titleOf(t.path)}">×</button>
          </div>
        {/each}
        {#if ws.blankTab && (screen === "note" || storyEditor)}
          <div class="tab on" role="tab" tabindex="0" aria-selected="true" title="New tab">
            <span class="name">New tab</span>
            <button class="x" onclick={(e) => { e.stopPropagation(); ws.blankTab = false; }} aria-label="Close the new tab">×</button>
          </div>
        {/if}
        <button class="ghost icon newtab" onclick={newTab} aria-label="New tab" title="New tab: a new note, a canvas, a recent note ({pretty(commands.keysOf('go.newTab'))})"><span use:icon={["plus", 16]}></span></button>
      </div>
      {#if tabsOverflow}<button class="ghost" class:on={tabsSheet} onclick={tabsList} aria-label="All note tabs" aria-expanded={tabsSheet} title="All note tabs">⌄</button>{/if}
      {@render headerButtons(iface.data.header.laptop)}
      {#if ws.active && (screen === "note" || storyEditor) && !iface.data.header.laptop.includes("view.text")}<button class="ghost icon ttbtn" class:on={!!textTools} onclick={toggleTextTools} aria-label="Text tools" aria-expanded={!!textTools} title="Text tools: size, font, highlight ({pretty(commands.keysOf('view.text'))})"><span use:icon={"a-large-small"}></span></button>{/if}
      <button class="ghost icon cog" onclick={cog} aria-label="Settings" title="Settings"><span use:icon={"settings"}></span></button>
      <button class="ghost icon" onclick={noteMenu} aria-label="More" title="More menu"><span use:icon={"more-vertical"}></span></button>
      {#if winButtons === "right"}{@render winCtl()}{/if}
    </header>
    <div class="main" bind:clientWidth={mainW}>
      {#if !settings.sidebar && !ui.focus}
        <!-- 0.28.0 (his note: a closed column had no way back): a slim edge to bring it back -->
        <button class="edge left" onclick={() => { settings.sidebar = true; saveSettings(); }} aria-label="Show Files" title="Show Files ({pretty(commands.keysOf('view.files'))})"><span use:icon={["panel-left", 16]}></span></button>
      {/if}
      {#if settings.sidebar && !ui.focus}
        <aside data-col="files" tabindex="-1" bind:clientWidth={filesW} style={settings.colFiles ? `width:${settings.colFiles}px` : ""}><Files onopen={toNote} onsettings={() => openSettings("files")} onwork={() => {}} onlibrary={() => works.showLibrary()} /></aside>
        <Splitter label="Width of Files" usual={270} width={settings.colFiles || 270} min={200} max={520} onfit={fitFiles} onchange={(w) => { settings.colFiles = w === 270 ? 0 : w; saveSettings(); }} />
      {/if}
      <section data-col="note" role="main" class:story={screen === "story"} class:with-editor={storyEditor}>
        {#if screen === "settings"}
          <div class="pane">
            <div class="pane-head row"><strong class="grow">Settings</strong><button onclick={() => { if (ui.settingsPage) { ui.settingsPage = null; history.go(-2); } else back(); }}>Close</button></div>
            <Settings {info} at={settingsAt} />
          </div>
        {/if}
        {#if screen === "library"}
          <Library part="main" scope={libScope} scopeName={libScope ? views.current?.name : undefined} scopeDesc={libScope && views.current ? views.describe(views.current) : undefined} onopen={(p) => { ws.openNote(p); toNote(); }} onfiles={() => { showLeft("main"); screen = "note"; }} onreveal={(p) => openFolder(p)} onsubs={() => showLeft("~subs")} onall={() => (ui.left = "main")} />
        {:else if screen === "home" && work}
          <WorkHome {work} part="home" onopen={openFrom} />
        {:else if screen === "canvas" && canvases.path}
          <Canvas path={canvases.path} onopen={(p) => { ws.openNote(p); toNote(); }} />
        {/if}
        <div class="editor-wrap" class:gone={screen !== "note" && !storyEditor}>
          <Tiled hide={screen !== "note" || ui.focus}>
            {#snippet main()}{@render noteOrBoard(false)}{/snippet}
          </Tiled>
        </div>
        {#if screen === "story"}
          <div class="story-top"><StoryPane part="head" /></div>
          <div class="story-body"><StoryPane part="body" /></div>
        {/if}
      </section>
      {#if screen === "library" && !ui.focus}
        <Splitter side="right" label="Width of Panels" usual={300} width={settings.colSide || 300} min={240} max={640} onfit={fitSide} onchange={(w) => { settings.colSide = w === 300 ? 0 : w; saveSettings(); }} />
        <aside class="side hub" style={settings.colSide ? `width:${settings.colSide}px` : ""} data-col="panels" tabindex="-1"><Library part="side" scope={libScope} scopeName={libScope ? views.current?.name : undefined} onopen={(p) => { ws.openNote(p); toNote(); }} onsubs={() => showLeft("~subs")} /></aside>
      {:else if panelOpen && !ui.focus && (screen === "note" || panelHere)}
        <Splitter side="right" label="Width of Panels" usual={360} width={settings.colSide || 360} min={240} max={720} onfit={fitSide} onchange={(w) => { settings.colSide = w === 360 ? 0 : w; saveSettings(); }} />
        <aside class="side" class:wide={panelTab === "book" || panelTab === "booksettings"} style={settings.colSide ? `width:${settings.colSide}px` : ""} data-col="panels" tabindex="-1">{@render panelBody(panelTab, -1)}</aside>
        {#if !phone}
          {#each shownExtras as t, i (t)}
            <Splitter side="right" label="Width of the panels beside" usual={320} width={settings.colExtra || 320} min={220} max={640} onfit={fitExtra} onchange={(w) => { settings.colExtra = w === 320 ? 0 : w; saveSettings(); }} />
            <aside class="side extra" style={settings.colExtra ? `width:${settings.colExtra}px` : "width:320px"} data-col="panels" tabindex="-1">{@render panelBody(t, i)}</aside>
          {/each}
        {/if}
      {:else if !ui.focus && (screen === "note" || screen === "story")}
        <button class="edge right" onclick={() => { panelOpen = true; panelHere = true; }} aria-label="Show Panels" title="Show Panels ({pretty(commands.keysOf('view.panel'))})"><span use:icon={["panel-right", 16]}></span></button>
      {/if}
    </div>
    <footer class="status row">
      <span class:bad={activeTab?.state === "failed"}>{saveText}</span>
      {#if ui.storyWhere}<span class="swhere" title="Where the keyboard is: ↑↓ move, → opens, ← up, Enter, Esc back to the text">{ui.storyWhere}</span>{/if}
      <span class="grow"></span>
      {#if ws.active}
        {#if settings.dailyGoal}<span class="today" title="Words written today, all notes">{writing.today.toLocaleString()} of {settings.dailyGoal.toLocaleString()} today</span>{/if}
        {#if ws.stats.goal}
          <span class="goal" title="This note's word goal (its property “goal”)"><span class="gauge"><span style="width: {Math.min(100, (ws.stats.words / ws.stats.goal) * 100)}%"></span></span>{Math.round((ws.stats.words / ws.stats.goal) * 100)}%</span>
        {/if}
        {#if ws.stats.poem}<span class="poem-count" title="Poem mode: lines and stanzas, as a reader sees them">{ws.stats.poem}</span>{/if}
        <span>{ws.stats.selected ? `${ws.stats.selected.toLocaleString()} of ` : ""}{ws.stats.words.toLocaleString()}{ws.stats.goal ? ` of ${ws.stats.goal.toLocaleString()}` : ""} words · {ws.stats.characters.toLocaleString()} characters</span>
        {#if ws.stats.choices}<button class="ghost small choose" onclick={() => ws.hooks.nextChoice()} title="Both devices changed the same words here">{ws.stats.choices} to choose</button>{/if}
        {#if comments.openCount(ws.active)}<button class="ghost small" onclick={() => openPanel("comments")} title="Open comments on this note">{comments.openCount(ws.active)} {comments.openCount(ws.active) === 1 ? "comment" : "comments"}</button>{/if}
        <button class="ghost small" onclick={toggleMode} title={pretty(commands.keysOf("view.mode"))}>{settings.mode === "live" ? "Live preview" : "Source"}</button>
      {/if}
      {#if !phone}<button class="ghost small" onclick={() => void commands.run("app.shortcuts")} title="Keyboard shortcuts: every shortcut, and change them">{pretty(commands.keysOf("app.shortcuts"))} Shortcuts</button>{/if}
      {#if syncState}
        <button class="ghost small syncitem" class:busy={syncState === "busy"} onclick={() => (ui.syncSheet = true)} aria-label="Sync: {syncWord}" title={sync.label}><span class="sdot {syncState}"></span>{syncWord}</button>
      {/if}
    </footer>
  </div>
{/if}


{#snippet panelBody(tab: PanelTab, idx: number)}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  {#if !phone}
    <div class="pswitch">
      {#if idx < 0 && (settings.barLayout ?? "tabs") === "tabs"}
        <!-- 0.30.0 (his note: side by side on the phone, one at a time on the laptop?): the laptop follows the same
             Bars setting; side by side here, the open one named, as many as fit, the rest under ⌄ -->
        <div class="pdtabs" role="tablist" aria-label="Panels" bind:clientWidth={pdW}>
          {#each pdShown as [t, label] (t)}
            <button class="pdtab bitem" class:on={panelTab === t} class:lifted={plift?.id === t} data-ptab={t} role="tab" aria-selected={panelTab === t} title="{label} · hold and drag to move" aria-label={label}
              style={plift?.id === t ? `transform:translateX(${plift.dx}px)` : ""}
              onpointerdown={(e) => pdown(e, t)} onpointermove={pmove} onpointerup={pup} onpointercancel={() => pcancel()}
              onclick={() => { if (pjustDragged) { pjustDragged = false; return; } panelTab = t; }} onkeydown={ptabKey}>
              <span use:icon={[PANEL_ICONS[t] ?? "panel-right", 16]}></span>{#if panelTab === t}<span class="pdl">{SHORT[t] ?? label}</span>{/if}
            </button>
          {/each}
          {#if pdMore.length}
            <button class="pdtab bitem pdmore" class:on={pdMore.some(([t]) => t === panelTab)} aria-haspopup="menu" aria-label="More panels ({pdMore.length})" title="{pdMore.map(([, l]) => l).join(', ')} (how many show: Settings › Look › Bars)" onclick={(e) => { if (menu?.title === "More panels") { menu = null; return; } const r = e.currentTarget.getBoundingClientRect(); menu = { title: "More panels", x: r.left, y: r.bottom, items: pdMore.map(([t, label]) => ({ label, icon: PANEL_ICONS[t], on: panelTab === t, run: () => (panelTab = t) })) }; }}>
              <span class="pdn">+{pdMore.length}</span><span use:icon={["chevron-down", 14]}></span>
            </button>
          {/if}
        </div>
      {:else}
      <button class="pswb" onclick={(e) => panelMenu(e, idx)} onkeydown={idx < 0 ? ptabKey : undefined} aria-haspopup="menu" aria-label="Panel: {PANEL_TABS.find(([t]) => t === tab)?.[1] ?? ''}" title={idx < 0 ? `Change the panel (${pretty(commands.keysOf("view.panelSwitch"))})` : "Change this panel"}>
        <span class="pswi" use:icon={[PANEL_ICONS[tab] ?? "panel-right", 16]}></span><span class="grow">{PANEL_TABS.find(([t]) => t === tab)?.[1] ?? ""}</span>{#if idx < 0}<span class="pkey">{pretty(commands.keysOf("view.panelSwitch"))}</span>{/if}<span use:icon={["chevron-down", 15]}></span>
      </button>
      {/if}
      {#if idx < 0 && besideChoices.length}<button class="ghost icon" onclick={(e) => besideMenu(e.currentTarget.getBoundingClientRect())} aria-label="Open another panel beside" title="Open another panel beside ({pretty(commands.keysOf('view.panelBeside'))})"><span use:icon={["columns-2", 15]}></span></button>{/if}
      <button class="ghost icon" onclick={() => (idx < 0 ? (panelOpen = false) : closeBeside(idx))} aria-label={idx < 0 ? "Hide Panels" : "Close this panel"} title={idx < 0 ? `Hide Panels (${pretty(commands.keysOf("view.panel"))})` : "Close this panel"}><span use:icon={["x", 15]}></span></button>
    </div>
  {/if}
  {#if (tab === "book" || tab === "booksettings") && work && inPublish}
    {#if tab === "book"}
      <Book {work} onedit={(p) => { ws.openNote(p); toNote(); }} onsettings={() => (panelTab = "booksettings")} />
    {:else}
      <BookSettings {work} />
    {/if}
  {:else if tab === "story" && storyWork}
    <Story work={storyWork} {phone} onopen={(p) => { ws.openNote(p); toNote(); requestAnimationFrame(() => document.querySelector<HTMLElement>(".cm-content")?.focus()); }} onpanel={(t) => openPanel(t)} onflows={() => openSettings("flow")} />
  {:else if tab === "today"}
    <!-- 0.28.0 (his ask): the Library's right column, beside a note too -->
    <div class="today-panel"><Library part="side" scope={libScope} scopeName={libScope ? views.current?.name : undefined} onopen={(p) => { ws.openNote(p); toNote(); }} onsubs={() => showLeft("~subs")} /></div>
  {:else if !ws.active}
    <p class="muted empty">No note open. What belongs to the open note shows here: its versions, its links, its outline, Check my note.</p>
  {:else if tab === "check"}
    <Check />
  {:else if tab === "comments"}
    <Comments path={ws.active} />
  {:else if tab === "links"}
    <Links path={ws.active} />
  {:else if tab === "bible"}
    <Bible path={ws.active} />
  {:else if tab === "outline"}
    <Outline {headings} />
  {:else}
    {#key ws.active + historyFirst}<Versions path={ws.active} history={historyFirst} onclose={closePanel} />{/key}
  {/if}
{/snippet}

{#snippet noteOrBoard(onPhone: boolean)}
  <!-- a free board in columns shows as columns; the editor stays underneath, holding the note's text -->
  {#if boards.shows(ws.active)}<Columns path={ws.active!} />{/if}
  <div class="edhold" class:gone={boards.shows(ws.active)}><Editor phone={onPhone} onbible={() => openPanel("bible")} onstory={() => openPanel("story")} /></div>
{/snippet}

{#snippet titleChip(title: string)}
  {@const c = chipText(ws.active)}
  <div class="tc grow">
    <span class="tct">{title}</span>
    {#if !c.part}<button class="chip" onclick={chipMenu} aria-label="{c.kind}{c.action ? ` · ${c.action}` : ''}"><span>{c.kind}</span>{#if c.action}<span class="muted">· {c.action}</span>{/if}{#if c.inWork}<span class="muted">⌄</span>{/if}</button>{/if}
  </div>
{/snippet}

{#snippet workHeader()}
  <header class="bar onehead">
    <button class="ghost back" onclick={() => { works.leave(); show("files"); }} aria-label="Out of the work">‹</button>
    {@render titleChip(work?.title ?? "")}
  </header>
{/snippet}

{#snippet appButtons()}
  <!-- 0.45.3 (his note: Settings and sync don't belong in the Files toolbar): sync, Settings and More end the Screen row -->
  <!-- 0.47.0 (his pick B, so the screen names get room): one app button, its ring in the sync's colour, opening sync, Settings, Search commands and the groups -->
  <button class="appbtn" onclick={appMenu} aria-label="App menu (Sync: {sync.word || 'off'})" title="Sync and Settings"><svg class="wmark" viewBox="255 370 530 325" aria-hidden="true"><path class="mw" d={MARK_W} /><path class="mb" d={MARK_B} /></svg>{#if sync.dot}<span class="adot s-{sync.dot}"></span>{/if}</button>
{/snippet}

{#snippet headerButtons(ids: string[])}
  {#each ids as id (id)}
    {@const c = commands.get(id)}
    {#if c && commands.applies(c)}
      <button class="ghost icon" class:on={c.on?.()} onclick={() => void c.run()} aria-label={commands.nameOf(c)} title="{commands.nameOf(c)}{commands.keysOf(c) ? ` (${pretty(commands.keysOf(c))})` : ''}"><span use:icon={c.icon ?? "circle"}></span></button>
    {/if}
  {/each}
{/snippet}

{#snippet phoneScreen(id: string)}
  {#if id === "library"}
    <header class="bar"><strong class="grow">Writer’s Block</strong></header>
    <Library onopen={(p) => { ws.openNote(p); show(noteScreen); }} onfiles={() => show("files")} onreveal={(p) => { openFolder(p); show("files"); }} onsubs={() => { ui.left = "~subs"; show("files"); }} />
  {:else if id === "binder" && work}
    {@render workHeader()}
    <WorkHome {work} onopen={(p) => { openFrom(p); }} />
  {:else if id === "bible" && work}
    {@render workHeader()}
    <Bible path={ws.active ?? work.path} />
  {:else if id === "submissions"}
    {@render workHeader()}
    <div class="phone-subs"><Submissions onopen={() => show(noteScreen)} /></div>
  {:else if id === "order"}
    <StoryPane part="board" />
  {:else if id === "book" && work}
    {@render workHeader()}
    <Book {work} onedit={(p) => void works.setMode("write").then(() => { ws.openNote(p); show("note"); })} />
  {:else if id === "booksettings" && work}
    {@render workHeader()}
    <BookSettings {work} />
  {:else if id === "files"}
    <!-- 0.42.1 (his note: the open note's name bloated the top): no header row; sync, settings and ⋮ end the Files toolbar -->
    <Files onopen={() => show(noteScreen)} onsettings={() => openSettings("files")} />
  {:else if id === "plan" || id === "map" || id === "board" || id === "revision" || id === "pane" || id === "versions"}
    <StoryPane part={id} />
  {:else if id === "note" || id === "manuscript"}
    {#if ui.focus}
      <button class="ghost leave-focus" onclick={toggleFocus}>Leave focus mode</button>
    {:else}
      <header class="bar onehead">
        {#if work}<button class="ghost back" onclick={() => { works.leave(); show("files"); }} aria-label="Out of the work">‹</button>{/if}
        <!-- 0.34.0 (his note: the title showed twice, once cut off): the header says where the note is; its title is on the page -->
        {#if ws.blankTab || (!ws.active && !work)}<div class="tc grow"><span class="tct">New tab</span></div>{:else}{@render titleChip(ws.active ? whereOfNote(ws.active) : (work?.title ?? ""))}{/if}
        {#if ws.stats.choices}<button class="ghost choose" onclick={() => ws.hooks.nextChoice()} aria-label="Places to choose">{ws.stats.choices} to choose</button>{/if}
        <!-- 0.44.0 (his ask: tabs like Firefox or Obsidian): the number of note tabs, always there; a tap shows them all -->
        {#if ws.tabs.length}<button class="ghost icon tabcount" class:on={tabsSheet} onclick={() => (tabsSheet = !tabsSheet)} aria-label="Note tabs: {ws.tabs.length} open" aria-expanded={tabsSheet} title="Note tabs"><span class="tcbox">{ws.tabs.length > 99 ? "∞" : ws.tabs.length}</span></button>{/if}
        {@render headerButtons(iface.data.header.phone)}
        {#if ws.active && !ws.blankTab}<button class="ghost icon nmenu" onclick={phoneNoteMenu} aria-label="This note’s menu" title="This note"><span use:icon={"more-horizontal"}></span></button>{/if}
      </header>
    {/if}
    <Tiled hide={id === "manuscript" || ui.focus}>
      {#snippet main()}{@render noteOrBoard(true)}{/snippet}
    </Tiled>
  {:else}
    <!-- 0.28.3 (his ask): the panels' bar at the bottom, in reach; no sideways scrolling; long press and drag to arrange -->
    <div class="pphone">
      <div class="pbody">{@render panelBody(panelTab, -1)}</div>
      {#if settings.barLayout === "one"}
        <!-- 0.29.3: "one at a time" (Settings › Look › Design › Bars), as the views' big button -->
        <div class="pbar bbar">
          <button class="pone bitem lead" onclick={(e) => { if (menu?.title === "Panels") { menu = null; return; } const r = e.currentTarget.getBoundingClientRect(); menu = { title: "Panels", x: r.left, y: r.top, width: r.width, items: pbarAll.map(([t, label]) => ({ label, icon: PANEL_ICONS[t], on: panelTab === t, run: () => (panelTab = t) })) }; }} aria-haspopup="menu" aria-label="Panel: {PANEL_TABS.find(([t]) => t === panelTab)?.[1] ?? ''}">
            <span use:icon={[PANEL_ICONS[panelTab] ?? "panel-right", 20]}></span><span class="ponet">{PANEL_TABS.find(([t]) => t === panelTab)?.[1] ?? ""}</span><span use:icon={["chevron-up", 18]}></span>
          </button>
        </div>
      {:else}
      <div class="pbar bbar" role="tablist" aria-label="Panels" bind:clientWidth={pbarW}>
        {#each pbarShown as [t, label] (t)}
          <button class="ptab bitem" class:on={panelTab === t} class:lifted={plift?.id === t} data-ptab={t} role="tab" aria-selected={panelTab === t}
            style={plift?.id === t ? `transform:translateX(${plift.dx}px)` : ""}
            onpointerdown={(e) => pdown(e, t)} onpointermove={pmove} onpointerup={pup} onpointercancel={() => pcancel()}
            oncontextmenu={(e) => e.preventDefault()}
            onclick={() => { if (pjustDragged) { pjustDragged = false; return; } panelTab = t; }}>
            <span use:icon={[PANEL_ICONS[t] ?? "panel-right", 20]}></span><span class="ptl">{SHORT[t] ?? label}</span>
          </button>
        {/each}
        {#if pbarMore.length}
          <button class="ptab bitem" class:on={pbarMore.some(([t]) => t === panelTab)} onclick={(e) => { const r = e.currentTarget.getBoundingClientRect(); menu = { title: "Panels", x: r.left, y: r.top, items: pbarMore.map(([t, label]) => ({ label, icon: PANEL_ICONS[t], on: panelTab === t, run: () => (panelTab = t) })) }; }} aria-label="More panels">
            <span use:icon={["more-horizontal", 20]}></span><span class="ptl">More</span>
          </button>
        {/if}
      </div>
      {/if}
    </div>
  {/if}
{/snippet}

{#if ui.tour}
  <Tour steps={tourSteps().filter((t) => t.when?.() ?? true)} onclose={() => (ui.tour = false)} />
{/if}

{#if textTools}
  <TextTools x={textTools.x} y={textTools.y} {phone} onclose={() => (textTools = null)} onsettings={() => openSettings("text")} />
{/if}

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} width={menu.width ?? 0} title={menu.title} onclose={() => (menu = null)} />
{/if}

{#if palette}
  <Palette onclose={() => (palette = false)} />
{/if}
{#if switcher}
  <Switcher placeholder={switcher === "tab" ? "Open in a new tab: a note, or a new one by name…" : "Open a note or a canvas…"} newTab={switcher === "tab"} only={(x) => x.note || isCanvas(x.path)} onclose={() => (switcher = false)} />
{/if}
{#if besidePicker}
  <Switcher placeholder="Open a note beside…" skip={[...(ws.active ? [ws.active] : []), ...settings.tiles.files]} onpick={(p) => tiles.add([p])} onclose={() => (besidePicker = false)} />
{/if}
{#if ui.tagMove}
  <TagMove onclose={() => (ui.tagMove = false)} />
{/if}

{#if ui.syncSheet}
  <Dialog title="Sync" sub={sync.label} onclose={() => (ui.syncSheet = false)}>
    <div class="syncsheet"><SyncPanel onclose={() => (ui.syncSheet = false)} onsetup={() => { ui.syncSheet = false; openSettings("sync"); }} /></div>
  </Dialog>
{/if}

{#if goalDraft !== null}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="dialog-veil" onclick={() => (goalDraft = null)}>
    <div class="dialog" role="dialog" aria-label="Word goal" tabindex="-1" onclick={(e) => e.stopPropagation()}>
      <strong>Word goal for this note</strong>
      <p class="muted">Kept in the note's properties as “goal”, so Obsidian and your other devices see it too.</p>
      <!-- svelte-ignore a11y_autofocus -->
      <input type="number" min="1" step="100" bind:value={goalDraft} autofocus onkeydown={(e) => e.key === "Enter" && setGoal(Number(goalDraft))} aria-label="Words" />
      <div class="row gap">
        <button class="primary" onclick={() => setGoal(Number(goalDraft))}>Save</button>
        {#if ws.stats.goal}<button onclick={() => setGoal(null)}>Remove</button>{/if}
        <button class="ghost" onclick={() => (goalDraft = null)}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

{#if newWork}
  <NewWork onclose={() => (newWork = false)} />
{/if}

{#if compiling && work}
  <Compile {work} onclose={() => (compiling = false)} />
{/if}

{#if importing}
  <Import onclose={() => (importing = false)} />
{/if}

{#if exporting && ws.active}
  <ExportAs path={ws.active} onclose={() => (exporting = false)} />
{/if}

{#if tabsSheet}
  <Tabs onclose={() => (tabsSheet = false)} onopen={tabShown} onnew={newTab} />
{/if}

{#if zoomPill !== null}
  <div class="zoompill" role="status" aria-live="polite">
    <span>Zoom {zoomPill}%</span>
    {#if zoomPill !== 100}<button class="ghost" onclick={zoomReset} aria-label="Back to 100%">Reset</button>{/if}
  </div>
{/if}

<div class="toasts" aria-live="polite">
  {#each ws.toasts as t (t.id)}
    <div class="toast row">
      <span class="grow">{t.text}</span>
      {#if t.action}<button class="ghost" onclick={() => { t.action!.run(); ws.dismiss(t.id); }}>{t.action.label}</button>{/if}
      <button class="ghost" onclick={() => ws.dismiss(t.id)} aria-label="Dismiss">×</button>
    </div>
  {/each}
</div>

<style>
  .safe-top {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: env(safe-area-inset-top);
    background: var(--bg-2);
    z-index: 100;
  }
  .frame {
    position: fixed;
    top: env(safe-area-inset-top);
    left: env(safe-area-inset-left);
    right: env(safe-area-inset-right);
    bottom: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .bar {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: calc(var(--btn) + 10px);
    padding: 0 6px;
    background: var(--bg-2);
    border-bottom: 1px solid var(--line);
  }
  /* 0.47.0 (his pick B): one app button ends the phone's Screen row; its ring is the sync's colour */
  .appbtn {
    flex: none;
    width: 40px;
    height: 40px;
    margin: 0 6px 0 4px;
    padding: 0;
    position: relative;
    border-radius: 50%;
    border: 0;
    background: var(--bg-2);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--accent-ink, var(--accent));
  }
  .wmark {
    width: 28px;
    height: 18px;
  }
  .wmark .mw {
    fill: var(--accent-ink, var(--accent));
  }
  .wmark .mb {
    fill: var(--text);
  }
  /* his note: the sync dot on the button itself */
  .adot {
    position: absolute;
    top: 1px;
    right: 1px;
    width: 11px;
    height: 11px;
    border-radius: 50%;
    background: var(--muted);
    box-shadow: 0 0 0 2px var(--bg);
  }
  .adot.s-ok {
    background: var(--ok);
  }
  .adot.s-busy {
    background: var(--accent);
    animation: appbusy 1s ease-in-out infinite alternate;
  }
  .adot.s-needs {
    background: var(--bad);
  }
  @keyframes appbusy {
    to {
      opacity: 0.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .adot.s-busy {
      animation: none;
    }
  }
  /* 0.42.1: the Files screen's sync, settings and ⋮ at the end of its toolbar */
  .ftail {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 2px;
  }
  .ftail button.icon > span {
    display: flex;
  }
  /* the header's icons sit in the middle of their buttons (the icon's span was inline, a few px high) */
  header.bar button.icon > span {
    display: flex;
  }
  header.bar strong {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .bar strong {
    padding-left: 8px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .ghost {
    border: 0;
    background: transparent;
    padding: 0 10px;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 55vw;
  }
  .ghost:hover {
    background: var(--line);
  }
  .crumb {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
    max-width: 22vw;
  }
  .crumb.on,
  .crumb:hover {
    color: var(--text);
  }
  .wname {
    font-family: var(--title-font);
    font-weight: 600;
    color: var(--text);
  }
  .modes {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    margin: 0 6px;
    border-radius: var(--pill);
    background: var(--bg);
    border: 1px solid var(--line);
    flex: none;
  }
  .modes.sub {
    margin-left: 0;
  }
  .mode {
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--pill);
    background: transparent;
    color: var(--muted);
    font-size: 13px;
  }
  .mode.on {
    background: var(--accent-soft);
    color: var(--text);
    font-weight: 600;
  }
  .onehead {
    min-height: 54px;
  }
  .back {
    font-size: 22px;
    padding: 0 8px;
  }
  .tc {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    min-width: 0;
    padding-left: 6px;
  }
  .tct {
    font-family: var(--title-font);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
  .chip {
    display: inline-flex;
    gap: 4px;
    align-items: center;
    height: 22px;
    padding: 0 8px;
    border: 1px solid var(--line);
    border-radius: var(--pill);
    background: var(--raised);
    color: var(--text);
    font-size: 12px;
    max-width: 100%;
    overflow: hidden;
    white-space: nowrap;
  }
  .phone-subs {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  /* 0.44.0: the phone's note tabs, as a browser's: the number in a small rounded square */
  .tabcount .tcbox {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 20px;
    height: 20px;
    padding: 0 3px;
    border: 1.75px solid currentColor;
    border-radius: 5px;
    font-family: var(--font);
    font-size: 11.5px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: 1;
  }
  .tabcount.on {
    color: var(--accent-ink);
  }
  .count {
    border: 1px solid var(--muted);
    border-radius: 6px;
    height: 24px;
    min-width: 24px;
    padding: 0 6px;
    font-size: 12px;
  }
  .small {
    height: 24px;
    font-size: 12px;
  }
  .icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 0;
    width: 34px;
    min-width: 34px;
    color: var(--muted);
  }
  .icon:hover:not(:disabled),
  .icon.on {
    color: var(--text);
  }
  .icon:disabled {
    opacity: 0.3;
  }
  .syncitem {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--muted);
  }
  .sdot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
    background: var(--muted);
  }
  .sdot.ok {
    background: var(--ok);
  }
  .sdot.busy {
    background: var(--accent);
    animation: pulse 1s ease-in-out infinite alternate;
  }
  .sdot.needs {
    background: var(--bad);
  }
  @keyframes pulse {
    to {
      opacity: 0.3;
    }
  }
  .syncsheet {
    width: min(520px, 86vw);
    max-height: 70vh;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
  .main {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  aside {
    width: 270px;
    flex: none;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--line);
    background: var(--bg);
  }
  section {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .edhold {
    display: contents;
  }
  .edhold.gone {
    display: none;
  }
  .editor-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  .editor-wrap.gone {
    display: none;
  }
  /* The story's screen: its head over its body; in Edit with the manuscript on, the editor sits beside the body. */
  section.story {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas: "head" "body";
  }
  section.story.with-editor {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: "head head" "ms body";
  }
  section.story > .editor-wrap {
    grid-area: ms;
    border-right: 1px solid var(--line);
    min-width: 0;
  }
  section.story > .story-top {
    grid-area: head;
    display: flex;
  }
  section.story > .story-body {
    grid-area: body;
    display: flex;
    min-height: 0;
    min-width: 0;
  }
  .story-tab {
    flex: 0 1 220px !important;
    max-width: 240px;
    color: var(--accent-ink);
    font-weight: 600;
  }
  .pane {
    flex: 1;
    overflow-y: auto;
  }
  .pane-head {
    max-width: 960px;
    margin: 0 auto;
    padding: 10px 16px 0;
  }
  .tabs-bar {
    gap: 2px;
  }
  /* 0.28.2 (his note: "this isn't in line"): everything in the laptop's top row sits on the tabs' line, at their
     height: back and forward, the work's name and modes, the header buttons, the cog and ⋯ */
  :where(.tabs-bar > *, .tabs-bar .hleft > *) {
    align-self: flex-end;
  }
  :where(.tabs-bar) :where(button.ghost, .crumb, .mode, .modes) {
    height: 32px;
    min-height: 32px;
  }
  :where(.tabs-bar > span) {
    line-height: 32px;
  }
  :where(.tabs-bar) :where(button.ghost.icon) {
    width: 32px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  /* 0.28.0 (his note: "the plus isn't in line, nor are these tabs"): the Library tab, the note tabs and + share one
     bottom line and one height */
  .newtab {
    flex: none;
    align-self: flex-end;
    height: 32px;
    width: 32px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
  }
  .hleft {
    flex: none;
    display: flex;
    align-items: center;
    gap: 2px;
    min-width: 0;
    align-self: stretch;
  }
  .hleft .libtab {
    align-self: flex-end;
    flex: 1 1 auto !important;
    max-width: none;
    margin-right: 6px;
  }
  .winctl {
    display: flex;
    gap: 2px;
    flex: none;
    margin-left: 6px;
  }
  .winctl.left {
    margin: 0 6px 0 0;
  }
  .wc {
    width: 34px;
    height: 28px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--muted);
  }
  .wc:hover {
    background: var(--bg-2);
    color: var(--text);
  }
  .wc.close:hover {
    background: #e5484d;
    color: #fff;
  }
  .tabs {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 2px;
    overflow-x: auto;
    scrollbar-width: none;
    align-self: stretch;
    align-items: flex-end;
  }
  .tab,
  .libtab {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: 0 1 200px !important;
    min-width: 96px;
    max-width: 200px;
    height: 32px;
    padding: 0 2px 0 12px;
    border: 1px solid transparent;
    border-bottom: 0;
    border-radius: 8px 8px 0 0;
    color: var(--muted);
    cursor: pointer;
    flex: none;
  }
  .tab.on,
  .libtab.on {
    background: var(--paper);
    border-color: var(--line);
    color: var(--text);
    margin-bottom: -1px;
    height: 33px;
  }
  .tab .name,
  .libtab .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  /* 0.44.0: a tab being dragged to another place */
  .tab.lifted {
    position: relative;
    z-index: 3;
    background: var(--paper);
    border-color: var(--line);
    box-shadow: var(--shadow);
    cursor: grabbing;
  }
  .tab .dot {
    color: var(--warn);
  }
  .tab .x {
    border: 0;
    background: transparent;
    height: 22px;
    min-width: 22px;
    padding: 0;
    color: var(--muted);
    opacity: 0.6;
  }
  .tab .x:hover {
    opacity: 1;
    background: var(--bg-2);
  }
  .status {
    flex: none;
    flex-wrap: nowrap;
    gap: 12px;
    padding: 2px 10px;
    min-height: 26px;
    font-size: 12px;
    color: var(--muted);
    border-top: 1px solid var(--line);
    background: var(--bg-2);
  }
  .frame.focus .tabs-bar,
  .frame.focus .status {
    display: none;
  }
  .leave-focus {
    position: absolute;
    top: calc(env(safe-area-inset-top) + 6px);
    right: 10px;
    z-index: 20;
    font-size: 12px;
    opacity: 0.25;
    transition: opacity 0.2s;
  }
  .leave-focus:hover,
  .leave-focus:focus-visible {
    opacity: 1;
  }
  .goal {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .gauge {
    width: 54px;
    height: 4px;
    border-radius: 2px;
    background: var(--line);
    overflow: hidden;
  }
  .gauge span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .dialog-veil {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgb(0 0 0 / 0.25);
  }
  .dialog {
    width: min(360px, 92vw);
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--line);
  }
  .gap {
    gap: 8px;
  }
  .choose {
    color: var(--accent-ink);
    font-weight: 600;
  }
  .over {
    position: absolute;
    inset: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  .side.wide {
    width: min(480px, 42vw);
  }
  .side {
    width: 360px;
    flex: none;
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-left: 1px solid var(--line);
    background: var(--bg);
    outline: none;
  }
  aside {
    outline: none;
  }
  .pphone {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .pbody {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
  .pbar {
    flex: none;
    display: flex;
    justify-content: space-around;
    gap: 2px;
    overflow: hidden;
  }
  .ptab {
    flex: 1 1 0;
    min-width: 0;
    max-width: 92px;
    height: 54px;
    padding: 4px 2px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 3px;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .pone {
    flex: 1;
    height: 54px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 16px;
    font-size: 15px !important;
    font-weight: 600 !important;
    text-align: left;
  }
  .pone .ponet {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ptab .ptl {
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ptab.lifted {
    position: relative;
    z-index: 3;
    background: var(--paper);
    box-shadow: var(--shadow, 0 4px 14px rgb(0 0 0 / 0.2));
  }
  .empty {
    padding: 16px;
  }
  .splash {
    display: grid;
    place-items: center;
    height: 100vh;
  }
  .toasts {
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(36px + env(safe-area-inset-bottom));
    width: min(560px, calc(100vw - 24px));
    display: flex;
    flex-direction: column;
    gap: 6px;
    z-index: 60;
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    flex-wrap: nowrap;
    padding: 6px 6px 6px 14px;
    background: var(--text);
    color: var(--bg);
    border-radius: var(--radius);
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
    font-size: 13px;
  }
  .zoompill {
    position: fixed;
    left: 50%;
    top: calc(64px + env(safe-area-inset-top));
    transform: translateX(-50%);
    z-index: 61;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px 4px 14px;
    background: var(--text);
    color: var(--bg);
    border-radius: var(--radius);
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
    font: 500 13px var(--font);
    font-variant-numeric: tabular-nums;
  }
  .zoompill:not(:has(button)) {
    padding-right: 14px;
  }
  .zoompill .ghost {
    color: var(--bg);
    min-height: 28px;
  }
  .toast .ghost {
    color: var(--bg);
  }
  .toast .ghost:hover {
    background: rgb(255 255 255 / 0.15);
  }

  /* 0.26: the Library tab, first in the row; the panel's switcher; the hub's right column */
  .libtab {
    flex: 0 1 auto !important;
    min-width: 0;
    padding-right: 12px;
    gap: 6px;
  }
  .libtab .lti {
    display: flex;
    flex: none;
  }
  .libtab .name {
    font-weight: 650;
  }
  /* 0.27.1: the Library stands apart from the notes' tabs: always tinted, its icon in the accent, a gap after it */
  .libtab {
    margin-right: 10px;
    background: color-mix(in srgb, var(--accent) 13%, transparent);
    color: var(--text);
  }
  .libtab .lti {
    color: var(--accent-ink, var(--accent));
  }
  .libtab .lsc {
    font-weight: 400;
    color: var(--muted);
  }
  .edge {
    flex: none;
    align-self: stretch;
    width: 22px;
    height: auto;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--muted);
    display: flex;
    align-items: flex-start;
    justify-content: center;
    padding-top: 10px;
    opacity: 0.7;
  }
  .edge:hover {
    background: var(--bg-2);
    opacity: 1;
  }
  section[data-col="note"] {
    min-width: 300px;
  }
  .today-panel {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
  }
  .side.hub {
    width: 300px;
    background: var(--bg-2);
  }
  .pswitch {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px 8px 8px 10px;
    border-bottom: 1px solid var(--line);
  }
  .pswb {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 34px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--raised, var(--bg));
    color: var(--text);
    font: 600 14px/1 var(--title-font);
    text-align: left;
  }
  /* 0.36.2 (his note: the tabs were not separated enough): every tab is its own slot, a soft tile with room
     between; the open one tinted (or filled); More sits apart at the end with how many it holds. */
  .pdtabs {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    overflow: hidden;
  }
  .pdtab:not(.on) {
    background: color-mix(in srgb, var(--text) 6%, transparent);
  }
  .pdtab:not(.on):hover {
    background: color-mix(in srgb, var(--text) 11%, transparent);
  }
  .pdtab.lifted {
    position: relative;
    z-index: 2;
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.25);
  }
  .pdmore {
    margin-left: auto;
    gap: 2px;
    padding: 0 7px;
  }
  .pdn {
    font: 600 11.5px/1 var(--font);
  }
  .pdtab {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 34px;
    min-width: 34px;
    padding: 0 9px;
    font-size: 13px;
  }
  .pdtab.on {
    background: var(--accent-soft);
    color: var(--accent-ink);
  }
  :global(:root[data-bars="bold"]) .pdtab.on {
    background: var(--accent-ink);
    color: var(--paper);
  }
  .pdl {
    white-space: nowrap;
  }
  .pswi {
    display: flex;
    color: var(--accent-ink, var(--accent));
  }
  .pswb:hover {
    border-color: var(--accent);
  }
  .pkey {
    font: 500 10.5px/1 var(--font);
    color: var(--muted);
  }
  @media (max-width: 1100px) {
    :global(body:not(.is-mobile)) .side.hub {
      display: none;
    }
  }
</style>
