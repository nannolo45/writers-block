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
  import { tick } from "svelte";
  import { org, parentOf, type Entry } from "@wb/core";
  import { ws, titleOf, isNote } from "../state/workspace.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { submissions } from "../state/submissions.svelte";
  import { settings, saveSettings } from "../state/settings.svelte";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import Dialog from "../kit/Dialog.svelte";
  import { icon } from "../kit/icon";
  import Appearance from "./Appearance.svelte";
  import MoveTo from "./MoveTo.svelte";
  import { planner } from "../story/controller.svelte";

  let { onopen = () => {}, onsettings = () => {} }: { onopen?: (path: string) => void; onsettings?: () => void } = $props();

  type Kind = "item" | "trash" | "archive";
  interface Row {
    path: string;
    name: string;
    folder: boolean;
    depth: number;
    note: boolean;
    kind: Kind;
    pinned?: boolean;
    sub?: string;
    dimmed?: boolean;
  }

  const TRASH = "_trash";
  const ARCHIVE = "_archive";
  const phone = typeof document !== "undefined" && document.body.classList.contains("is-mobile");

  // ── which list: Files, one of his views, or Recent / Trash / Archive ─────────────────────────────────────────
  let viewId = $state("main");
  /** The tabs in his order. Recent, Trash and Archive show even if his data has no such view (nothing is written). */
  const tabs = $derived.by(() => {
    void organizer.rev;
    const store = organizer.store;
    const out: { id: string; name: string; icon: string; color?: string; def?: org.ViewDef }[] = [];
    if (!store) return [{ id: "main", name: "Files", icon: "folder" }];
    for (const e of store.entries()) {
      if (e === "main") out.push({ id: "main", name: "Files", icon: "folder" });
      else out.push({ id: e.id, name: e.name, icon: e.icon, color: e.color, def: e });
    }
    if (!out.some((t) => t.id === "main")) out.unshift({ id: "main", name: "Files", icon: "folder" });
    const has = (b: string) => store.views.some((v) => v.builtin === b);
    if (!has("recent")) out.push({ id: "~recent", name: "Recent", icon: "clock", def: { id: "~recent", name: "Recent", icon: "clock", roots: [], recent: { count: 15, mode: "edit" }, builtin: "recent" } });
    if (!has("trash")) out.push({ id: "~trash", name: "Trash", icon: "trash-2", def: { id: "~trash", name: "Trash", icon: "trash-2", roots: [TRASH], builtin: "trash" } });
    if (!has("archive")) out.push({ id: "~archive", name: "Archive", icon: "archive", def: { id: "~archive", name: "Archive", icon: "archive", roots: [ARCHIVE], builtin: "archive" } });
    return out;
  });
  const def = $derived(tabs.find((t) => t.id === viewId)?.def);
  const builtin = $derived(def?.builtin ?? (def?.roots.length === 1 && def.roots[0] === TRASH ? "trash" : def?.roots.length === 1 && def.roots[0] === ARCHIVE ? "archive" : undefined));
  const isRecent = $derived(!!def?.recent);

  // ── the filter and sorting of this list (temporary until saved, as in the plugin) ─────────────────────────────
  const temp = new Map<string, org.ViewFilter>();
  let filter: org.ViewFilter = $state.raw(org.emptyFilter());
  let lastView = "";
  $effect(() => {
    const id = viewId;
    void organizer.rev;
    if (id === lastView) return;
    lastView = id;
    const store = organizer.store;
    filter = temp.get(id) ?? org.cloneFilter(id === "main" ? store?.layout.mainFilter : def?.filter);
  });
  function setFilter(patch: Partial<org.ViewFilter>) {
    filter = { ...filter, ...patch };
    if (!filter.sorts?.length) delete filter.sorts;
    temp.set(viewId, org.cloneFilter(filter));
  }
  const filtering = $derived(org.filtering(filter));
  const savedFilter = $derived(org.cloneFilter(viewId === "main" ? organizer.store?.layout.mainFilter : def?.filter));
  const changedFilter = $derived(JSON.stringify(org.cloneFilter(filter)) !== JSON.stringify(savedFilter));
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
      name: n.folder ? n.name : titleOf(n.path),
      folder: n.folder,
      depth,
      note: !n.folder && isNote(n.path),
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
    const roots = viewId === "main" ? null : (def?.roots ?? []);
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

  /** How a row looks: its tag's colours or its own, the bar, the icon, bold and italic. */
  function lookOf(r: Row) {
    void organizer.rev;
    const store = organizer.store;
    if (!store || r.kind !== "item") return { style: "", icon: "", star: false, bar: "", badge: null as string | null };
    const e = store.effective(r.path);
    const l = store.look(r.path);
    const style = [
      e.text ? `--name:${e.text}` : "",
      e.bg ? `--rowbg:${e.bg}` : "",
      e.bold ? "--weight:650" : "",
      e.italic ? "--style:italic" : "",
      e.border ? `--border:${e.border.width}px solid ${e.border.color}` : "",
    ]
      .filter(Boolean)
      .join(";");
    return { style, icon: l.icon ?? "", star: !!l.star, bar: e.bar && e.accent ? e.accent : "", badge: r.folder ? org.badge(store.dirs.get(r.path)?.sort) : null };
  }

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
    } else ws.say("Only notes open in the app for now; pictures and other files come later.");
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
        ],
      };
      return;
    }
    const folder = r ? (r.folder ? r.path : parentOf(r.path)) : "";
    const items: MenuItem[] = [
      { label: "New note here", run: () => newNote(folder) },
      { label: "New folder here", run: () => newFolder(folder) },
    ];
    if (r?.note) items.push({ label: "Open in a new tab", run: () => activate(r, true) });
    if (r?.note) items.push({ label: "Submit to a magazine…", run: () => submissions.request(r.path) });
    if (r && (r.folder || r.note)) {
      const of = r.note ? planner.storyOfNote(r.path) : planner.all().some((p) => p.folder === r.path) ? r.path : null;
      items.push({ label: of && of !== r.path ? "Open its story" : "Plan this story", run: () => void planner.showStory(of ?? r.path) });
    }
    if (r && store) {
      const look = store.look(r.path);
      items.push({ label: "Appearance…", run: () => (dialog = { kind: "appearance", paths: [r.path] }) });
      items.push({ label: look.star ? "Unstar" : "Star", run: () => store.setLook(r.path, { star: look.star ? undefined : true }) });
      if (r.folder) items.push({ label: "Sort this folder…", run: () => setTimeout(() => sortMenu(r.path, x, y)) });
      items.push({ label: "Move to…", run: () => (dialog = { kind: "move", paths: [r.path] }) });
      if (isRecent) items.push({ label: "Take out of Recent", run: () => store.setLook(r.path, { noRecent: Date.now() }) });
      items.push({ label: "Rename", run: () => startRename(r) });
      items.push({ label: "Archive", run: () => void archive([r.path]) });
      items.push({ label: "Move to the trash", run: () => void trash([r.path]), danger: true });
    } else if (store) items.push({ label: "Sort the top of the vault…", run: () => setTimeout(() => sortMenu("/", x, y)) });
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
        { label: "Tags and appearance…", run: () => (dialog = { kind: "appearance", paths }) },
        { label: allStar ? "Unstar" : "Star", run: () => paths.forEach((p) => store.setLook(p, { star: allStar ? undefined : true })) },
        { label: "Move to…", run: () => (dialog = { kind: "move", paths }) },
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
  const anyOpen = $derived(rows.some((r) => r.folder && open.has(r.path)));

  function press(id: string, e: MouseEvent) {
    const store = organizer.store;
    const b = (e.currentTarget as HTMLElement).getBoundingClientRect();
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
        return onsettings();
    }
    void store;
  }

  function saveMenu(x: number, y: number) {
    const store = organizer.store!;
    const items: MenuItem[] = [];
    if (viewId === "main") {
      items.push({ label: "Keep this as how Files opens", run: () => store.setMainFilter(org.hasFilter(filter) ? org.cloneFilter(filter) : undefined) });
    } else if (def && !def.id.startsWith("~") && !def.builtin) {
      items.push({
        label: `Update “${def.name}”`,
        run: () => {
          const v = store.views.find((x) => x.id === def.id);
          if (!v) return;
          if (org.hasFilter(filter)) v.filter = org.cloneFilter(filter);
          else delete v.filter;
          temp.delete(viewId);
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
            store.views.push({ id, name: name.trim() || "View", icon: "filter", roots: viewId === "main" || !def ? [] : [...def.roots], ...(org.hasFilter(filter) ? { filter: org.cloneFilter(filter) } : {}) });
            void store.saveCategories();
            viewId = id;
          },
        }),
    });
    if (changedFilter) items.push({ label: "Back to the saved filter", run: () => ((filter = savedFilter), temp.delete(viewId)) });
    menu = { title: "Save the filter", x, y, items };
  }

  function moreMenu(x: number, y: number) {
    const items: MenuItem[] = [
      { label: "New note", run: () => void newNote(here()) },
      { label: "New folder", run: () => void newFolder(here()) },
      { label: "Sort the top of the vault…", run: () => setTimeout(() => sortMenu("/", x, y)) },
      { label: "Look for changes in the vault", run: () => void ws.refresh() },
    ];
    menu = { title: "More", x, y, items };
  }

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
    <div class="vtabs" role="tablist" data-no-swipe>
      {#each tabs as t (t.id)}
        <button role="tab" class="vtab" class:on={viewId === t.id} aria-selected={viewId === t.id} title={t.name} style={t.color ? `--vcolor:${t.color}` : ""} onclick={() => ((viewId = t.id), (panel = null))}>
          <span class="vi" use:icon={t.icon}></span>
          <span class="vn">{t.name}</span>
        </button>
      {/each}
    </div>
  {/if}

  <div class="head">
    <div class="row vhead">
      <span class="vault" title={ws.root}>{viewId === "main" ? ws.name : (def?.name ?? "")}</span>
      {#if ws.checking}<span class="muted small" title="Looking for changes in the vault">checking…</span>{/if}
    </div>
    {#if !builtin && !isRecent}
      {#each bar as line, li (li)}
        <div class="tb">
          {#each line as b (b.id)}
            {@const info = btnInfo(b.id)}
            <button
              class="tbtn size-{b.size}"
              class:on={(b.id === "select" && selecting) || panel === b.id || (b.id === "tags" && filter.tags.length > 0) || (b.id === "search" && filter.text.trim() !== "") || (b.id === "sort" && !!filter.sorts?.length) || (b.id === "save" && changedFilter)}
              disabled={(b.id === "undo" && !organizer.canUndo) || (b.id === "redo" && !organizer.canRedo)}
              title={b.id === "collapse" ? (anyOpen ? "Close all folders" : "Open all folders") : info.label}
              aria-label={info.label}
              onclick={(e) => press(b.id, e)}
            >
              <span use:icon={b.id === "collapse" ? (anyOpen ? "chevrons-down-up" : "chevrons-up-down") : info.icon}></span>
              {#if b.size === "l"}<span class="tl">{info.label}</span>{/if}
            </button>
          {/each}
        </div>
      {/each}
    {/if}
    {#if panel === "search"}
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
    {#if filtering && panel === null}
      <div class="chips row">
        {#each filter.tags as id (id)}<button class="pill" onclick={() => toggleFilterTag(id)}>{id === org.NO_TAG ? "No tag" : (organizer.store?.category(id)?.name ?? "?")} ✕</button>{/each}
        {#if filter.text.trim()}<button class="pill" onclick={() => setFilter({ text: "" })}>“{filter.text.trim()}” ✕</button>{/if}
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
        class:other={!r.folder && !r.note}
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
        style="padding-left: {10 + r.depth * 16}px; {lk.style}"
        onclick={(e) => activate(r, e.ctrlKey || e.metaKey)}
        onauxclick={(e) => e.button === 1 && (e.preventDefault(), activate(r, true))}
        onmousedown={(e) => e.button === 1 && e.preventDefault()}
        onkeydown={(e) => rowKey(e, r, i)}
        oncontextmenu={(e) => contextmenu(e, r)}
        onpointerdown={(e) => down(e, r)}
      >
        {#if lk.bar}<span class="bar" style="background:{lk.bar}"></span>{/if}
        {#if selecting}<input type="checkbox" class="pick" checked={chosen.has(r.path)} tabindex="-1" aria-label="Choose" onclick={(e) => e.preventDefault()} />{/if}
        <span class="chev">{r.folder && !r.pinned ? (open.has(r.path) ? "▾" : "▸") : ""}</span>
        {#if lk.icon}<span class="emo">{lk.icon}</span>{/if}
        {#if renaming === r.path}
          <input class="rename" bind:value={newName} onblur={finishRename} onkeydown={renameKey} onclick={(e) => e.stopPropagation()} />
        {:else}
          <span class="name" class:folder={r.folder}>{r.name}</span>
          {#if r.sub}<span class="sub">{r.sub}</span>{/if}
          {#if lk.badge}<span class="badge">{lk.badge}</span>{/if}
          {#if lk.star && !r.pinned}<span class="star" aria-label="Starred">★</span>{/if}
          {#if r.pinned}<span class="star" aria-label="Starred">★</span>{/if}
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
    padding: 6px 6px 0;
    border-bottom: 1px solid var(--line);
  }
  .vtab {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1px;
    border: 1px solid transparent;
    border-bottom: 0;
    background: transparent;
    border-radius: 8px 8px 0 0;
    padding: 4px 2px 3px;
    min-height: 0;
    color: var(--vcolor, var(--muted));
  }
  .vtab.on {
    border-color: var(--line);
    background: var(--bg);
    color: var(--vcolor, var(--text));
    margin-bottom: -1px;
  }
  .vn {
    font-size: 10px;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .vi {
    display: flex;
  }
  .head {
    border-bottom: 1px solid var(--line);
    padding: 6px 8px 6px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .vhead {
    flex-wrap: nowrap;
    gap: 6px;
    padding-left: 4px;
  }
  .vault {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tb {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
  }
  .tbtn {
    border: 0;
    background: transparent;
    color: var(--muted);
    min-height: 0;
    height: 28px;
    min-width: 28px;
    padding: 0 5px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    border-radius: 6px;
  }
  .tbtn.size-m {
    height: 34px;
    min-width: 36px;
  }
  .tbtn.size-l {
    height: 34px;
    flex: 1 1 auto;
    background: var(--bg-2);
    color: var(--text);
    padding: 0 10px;
  }
  .tbtn:hover:not(:disabled),
  .tbtn.on {
    color: var(--text);
    background: var(--accent-soft);
  }
  .tbtn:disabled {
    opacity: 0.35;
  }
  .tl {
    font-size: 12px;
  }
  :global(body.is-mobile) .tbtn {
    height: 36px;
    min-width: 38px;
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
    min-height: 28px;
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
    width: 14px;
    flex: none;
    color: var(--muted);
    font-size: 11px;
  }
  .emo {
    flex: none;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    color: var(--name, inherit);
    font-weight: var(--weight, normal);
    font-style: var(--style, normal);
  }
  .name.folder {
    font-weight: var(--weight, 550);
  }
  .sub {
    margin-left: auto;
    padding-left: 8px;
    font-size: 11px;
    color: var(--muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    flex-shrink: 1;
    min-width: 0;
  }
  .badge {
    margin-left: auto;
    font-size: 10px;
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: var(--pill);
    padding: 0 6px;
    white-space: nowrap;
  }
  .star {
    color: #e0a030;
    font-size: 12px;
    margin-left: 4px;
  }
  .badge + .star {
    margin-left: 4px;
  }
  .name + .star {
    margin-left: auto;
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
