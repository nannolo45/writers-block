<script lang="ts">
  // The file list, with File Organizer 2.30.1's logic (core/organizer, Phase 4) and his own data in `_organizer/`:
  // - his own order, by dragging (mouse: grab a row; phone: hold a quarter of a second, then drag), or "Move to…";
  //   a label beside the finger says what will happen ("Put after “X” in “Folder”", "DROP INSIDE");
  // - each folder's sorting (Custom, Name, Created, Modified, Group by tag), its badge beside the folder;
  // - tags with their looks, an item's own colours, icon, bold and italic, and starred items pinned on top;
  // - the toolbar as he arranged it (rows, sizes), filtering by tags and name, sorting levels, undo and redo;
  // - the tabs of his views above the list: Files, his saved views, Recent, Trash and Archive;
  // - several items chosen at once (Select), then moved, tagged, starred, archived or trashed together.
  // Arranging the toolbar, the tags and the views themselves (the plugin's settings) comes in the next step.
  import { canvases } from "../state/canvas.svelte";
  import { boards } from "../state/kanban.svelte";
  import { tick } from "svelte";
  import { org, parentOf, type Entry } from "@wb/core";
  import { ws, titleOf, isNote } from "../state/workspace.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { submissions } from "../state/submissions.svelte";
  import { noteBoard } from "../state/board.svelte";
  import { tiles } from "../state/tiles.svelte";
  import { settings, saveSettings } from "../state/settings.svelte";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import Dialog from "../kit/Dialog.svelte";
  import { icon } from "../kit/icon";
  import { readable } from "../kit/contrast";
  import Appearance from "./Appearance.svelte";
  import MoveTo from "./MoveTo.svelte";
  import { planner } from "../story/controller.svelte";
  import { ui } from "../state/ui.svelte";
  import Find from "./Find.svelte";
  import Submissions from "./Submissions.svelte";
  import PlanTab from "./PlanTab.svelte";
  import WorkHome from "./WorkHome.svelte";
  import { works } from "../state/works.svelte";
  import { kindItems } from "./workMenus";
  import { kindName } from "@wb/core/src/works/kinds";

  let { onopen = () => {}, onsettings = () => {}, onwork = () => {} }: { onopen?: (path: string) => void; onsettings?: (at?: string) => void; onwork?: () => void } = $props();

  type Kind = "item" | "trash" | "archive";
  interface Row {
    path: string;
    name: string;
    folder: boolean;
    depth: number;
    note: boolean;
    canvas?: boolean;
    kind: Kind;
    pinned?: boolean;
    sub?: string;
    dimmed?: boolean;
  }

  const isCanvas = (p: string) => /\.canvas$/i.test(p);
  const TRASH = "_trash";
  const ARCHIVE = "_archive";
  const phone = typeof document !== "undefined" && document.body.classList.contains("is-mobile");

  // ── which list: Files, one of his views, or Recent / Trash / Archive ─────────────────────────────────────────
  /** The tabs in his order. Recent, Trash and Archive show even if his data has no such view (nothing is written). */
  type Tab = { id: string; name: string; icon: string; color?: string; def?: org.ViewDef };
  const tabs = $derived.by((): Tab[] => {
    void organizer.rev;
    const store = organizer.store;
    const out: Tab[] = [];
    const SEARCH = { id: "~search", name: "Search", icon: "search" };
    const SUBS = { id: "~subs", name: "Submissions", icon: "send" };
    const PLAN = { id: "~plan", name: "Plan", icon: "map" };
    // Laptop: the open work's binder is the first tab (APP_DESIGN 5.1: Work · Files · Search); the phone has it as a screen.
    const WORK: Tab[] = !phone && works.current ? [{ id: "~work", name: "Work", icon: "notebook-pen" }] : [];
    if (!store) return [...WORK, { id: "main", name: "Files", icon: "folder" }, SEARCH, SUBS, PLAN];
    // His order of the sidebar's tabs, as File Organizer keeps it: Files, his views, and Obsidian's Search and the
    // Submissions tab where he put them (hidden ones left out).
    const hidden = new Set(store.layout.hidden ?? []);
    const others: Record<string, typeof SEARCH> = { "type:search": SEARCH, "type:submissions-view": SUBS, "type:plan-view": PLAN };
    // Plan sits beside Submissions until he moves it (decision 12).
    let ids = store.tabIds(Object.keys(others));
    if (!store.layout.order.includes("type:plan-view") && ids.includes("type:submissions-view")) {
      ids = ids.filter((x) => x !== "type:plan-view");
      ids.splice(ids.indexOf("type:submissions-view") + 1, 0, "type:plan-view");
    }
    out.push(...WORK);
    for (const id of ids) {
      if (hidden.has(id)) continue;
      if (id === "main") out.push({ id: "main", name: "Files", icon: "folder" });
      else if (others[id]) out.push(others[id]);
      else {
        const v = store.views.find((x) => x.id === id);
        if (v) out.push({ id: v.id, name: v.name, icon: v.icon, color: v.color, def: v });
      }
    }
    if (!out.some((t) => t.id === "main")) out.unshift({ id: "main", name: "Files", icon: "folder" });
    const has = (b: string) => store.views.some((v) => v.builtin === b);
    if (!has("recent")) out.push({ id: "~recent", name: "Recent", icon: "clock", def: { id: "~recent", name: "Recent", icon: "clock", roots: [], recent: { count: 15, mode: "edit" }, builtin: "recent" } });
    if (!has("trash")) out.push({ id: "~trash", name: "Trash", icon: "trash-2", def: { id: "~trash", name: "Trash", icon: "trash-2", roots: [TRASH], builtin: "trash" } });
    if (!has("archive")) out.push({ id: "~archive", name: "Archive", icon: "archive", def: { id: "~archive", name: "Archive", icon: "archive", roots: [ARCHIVE], builtin: "archive" } });
    return out;
  });
  // The phone's bar of views at the bottom (0.24.1): never sideways. Four views and More, which holds the rest; the
  // open view always has a place in the bar (the fourth, when it is one of the rest).
  const BAR = 4;
  const barTabs = $derived.by(() => {
    if (!phone || tabs.length <= BAR + 1) return tabs;
    const first = tabs.slice(0, BAR);
    const open = tabs.find((t) => t.id === ui.left);
    if (open && !first.includes(open)) first[BAR - 1] = open;
    return first;
  });
  const restTabs = $derived(phone && tabs.length > BAR + 1 ? tabs.filter((t) => !barTabs.includes(t)) : []);
  function moreViews(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { title: "Views", x: r.right - 240, y: r.top - 8, items: restTabs.map((t) => ({ label: t.name, run: () => ((ui.left = t.id), (panel = null)) })) };
  }
  /** Search or Submissions: the tab shows that instead of a list. */
  const special = $derived(ui.left === "~search" || ui.left === "~subs" || ui.left === "~plan" || ui.left === "~work" ? ui.left : null);
  $effect(() => {
    if (!tabs.some((t) => t.id === ui.left)) ui.left = "main";
  });
  const def = $derived(tabs.find((t) => t.id === ui.left)?.def);
  const builtin = $derived(def?.builtin ?? (def?.roots.length === 1 && def.roots[0] === TRASH ? "trash" : def?.roots.length === 1 && def.roots[0] === ARCHIVE ? "archive" : undefined));
  const isRecent = $derived(!!def?.recent);

  // ── the filter and sorting of this list (temporary until saved, as in the plugin) ─────────────────────────────
  const temp = new Map<string, org.ViewFilter>();
  let filter: org.ViewFilter = $state.raw(org.emptyFilter());
  let lastView = "";
  $effect(() => {
    const id = ui.left;
    void organizer.rev;
    if (id === lastView) return;
    lastView = id;
    const store = organizer.store;
    filter = temp.get(id) ?? org.cloneFilter(id === "main" ? store?.layout.mainFilter : def?.filter);
  });
  function setFilter(patch: Partial<org.ViewFilter>) {
    filter = { ...filter, ...patch };
    if (!filter.sorts?.length) delete filter.sorts;
    temp.set(ui.left, org.cloneFilter(filter));
  }
  const filtering = $derived(org.filtering(filter));
  const savedFilter = $derived(org.cloneFilter(ui.left === "main" ? organizer.store?.layout.mainFilter : def?.filter));
  const changedFilter = $derived(JSON.stringify(org.cloneFilter(filter)) !== JSON.stringify(savedFilter));
  /** A view's own rule is not his filter: only what he added on top shows as chips and lights View up (0.9.1).
   *  In Files the saved filter is his own setting, so everything counts. */
  const ownRule = $derived(ui.left === "main" ? org.emptyFilter() : savedFilter);
  const addedTags = $derived(filter.tags.filter((t) => !ownRule.tags.includes(t)));
  const addedText = $derived(filter.text.trim() !== "" && filter.text.trim() !== ownRule.text.trim() ? filter.text.trim() : "");
  const addedSorts = $derived(!!filter.sorts?.length && JSON.stringify(filter.sorts) !== JSON.stringify(ownRule.sorts ?? []));
  const hisFilter = $derived(ui.left === "main" ? filtering || !!filter.sorts?.length : addedTags.length > 0 || !!addedText || addedSorts || changedFilter);
  let panel: "tags" | "sort" | "search" | null = $state(null);

  // ── rows ───────────────────────────────────────────────────────────────────────────────────────────────────
  const open = $derived(new Set(settings.expanded));

  const rows = $derived.by((): Row[] => {
    void organizer.rev;
    const store = organizer.store;
    if (!store) return [];
    const tree = organizer.tree();
    const out: Row[] = [];
    const m = filtering ? org.matcher(store, filter) : null;
    const memo = new Map<string, boolean>();
    const shows = (n: org.Node): boolean => {
      if (!m) return true;
      let r = memo.get(n.path);
      if (r === undefined) {
        r = m(n.path) || (n.folder && n.children.some(shows));
        memo.set(n.path, r);
      }
      return r;
    };
    const row = (n: org.Node, depth: number, kind: Kind, extra: Partial<Row> = {}): Row => ({
      path: n.path,
      name: n.folder ? n.name : isCanvas(n.path) ? n.name.replace(/\.canvas$/i, "") : titleOf(n.path),
      folder: n.folder,
      depth,
      note: !n.folder && isNote(n.path),
      canvas: !n.folder && isCanvas(n.path),
      kind,
      ...extra,
    });
    const walk = (n: org.Node, depth: number, kind: Kind) => {
      for (const c of store.ordered(n, filter.sorts)) {
        if (!shows(c)) continue;
        out.push(row(c, depth, kind));
        if (c.folder && (open.has(c.path) || m)) walk(c, depth + 1, kind); // filtering: what matches shows, folders open
      }
    };

    if (isRecent && def?.recent) {
      const rules = org.rulesOf(def.recent);
      const roots = def.roots;
      const inRoots = (p: string) => !roots.length || roots.some((r) => (r === "/" ? !p.includes("/") : p.startsWith(r + "/")));
      const log = organizer.recent!;
      const keep = (p: string) => inRoots(p) && !store.hiddenFromRecent(p, log.atOf(p, rules)) && (!m || m(p));
      for (const { path, at } of log.list(def.recent.count, rules, keep)) {
        const n = tree.get(path);
        if (n) out.push(row(n, 0, "item", { sub: `${org.ago(at)}${parentOf(path) ? " · " + parentOf(path) : ""}` }));
      }
      return out;
    }
    if (builtin === "trash" || builtin === "archive") {
      const all = organizer.allTree();
      const top = all.get(builtin === "trash" ? TRASH : ARCHIVE);
      if (top) walk(top, 0, builtin);
      return out;
    }

    // starred items that belong to this list, pinned on top
    // A view made from a filter, with no folders chosen, looks through the whole vault (File Organizer's
    // `topItems`): his Racconti and Poesie views are such views, and showed nothing before 0.9.1.
    const wholeVault = ui.left === "main" || (!!def && !def.roots.length && (org.hasFilter(def.filter) || org.hasFilter(filter)));
    const roots = wholeVault ? null : (def?.roots ?? []).filter((r, _i, all) => r === "/" || !all.some((o) => o !== r && o !== "/" && r.startsWith(o + "/")));
    const inList = (p: string) => !roots || roots.some((r) => (r === "/" ? !p.includes("/") : p === r || p.startsWith(r + "/")));
    for (const p of store.starred().sort((a, b) => titleOf(a).localeCompare(titleOf(b)))) {
      const n = tree.get(p);
      if (n && inList(p) && shows(n)) out.push(row(n, 0, "item", { pinned: true }));
    }

    if (!roots) walk(tree.root, 0, "item");
    else
      for (const r of roots) {
        if (r === "/") {
          for (const c of store.ordered(tree.root, filter.sorts)) if (!c.folder && shows(c)) out.push(row(c, 0, "item"));
          continue;
        }
        const n = tree.get(r);
        if (!n || !shows(n)) continue;
        out.push(row(n, 0, "item"));
        if (n.folder && (open.has(n.path) || m)) walk(n, 1, "item");
      }
    return out;
  });

  /** How a row looks, as File Organizer draws it: its tag's colours or its own, the bar, the icon and its colour,
   *  bold and italic, the tag pills, the ★ and the sort label beside a folder that sorts itself. */
  function lookOf(r: Row) {
    void organizer.rev;
    const store = organizer.store;
    const none = { style: "", emoji: "", icoColor: "", star: false, bar: "", badge: null as string | null, pills: [] as { name: string; color: string }[] };
    if (!store || r.kind !== "item") return none;
    const e = store.effective(r.path);
    const l = store.look(r.path);
    const info = settings.fo.rowInfo;
    const bg = ui.pageBg;
    const style = [
      e.text ? `--name:${readable(e.text, bg)}` : "",
      e.bg ? `--rowbg:${e.bg}` : "",
      e.bold ? "--weight:700" : "",
      e.italic ? "--style:italic" : "",
      e.border ? `--border:${e.border.width}px solid ${e.border.color}` : "",
    ]
      .filter(Boolean)
      .join(";");
    const same = (a: string, b: string) => a.trim().localeCompare(b.trim(), undefined, { sensitivity: "base" }) === 0;
    // Say a thing once: no pill when the tag is the folder's own name (its colour and bar still show it).
    const own = info.tags ? store.tagsOf(r.path).filter((id) => !(r.folder && same(store.category(id)?.name ?? "", r.name))) : [];
    const shown = info.wrap ? own : own.slice(0, 2);
    const pills = shown.map((id) => {
      const c = store.category(id);
      return { name: c?.name ?? id, color: c?.color ?? "" };
    });
    if (!info.wrap && own.length > 2) pills.push({ name: `+${own.length - 2}`, color: "" });
    const icoRaw = e.icon === false ? "" : (e.text ?? e.accent ?? e.cat?.color ?? "");
    const icoColor = icoRaw ? readable(icoRaw, bg, 3) : "";
    return {
      style,
      emoji: l.icon ?? "",
      icoColor,
      star: !!l.star && info.star,
      bar: e.bar && e.accent ? e.accent : "",
      badge: r.folder && settings.fo.sortLabels ? org.badge(store.autoSort(r.path)) : null,
      pills,
    };
  }
  const pillStyle = (c: string) => (c ? `color:${readable(c, ui.pageBg)};background:${rgba(c, 0.16)}` : "");
  function rgba(hex: string, a: number) {
    const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
    if (!m) return "var(--bg-2)";
    let h = m[1];
    if (h.length === 3) h = [...h].map((x) => x + x).join("");
    const n = parseInt(h, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
  }
  /** Names under the tabs show whole or not at all: when one would be cut ("Racc"), the title line names the tab. */
  let cramped = $state(false);
  function fitNames(el: HTMLElement) {
    const check = () => {
      const names = [...el.querySelectorAll<HTMLElement>(".vn")];
      if (!names.length) return;
      // measured as if every name showed
      el.classList.add("measure");
      const over = names.some((n) => n.scrollWidth > n.clientWidth + 1) || el.scrollWidth > el.clientWidth + 1;
      el.classList.remove("measure");
      if (cramped !== over) cramped = over;
    };
    recheckNames = check;
    // Measured on the next frame, never inside the observer's own callback: showing or hiding the names changes the
    // row's size, and doing that there makes a "ResizeObserver loop" (WebKit reports it as an error).
    let queued = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(queued);
      queued = requestAnimationFrame(check);
    });
    ro.observe(el);
    requestAnimationFrame(check);
    return { destroy: () => (ro.disconnect(), cancelAnimationFrame(queued)) };
  }
  let recheckNames: (() => void) | null = null;
  $effect(() => {
    void tabs.length;
    void settings.fo.tabNames;
    requestAnimationFrame(() => recheckNames?.());
  });
  const openTab = $derived(tabs.find((t) => t.id === ui.left) ?? tabs[0]);

  // ── opening and the keyboard ───────────────────────────────────────────────────────────────────────────────
  let selecting = $state(false);
  let chosen: Set<string> = $state(new Set());
  let renaming: string | null = $state(null);
  let newName = $state("");
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  let dialog: { kind: "appearance" | "move"; paths: string[] } | null = $state(null);
  let ask: { title: string; text: string; value: string; ok: string; run: (v: string) => void } | null = $state(null);

  function toggle(path: string, force?: boolean) {
    const isOpen = open.has(path);
    const want = force ?? !isOpen;
    if (want === isOpen) return;
    settings.expanded = want ? [...settings.expanded, path] : settings.expanded.filter((p) => p !== path);
    saveSettings();
  }

  function activate(r: Row, newTab = false) {
    if (suppressClick) {
      suppressClick = false;
      return;
    }
    if (renaming === r.path) return;
    if (selecting) {
      const next = new Set(chosen);
      if (next.has(r.path)) next.delete(r.path);
      else next.add(r.path);
      chosen = next;
      return;
    }
    if (r.folder) toggle(r.path);
    else if (r.note) {
      ws.openNote(r.path, newTab);
      onopen(r.path);
    } else if (r.canvas) canvases.open(r.path);
    else ws.say("Only notes open in the app for now; pictures and other files come later.");
  }

  function rowKey(e: KeyboardEvent, r: Row, i: number) {
    if (renaming || e.altKey || ((e.ctrlKey || e.metaKey) && e.key !== "Enter")) return;
    const go = (j: number) => {
      const el = document.querySelectorAll<HTMLElement>(".files .item")[j];
      el?.focus();
      el?.scrollIntoView({ block: "nearest" });
    };
    if (e.key === "Enter") activate(r, e.ctrlKey || e.metaKey);
    else if (e.key === "ArrowDown") go(Math.min(rows.length - 1, i + 1));
    else if (e.key === "ArrowUp") go(Math.max(0, i - 1));
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(rows.length - 1);
    else if (e.key === "ArrowRight" && r.folder) {
      if (!open.has(r.path)) toggle(r.path);
      else go(i + 1);
    } else if (e.key === "ArrowLeft") {
      if (r.folder && open.has(r.path)) toggle(r.path);
      else {
        const up = rows.findIndex((x) => x.path === parentOf(r.path));
        if (up >= 0) go(up);
      }
    } else if (e.key === "F2" && r.kind === "item") startRename(r);
    else if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
      menuFor(r, b.left + 24, b.bottom);
    } else return;
    e.preventDefault();
  }

  /** Focus the open note's row, or the first one: for Ctrl/Cmd+Alt+← from the note. */
  export function focusList() {
    const items = [...document.querySelectorAll<HTMLElement>(".files .item")];
    (items.find((el) => el.classList.contains("active")) ?? items[0])?.focus();
  }

  async function startRename(r: Row) {
    renaming = r.path;
    newName = r.name;
    await tick();
    const input = document.querySelector<HTMLInputElement>(".files input.rename");
    input?.focus();
    input?.select();
  }
  async function finishRename() {
    const path = renaming;
    renaming = null;
    if (path) await ws.rename(path, newName);
  }
  function renameKey(e: KeyboardEvent) {
    if (e.key === "Enter") finishRename();
    else if (e.key === "Escape") renaming = null;
  }

  /** New items go in the folder of the open note (as in the plugin), or at the top. */
  const here = () => (ws.active ? parentOf(ws.active) : "");
  async function newNote(where: string) {
    onopen(await ws.newNote(where));
  }
  async function newFolder(where: string) {
    const path = await ws.newFolder(where);
    if (where) toggle(where, true);
    await tick();
    const r = rows.find((x) => x.path === path);
    if (r) startRename(r);
  }

  // ── archive, trash, restore ────────────────────────────────────────────────────────────────────────────────
  const outermost = (paths: string[]) => paths.filter((p) => !paths.some((q) => q !== p && p.startsWith(q + "/")));
  async function freePath(path: string): Promise<string> {
    if (!(await ws.platform!.stat(path))) return path;
    const slash = path.lastIndexOf("/") + 1;
    const dot = path.lastIndexOf(".");
    const [stem, ext] = dot > slash ? [path.slice(0, dot), path.slice(dot)] : [path, ""];
    for (let n = 1; ; n++) if (!(await ws.platform!.stat(`${stem} (${n})${ext}`))) return `${stem} (${n})${ext}`;
  }
  async function moveAll(label: string, pairs: [string, string][]) {
    const store = organizer.store!;
    let n = 0;
    const run = async () => {
      for (const [from, to] of pairs) {
        try {
          const dest = await freePath(to);
          if (parentOf(dest)) await ws.platform!.mkdir(parentOf(dest));
          store.onMoved?.(from, dest);
          await ws.moveTo(from, dest);
          n++;
        } catch (e) {
          ws.say(`Could not move “${titleOf(from)}”: ${e instanceof Error ? e.message : e}`);
        }
      }
    };
    if (organizer.history) await organizer.history.recordMove(label, run);
    else await run();
    return n;
  }
  async function archive(paths: string[]) {
    const top = outermost(paths).filter((p) => !p.startsWith(ARCHIVE + "/"));
    const n = await moveAll(top.length === 1 ? `archive “${titleOf(top[0])}”` : `archive ${top.length} items`, top.map((p) => [p, `${ARCHIVE}/${p}`]));
    ws.say(`Archived ${n} item${n === 1 ? "" : "s"}.`);
  }
  async function restore(paths: string[], from: string) {
    const top = outermost(paths).filter((p) => p.startsWith(from + "/"));
    const n = await moveAll(from === TRASH ? "restore from the trash" : "restore from the archive", top.map((p) => [p, p.slice(from.length + 1)]));
    ws.say(`Restored ${n} item${n === 1 ? "" : "s"}.`);
  }
  // ── emptying the trash (the only way anything is destroyed) ────────────────────────────────────────────────
  let confirmEmpty = $state(false);
  const trashCount = $derived(organizer.allTree().get(TRASH)?.children.length ?? 0);
  async function emptyTrash() {
    confirmEmpty = false;
    try {
      await ws.platform!.erase(TRASH);
      ws.say("The trash is empty. The next sync empties it on GitHub too.");
      void ws.refresh();
    } catch (e) {
      ws.say(`Could not empty the trash: ${e instanceof Error ? e.message : e}`);
    }
  }
  async function eraseOne(path: string) {
    try {
      await ws.platform!.erase(path);
      void ws.refresh();
    } catch (e) {
      ws.say(`Could not delete it: ${e instanceof Error ? e.message : e}`);
    }
  }
  $effect(() => {
    if (ui.wantEmptyTrash) {
      ui.left = "~trash";
      confirmEmpty = true;
      ui.wantEmptyTrash = false;
    }
  });

  async function trash(paths: string[]) {
    for (const p of outermost(paths)) await ws.trash(p);
  }

  // ── the menu ───────────────────────────────────────────────────────────────────────────────────────────────
  function sortMenu(dir: string, x: number, y: number) {
    const store = organizer.store!;
    const cur = store.dirs.get(dir)?.sort;
    const mark = (s: org.SortSpec | undefined) => (JSON.stringify(s) === JSON.stringify(cur) ? "✓ " : "   ");
    const opt = (label: string, s: org.SortSpec | undefined): MenuItem => ({ label: mark(s) + label, run: () => store.setSort(dir, s) });
    menu = {
      title: `Sort “${dir === "/" ? ws.name : dir.split("/").pop()}”`,
      x,
      y,
      items: [
        opt("Default (follows the global sorting)", undefined),
        opt("Custom (your own order)", { key: "manual", desc: false }),
        opt("Name, A to Z", { key: "name", desc: false }),
        opt("Name, Z to A", { key: "name", desc: true }),
        opt("Modified, newest first", { key: "modified", desc: true }),
        opt("Modified, oldest first", { key: "modified", desc: false }),
        opt("Created, newest first", { key: "created", desc: true }),
        opt("Created, oldest first", { key: "created", desc: false }),
        opt("Group by tag", { key: "tags", desc: false }),
        ...(store.hasOrder(dir) ? [{ label: "Forget my order here", run: () => store.resetOrder(dir), danger: true }] : []),
      ],
    };
  }

  function menuFor(r: Row | null, x: number, y: number) {
    const store = organizer.store;
    const many = r && chosen.has(r.path) && chosen.size > 1 ? [...chosen] : null;
    if (many) return manyMenu(many, x, y);
    if (r?.kind === "trash" || r?.kind === "archive") {
      const from = r.kind === "trash" ? TRASH : ARCHIVE;
      menu = {
        title: r.name,
        x,
        y,
        items: [
          { label: "Restore", run: () => void restore([r.path], from) },
          ...(r.note ? [{ label: "Open", run: () => activate(r) }] : []),
          ...(r.kind === "archive" ? [{ label: "Move to the trash", run: () => void trash([r.path]), danger: true }] : []),
          ...(r.kind === "trash" ? [{ label: "Delete for good", run: () => void eraseOne(r.path), danger: true }] : []),
        ],
      };
      return;
    }
    const folder = r ? (r.folder ? r.path : parentOf(r.path)) : "";
    // 0.24: the few things done most, then "New here ›" and "As writing ›" as submenus, so the menu stays short.
    const title = r ? r.name : ws.name;
    const sub = (name: string, list: MenuItem[]): MenuItem => ({
      label: `${name} ›`,
      run: () => setTimeout(() => (menu = { title: name, x, y, items: [{ label: "‹ Back", run: () => setTimeout(() => menuFor(r, x, y)) }, ...list.map((it, i) => ({ ...it, sep: i === 0 }))] })),
    });
    const items: MenuItem[] = [];
    const news: MenuItem[] = [
      { label: "New note here", run: () => newNote(folder) },
      { label: "New folder here", run: () => newFolder(folder) },
      { label: "New canvas here", run: () => void canvases.create(folder) },
      { label: "New board in columns here", run: () => void boards.create(folder).then(onopen) },
    ];
    const writing: MenuItem[] = [];
    if (r?.canvas) items.push({ label: "Open the canvas", run: () => canvases.open(r.path) });
    if (r?.note) items.push({ label: "Open in a new tab", run: () => activate(r, true) });
    if (r?.note && ws.active && r.path !== ws.active) items.push({ label: "Open beside", run: () => tiles.add([r.path]) });
    if (r?.folder) items.push({ label: "Tile its notes", run: () => tiles.add([r.path]) });
    if (r && (r.folder || r.note)) {
      const w = works.find(r.path);
      if (w) items.push({ label: "Open the work", run: () => void works.enter(w.path).then(onwork) });
      writing.push({ label: w ? `${kindName(w.kind)} · Kind…` : "This is a work…", run: () => setTimeout(() => (menu = { title: w ? w.title : "What is it?", x, y, items: kindItems(r.path, r.folder) })) });
      const of = r.note ? planner.storyOfNote(r.path) : planner.all().some((p) => p.folder === r.path) ? r.path : null;
      writing.push({ label: of && of !== r.path ? "Open its story" : "Plan this story", run: () => void planner.showStory(of ?? r.path) });
    }
    if (r?.note) writing.push({ label: "Submit to a magazine…", run: () => submissions.request(r.path) });
    if (r?.note && noteBoard.has(r.path)) writing.push({ label: "Remove from the Note Board", run: () => noteBoard.remove([r.path]) });
    else if (r && (r.folder || r.note)) writing.push({ label: "Add to Note Board", run: () => noteBoard.add([r.path], ws.entries) });
    if (r && store) {
      const look = store.look(r.path);
      items.push({ label: "Rename", run: () => startRename(r), sep: items.length > 0 });
      items.push({ label: "Move to…", run: () => (dialog = { kind: "move", paths: [r.path] }) });
      items.push({ label: look.star ? "Unstar" : "Star", run: () => store.setLook(r.path, { star: look.star ? undefined : true }) });
      items.push({ label: "Tags and colour…", run: () => (dialog = { kind: "appearance", paths: [r.path] }) });
      if (r.folder) items.push({ label: "Sort this folder…", run: () => setTimeout(() => sortMenu(r.path, x, y)) });
      if (isRecent) items.push({ label: "Take out of Recent", run: () => store.setLook(r.path, { noRecent: Date.now() }) });
      items.push({ ...sub("New here", news), sep: true });
      if (writing.length) items.push(sub("As writing", writing));
      items.push({ label: "Archive", run: () => void archive([r.path]), sep: true });
      items.push({ label: "Move to the trash", run: () => void trash([r.path]), danger: true });
    } else {
      items.push(...news);
      if (store) items.push({ label: "Sort the top of the vault…", run: () => setTimeout(() => sortMenu("/", x, y)), sep: true });
    }
    void title;
    menu = { items, x, y, title: r ? r.name : ws.name };
  }

  function manyMenu(paths: string[], x: number, y: number) {
    const store = organizer.store!;
    const allStar = paths.every((p) => store.look(p).star);
    menu = {
      title: `${paths.length} items`,
      x,
      y,
      items: [
        { label: "Tags and colour…", run: () => (dialog = { kind: "appearance", paths }) },
        { label: allStar ? "Unstar" : "Star", run: () => paths.forEach((p) => store.setLook(p, { star: allStar ? undefined : true })) },
        { label: "Move to…", run: () => (dialog = { kind: "move", paths }) },
        { label: "Add to Note Board", run: () => noteBoard.add(paths, ws.entries) },
        { label: "Tile them beside the note", run: () => tiles.add(paths) },
        { label: "Archive", run: () => void archive(paths).then(() => endSelect()) },
        { label: "Move to the trash", run: () => void trash(paths).then(() => endSelect()), danger: true },
      ],
    };
  }

  function contextmenu(e: MouseEvent, r: Row | null) {
    e.preventDefault();
    e.stopPropagation();
    if (drag) return;
    menuFor(r, e.clientX, e.clientY);
  }

  function endSelect() {
    selecting = false;
    chosen = new Set();
  }

  // ── the toolbar (as he arranged it in the plugin) ──────────────────────────────────────────────────────────
  const bar = $derived.by(() => {
    void organizer.rev;
    return organizer.store ? org.rowsOf(organizer.store.toolbar()) : [];
  });
  const btnInfo = (id: string) => org.BUTTONS.find((b) => b.id === id)!;
  /** File Organizer's sizes: small 16 px, medium 24 (27 on the phone), big 30 (34 on the phone). */
  const iconSize = (size: "s" | "m" | "l") => (size === "l" ? (phone ? 34 : 30) : size === "m" ? (phone ? 27 : 24) : phone ? 18 : 16);
  const anyOpen = $derived(rows.some((r) => r.folder && open.has(r.path)));

  function press(id: string, e: MouseEvent | null) {
    const store = organizer.store;
    const b = e ? (e.currentTarget as HTMLElement).getBoundingClientRect() : { left: 40, bottom: 120 };
    switch (id) {
      case "note":
        return void newNote(here());
      case "folder":
        return void newFolder(here());
      case "select":
        selecting = !selecting;
        if (!selecting) chosen = new Set();
        return;
      case "collapse": {
        if (anyOpen) settings.expanded = settings.expanded.filter((p) => !rows.some((r) => r.path === p));
        else {
          const all: string[] = [];
          const walk = (n: org.Node) => n.children.forEach((c) => c.folder && (all.push(c.path), walk(c)));
          walk(organizer.tree().root);
          settings.expanded = [...new Set([...settings.expanded, ...all])];
        }
        saveSettings();
        return;
      }
      case "sort":
      case "tags":
      case "search":
        panel = panel === id ? null : (id as typeof panel);
        return;
      case "save":
        return saveMenu(b.left, b.bottom);
      case "undo":
        return void organizer.history?.undo();
      case "redo":
        return void organizer.history?.redo();
      case "more":
        return moreMenu(b.left, b.bottom);
      case "settings":
        return onsettings("files");
    }
    void store;
  }

  function saveMenu(x: number, y: number) {
    const store = organizer.store!;
    const items: MenuItem[] = [];
    if (ui.left === "main") {
      items.push({ label: "Keep this as how Files opens", run: () => store.setMainFilter(org.hasFilter(filter) ? org.cloneFilter(filter) : undefined) });
    } else if (def && !def.id.startsWith("~") && !def.builtin) {
      items.push({
        label: `Update “${def.name}”`,
        run: () => {
          const v = store.views.find((x) => x.id === def.id);
          if (!v) return;
          if (org.hasFilter(filter)) v.filter = org.cloneFilter(filter);
          else delete v.filter;
          temp.delete(ui.left);
          void store.saveCategories();
        },
      });
    }
    items.push({
      label: "Save as a new view…",
      run: () =>
        (ask = {
          title: "A new view",
          text: "Its name, shown on its tab",
          value: "",
          ok: "Save",
          run: (name) => {
            const id = "v" + Date.now().toString(36);
            store.views.push({ id, name: name.trim() || "View", icon: "filter", roots: ui.left === "main" || !def ? [] : [...def.roots], ...(org.hasFilter(filter) ? { filter: org.cloneFilter(filter) } : {}) });
            void store.saveCategories();
            ui.left = id;
          },
        }),
    });
    if (changedFilter) items.push({ label: "Back to the saved filter", run: () => ((filter = savedFilter), temp.delete(ui.left)) });
    menu = { title: "Save the filter", x, y, items };
  }

  function moreMenu(x: number, y: number) {
    menu = { title: "More", x, y, items: viewItems(x, y) };
  }

  /** The View menu (the slim toolbar's), and More in his own toolbar: everything the toolbar buttons do. */
  function viewItems(x: number, y: number): MenuItem[] {
    const h = organizer.history;
    return [
      { label: "Sort…", on: !!filter.sorts?.length, run: () => (panel = "sort"), sep: true },
      { label: "Filter by tags…", on: filter.tags.length > 0, run: () => (panel = "tags") },
      { label: "Filter by name", on: !!filter.text.trim(), run: () => (panel = "search") },
      ...(filtering || filter.sorts?.length ? [{ label: "Clear tags, name and sorting", run: () => setFilter({ tags: [], text: "", sorts: undefined }) }] : []),
      { label: "Save the filter as a view…", run: () => setTimeout(() => saveMenu(x, y)) },
      { label: "Select several items", on: selecting, run: () => ((selecting = !selecting), selecting || (chosen = new Set())), sep: true },
      { label: anyOpen ? "Close all folders" : "Open all folders", run: () => press("collapse", null) },
      { label: "Sort the top of the vault…", run: () => setTimeout(() => sortMenu("/", x, y)) },
      { label: organizer.canUndo ? "Undo the last change" : "Nothing to undo", disabled: !organizer.canUndo, run: () => void h?.undo(), sep: true },
      { label: organizer.canRedo ? "Redo" : "Nothing to redo", disabled: !organizer.canRedo, run: () => void h?.redo() },
      { label: "New note", run: () => void newNote(here()), sep: true },
      { label: "New folder", run: () => void newFolder(here()) },
      { label: "New canvas", run: () => void canvases.create(here()) },
      { label: "New board in columns", run: () => void boards.create(here()).then(onopen) },
      { label: "Look for changes in the vault", run: () => void ws.refresh() },
      { label: "Toolbar and buttons…", run: () => onsettings("buttons"), sep: true },
      { label: "Tags, colours and views…", run: () => onsettings("files") },
    ];
  }
  /** His own toolbar, if he arranged one in File Organizer; otherwise the slim row and the View menu. */
  const ownToolbar = $derived.by(() => {
    void organizer.rev;
    return !!organizer.store?.toolbars.main;
  });

  // ── the tag and sort panels ────────────────────────────────────────────────────────────────────────────────
  const tagTree = $derived.by(() => {
    void organizer.rev;
    return organizer.store?.tagTree() ?? [];
  });
  function toggleFilterTag(id: string) {
    setFilter({ tags: filter.tags.includes(id) ? filter.tags.filter((t) => t !== id) : [...filter.tags, id] });
  }
  function addLevel(key: org.SortSpec["key"]) {
    const c = org.CRITERIA.find((x) => x.key === key)!;
    setFilter({ sorts: [...(filter.sorts ?? []).filter((s) => s.key !== key), { key, desc: c.desc }] });
  }
  function moveLevel(i: number, d: number) {
    const l = [...(filter.sorts ?? [])];
    const j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    setFilter({ sorts: l });
  }

  // ── dragging: his own order, and moving into folders ───────────────────────────────────────────────────────
  interface Target {
    dir: string;
    index: number;
    path: string;
    where: "before" | "after" | "into";
    label: string;
  }
  let drag: { paths: string[]; x: number; y: number; target: Target | null; pointer: number } | null = $state(null);
  let press_: { r: Row; x: number; y: number; id: number; touch: boolean; lifted: boolean; t: ReturnType<typeof setTimeout> | null; menuT: ReturnType<typeof setTimeout> | null } | null = null;
  let suppressClick = false;
  let listEl: HTMLDivElement | undefined = $state();
  let hoverOpen: { path: string; t: ReturnType<typeof setTimeout> } | null = null;
  let scrollTimer: ReturnType<typeof setInterval> | null = null;

  const canDrag = (r: Row) => r.kind === "item" && !isRecent && !renaming && !!organizer.store;

  function down(e: PointerEvent, r: Row) {
    suppressClick = false; // a new press: whatever the last one held back (a long press's menu sends no click) is over
    if (e.button !== 0 || !canDrag(r)) {
      if (e.pointerType === "touch") startMenuPress(e, r);
      return;
    }
    const touch = e.pointerType !== "mouse";
    press_ = { r, x: e.clientX, y: e.clientY, id: e.pointerId, touch, lifted: false, t: null, menuT: null };
    if (touch) {
      // hold a quarter of a second: it lifts (the phone buzzes); hold on without moving and the menu opens
      press_.t = setTimeout(() => {
        if (!press_) return;
        press_.lifted = true;
        navigator.vibrate?.(15);
        press_.menuT = setTimeout(() => {
          if (!press_ || drag) return;
          const p = press_;
          press_ = null;
          suppressClick = true;
          menuFor(p.r, p.x, p.y);
        }, 230); // the menu after the same 480 ms as before
      }, 250);
    }
  }

  function startMenuPress(e: PointerEvent, r: Row) {
    press_ = { r, x: e.clientX, y: e.clientY, id: e.pointerId, touch: true, lifted: false, t: null, menuT: null };
    press_.menuT = setTimeout(() => {
      if (!press_) return;
      const p = press_;
      press_ = null;
      suppressClick = true;
      navigator.vibrate?.(15);
      menuFor(p.r, p.x, p.y);
    }, 480);
  }

  function pmove(e: PointerEvent) {
    if (drag && e.pointerId === drag.pointer) {
      e.stopPropagation(); // the screen strip must not take it for a swipe
      drag.x = e.clientX;
      drag.y = e.clientY;
      drag.target = targetAt(e.clientX, e.clientY);
      autoScroll(e.clientY);
      return;
    }
    const p = press_;
    if (!p || e.pointerId !== p.id) return;
    const far = Math.hypot(e.clientX - p.x, e.clientY - p.y) > (p.touch ? 8 : 5);
    if (!far) return;
    if (p.touch && !p.lifted) return cancelPress(); // a scroll or a swipe, not a drag
    if (p.menuT) clearTimeout(p.menuT);
    if (!canDrag(p.r)) return cancelPress();
    e.stopPropagation();
    startDrag(p.r, e);
  }

  function cancelPress() {
    if (press_?.t) clearTimeout(press_.t);
    if (press_?.menuT) clearTimeout(press_.menuT);
    press_ = null;
  }

  function startDrag(r: Row, e: PointerEvent) {
    const grabbed = selecting && chosen.has(r.path) ? outermost([...chosen]) : [r.path];
    cancelPress();
    drag = { paths: grabbed, x: e.clientX, y: e.clientY, target: null, pointer: e.pointerId };
    try {
      listEl?.setPointerCapture(e.pointerId);
    } catch {
      /* gone */
    }
    drag.target = targetAt(e.clientX, e.clientY);
  }

  function nameOfDir(dir: string) {
    return dir === "/" ? ws.name || "the vault" : dir.split("/").pop()!;
  }

  function targetAt(x: number, y: number): Target | null {
    const store = organizer.store;
    if (!drag || !store || !listEl) return null;
    const els = [...listEl.querySelectorAll<HTMLElement>(".item[data-path]:not(.pinned)")];
    let el: HTMLElement | null = null;
    let rect: DOMRect | null = null;
    for (const c of els) {
      const b = c.getBoundingClientRect();
      if (y >= b.top && y < b.bottom) {
        el = c;
        rect = b;
        break;
      }
    }
    if (!el || !rect) {
      // below the last row: the end of the top level
      const last = els[els.length - 1];
      if (last && y >= last.getBoundingClientRect().bottom) return { dir: "/", index: Number.MAX_SAFE_INTEGER, path: "", where: "after", label: `Put at the end of “${nameOfDir("/")}”` };
      return null;
    }
    const path = el.dataset.path!;
    const r = rows.find((x) => x.path === path && !x.pinned);
    if (!r) return null;
    const dragged = new Set(drag.paths);
    const inside = drag.paths.some((p) => path === p || path.startsWith(p + "/"));
    if (inside) return null;
    const f = (y - rect.top) / rect.height;
    let where: Target["where"];
    if (r.folder) where = f < 0.3 ? "before" : f > 0.7 ? "after" : "into";
    else where = f < 0.5 ? "before" : "after";
    // after an open folder means its first place inside it
    if (where === "after" && r.folder && open.has(r.path)) {
      return { dir: r.path, index: 0, path, where: "into", label: `Put first in “${r.name}”` };
    }
    if (where === "into") {
      scheduleOpen(r.path);
      return { dir: r.path, index: Number.MAX_SAFE_INTEGER, path, where, label: "DROP INSIDE" };
    }
    const dir = parentOf(path) || "/";
    const sibs = store.childPaths(dir, "").filter((p) => !dragged.has(p));
    let index = sibs.indexOf(path);
    if (index < 0) index = sibs.length;
    if (where === "after") index++;
    return { dir, index, path, where, label: `Put ${where} “${r.name}” in “${nameOfDir(dir)}”` };
  }

  function scheduleOpen(path: string) {
    if (open.has(path) || hoverOpen?.path === path) return;
    if (hoverOpen) clearTimeout(hoverOpen.t);
    hoverOpen = { path, t: setTimeout(() => drag && toggle(path, true), 650) };
  }

  function autoScroll(y: number) {
    if (!listEl) return;
    const b = listEl.getBoundingClientRect();
    const speed = y < b.top + 36 ? -8 : y > b.bottom - 36 ? 8 : 0;
    if (scrollTimer) clearInterval(scrollTimer);
    scrollTimer = speed ? setInterval(() => listEl?.scrollBy(0, speed), 16) : null;
  }

  async function pup(e: PointerEvent) {
    if (drag && e.pointerId === drag.pointer) {
      const d = drag;
      endDrag();
      suppressClick = true;
      setTimeout(() => (suppressClick = false), 0);
      const t = d.target;
      const store = organizer.store;
      if (!t || !store) return;
      const nodes = d.paths.map((p) => organizer.tree().get(p)).filter((n): n is org.Node => !!n);
      if (nodes.length === 1) await store.moveItem(nodes[0], t.dir, t.index);
      else if (nodes.length) await store.moveItems(nodes, t.dir, t.index);
      if (t.where === "into") toggle(t.dir, true);
      return;
    }
    cancelPress();
  }

  function endDrag() {
    drag = null;
    if (hoverOpen) clearTimeout(hoverOpen.t);
    hoverOpen = null;
    if (scrollTimer) clearInterval(scrollTimer);
    scrollTimer = null;
  }

  function key(e: KeyboardEvent) {
    if (e.key === "Escape" && drag) {
      endDrag();
      e.preventDefault();
    }
  }

  /** While an item is lifted on the phone, the list must not scroll (a passive listener could not stop it). */
  function holdScroll(el: HTMLElement) {
    const stop = (e: TouchEvent) => {
      if (drag || press_?.lifted) e.preventDefault();
    };
    el.addEventListener("touchmove", stop, { passive: false });
    return { destroy: () => el.removeEventListener("touchmove", stop) };
  }
  void (null as unknown as Entry);
</script>

<svelte:window onkeydown={key} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="files" oncontextmenu={(e) => contextmenu(e, null)}>
  {#if tabs.length > 1}
    <div class="vtabs" class:withnames={!cramped} role="tablist" data-no-swipe data-all={tabs.map((t) => t.name).join("|")} use:fitNames>
      {#each barTabs as t (t.id)}
        <button role="tab" class="vtab" class:on={ui.left === t.id} aria-selected={ui.left === t.id} title={t.name} aria-label={t.name} style={t.color ? `--vcolor:${t.color}` : ""} onclick={() => ((ui.left = t.id), (panel = null))}>
          <span class="vi" use:icon={[t.icon, 20]}></span>
          <span class="vn" class:gone={cramped}>{t.name}</span>
        </button>
      {/each}
      {#if restTabs.length}
        <button class="vtab vmore" onclick={moreViews} aria-label="More views" title="More views">
          <span class="vi" use:icon={["ellipsis", 20]}></span>
          <span class="vn">More</span>
        </button>
      {/if}
    </div>
  {/if}

  <div class="vtitle" title={ui.left === "main" ? ws.root : openTab.name}>
    <span class="vtn">{openTab.name}</span>
    {#if ws.checking}<span class="muted small" title="Looking for changes in the vault">checking…</span>{/if}
  </div>

  {#if special === "~search"}
    <div class="special"><Find onopen={() => onopen(ws.active ?? "")} /></div>
  {:else if special === "~subs"}
    <div class="special"><Submissions onopen={() => onopen(ws.active ?? "")} /></div>
  {:else if special === "~plan"}
    <div class="special"><PlanTab onopen={() => onwork()} /></div>
  {:else if special === "~work" && works.current}
    <div class="special"><WorkHome work={works.current} part="binder" onopen={(p) => { if (/\.canvas$/i.test(p)) canvases.open(p); else { ws.openNote(p); onopen(p); } }} /></div>
  {:else}
  <div class="head">
    {#if builtin === "trash"}
      <div class="row trashbar">
        <span class="grow muted small">{trashCount ? `${trashCount} item${trashCount === 1 ? "" : "s"} in the trash` : ""}</span>
        <button class="small" disabled={!trashCount} onclick={() => (confirmEmpty = true)}>Empty the trash…</button>
      </div>
    {/if}
    {#if !builtin && !isRecent && !ownToolbar}
      <div class="slim">
        <button class="sbtn" onclick={() => void newNote(here())} aria-label="New note" title="New note"><span use:icon={"file-plus"}></span></button>
        <button class="sbtn" onclick={() => void newFolder(here())} aria-label="New folder" title="New folder"><span use:icon={"folder-plus"}></span></button>
        <label class="sfind"><span use:icon={"search"}></span><input type="text" placeholder="Filter by name" value={filter.text} oninput={(e) => setFilter({ text: e.currentTarget.value })} aria-label="Filter by name" />{#if filter.text}<button class="ghost" onclick={() => setFilter({ text: "" })} aria-label="Clear">✕</button>{/if}</label>
        <button class="sbtn view" class:on={hisFilter || selecting} onclick={(e) => { const b = e.currentTarget.getBoundingClientRect(); menu = { title: "View", x: b.left, y: b.bottom, items: viewItems(b.left, b.bottom) }; }} aria-label="View" title="Sort, filter, select, open or close all, undo">View ⌄</button>
      </div>
    {:else if !builtin && !isRecent}
      {#each bar as line, li (li)}
        <div class="tb">
          {#each line as b (b.id)}
            {@const info = btnInfo(b.id)}
            {@const label = b.id === "collapse" ? (anyOpen ? "Close all folders" : "Open all folders") : b.id === "undo" ? (organizer.canUndo ? "Undo the last change" : "Nothing to undo") : b.id === "redo" ? (organizer.canRedo ? "Redo" : "Nothing to redo") : info.label}
            <button
              class="tbtn size-{b.size}"
              data-id={b.id}
              class:on={(b.id === "select" && selecting) || panel === b.id || (b.id === "tags" && addedTags.length > 0) || (b.id === "search" && !!addedText) || (b.id === "sort" && addedSorts) || (b.id === "save" && changedFilter)}
              disabled={(b.id === "undo" && !organizer.canUndo) || (b.id === "redo" && !organizer.canRedo)}
              title={label}
              aria-label={label}
              onclick={(e) => (press(b.id, e), e.currentTarget.blur())}
            >
              <span class="ti" use:icon={[b.id === "collapse" ? (anyOpen ? "chevrons-down-up" : "chevrons-up-down") : info.icon, iconSize(b.size)]}></span>
              {#if b.id === "tags" && addedTags.length}<span class="count">{addedTags.length}</span>{/if}
              {#if b.id === "sort" && addedSorts}<span class="count">{filter.sorts?.length}</span>{/if}
            </button>
          {/each}
        </div>
      {/each}
    {/if}
    {#if panel === "search" && ownToolbar}
      <div class="panel row">
        <!-- svelte-ignore a11y_autofocus -->
        <input class="grow" autofocus placeholder="Filter by name" value={filter.text} oninput={(e) => setFilter({ text: e.currentTarget.value })} />
        {#if filter.text}<button class="ghost" onclick={() => setFilter({ text: "" })} aria-label="Clear">✕</button>{/if}
      </div>
    {:else if panel === "tags"}
      <div class="panel">
        <div class="row seg">
          <button class:on={filter.mode === "any"} onclick={() => setFilter({ mode: "any" })}>Has any</button>
          <button class:on={filter.mode === "all"} onclick={() => setFilter({ mode: "all" })}>Has all</button>
          <span class="grow"></span>
          <button class="ghost" onclick={() => setFilter({ tags: [...tagTree.map((t) => t.cat.id)] })}>Select all</button>
          <button class="ghost" onclick={() => setFilter({ tags: [] })}>Clear all</button>
        </div>
        <div class="tagpick">
          {#each tagTree as t (t.cat.id)}
            <label style="padding-left:{t.depth * 14}px">
              <input type="checkbox" checked={filter.tags.includes(t.cat.id)} onchange={() => toggleFilterTag(t.cat.id)} />
              <span class="dot" class:none={!t.cat.color} style="background:{t.cat.color || 'transparent'}"></span>{t.cat.name}
            </label>
          {/each}
          <label><input type="checkbox" checked={filter.tags.includes(org.NO_TAG)} onchange={() => toggleFilterTag(org.NO_TAG)} /> <em>No tag</em></label>
        </div>
      </div>
    {:else if panel === "sort"}
      <div class="panel">
        {#each filter.sorts ?? [] as s, i (s.key)}
          <div class="row lvl">
            <span class="grow">{i ? "then " : ""}{org.criterionLabel(s)}</span>
            {#if s.key !== "tags"}<button class="ghost" onclick={() => setFilter({ sorts: filter.sorts!.map((x, j) => (j === i ? { ...x, desc: !x.desc } : x)) })}>{s.desc ? "↓" : "↑"} {org.directionLabel(s)}</button>{/if}
            <button class="ghost" disabled={i === 0} onclick={() => moveLevel(i, -1)} aria-label="Up">↑</button>
            <button class="ghost" onclick={() => setFilter({ sorts: filter.sorts!.filter((_, j) => j !== i) })} aria-label="Remove">✕</button>
          </div>
        {:else}
          <p class="muted small">As arranged in the folders. Add a level to sort everything here the same way.</p>
        {/each}
        <div class="row add">
          {#each org.CRITERIA.filter((c) => !(filter.sorts ?? []).some((s) => s.key === c.key)) as c (c.key)}
            <button class="pill" onclick={() => addLevel(c.key)}>+ {c.label}</button>
          {/each}
        </div>
      </div>
    {/if}
    {#if (addedTags.length || addedText) && panel === null}
      <div class="chips row">
        {#each addedTags as id (id)}<button class="pill" onclick={() => toggleFilterTag(id)}>{id === org.NO_TAG ? "No tag" : (organizer.store?.category(id)?.name ?? "?")} ✕</button>{/each}
        {#if addedText}<button class="pill" onclick={() => setFilter({ text: ownRule.text })}>“{addedText}” ✕</button>{/if}
      </div>
    {/if}
  </div>

  <div class="list" role="tree" tabindex="-1" bind:this={listEl} use:holdScroll onpointermove={pmove} onpointerup={pup} onpointercancel={() => (endDrag(), cancelPress())} class:dragging={!!drag} data-no-swipe={drag ? "" : undefined}>
    {#each rows as r, i (r.pinned ? "★" + r.path : r.path)}
      {@const lk = lookOf(r)}
      {#if i > 0 && rows[i - 1].pinned && !r.pinned}<div class="sep"></div>{/if}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <div
        class="item"
        class:active={ws.active === r.path}
        class:other={!r.folder && !r.note && !r.canvas}
        class:pinned={r.pinned}
        class:chosen={chosen.has(r.path)}
        class:lifted={drag?.paths.includes(r.path)}
        class:t-before={drag?.target?.path === r.path && drag.target.where === "before" && !r.pinned}
        class:t-after={drag?.target?.path === r.path && drag.target.where === "after" && !r.pinned}
        class:t-into={drag?.target?.path === r.path && drag.target.where === "into" && !r.pinned}
        data-path={r.path}
        role="treeitem"
        tabindex="0"
        aria-selected={ws.active === r.path}
        aria-expanded={r.folder && !r.pinned ? open.has(r.path) : undefined}
        data-depth={r.depth}
        style="padding-left: {6 + r.depth * settings.fo.indent}px; --indent-px: {settings.fo.indent}px; --d: {r.depth}; {lk.style}"
        onclick={(e) => activate(r, e.ctrlKey || e.metaKey)}
        onauxclick={(e) => e.button === 1 && (e.preventDefault(), activate(r, true))}
        onmousedown={(e) => e.button === 1 && e.preventDefault()}
        onkeydown={(e) => rowKey(e, r, i)}
        oncontextmenu={(e) => contextmenu(e, r)}
        onpointerdown={(e) => down(e, r)}
      >
        {#if lk.bar}<span class="bar" style="background:{lk.bar}"></span>{/if}
        {#if selecting}<input type="checkbox" class="pick" checked={chosen.has(r.path)} tabindex="-1" aria-label="Choose" onclick={(e) => e.preventDefault()} />{/if}
        <span class="chev" class:open={r.folder && !r.pinned && open.has(r.path)}>{#if r.folder && !r.pinned}<span use:icon={["chevron-right", 14]}></span>{/if}</span>
        {#if lk.emoji}<span class="ico emo">{lk.emoji}</span>
        {:else}<span class="ico" data-kind={r.folder ? "folder" : r.note ? "note" : r.canvas ? "canvas" : "file"} style={lk.icoColor ? `color:${lk.icoColor}` : ""} use:icon={r.folder ? (open.has(r.path) && !r.pinned ? "folder-open" : "folder") : r.note ? "file-text" : r.canvas ? "layout-dashboard" : "file"}></span>{/if}
        {#if renaming === r.path}
          <input class="rename" bind:value={newName} onblur={finishRename} onkeydown={renameKey} onclick={(e) => e.stopPropagation()} />
        {:else}
          <span class="main" class:wrap={settings.fo.rowInfo.wrap}>
            <span class="name" class:folder={r.folder}>{r.name}</span>
            {#if lk.star || r.pinned}<span class="star" aria-label="Starred">★</span>{/if}
            {#each lk.pills as p, pi (pi)}<span class="tagpill" class:plain={!p.color} style={pillStyle(p.color)}>{p.name}</span>{/each}
            {#if r.sub}<span class="sub">{r.sub}</span>{/if}
          </span>
          {#if lk.badge}<span class="badge">{lk.badge}</span>{/if}
          {#if r.kind === "item" || r.kind === "trash" || r.kind === "archive"}
            <button class="more" tabindex="-1" aria-label="Options" title="Options" onpointerdown={(e) => e.stopPropagation()} onclick={(e) => { e.stopPropagation(); const b = e.currentTarget.getBoundingClientRect(); menuFor(r, b.left, b.bottom); }}>⋯</button>
          {/if}
        {/if}
      </div>
    {:else}
      <p class="muted empty">
        {#if ws.checking}Reading the vault…
        {:else if builtin === "trash"}The trash is empty. Notes you trash, and files a sync deletes, are kept here.
        {:else if builtin === "archive"}The archive is empty. Archive a note from its menu to keep it here, out of every list.
        {:else if isRecent}No notes worked on yet. The notes you open and edit show here, from every device.
        {:else if filtering}Nothing matches the filter.
        {:else}No notes yet.{/if}
      </p>
    {/each}
  </div>

  {#if selecting}
    <div class="selbar row">
      <span class="grow">{chosen.size} chosen</span>
      <button disabled={!chosen.size} onclick={(e) => manyMenu([...chosen], e.clientX, e.clientY)}>Actions</button>
      <button onclick={endSelect}>Done</button>
    </div>
  {/if}
  {/if}
</div>

{#if drag}
  <div class="ghostlabel" style="left:{drag.x + 14}px; top:{drag.y + 10}px">
    {drag.paths.length > 1 ? `${drag.paths.length} items · ` : ""}{drag.target?.label ?? "Drop on a row"}
  </div>
{/if}

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}
{#if dialog?.kind === "appearance"}
  <Appearance paths={dialog.paths} onclose={() => (dialog = null)} />
{:else if dialog?.kind === "move"}
  <MoveTo paths={dialog.paths} onclose={() => ((dialog = null), endSelect())} />
{/if}
{#if confirmEmpty}
  <Dialog title="Empty the trash?" onclose={() => (confirmEmpty = false)}>
    <p class="confirm">The {trashCount} item{trashCount === 1 ? "" : "s"} in the trash will be deleted for good, here and, at the next sync, on GitHub and your other devices. Older texts of notes stay in each device's History.</p>
    {#snippet actions()}
      <button onclick={() => (confirmEmpty = false)}>Cancel</button>
      <button class="primary danger" onclick={() => void emptyTrash()}>Empty the trash</button>
    {/snippet}
  </Dialog>
{/if}
{#if ask}
  <Dialog title={ask.title} onclose={() => (ask = null)}>
    <label class="ask">
      <span class="muted small">{ask.text}</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input autofocus bind:value={ask.value} onkeydown={(e) => e.key === "Enter" && (ask!.run(ask!.value), (ask = null))} />
    </label>
    {#snippet actions()}
      <button onclick={() => (ask = null)}>Cancel</button>
      <button class="primary" onclick={() => (ask!.run(ask!.value), (ask = null))}>{ask!.ok}</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .files {
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: 1;
  }
  .vtabs {
    display: flex;
    gap: 2px;
    padding: 6px 4px;
  }
  .vtab {
    flex: 1 1 0;
    min-width: 0;
    height: 42px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    border: 0;
    background: transparent;
    border-radius: 8px;
    padding: 0 2px;
    color: var(--vcolor, var(--muted));
  }
  /* With names: each tab as wide as its name needs (the names share the width, never cut to "Racc"). */
  .vtabs.withnames .vtab {
    flex: 1 1 auto;
    height: auto;
    min-height: 52px;
    padding: 4px 3px;
  }
  .vtab:hover {
    background: var(--bg-2);
  }
  .vtab.on {
    color: var(--vcolor, var(--text));
    box-shadow: inset 0 0 0 1.5px var(--accent);
  }
  .vn {
    font-size: 10.5px;
    line-height: 1.15;
    text-align: center;
    max-width: 100%;
    overflow-wrap: normal;
    word-break: keep-all;
    white-space: nowrap;
  }
  .vi {
    display: flex;
  }
  .vn.gone {
    display: none;
  }
  .vtabs:global(.measure) .vn {
    display: block !important;
  }
  .vtabs:global(.measure) .vtab {
    flex: 1 1 auto;
  }
  .special {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .vtitle {
    font-family: var(--title-font);
    font-size: 15px;
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 40px;
    padding: 4px 14px;
    font-weight: 600;
    border-bottom: 2px solid color-mix(in srgb, var(--muted) 55%, transparent);
  }
  :global(body.is-mobile) .vtitle {
    min-height: 48px;
  }
  .vtn {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vtitle .small {
    font-weight: normal;
  }
  .head {
    border-bottom: 1px solid var(--line);
    padding: 6px 8px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .head:empty {
    display: none;
  }
  /* The toolbar as File Organizer draws it: each row across the whole width, every button growing with it,
     medium and big buttons wider, with bigger icons, all the same height. */
  .tb {
    display: flex;
    flex-wrap: nowrap; /* a row he made stays one row: the buttons share its width */
    gap: 2px;
  }
  .tbtn {
    position: relative;
    flex: 1 1 36px;
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    height: 40px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
  }
  .tbtn.size-m {
    flex: 1.6 1 64px;
  }
  .tbtn.size-l {
    flex: 2.2 1 96px;
  }
  .tbtn :global(svg) {
    max-width: 100%;
  }
  .ti {
    display: flex;
  }
  .count {
    position: absolute;
    top: 3px;
    right: calc(50% - 20px);
    font-size: 9px;
    line-height: 13px;
    min-width: 13px;
    padding: 0 3px;
    border-radius: 7px;
    background: var(--accent);
    color: var(--paper);
  }
  .trashbar {
    gap: 6px;
    flex-wrap: nowrap;
  }
  .confirm {
    max-width: 380px;
    margin: 0;
  }
  .danger {
    background: var(--bad) !important;
    border-color: var(--bad) !important;
  }
  .slim {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .sbtn {
    flex: none;
    height: 34px;
    min-width: 34px;
    padding: 0 6px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: transparent;
    color: var(--muted);
    border-radius: 8px;
  }
  .sbtn.view {
    font-size: 13px;
  }
  .sbtn:hover,
  .sbtn.on {
    color: var(--text);
    background: var(--accent-soft);
  }
  .sfind {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 4px;
    height: 32px;
    padding: 0 6px 0 8px;
    border: 1px solid var(--line);
    border-radius: var(--pill);
    background: var(--paper);
    color: var(--muted);
  }
  .sfind input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    height: 28px;
    padding: 0;
  }
  .sfind input:focus {
    outline: none;
  }
  .sfind .ghost {
    min-height: 0;
    height: 24px;
    padding: 0 4px;
  }
  .tbtn:hover:not(:disabled),
  .tbtn.on {
    color: var(--text);
    background: var(--accent-soft);
  }
  .tbtn:disabled {
    opacity: 0.35;
  }
  :global(body.is-mobile) .tbtn {
    height: 46px;
  }
  .panel {
    background: var(--bg-2);
    border-radius: 8px;
    padding: 6px 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .panel input {
    min-width: 0;
  }
  .seg button {
    border-radius: var(--pill);
    min-height: 26px;
    padding: 0 10px;
  }
  .seg button.on {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  .tagpick {
    display: flex;
    flex-direction: column;
    max-height: 30vh;
    overflow-y: auto;
  }
  .tagpick label {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    flex: none;
  }
  .dot.none {
    border: 1px solid var(--muted);
  }
  .lvl {
    flex-wrap: nowrap;
    gap: 4px;
  }
  .add {
    gap: 4px;
    flex-wrap: wrap;
  }
  .pill {
    border-radius: var(--pill);
    min-height: 24px;
    padding: 0 9px;
    font-size: 12px;
  }
  .chips {
    gap: 4px;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
  }
  .small {
    font-size: 11px;
  }
  .ghost {
    border: 0;
    background: transparent;
    min-height: 26px;
  }
  .list {
    flex: 1;
    overflow-y: auto;
    padding: 4px 0 24px;
    position: relative;
  }
  .list.dragging {
    cursor: grabbing;
  }
  .sep {
    height: 1px;
    background: var(--line);
    margin: 4px 10px;
  }
  .item {
    position: relative;
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 32px;
    padding-right: 8px;
    cursor: pointer;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    border-radius: 6px;
    margin: 0 4px;
    background: var(--rowbg, transparent);
    outline: var(--border, none);
    outline-offset: -1px;
  }
  :global(body.is-mobile) .item {
    min-height: 40px;
  }
  .item:hover {
    background: color-mix(in srgb, var(--rowbg, transparent), var(--bg-2) 60%);
  }
  .item:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .item.active {
    background: var(--accent-soft);
  }
  .item.chosen {
    background: var(--select);
  }
  .item.other {
    opacity: 0.55;
  }
  .item.lifted {
    opacity: 0.4;
  }
  .item.t-before::before,
  .item.t-after::after {
    content: "";
    position: absolute;
    left: 6px;
    right: 6px;
    height: 3px;
    border-radius: 2px;
    background: var(--accent);
    pointer-events: none;
  }
  .item.t-before::before {
    top: -2px;
  }
  .item.t-after::after {
    bottom: -2px;
  }
  .item.t-into {
    box-shadow: inset 0 0 0 2px var(--accent);
  }
  .bar {
    position: absolute;
    left: 2px;
    top: 5px;
    bottom: 5px;
    width: 3px;
    border-radius: 2px;
  }
  .pick {
    margin: 0 2px 0 0;
    pointer-events: none;
  }
  .chev {
    width: 16px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
    opacity: 0.8;
    transition: transform 0.1s;
    align-self: center;
  }
  .chev.open {
    transform: rotate(90deg);
  }
  .ico {
    width: 18px;
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
    align-self: center;
  }
  .emo {
    font-size: 14px;
  }
  .main {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 2px 4px;
    overflow: hidden;
  }
  .main.wrap {
    flex-wrap: wrap;
    padding: 4px 0;
    overflow: visible;
  }
  .name {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    line-height: 1.3;
    color: var(--name, inherit);
    font-weight: var(--weight, normal);
    font-style: var(--style, normal);
  }
  .main.wrap .name {
    flex: 0 1 auto;
    max-width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
    overflow: visible;
  }
  .name.folder {
    font-weight: var(--weight, 550);
  }
  .tagpill {
    flex: 0 8 auto;
    min-width: 0;
    max-width: 30%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 11px;
    padding: 0 8px;
    border-radius: var(--pill);
    line-height: 18px;
  }
  .tagpill.plain {
    background: var(--bg-2);
    color: var(--muted);
  }
  .main.wrap .tagpill,
  .main.wrap .sub {
    flex: 0 0 auto;
    max-width: 100%;
    white-space: normal;
  }
  .sub {
    flex: 0 8 auto;
    min-width: 0;
    font-size: 11px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .badge {
    flex: none;
    margin-left: auto;
    padding: 0 4px;
    font-size: 10px;
    color: var(--muted);
    white-space: nowrap;
    align-self: center;
  }
  .star {
    flex: none;
    color: #e0a030;
    font-size: 12px;
  }
  .more {
    flex: none;
    align-self: center;
    height: 24px;
    min-width: 24px;
    padding: 0 4px;
    border: 0;
    background: transparent;
    color: var(--muted);
    opacity: 0;
    border-radius: 6px;
  }
  .item:hover .more,
  .item:focus-within .more {
    opacity: 1;
  }
  .more:hover {
    background: var(--bg-2);
    color: var(--text);
  }
  :global(body.is-mobile) .more {
    display: none;
  }
  .rename {
    flex: 1;
    height: 26px !important;
  }
  .empty {
    padding: 12px 16px;
  }
  .selbar {
    border-top: 1px solid var(--line);
    padding: 6px 8px;
    gap: 6px;
  }
  .ghostlabel {
    position: fixed;
    z-index: 70;
    pointer-events: none;
    background: var(--text);
    color: var(--bg);
    font-size: 12px;
    padding: 3px 8px;
    border-radius: 6px;
    max-width: 70vw;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .ask {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: min(360px, 80vw);
  }
</style>
