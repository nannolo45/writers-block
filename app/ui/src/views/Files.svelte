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
  import { tick, type Snippet } from "svelte";
  import { org, parentOf, type Entry } from "@wb/core";
  import { ws, titleOf, isNote } from "../state/workspace.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { submissions } from "../state/submissions.svelte";
  import { noteBoard } from "../state/board.svelte";
  import { tiles } from "../state/tiles.svelte";
  import { settings, saveSettings } from "../state/settings.svelte";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import Dialog from "../kit/Dialog.svelte";
  import ArrangeToolbar from "../kit/ArrangeToolbar.svelte";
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
  import { views, CATS, type Tab as VTab } from "../state/views.svelte";

  let { onopen = () => {}, onsettings = () => {}, onwork = () => {}, onlibrary, tail }: { onopen?: (path: string) => void; onsettings?: (at?: string) => void; onwork?: () => void; onlibrary?: () => void; tail?: Snippet } = $props();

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
  const phone = typeof document !== "undefined" && document.body.classList.contains("is-mobile");

  // ── which list: Folders / the Library, one of his views, or Search, Recent, Trash… (state/views, 0.26) ─────────
  type Tab = VTab;
  const tabs = $derived(views.all);
  const TRASH = "_trash";
  const ARCHIVE = "_archive";
  function pick(id: string) {
    ui.left = id;
    panel = null;
    sheet = null;
    switching = false;
  }
  // Phone: the big view button at the bottom, its sheet (the views a tap away) and All views (every view, dragged into
  // his order). Laptop: the switcher at the top (Ctrl+G), the Library first, the rest by category.
  let sheet = $state<null | "served" | "all">(null);
  // 0.29.3: the views side by side in the bottom bar: the first few he serves, as many as fit beside "Views"
  let vtW = $state(0);
  const vtShown = $derived(views.served.slice(0, Math.max(1, Math.floor((vtW || 390) / 68) - 1)));
  let switching = $state(false);
  let swPos = $state({ x: 8, y: 96 });
  let swFilter = $state("");
  let swAt = $state(0);
  const swList = $derived(swFilter.trim() ? views.flat.filter((t) => t.name.toLowerCase().includes(swFilter.trim().toLowerCase())) : views.flat);
  function openSwitcher() {
    swFilter = "";
    swAt = ui.left === "main" ? -1 : Math.max(0, views.flat.findIndex((t) => t.id === ui.left));
    const r = document.querySelector(".vswb")?.getBoundingClientRect();
    swPos = r ? { x: r.left, y: r.bottom + 4 } : { x: 8, y: 96 };
    switching = true;
  }
  function swKey(e: KeyboardEvent) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      // -1 is the Library, on top
      const lo = libShown ? -1 : 0;
      const n = swList.length - lo;
      if (n) swAt = ((swAt - lo + (e.key === "ArrowDown" ? 1 : -1) + n) % n) + lo;
      requestAnimationFrame(() => document.querySelector(".vsw-pop .vsw-row.at")?.scrollIntoView({ block: "nearest" }));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (swAt === -1) {
        pick("main");
        onlibrary?.();
      } else if (swList[swAt]) pick(swList[swAt].id);
    } else if (e.key === "Escape") {
      e.preventDefault();
      switching = false;
    }
  }
  const libShown = $derived(!swFilter.trim() || "library".includes(swFilter.trim().toLowerCase()));
  $effect(() => {
    if (swFilter.trim()) swAt = swList.length ? 0 : -1;
  });
  let seenViews = ui.wantViews;
  $effect(() => {
    if (ui.wantViews !== seenViews) {
      seenViews = ui.wantViews;
      if (!phone) openSwitcher();
    }
  });
  /** All views: a view lifted by its handle, the row it would land before, and the line between served and the rest. */
  let lift = $state<{ id: string; y: number; dy: number; to: number; serve: boolean } | null>(null);
  function liftStart(e: PointerEvent, id: string) {
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    el.setPointerCapture(e.pointerId);
    lift = { id, y: e.clientY, dy: 0, to: views.all.findIndex((t) => t.id === id), serve: views.served.some((t) => t.id === id) };
  }
  function liftMove(e: PointerEvent) {
    if (!lift) return;
    lift.dy = e.clientY - lift.y;
    // Where it lands: the served rows, then the line, then the rest (in his order, whatever their category).
    const rows = [...document.querySelectorAll<HTMLElement>(".allv [data-vid]")].filter((r) => r.dataset.vid !== lift!.id);
    const lines = [...document.querySelectorAll<HTMLElement>(".allv .vline")];
    const y = e.clientY;
    const others = views.all.filter((t) => t.id !== lift!.id);
    let to = 0;
    for (const r of rows) {
      const b = r.getBoundingClientRect();
      if (y > b.top + b.height / 2) to = Math.max(to, others.findIndex((t) => t.id === r.dataset.vid) + 1);
    }
    const line = lines[0]?.getBoundingClientRect();
    lift.serve = line ? y < line.top + line.height / 2 : true;
    lift.to = to;
  }
  function liftEnd() {
    if (!lift) return;
    const { id, serve, to, dy } = lift;
    lift = null;
    if (Math.abs(dy) > 4) views.move(id, to, serve);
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
  /** 0.28.0: list or grid. The grid shows one folder at a time as tiles; `gridAt` is the folder open in it. */
  const grid = $derived(settings.fo.layout === "grid");
  let gridAt: string | null = $state(null);
  $effect(() => {
    void ui.left;
    gridAt = null;
  });
  function setLayout(l: "list" | "grid") {
    settings.fo.layout = l;
    saveSettings();
  }
  function gridUp() {
    if (!gridAt) return;
    const up = parentOf(gridAt);
    gridAt = !up || def?.roots.includes(gridAt) ? null : up;
  }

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
  // 0.27.1: in a filtered view (his Racconti) every folder starts open, but a tap still closes it: "shut" holds those
  // closed by hand while filtering (before, a tap there changed nothing he could see)
  const saved = $derived(new Set(settings.expanded));
  let shut = $state(new Set<string>());
  const open = $derived({ has: (p: string) => (filtering ? !shut.has(p) : saved.has(p)) });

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
    const isOpen = (p: string) => !grid && open.has(p); // the grid shows one level; a folder opens in place of it
    const walk = (n: org.Node, depth: number, kind: Kind) => {
      for (const c of store.ordered(n, filter.sorts)) {
        if (!shows(c)) continue;
        out.push(row(c, depth, kind));
        if (c.folder && isOpen(c.path)) walk(c, depth + 1, kind); // filtering: what matches shows, folders open unless shut
      }
    };
    if (grid && gridAt) {
      const at = organizer.allTree().get(gridAt);
      if (at) walk(at, 0, builtin === "trash" || builtin === "archive" ? builtin : "item");
      return out;
    }

    if (isRecent && def?.recent) {
      const rules = org.rulesOf(def.recent);
      const roots = def.roots;
      const inRoots = (p: string) => !roots.length || roots.some((r) => (r === "/" ? !p.includes("/") : p.startsWith(r + "/")));
      const log = organizer.recent!;
      const keep = (p: string) => inRoots(p) && !store.hiddenFromRecent(p, log.atOf(p, rules)) && (!m || m(p));
      const got: { n: org.Node; at: number }[] = [];
      for (const { path, at } of log.list(def.recent.count, rules, keep)) {
        const n = tree.get(path);
        if (n) got.push({ n, at });
      }
      // 0.43.1 (his note: sorting and filters gone from the other views): newest first, unless he picks a sort
      const own = filter.sorts?.filter((o) => o.key !== "manual");
      const at = new Map(got.map((g) => [g.n.path, g.at]));
      const list = own?.length ? store.sortList(got.map((g) => g.n), own) : got.map((g) => g.n);
      for (const n of list) out.push(row(n, 0, "item", { sub: `${org.ago(at.get(n.path) ?? 0)}${parentOf(n.path) ? " · " + parentOf(n.path) : ""}` }));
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
        if (n.folder && isOpen(n.path)) walk(n, 1, "item");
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
    // 0.32.1 (his note: too many stacked lines): a colour passed down from a folder shows on the folder's own bar, not
    // again on every row inside it, beside the nesting line
    const up = r.path.includes("/") ? store.effective(r.path.slice(0, r.path.lastIndexOf("/"))) : null;
    const passed = !!up && !!up.bar && up.accent === e.accent;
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
      bar: e.bar && e.accent && !passed ? e.accent : "",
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
    if (filtering) {
      const next = new Set(shut);
      if (want) next.delete(path);
      else next.add(path);
      shut = next;
      return;
    }
    settings.expanded = want ? [...settings.expanded, path] : settings.expanded.filter((p) => p !== path);
    saveSettings();
  }

  /** 0.32.0 (Edizione, Lettera): a chapter's number, shown in place of its icon by the looks that ask for it: from
   *  its name ("3 Harbour", "Capitolo 3", "Chapter 3"), for notes inside a work. */
  function chapterNo(path: string, name: string): string | undefined {
    const named = /\b(?:capitolo|chapter|kapitel|cap\.?|ch\.?)\s*(\d{1,3})\b/i.exec(name);
    if (named) return String(Number(named[1]));
    const lead = /^(\d{1,3})(?=[\s.\-–—_:)]|$)/.exec(name);
    return lead && works.workOf(path) ? String(Number(lead[1])) : undefined;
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
    if (r.folder && grid) gridAt = r.path;
    else if (r.folder) toggle(r.path);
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
    const cols = grid ? Math.max(1, Math.round((listEl?.clientWidth ?? 1) / ((e.currentTarget as HTMLElement).offsetWidth || 1))) : 1;
    if (e.key === "Enter") activate(r, e.ctrlKey || e.metaKey);
    else if (grid && e.key === "Backspace") gridUp();
    else if (grid && (e.key === "ArrowRight" || e.key === "ArrowLeft")) go(Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowRight" ? 1 : -1))));
    else if (e.key === "ArrowDown") go(Math.min(rows.length - 1, i + cols));
    else if (e.key === "ArrowUp") go(Math.max(0, i - cols));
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
  const here = () => (grid && gridAt ? gridAt : ws.active ? parentOf(ws.active) : "");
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

  /** 0.26.3: after a long press, the finger lifting sends a click where it is, which may be on the menu that just
   *  opened under it (and would choose an item). Swallowed for a moment. */
  let swallowNext = false;
  function swallow(e: MouseEvent) {
    if (swallowNext) {
      e.preventDefault();
      e.stopPropagation();
      swallowNext = false;
    }
  }
  /** The row whose menu is open, shown pressed. */
  let menuRow: string | null = $state(null);
  $effect(() => {
    if (!menu) menuRow = null;
  });
  function menuFor(r: Row | null, x: number, y: number) {
    menuRow = r?.path ?? null;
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
    // 0.27.3: on the phone the system sends its own "contextmenu" for a long press (Android: after 400–500 ms). Our
    // own timer may already have opened the menu: then this one is the same press and changes nothing.
    const touch = (e as PointerEvent).pointerType === "touch" || !!press_?.touch;
    if (touch) {
      if (menu && menuRow === (r?.path ?? null)) return;
      cancelPress();
      suppressClick = true;
      swallowNext = true;
      navigator.vibrate?.(15);
    }
    menuFor(r, e.clientX, e.clientY);
  }

  function endSelect() {
    selecting = false;
    chosen = new Set();
  }

  // ── the toolbar (as he arranged it in the plugin) ──────────────────────────────────────────────────────────
  const bar = $derived.by(() => {
    void organizer.rev;
    // the trash and the archive take no new notes or folders, Recent no folders
    const skip = (id: string) => (builtin && (id === "note" || id === "folder")) || (isRecent && id === "folder");
    return organizer.store ? org.rowsOf(organizer.store.toolbar()).map((l) => l.filter((b) => !skip(b.id))).filter((l) => l.length) : [];
  });
  const btnInfo = (id: string) => org.BUTTONS.find((b) => b.id === id)!;

  // ── 0.48.0 (his pick B): Toolbar and View, one list in three shelves (kit/ArrangeToolbar.svelte), opened by a
  // hold (right click on the laptop) on the toolbar or View › Arrange the toolbar…. A button on the toolbar, or hidden,
  // leaves the View menu.
  let arranging = $state(false);
  const notInView = $derived.by(() => {
    void organizer.rev;
    return new Set((organizer.store?.toolbar() ?? []).filter((b) => b.on || b.hide).map((b) => b.id));
  });
  const arrItems = $derived.by(() => {
    void organizer.rev;
    return organizer.store?.toolbar() ?? [];
  });
  function arrSave(items: org.ToolbarItem[]) {
    organizer.store?.setToolbar("main", items);
    organizer.rev++;
  }
  /** A hold on the toolbar (or a right click) starts arranging it. */
  let tbHold: ReturnType<typeof setTimeout> | null = null;
  let tbHeld = false;
  function tbDown(e: PointerEvent) {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const x = e.clientX, y = e.clientY;
    tbHeld = false;
    tbHold = setTimeout(() => ((tbHeld = true), (arranging = true), (menu = null)), 550);
    const stop = (ev: PointerEvent) => {
      if (ev.type === "pointermove" && Math.hypot(ev.clientX - x, ev.clientY - y) < 10) return;
      if (tbHold) clearTimeout(tbHold);
      tbHold = null;
      removeEventListener("pointermove", stop);
      removeEventListener("pointerup", stop);
      removeEventListener("pointercancel", stop);
    };
    addEventListener("pointermove", stop);
    addEventListener("pointerup", stop);
    addEventListener("pointercancel", stop);
  }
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
      case "grid":
        return setLayout(grid ? "list" : "grid");
      case "view":
        menu = { title: "View", x: b.left, y: b.bottom, items: viewItems(b.left, b.bottom) };
        return;
      case "select":
        selecting = !selecting;
        if (!selecting) chosen = new Set();
        return;
      case "collapse": {
        if (filtering) {
          shut = anyOpen ? new Set(rows.filter((r) => r.folder).map((r) => r.path)) : new Set();
          return;
        }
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
        return saveView(b.left, b.bottom);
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

  /** Save as a view, from anywhere: with a sort or a filter on, the save menu; with none, how to make one first. */
  function saveView(x: number, y: number, fromView = false) {
    if (org.hasFilter(filter)) {
      saveMenu(x, y);
      if (fromView && menu) menu = { ...menu, items: [back(x, y), ...menu.items] };
      return;
    }
    menu = {
      title: "Save as a view",
      x,
      y,
      items: [
        ...(fromView ? [back(x, y)] : []),
        { label: "Nothing is sorted or filtered yet", disabled: true, run: () => {} },
        { label: "Sort first…", icon: "arrow-up-down", run: () => (panel = "sort") },
        { label: "Filter by tags first…", icon: "tag", run: () => (panel = "tags") },
        { label: "A view of this folder…", icon: "folder", run: () => saveMenu(x, y) },
        { label: "From a folder, a tag or a search…", icon: "settings", run: () => onsettings("views"), sep: true },
      ],
    };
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
    menu = { title: "Save as a view", x, y, items };
  }

  function moreMenu(x: number, y: number) {
    menu = { title: "More", x, y, items: viewItems(x, y) };
  }

  /** The View menu (the slim toolbar's), and More in his own toolbar. 0.27.2 (his ask: "overwhelming, hard to delve
   *  into"): sort and filter first, with what is on beside them; then the list's two switches; New… and More… open
   *  their own short menus. */
  function viewItems(x: number, y: number): MenuItem[] {
    const sorts = filter.sorts ?? [];
    const tagNames = filter.tags.map((id) => (id === org.NO_TAG ? "No tag" : (organizer.store?.category(id)?.name ?? "?")));
    return [
      ...(notInView.has("sort") ? [] : [{ label: "Sort…", icon: "arrow-up-down", on: sorts.length > 0, keys: sorts.length ? org.sortsLabel(sorts) : "", run: () => (panel = "sort") } as MenuItem]),
      ...(notInView.has("tags") ? [] : [{ label: "Filter by tags…", icon: "tag", on: filter.tags.length > 0, keys: tagNames.length > 1 ? `${tagNames.length} tags` : (tagNames[0] ?? ""), run: () => (panel = "tags") } as MenuItem]),
      ...(ownToolbar && !notInView.has("search") ? [{ label: "Filter by name", icon: "search", on: !!filter.text.trim(), run: () => (panel = "search") } as MenuItem] : []),
      ...(filtering || sorts.length ? [{ label: "Clear the filter and sorting", icon: "x", run: () => setFilter({ tags: [], text: "", sorts: undefined }) } as MenuItem] : []),
      // 0.27.4 (his ask: "the option to save a view is not there"): always here, not only while a filter is on.
      ...(notInView.has("save") ? [] : [{ label: "Save as a view…", icon: "bookmark-plus", run: () => setTimeout(() => saveView(x, y, true)) } as MenuItem]),
      ...(notInView.has("grid") ? [] : [(grid
        ? { label: "Show as a list", icon: "layout-list", run: () => setLayout("list"), sep: true }
        : { label: "Show as a grid", icon: "layout-grid", run: () => setLayout("grid"), sep: true }) as MenuItem]),
      ...(notInView.has("collapse") ? [] : [{ label: anyOpen ? "Close all folders" : "Open all folders", icon: anyOpen ? "chevrons-down-up" : "chevrons-up-down", run: () => press("collapse", null) } as MenuItem]),
      ...(notInView.has("select") ? [] : [{ label: "Select several", icon: "check-square", on: selecting, run: () => ((selecting = !selecting), selecting || (chosen = new Set())) } as MenuItem]),
      { label: "New ›", icon: "plus", run: () => setTimeout(() => (menu = { title: "New", x, y, items: [back(x, y), ...newItems()] })), sep: true },
      { label: "More ›", icon: "more-horizontal", run: () => setTimeout(() => (menu = { title: "More", x, y, items: [back(x, y), ...moreItems(x, y)] })) },
      ...(ownToolbar ? [{ label: "Arrange the toolbar…", icon: "square-mouse-pointer", run: () => (arranging = true), sep: true } as MenuItem] : []),
    ];
  }
  const back = (x: number, y: number): MenuItem => ({ label: "‹ Back", run: () => setTimeout(() => (menu = { title: "View", x, y, items: viewItems(x, y) })) });
  function newItems(): MenuItem[] {
    return [
      { label: "Note", icon: "file-text", run: () => void newNote(here()) },
      { label: "Folder", icon: "folder-plus", run: () => void newFolder(here()) },
      { label: "Canvas", icon: "layout-dashboard", run: () => void canvases.create(here()) },
      { label: "Board in columns", icon: "columns-2", run: () => void boards.create(here()).then(onopen) },
    ];
  }
  function moreItems(x: number, y: number): MenuItem[] {
    const h = organizer.history;
    return [
      { label: organizer.canUndo ? "Undo the last change" : "Nothing to undo", icon: "undo-2", disabled: !organizer.canUndo, run: () => void h?.undo() },
      { label: organizer.canRedo ? "Redo" : "Nothing to redo", icon: "redo-2", disabled: !organizer.canRedo, run: () => void h?.redo() },
      { label: "Sort the top of the vault…", icon: "arrow-up-down", run: () => setTimeout(() => sortMenu("/", x, y)), sep: true },
      { label: "Look for changes in the vault", icon: "refresh-cw", run: () => void ws.refresh() },
      { label: "Toolbar and buttons…", icon: "square-mouse-pointer", run: () => onsettings("buttons"), sep: true },
      { label: "File Organizer settings…", icon: "settings", run: () => onsettings("files") },
    ];
  }
  /** His own toolbar, if he arranged one in File Organizer; otherwise the slim row and the View menu. */
  /** 0.45.2: the slim row as a column on one side (Settings › Buttons and keys › Folders toolbar › Where it sits). */
  // 0.45.3 (his note: "why does the toolbar change?"): one toolbar, the one in Settings › Buttons and keys ›
  // Buttons › Folders toolbar; with nothing arranged it shows New note, New folder, List or grid and View
  const ownToolbar = $derived.by(() => {
    void organizer.rev;
    return !!organizer.store;
  });
  const sideBar = $derived(ownToolbar && settings.filesBar && settings.filesBar !== "top" ? settings.filesBar : "top");
  /** The filter by name stays on its own row unless the toolbar has its Filter by name button. */
  const searchBtn = $derived(bar.some((line) => line.some((b) => b.id === "search")));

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
          swallowNext = true;
          menuFor(p.r, p.x, p.y);
        }, 230); // the menu after the same 480 ms as before
      }, 250);
    } else {
      // 0.27.3: the laptop's long press: hold the mouse still on a row and its menu opens (right-click and the Menu
      // key or Shift+F10 do the same)
      press_.menuT = setTimeout(() => {
        if (!press_ || drag) return;
        const p = press_;
        press_ = null;
        suppressClick = true;
        swallowNext = true;
        menuFor(p.r, p.x, p.y);
      }, 600);
    }
  }

  function startMenuPress(e: PointerEvent, r: Row) {
    press_ = { r, x: e.clientX, y: e.clientY, id: e.pointerId, touch: true, lifted: false, t: null, menuT: null };
    press_.menuT = setTimeout(() => {
      if (!press_) return;
      const p = press_;
      press_ = null;
      suppressClick = true;
      swallowNext = true;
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

<svelte:window onkeydown={key} onclickcapture={swallow} onpointerdowncapture={() => (swallowNext = false)} />

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="files" class:side-l={sideBar === "left"} class:side-r={sideBar === "right"} oncontextmenu={(e) => contextmenu(e, null)}>
  {#if phone}
    <!-- 0.26: the open view's name is a big button at the bottom; its sheet has the views a tap away and All views -->
    <div class="vbar bbar" data-no-swipe>
      {#if (settings.barLayout ?? "tabs") === "tabs"}
        <!-- 0.29.3 (his note: one design language): side by side like the panels' bar, as many as fit, the rest under Views -->
        <div class="vtrow" bind:clientWidth={vtW} data-all={tabs.map((t) => t.name).join("|")}>
          {#each vtShown as t (t.id)}
            <button class="vt bitem" class:on={ui.left === t.id} style={t.color ? `--vcolor:${t.color}` : ""} onclick={() => pick(t.id)} aria-pressed={ui.left === t.id}>
              <span class="vi" use:icon={[t.icon, 20]}></span><span class="vtl" class:vtn={ui.left === t.id}>{t.name}</span>
            </button>
          {/each}
          <button class="vt bitem vopen" class:on={!vtShown.some((t) => t.id === ui.left)} onclick={() => (sheet = sheet ? null : "served")} aria-haspopup="dialog" aria-label="Views: {openTab.name}">
            <span class="vi" use:icon={["layout-grid", 20]}></span><span class="vtl" class:vtn={!vtShown.some((t) => t.id === ui.left)}>{vtShown.some((t) => t.id === ui.left) ? "Views" : openTab.name}</span>
          </button>
        </div>
      {:else}
      <button class="vbig bitem lead vopen" style={views.current?.color ? `--vcolor:${views.current.color}` : ""} onclick={() => (sheet = "served")} aria-haspopup="dialog" aria-label="Views: {openTab.name}" data-all={tabs.map((t) => t.name).join("|")}>
        <span class="vi" use:icon={[openTab.icon, 20]}></span>
        <span class="vtn">{openTab.name}</span>
        <span class="vchev" use:icon={["chevron-up", 18]}></span>
      </button>
      {/if}
    </div>
  {:else}
    <!-- 0.26: the laptop's switcher (Ctrl+G): his views by category, Ctrl+1–9; the Library is the tab row's first tab -->
    <div class="vtitle vsw" title={ui.left === "main" ? ws.root : openTab.name}>
      <button class="vswb" onclick={openSwitcher} aria-haspopup="listbox" aria-expanded={switching} aria-label="Views: {openTab.name}" data-all={tabs.map((t) => t.name).join("|")} title="Go to a view (Ctrl+G)">
        <span class="vi" use:icon={[openTab.icon, 17]}></span>
        <span class="vtn">{openTab.name}</span>
        <span class="vchev" use:icon={["chevron-down", 16]}></span>
      </button>
      {#if ui.left !== "main"}<button class="ghost icon vout" onclick={() => pick("main")} aria-label="Back to Folders" title="Back to Folders"><span use:icon={["x", 15]}></span></button>{/if}
      {#if ws.checking}<span class="muted small" title="Looking for changes in the vault">checking…</span>{/if}
    </div>
    <p class="vdesc">{views.describe(openTab)}</p>
  {/if}

  {#if switching}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="vsw-back" onclick={() => (switching = false)}></div>
    <div class="vsw-pop" role="dialog" aria-label="Go to a view" style="left:{swPos.x}px;top:{swPos.y}px">
      <!-- svelte-ignore a11y_autofocus -->
      <label class="wbfind vsw-find"><span use:icon={["search", 16]}></span><input type="text" placeholder="Go to a view…" bind:value={swFilter} onkeydown={swKey} autofocus aria-label="Go to a view" /></label>
      <div class="vsw-list" role="listbox" aria-label="Views">
        <!-- 0.27.1: the Library on top, set apart from his views: the way back from any view -->
        {#if libShown}
          <button class="vsw-row vsw-lib" class:at={swAt === -1} onmouseenter={() => (swAt = -1)} class:on={ui.left === "main"} role="option" aria-selected={ui.left === "main"} onclick={() => { pick("main"); onlibrary?.(); }}>
            <span class="vi" use:icon={["library", 16]}></span>
            <span class="vsw-name">Library</span>
            <span class="vkey">Ctrl+0</span>
          </button>
        {/if}
        <!-- 0.28.0: the open work, set apart like the Library (it is not one of his views); × closes it -->
        {#if works.current && !swFilter.trim()}
          <div class="vsw-row vsw-lib vsw-work" class:on={ui.left === "~work"}>
            <button class="vsw-wopen" onclick={() => { pick("~work"); void works.enter(works.current!.path); }}>
              <span class="vi" use:icon={["book-open", 16]}></span>
              <span class="vsw-name">{works.current.title}</span>
              <span class="vkey">Open work</span>
            </button>
            <button class="ghost icon vsw-wx" onclick={() => { works.leave(); if (ui.left === "~work") pick("main"); }} aria-label="Close the work" title="Close the work"><span use:icon={["x", 14]}></span></button>
          </div>
        {/if}
        {#each views.grouped as g (g.cat)}
          {@const shown = g.list.filter((t) => swList.includes(t))}
          {#if shown.length}
            <div class="vsw-cat">{g.name}</div>
            {#each shown as t (t.id)}
              {@const n = views.flat.indexOf(t) + 1}
              <button class="vsw-row" class:at={swList[swAt] === t} class:on={ui.left === t.id} role="option" aria-selected={ui.left === t.id} onclick={() => pick(t.id)} onmouseenter={() => (swAt = swList.indexOf(t))} style={t.color ? `--vcolor:${t.color}` : ""}>
                <span class="vi" use:icon={[t.icon, 16]}></span>
                <span class="vsw-name">{t.name}</span>
                {#if n <= 9}<span class="vkey">Ctrl+{n}</span>{/if}
              </button>
            {/each}
          {/if}
        {/each}
      </div>
      <div class="vsw-foot">
        <button class="vsw-new" onclick={(e) => { const b = e.currentTarget.getBoundingClientRect(); switching = false; saveView(b.left, b.top - 8); }}><span use:icon={["bookmark-plus", 14]}></span> New view…</button>
        <button onclick={() => { switching = false; onsettings("views"); }}>Edit views…</button>
      </div>
    </div>
  {/if}

  {#if sheet === "served"}
    <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
    <div class="vsheet-back" onclick={() => (sheet = null)}></div>
    <div class="vsheet" role="dialog" aria-label="Views" data-no-swipe>
      <div class="vgrip"></div>
      {#each views.served as t (t.id)}
        <button class="vrow" class:on={ui.left === t.id} style={t.color ? `--vcolor:${t.color}` : ""} onclick={() => pick(t.id)}>
          <span class="vi" use:icon={[t.icon, 20]}></span><span class="vrn">{t.name}</span>
        </button>
      {/each}
      <button class="vrow vnewrow" onclick={(e) => { const b = e.currentTarget.getBoundingClientRect(); sheet = null; saveView(b.left, b.top); }}>
        <span class="vi" use:icon={["bookmark-plus", 20]}></span><span class="vrn">New view…</span>
      </button>
      <button class="vrow vallrow" onclick={() => (sheet = "all")}>
        <span class="vi" use:icon={["layout-grid", 20]}></span><span class="vrn">All views</span><span class="muted small">{tabs.length}</span><span use:icon={["chevron-right", 18]}></span>
      </button>
      <button class="vbig vclose bitem lead" onclick={() => (sheet = null)} aria-label="Close the views">
        <span class="vchev" use:icon={["chevron-down", 18]}></span><span class="vtn">{openTab.name}</span>
      </button>
    </div>
  {:else if sheet === "all"}
    <div class="allv" role="dialog" aria-label="All views" data-no-swipe>
      <div class="allv-head">
        <h2>Views</h2>
        <button class="primary" onclick={() => (sheet = null)}>Done</button>
      </div>
      <p class="muted small allv-hint">Drag by ⠿ to change the order. The first {views.served.length} are a tap away.</p>
      {#snippet vrow(t: Tab)}
        <div class="vrow arow" class:on={ui.left === t.id} class:lifted={lift?.id === t.id} data-vid={t.id} style="{t.color ? `--vcolor:${t.color};` : ''}{lift?.id === t.id ? `transform:translateY(${lift.dy}px)` : ''}">
          <button class="vpick" onclick={() => pick(t.id)}><span class="vi" use:icon={[t.icon, 20]}></span><span class="vrn">{t.name}</span></button>
          <span class="vhandle" role="button" tabindex="-1" aria-label="Drag {t.name}" onpointerdown={(e) => liftStart(e, t.id)} onpointermove={liftMove} onpointerup={liftEnd} onpointercancel={() => (lift = null)}>⠿</span>
        </div>
      {/snippet}
      <div class="allv-list" class:dragging={!!lift}>
        <div class="vcat served-cat">A tap away</div>
        {#each views.served as t (t.id)}{@render vrow(t)}{/each}
        <div class="vline" class:hot={lift && !lift.serve}></div>
        {#each CATS as c (c.id)}
          {@const list = views.all.slice(views.served.length).filter((t) => t.cat === c.id)}
          {#if list.length}
            <div class="vcat">{c.name}</div>
            {#each list as t (t.id)}{@render vrow(t)}{/each}
          {/if}
        {/each}
      </div>
      <button class="vnew" onclick={(e) => { const b = e.currentTarget.getBoundingClientRect(); sheet = null; saveView(b.left, b.top); }}>+ New view…</button>
    </div>
  {/if}

  {#if tail && special}
    <div class="slim tailrow"><span class="grow"></span>{@render tail()}</div>
  {/if}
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
    <!-- 0.43.1 (his note): Recent, the trash and the archive keep the toolbar too: View (sort, filter by tags) and the filter by name -->
    {#if !ownToolbar}
      <div class="slim">
        {#if !builtin}
          <button class="sbtn" onclick={() => void newNote(here())} aria-label="New note" title="New note"><span use:icon={"file-plus"}></span></button>
          {#if !isRecent}<button class="sbtn" onclick={() => void newFolder(here())} aria-label="New folder" title="New folder"><span use:icon={"folder-plus"}></span></button>{/if}
        {/if}
        <span class="grow"></span>
        <!-- 0.47.2 (his note): List or grid lives in the View menu -->
        <button class="sbtn view" class:on={hisFilter || selecting} onclick={(e) => { const b = e.currentTarget.getBoundingClientRect(); menu = { title: "View", x: b.left, y: b.bottom, items: viewItems(b.left, b.bottom) }; }} aria-label="View" title="Sort and filter, open or close all, select, new, more"><span class="vic" use:icon={["sliders-horizontal", 16]}></span><span class="vlabel">View</span></button>
        {@render tail?.()}
      </div>
      <!-- 0.28.0 (his ask): the filter on its own row, the whole width -->
      <label class="sfind wbfind"><span use:icon={"search"}></span><input type="text" placeholder="Filter by name" value={filter.text} oninput={(e) => setFilter({ text: e.currentTarget.value })} aria-label="Filter by name" />{#if filter.text}<button class="wbclear" onclick={() => setFilter({ text: "" })} aria-label="Clear"><span use:icon={["x", 16]}></span></button>{/if}</label>
    {:else}
      <div class="tbs" role="toolbar" aria-label="Folders toolbar (hold to arrange)" tabindex="-1" onpointerdown={tbDown} oncontextmenu={(e) => { e.preventDefault(); e.stopPropagation(); if (tbHold) clearTimeout(tbHold); arranging = true; menu = null; }}>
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
              onclick={(e) => { if (tbHeld) { tbHeld = false; return; } press(b.id, e); e.currentTarget.blur(); }}
            >
              <span class="ti" use:icon={[b.id === "collapse" ? (anyOpen ? "chevrons-down-up" : "chevrons-up-down") : b.id === "grid" ? (grid ? "layout-list" : "layout-grid") : info.icon, iconSize(b.size)]}></span>
              {#if b.id === "view"}<span class="vlabel">View</span>{/if}
              {#if b.id === "tags" && addedTags.length}<span class="count">{addedTags.length}</span>{/if}
              {#if b.id === "sort" && addedSorts}<span class="count">{filter.sorts?.length}</span>{/if}
            </button>
          {/each}
          {#if li === 0 && tail}{@render tail()}{/if}
        </div>
      {/each}
      </div>
      {#if !searchBtn}
        <label class="sfind wbfind"><span use:icon={"search"}></span><input type="text" placeholder="Filter by name" value={filter.text} oninput={(e) => setFilter({ text: e.currentTarget.value })} aria-label="Filter by name" />{#if filter.text}<button class="wbclear" onclick={() => setFilter({ text: "" })} aria-label="Clear"><span use:icon={["x", 16]}></span></button>{/if}</label>
      {/if}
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
        {@render saveRow()}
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
        {@render saveRow()}
      </div>
    {/if}
    {#snippet saveRow()}
      {#if org.hasFilter(filter)}
        <div class="row psave">
          <span class="grow"></span>
          <button class="ghost" onclick={() => (panel = null)}>Done</button>
          <button class="primary savev" onclick={(e) => { const b = e.currentTarget.getBoundingClientRect(); saveView(b.left, b.bottom); }}><span use:icon={["bookmark-plus", 14]}></span> Save as a view…</button>
        </div>
      {/if}
    {/snippet}
    {#if (addedTags.length || addedText || addedSorts) && panel === null}
      <div class="chips row">
        {#each addedTags as id (id)}<button class="pill" onclick={() => toggleFilterTag(id)}>{id === org.NO_TAG ? "No tag" : (organizer.store?.category(id)?.name ?? "?")} ✕</button>{/each}
        {#if addedText}<button class="pill" onclick={() => setFilter({ text: ownRule.text })}>“{addedText}” ✕</button>{/if}
        {#if addedSorts}<button class="pill" onclick={() => setFilter({ sorts: ownRule.sorts })}>{org.sortsLabel(filter.sorts ?? [])} ✕</button>{/if}
        <button class="pill savev" onclick={(e) => { const b = e.currentTarget.getBoundingClientRect(); saveView(b.left, b.bottom); }}><span use:icon={["bookmark-plus", 14]}></span> Save as a view</button>
      </div>
    {/if}
  </div>

  {#if grid && gridAt}
    <div class="gcrumb">
      <button class="ghost gup" onclick={gridUp} aria-label="Up one folder" title="Up one folder (Backspace)"><span use:icon={["chevron-left", 16]}></span>{parentOf(gridAt) && !def?.roots.includes(gridAt) ? (parentOf(gridAt).split("/").pop()) : openTab.name}</button>
      <span class="gname">{gridAt.split("/").pop()}</span>
    </div>
  {/if}
  <div class="list" class:grid role="tree" tabindex="-1" bind:this={listEl} use:holdScroll onpointermove={pmove} onpointerup={pup} onpointercancel={() => (endDrag(), cancelPress())} class:dragging={!!drag} data-no-swipe={drag ? "" : undefined}>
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
        class:menuon={menuRow === r.path}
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
        style="padding-left: var(--row-pad, 6px);{!grid && r.depth ? ` margin-left: calc(var(--lm, 4px) + ${r.depth * settings.fo.indent}px);` : ""} --indent-px: {settings.fo.indent}px; --d: {r.depth}; {lk.style}"
        onclick={(e) => activate(r, e.ctrlKey || e.metaKey)}
        onauxclick={(e) => e.button === 1 && (e.preventDefault(), activate(r, true))}
        onmousedown={(e) => e.button === 1 && e.preventDefault()}
        onkeydown={(e) => rowKey(e, r, i)}
        oncontextmenu={(e) => contextmenu(e, r)}
        onpointerdown={(e) => down(e, r)}
      >
        {#if lk.bar}<span class="bar" style="background:{lk.bar}"></span>{/if}
        {#if selecting}<input type="checkbox" class="pick" checked={chosen.has(r.path)} tabindex="-1" aria-label="Choose" onclick={(e) => e.preventDefault()} />{/if}
        <!-- 0.28.0 (his note: a note beside a folder looked indented): no chevron column; the folder's icon shows open or shut, so siblings line up -->
        {#if lk.emoji}<span class="ico emo">{lk.emoji}</span>
        {:else}<span class="ico" data-kind={r.folder ? "folder" : r.note ? "note" : r.canvas ? "canvas" : "file"} data-num={r.note && !grid ? chapterNo(r.path, r.name) : undefined} style={lk.icoColor ? `color:${lk.icoColor}` : ""} use:icon={[r.folder ? (open.has(r.path) && !r.pinned && !grid ? "folder-open" : "folder") : r.note ? "file-text" : r.canvas ? "layout-dashboard" : "file", grid ? 30 : 16]}></span>{/if}
        {#if renaming === r.path}
          <input class="rename" bind:value={newName} onblur={finishRename} onkeydown={renameKey} onclick={(e) => e.stopPropagation()} />
        {:else}
          {#if r.sub}
            <!-- 0.27.1: a list (Recent, …) has the same two lines on every row: the name, then when, where and its tags -->
            <span class="main two">
              <span class="l1"><span class="name" class:folder={r.folder}>{r.name}</span>{#if lk.star || r.pinned}<span class="star" aria-label="Starred">★</span>{/if}</span>
              <span class="l2"><span class="sub">{r.sub}</span>{#each lk.pills as p, pi (pi)}<span class="mtag" style={p.color ? `--tc:${p.color}` : ""}>{p.name}</span>{/each}</span>
            </span>
          {:else}
            <span class="main" class:wrap={settings.fo.rowInfo.wrap}>
              <span class="name" class:folder={r.folder}>{r.name}</span>
              {#if lk.star || r.pinned}<span class="star" aria-label="Starred">★</span>{/if}
              {#if lk.pills.length}<span class="pills">{#each lk.pills as p, pi (pi)}<span class="tagpill" class:plain={!p.color} style={pillStyle(p.color)}>{p.name}</span>{/each}</span>{/if}
            </span>
          {/if}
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
{#if arranging}<ArrangeToolbar items={arrItems} onchange={arrSave} onclose={() => (arranging = false)} />{/if}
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
  /* 0.45.2 (his ask): the slim toolbar as a column down the left or right of the list */
  .files.side-l,
  .files.side-r {
    position: relative;
    --sidew: calc(48px * var(--icon-k, 1));
  }
  .files.side-l .head,
  .files.side-r .head {
    container-type: normal;
    border-bottom: 0;
  }
  .files.side-l .slim,
  .files.side-r .slim,
  .files.side-l .tbs,
  .files.side-r .tbs {
    display: flex;
    position: absolute;
    top: 6px;
    width: var(--sidew);
    flex-direction: column;
    align-items: center;
    gap: 6px;
    z-index: 2;
  }
  .files.side-l .slim,
  .files.side-l .tbs {
    left: 0;
  }
  .files.side-r .slim,
  .files.side-r .tbs {
    right: 0;
  }
  .files.side-l .tb,
  .files.side-r .tb {
    flex-direction: column;
    align-items: center;
    gap: 6px;
  }
  .files.side-l .tbtn,
  .files.side-r .tbtn {
    flex: none;
    width: var(--sidew);
    height: 44px;
  }
  .files.side-l .slim > :global(*),
  .files.side-r .slim > :global(*) {
    flex-direction: column;
  }
  .files.side-l .slim .grow,
  .files.side-r .slim .grow,
  .files.side-l .vlabel,
  .files.side-r .vlabel {
    display: none;
  }
  .files.side-l > :not(.vbar):not(.vtabs):not(.head) {
    margin-left: var(--sidew);
  }
  .files.side-r > :not(.vbar):not(.vtabs):not(.head) {
    margin-right: var(--sidew);
  }
  .files.side-l .head,
  .files.side-r .head {
    padding-left: calc(var(--sidew) + 4px);
  }
  .files.side-r .head {
    padding-left: 8px;
    padding-right: calc(var(--sidew) + 4px);
  }
  .vtabs {
    display: flex;
    overflow: hidden;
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
    flex: 1 1 0;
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
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    overflow-wrap: normal;
    word-break: normal;
    white-space: normal;
  }
  .vi {
    display: flex;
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
    container-type: inline-size;
    min-width: 0;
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
  .tbtn[data-id="view"] {
    gap: 6px;
    font-size: var(--fs-ui);
  }
  .tbtn {
    position: relative;
    flex: 1 1 auto; /* the same extra room for each: the space between the icons comes out even */
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    height: 40px;
    padding: 0 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 6px;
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
    min-width: 0;
  }
  .vic {
    display: flex;
  }
  .sbtn.view {
    gap: 5px;
    padding: 0 8px;
  }
  /* A narrow sidebar: View keeps its icon, the filter keeps its room. */
  @container (max-width: 220px) {
    .vlabel {
      display: none;
    }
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
    font-size: var(--fs-ui);
  }
  /* 0.45.1 (his note): the toolbar above the list as easy to hit and read as the rows under it */
  /* 0.45.3 (his note: the controls up top were misaligned): an icon sits in the middle of its button, not on the
     text's baseline */
  .sbtn > span {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  :global(body.is-mobile) .sbtn {
    height: 44px;
    min-width: 44px;
  }
  .sbtn:hover,
  .sbtn.on {
    color: var(--text);
    background: var(--accent-soft);
  }
  .sfind {
    margin-top: 6px;
    height: 36px;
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
  /* 0.28.0: the grid, one folder at a time as tiles: the icon large, the name under it on up to two lines */
  .list.grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    /* 0.46.2 (his phone, a big folder): rows never shrink to fit the list's height; each is as tall as its tallest tile */
    grid-auto-rows: max-content;
    align-content: start;
    gap: 6px;
    padding: 8px 8px 24px;
  }
  .list.grid > :global(.sep),
  .list.grid > .empty {
    grid-column: 1 / -1;
  }
  .list.grid .item {
    flex-direction: column;
    justify-content: flex-start;
    gap: 6px;
    min-height: 96px;
    margin: 0;
    padding: 12px 6px 8px !important;
    text-align: center;
    border-radius: 10px;
  }
  .list.grid .item .chev,
  .list.grid .item .badge,
  .list.grid .item .bar {
    display: none;
  }
  .list.grid .item .ico {
    width: auto;
    height: auto;
    margin: 0;
  }
  .list.grid .item .ico :global(svg) {
    width: 30px !important;
    height: 30px !important;
  }
  .list.grid .item .ico.emo {
    font-size: 26px;
    line-height: 30px;
  }
  /* 0.29.2 (his note: names ran over the next tiles on his phone): a tile sizes to its content and never spills;
     the name is the only text, two lines at most, and nothing in it may shrink or overflow. */
  .list.grid .item {
    min-height: max-content !important;
    height: auto !important;
    overflow: visible; /* 0.46.1: never clip the name (it wraps, so it cannot spill sideways) */
    border-bottom: 0 !important;
  }
  .list.grid .item .main,
  .list.grid .item .main.wrap {
    flex: none;
    flex-direction: column;
    flex-wrap: nowrap;
    align-items: center;
    width: 100%;
    min-width: 0;
    padding: 0;
    overflow: hidden;
  }
  .list.grid .item .main > *,
  .list.grid .item .main.two .l1 {
    flex: none;
    max-width: 100%;
  }
  .list.grid .item .pills,
  .list.grid .item .l2,
  .list.grid .item .star {
    display: none;
  }
  .list.grid .item .name {
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden !important;
    white-space: normal;
    word-break: break-word;
    font-size: 0.88em;
    line-height: 1.25;
  }
  /* 0.45.2 (his note: names were cut in the grid): the name's line holds up to three whole lines, nothing clips it */
  .list.grid .item .l1,
  .list.grid .item .main {
    display: block;
    height: auto;
    white-space: normal;
    overflow: visible;
    text-align: center;
  }
  .list.grid .item .name {
    display: block;
    -webkit-line-clamp: unset;
    line-clamp: none;
    max-height: none;
    overflow: visible !important;
    overflow-wrap: anywhere;
    padding-bottom: 1px;
  }
  .list.grid .item .pills {
    justify-content: center;
  }
  .list.grid .item .more {
    position: absolute;
    top: 2px;
    right: 2px;
  }
  .list.grid .item .pick {
    position: absolute;
    top: 6px;
    left: 6px;
  }
  .gcrumb {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 2px 8px 0;
    min-width: 0;
  }
  .gcrumb .gup {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    color: var(--muted);
    padding: 4px 6px;
    max-width: 45%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .gcrumb .gname {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
    margin: 0 4px 2px;
    background: var(--rowbg, transparent);
    outline: var(--border, none);
    outline-offset: -1px;
  }
  :global(body.is-mobile) .item {
    min-height: 40px;
  }
  /* 0.45.1 (his note: more room between the screen's edge and the folders, and between a folder and its colour bar) */
  .list:not(.grid) .item {
    --row-pad: 12px;
    gap: 8px;
  }
  :global(body.is-mobile) .list:not(.grid) .item {
    --row-pad: 16px;
    gap: 10px;
    --lm: 8px;
    margin-left: 8px;
    margin-right: 8px;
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
    width: calc(18px * var(--icon-k, 1));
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
  /* the pills stay one group on one line, whatever the name does (0.27.1: no row with a stray second line) */
  /* 0.27.3: a pill shows whole or not at all (a squeezed one showed only Rivista's "—"): the pills wrap inside a
     box one line high, so one that does not fit drops out of sight */
  .pills {
    flex: 1 1 auto; /* the same extra room for each: the space between the icons comes out even */
    min-width: 0;
    max-width: 55%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 4px;
    height: 22px;
    overflow: hidden;
  }
  .pills .tagpill {
    flex: none;
    max-width: 100%;
  }
  .main.wrap .pills {
    flex: 0 0 auto;
  }
  .main.two {
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    padding: 7px 0;
  }
  .l1,
  .l2 {
    display: flex;
    align-items: center;
    gap: 6px;
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
  }
  .two .name {
    font-weight: var(--weight, 500);
  }
  .l2 .sub {
    flex: 0 1 auto;
  }
  .mtag {
    flex: 0 2 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-size: 11px;
    color: var(--muted);
  }
  .mtag::before {
    content: "";
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 4px;
    border-radius: 50%;
    background: var(--tc, var(--muted));
    vertical-align: 0;
  }
  .sub {
    flex: 0 8 auto;
    min-width: 0;
    font-size: 11px;
    color: var(--accent-2-ink, var(--muted));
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

  /* ── 0.26: the views ─────────────────────────────────────────────────────────────────────────────────────── */
  .vbar {
    order: 10;
  }
  .vbig {
    width: 100%;
    height: 54px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 0 16px;
    font-size: 15px !important;
    font-weight: 600 !important;
    text-align: left;
  }
  .vtrow {
    display: flex;
    justify-content: space-around;
    gap: 2px;
  }
  .vt {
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
  }
  .vt .vi {
    color: inherit;
  }
  .vt:not(.on) .vi {
    color: var(--vcolor, currentColor);
  }
  .vt .vtl {
    flex: none;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vbig .vtn {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vbig .vi {
    color: var(--vcolor, currentColor);
  }
  .vi,
  .vchev {
    display: flex;
    flex: none;
  }
  .vsheet-back {
    position: fixed;
    inset: 0;
    z-index: 60;
    background: rgb(0 0 0 / 0.32);
  }
  .vsheet {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 61;
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 8px 10px calc(8px + env(safe-area-inset-bottom));
    border-radius: 20px 20px 0 0;
    background: var(--raised, var(--bg));
    box-shadow: 0 -8px 30px rgb(0 0 0 / 0.18);
  }
  .vgrip {
    width: 40px;
    height: 4px;
    margin: 2px auto 8px;
    border-radius: 2px;
    background: var(--line);
  }
  .vrow {
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 50px;
    padding: 0 14px;
    border: 0;
    border-radius: 12px;
    background: transparent;
    color: var(--text);
    font: 500 16px/1.2 var(--font);
    text-align: left;
  }
  .vrow .vi {
    color: var(--vcolor, var(--muted));
  }
  .vrow.on {
    background: var(--accent-soft);
    color: var(--accent-ink);
    font-weight: 700;
  }
  .vrn {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vallrow {
    margin-top: 4px;
    border-top: 1px solid var(--line);
    border-radius: 0;
  }
  .vclose {
    margin-top: 8px;
    justify-content: center;
  }
  .vclose .vtn {
    flex: none;
  }
  .allv {
    position: fixed;
    inset: 0;
    z-index: 62;
    display: flex;
    flex-direction: column;
    padding: calc(12px + env(safe-area-inset-top)) 14px calc(12px + env(safe-area-inset-bottom));
    background: var(--bg);
    overflow-y: auto;
    overflow-x: hidden;
  }
  .allv-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .allv-head h2 {
    margin: 0;
    font: 600 28px/1.2 var(--title-font);
  }
  .allv-hint {
    margin: 4px 0 10px;
  }
  .allv-list {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .allv-list.dragging {
    user-select: none;
    touch-action: none;
  }
  .vcat {
    margin: 12px 4px 4px;
    font: 600 11px/1.2 var(--font);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .vcat.served-cat {
    margin-top: 4px;
  }
  .arow {
    padding: 0 0 0 4px;
    background: var(--raised, var(--bg-2));
    border: 1px solid var(--line);
  }
  .arow.lifted {
    position: relative;
    z-index: 2;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.2);
    transition: none;
  }
  .vpick {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 48px;
    padding: 0 10px;
    border: 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
  }
  .vpick .vi {
    color: var(--vcolor, var(--muted));
  }
  .vhandle {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 48px;
    align-self: stretch;
    color: var(--muted);
    font-size: 20px;
    cursor: grab;
    touch-action: none;
  }
  .vline {
    height: 2px;
    margin: 10px 4px 0;
    border-radius: 1px;
    background: var(--line);
  }
  .vline.hot {
    background: var(--accent);
  }
  .vnew {
    margin-top: 16px;
    min-height: 46px;
    border: 1px dashed var(--line);
    border-radius: 12px;
    background: transparent;
    color: var(--muted);
  }
  /* the laptop's switcher */
  .vsw {
    position: relative;
    padding: 8px 8px 2px;
    border-bottom: 0;
  }
  .vswb {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    height: 38px;
    padding: 0 10px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--raised, var(--bg-2));
    color: var(--text);
    font: inherit;
    text-align: left;
  }
  .vswb:hover {
    border-color: var(--accent);
  }
  .vswb .vtn {
    flex: 1;
    font-size: min(1em, 22px);
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vswb .vi {
    color: var(--vcolor, var(--accent-ink));
  }
  .vkey {
    flex: none;
    font: 500 10.5px/1 var(--font);
    color: var(--muted);
  }
  .vdesc {
    margin: 2px 0 4px;
    padding: 0 18px;
    font-size: 12px;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vsw-back {
    position: fixed;
    inset: 0;
    z-index: 60;
  }
  .vsw-pop {
    position: fixed;
    z-index: 61;
    top: 96px;
    left: 8px;
    width: 300px;
    max-height: calc(100vh - 140px);
    display: flex;
    flex-direction: column;
    padding: 8px;
    border: 1px solid var(--line);
    border-radius: 12px;
    background: var(--raised, var(--bg));
    box-shadow: 0 12px 36px rgb(0 0 0 / 0.22);
    font-family: var(--font);
  }
  .vsw-find {
    height: 38px;
    margin-bottom: 6px;
  }
  .vsw-list {
    overflow-y: auto;
    display: flex;
    flex-direction: column;
  }
  .vsw-row.vsw-work {
    display: flex;
    align-items: center;
    padding: 0;
  }
  .vsw-wopen {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 8px;
    border: 0;
    background: transparent;
    color: inherit;
    padding: 0 8px;
    height: 100%;
    text-align: left;
  }
  .vsw-lib {
    margin-bottom: 6px;
    font-weight: 600;
  }
  .vsw-lib .vi {
    color: var(--accent-ink, var(--accent));
  }
  .vsw-cat {
    margin: 8px 8px 2px;
    font: 600 10.5px/1.2 var(--font);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .vsw-row {
    display: flex;
    align-items: center;
    gap: 10px;
    height: 32px;
    padding: 0 8px;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    font: 500 13.5px/1 var(--font);
    text-align: left;
  }
  .vsw-row .vi {
    color: var(--vcolor, var(--muted));
  }
  .vsw-row.at {
    background: var(--bg-2);
  }
  .vsw-row.on {
    color: var(--accent-ink);
    font-weight: 700;
  }
  .vsw-name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vsw-foot {
    margin-top: 6px;
    padding: 6px 4px 2px;
    display: flex;
    gap: 6px;
    align-items: center;
  }
  .vsw-foot button {
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: 12px;
    height: auto;
    padding: 6px 8px;
  }
  .vsw-foot .vsw-new {
    color: var(--accent);
    font-weight: 600;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-right: auto;
  }
  .savev {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .chips .savev {
    color: var(--accent);
    font-weight: 600;
  }
  .psave {
    gap: 6px;
    margin-top: 8px;
  }
  .item.menuon {
    background: var(--accent-soft);
    box-shadow: inset 3px 0 0 var(--accent);
  }
</style>
