<script lang="ts">
  // The plain file list of Phase 1: folders and notes in name order (numbers by value, folders first), the `_` and
  // `.` data folders hidden. A tap opens a note or a folder; right-click or long-press opens the menu (New note here,
  // New folder here, Rename, Move to the trash). File Organizer's own order, tags and views come in Phase 4.
  import { tick } from "svelte";
  import { isHidden, parentOf, type Entry } from "@wb/core";
  import { ws, titleOf, isNote } from "../state/workspace.svelte";
  import { submissions } from "../state/submissions.svelte";
  import { settings, saveSettings } from "../state/settings.svelte";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import { planner } from "../story/controller.svelte";

  let { onopen = () => {} }: { onopen?: (path: string) => void } = $props();

  interface Row {
    path: string;
    name: string;
    folder: boolean;
    depth: number;
    note: boolean;
  }

  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

  /** Folders open in the list, in a Set for speed. */
  const open = $derived(new Set(settings.expanded));

  const children = $derived.by(() => {
    const by = new Map<string, Entry[]>();
    for (const e of ws.entries) {
      if (isHidden(e.path)) continue;
      const p = parentOf(e.path);
      let l = by.get(p);
      if (!l) by.set(p, (l = []));
      l.push(e);
    }
    for (const l of by.values())
      l.sort((a, b) => (a.kind !== b.kind ? (a.kind === "folder" ? -1 : 1) : collator.compare(titleOf(a.path), titleOf(b.path))));
    return by;
  });

  const rows = $derived.by(() => {
    const out: Row[] = [];
    const walk = (folder: string, depth: number) => {
      for (const e of children.get(folder) ?? []) {
        const folderRow = e.kind === "folder";
        out.push({ path: e.path, name: folderRow ? e.path.slice(e.path.lastIndexOf("/") + 1) : titleOf(e.path), folder: folderRow, depth, note: isNote(e.path) });
        if (folderRow && open.has(e.path)) walk(e.path, depth + 1);
      }
    };
    walk("", 0);
    return out;
  });

  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  let renaming: string | null = $state(null);
  let newName = $state("");
  let pressTimer: ReturnType<typeof setTimeout> | null = null;
  let pressed = false;
  let startXY = [0, 0];

  function toggle(path: string) {
    settings.expanded = open.has(path) ? settings.expanded.filter((p) => p !== path) : [...settings.expanded, path];
    saveSettings();
  }

  function activate(r: Row, newTab = false) {
    if (pressed) {
      pressed = false;
      return;
    }
    if (renaming === r.path) return;
    if (r.folder) toggle(r.path);
    else if (r.note) {
      ws.openNote(r.path, newTab);
      onopen(r.path);
    } else ws.say("Only notes open in the app for now; pictures and other files come later.");
  }

  // ── the keyboard: ↑ ↓ move, → opens a folder (or steps in), ← closes it (or steps out), Enter opens ──────────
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
    } else if (e.key === "F2") startRename(r);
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

  async function newNote(where: string) {
    onopen(await ws.newNote(where));
  }

  async function newFolder(where: string) {
    const path = await ws.newFolder(where);
    await tick();
    const r = rows.find((x) => x.path === path);
    if (r) startRename(r);
  }

  function menuFor(r: Row | null, x: number, y: number) {
    const folder = r ? (r.folder ? r.path : parentOf(r.path)) : "";
    const items: MenuItem[] = [
      { label: "New note here", run: () => newNote(folder) },
      { label: "New folder here", run: () => newFolder(folder) },
    ];
    if (r?.note) items.push({ label: "Open in a new tab", run: () => activate(r, true) });
    if (r?.note) items.push({ label: "Submit to a magazine…", run: () => submissions.request(r.path) });
    // Story Planner: a folder is a novel (each note a block), a note a short story or a poem.
    if (r && (r.folder || r.note)) {
      const of = r.note ? planner.storyOfNote(r.path) : planner.all().some((p) => p.folder === r.path) ? r.path : null;
      items.push({ label: of && of !== r.path ? "Open its story" : "Plan this story", run: () => void planner.showStory(of ?? r.path) });
    }
    if (r) {
      items.push({ label: "Rename", run: () => startRename(r) });
      items.push({ label: "Move to the trash", run: () => ws.trash(r.path), danger: true });
    }
    menu = { items, x, y, title: r ? r.name : ws.name };
  }

  function contextmenu(e: MouseEvent, r: Row | null) {
    e.preventDefault();
    e.stopPropagation();
    menuFor(r, e.clientX, e.clientY);
  }

  // Long-press on the phone opens the same menu.
  function down(e: PointerEvent, r: Row) {
    if (e.pointerType !== "touch") return;
    startXY = [e.clientX, e.clientY];
    pressTimer = setTimeout(() => {
      pressTimer = null;
      pressed = true;
      navigator.vibrate?.(15);
      menuFor(r, e.clientX, e.clientY);
    }, 480);
  }
  function move(e: PointerEvent) {
    if (pressTimer && Math.hypot(e.clientX - startXY[0], e.clientY - startXY[1]) > 8) cancelPress();
  }
  function cancelPress() {
    if (pressTimer) clearTimeout(pressTimer);
    pressTimer = null;
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="files" oncontextmenu={(e) => contextmenu(e, null)}>
  <div class="tools row">
    <span class="vault" title={ws.root}>{ws.name}</span>
    {#if ws.checking}<span class="muted small" title="Looking for changes in the vault">checking…</span>{/if}
    <span class="grow"></span>
    <button class="icon" onclick={() => newNote("")} title="New note" aria-label="New note">＋</button>
    <button class="icon" onclick={() => newFolder("")} title="New folder" aria-label="New folder">⊞</button>
  </div>
  <div class="list" role="tree">
    {#each rows as r, i (r.path)}
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <div
        class="item"
        class:active={ws.active === r.path}
        class:other={!r.folder && !r.note}
        role="treeitem"
        tabindex="0"
        aria-selected={ws.active === r.path}
        aria-expanded={r.folder ? open.has(r.path) : undefined}
        style="padding-left: {10 + r.depth * 16}px"
        onclick={(e) => activate(r, e.ctrlKey || e.metaKey)}
        onauxclick={(e) => e.button === 1 && (e.preventDefault(), activate(r, true))}
        onmousedown={(e) => e.button === 1 && e.preventDefault()}
        onkeydown={(e) => rowKey(e, r, i)}
        oncontextmenu={(e) => contextmenu(e, r)}
        onpointerdown={(e) => down(e, r)}
        onpointermove={move}
        onpointerup={cancelPress}
        onpointercancel={cancelPress}
      >
        <span class="chev">{r.folder ? (open.has(r.path) ? "▾" : "▸") : ""}</span>
        {#if renaming === r.path}
          <input class="rename" bind:value={newName} onblur={finishRename} onkeydown={renameKey} onclick={(e) => e.stopPropagation()} />
        {:else}
          <span class="name" class:folder={r.folder}>{r.name}</span>
        {/if}
      </div>
    {:else}
      <p class="muted empty">{ws.checking ? "Reading the vault…" : "No notes yet."}</p>
    {/each}
  </div>
</div>

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}

<style>
  .files {
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: 1;
  }
  .tools {
    flex-wrap: nowrap;
    gap: 4px;
    padding: 8px 8px 6px 12px;
    border-bottom: 1px solid var(--line);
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
  .grow {
    flex: 1;
  }
  .small {
    font-size: 11px;
  }
  .icon {
    border: 0;
    background: transparent;
    padding: 0;
    font-size: 17px;
    color: var(--muted);
  }
  .icon:hover {
    color: var(--text);
  }
  .list {
    flex: 1;
    overflow-y: auto;
    padding: 4px 0 24px;
  }
  .item {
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
  }
  :global(body.is-mobile) .item {
    min-height: 40px;
  }
  .item:hover {
    background: var(--bg-2);
  }
  .item:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: -2px;
  }
  .item.active {
    background: var(--accent-soft);
  }
  .item.other {
    opacity: 0.55;
  }
  .chev {
    width: 14px;
    flex: none;
    color: var(--muted);
    font-size: 11px;
  }
  .name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name.folder {
    font-weight: 550;
  }
  .rename {
    flex: 1;
    height: 26px !important;
  }
  .empty {
    padding: 12px 16px;
  }
</style>
