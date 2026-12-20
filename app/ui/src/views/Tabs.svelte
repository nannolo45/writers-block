<script lang="ts">
  // 0.44.0 (his ask: "multiple tabs in note view, like Obsidian or Firefox"): every open note in one list, the
  // phone's way to its Note tabs (the number in the note's Header) and the laptop's "All note tabs". Tap a tab to
  // show it, × or a swipe to the left closes it, hold and drag to move it. New tab, Close the others and Reopen the
  // closed tab at the bottom, in reach. Keys: ↑ ↓ move, Enter shows, Delete closes, Alt+↑ / ↓ moves the tab.
  import Dialog from "../kit/Dialog.svelte";
  import { icon } from "../kit/icon";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { parentOf } from "@wb/core";

  let { onclose, onopen, onnew }: { onclose: () => void; onopen: () => void; onnew: () => void } = $props();

  const phone = document.body.classList.contains("is-mobile");
  let box: HTMLDivElement | undefined = $state();
  /** The row held and dragged (dy), or swiped (dx). */
  let lift: { path: string; dy: number } | null = $state(null);
  let swipe: { path: string; dx: number } | null = $state(null);
  let start: { path: string; x: number; y: number; pid: number; el: HTMLElement } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let skipClick = false;

  const whereOf = (p: string) => {
    const dir = parentOf(p);
    return dir ? dir.split("/").slice(-2).join(" › ") : "Library";
  };
  const stateOf = (s: string) => (s === "saved" ? "" : s === "saving" ? "Saving…" : s === "failed" ? "Not saved yet" : "Unsaved");

  function show(path: string) {
    ws.openNote(path);
    onopen();
    onclose();
  }
  function close(path: string) {
    void ws.closeTab(path).then(() => {
      if (!ws.tabs.length) onclose();
    });
  }

  function down(e: PointerEvent, path: string) {
    if (e.button !== 0 || (e.target as HTMLElement).closest(".x")) return;
    start = { path, x: e.clientX, y: e.clientY, pid: e.pointerId, el: e.currentTarget as HTMLElement };
    timer = setTimeout(() => {
      if (!start || swipe) return;
      lift = { path, dy: 0 };
      try { start.el.setPointerCapture(start.pid); } catch { /* gone */ }
      navigator.vibrate?.(15);
    }, 450);
  }
  function move(e: PointerEvent) {
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (lift) {
      lift.dy = dy;
      return;
    }
    if (swipe) {
      swipe.dx = Math.min(0, dx);
      return;
    }
    if (Math.hypot(dx, dy) > 8) {
      stop();
      // sideways to the left: the row follows the finger, and closes past a third of its width
      if (dx < 0 && Math.abs(dx) > Math.abs(dy) * 1.5 && start) {
        swipe = { path: start.path, dx };
        try { start.el.setPointerCapture(start.pid); } catch { /* gone */ }
      } else start = null;
    }
  }
  function up(e: PointerEvent) {
    const s = start;
    const l = lift;
    const w = swipe;
    stop();
    start = null;
    lift = null;
    swipe = null;
    if (w && s) {
      skipClick = true;
      if (-w.dx > s.el.offsetWidth / 3) close(w.path);
      return;
    }
    if (!l || !box) return;
    skipClick = true;
    const rows = [...box.querySelectorAll<HTMLElement>("[data-tab]")].filter((x) => x.dataset.tab !== l.path);
    const before = rows.find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
    ws.moveTab(l.path, before?.dataset.tab ?? null);
  }
  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
  }
  function cancel() {
    stop();
    start = null;
    lift = null;
    swipe = null;
  }
  function tap(path: string) {
    if (skipClick) { skipClick = false; return; }
    show(path);
  }

  function key(e: KeyboardEvent, path: string, i: number) {
    const rows = () => [...(box?.querySelectorAll<HTMLElement>("[data-tab]") ?? [])];
    const focus = (j: number) => requestAnimationFrame(() => rows()[Math.max(0, Math.min(j, ws.tabs.length - 1))]?.focus());
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const d = e.key === "ArrowDown" ? 1 : -1;
      if (e.altKey) {
        const to = i + d;
        if (to < 0 || to >= ws.tabs.length) return;
        ws.moveTab(path, d > 0 ? (ws.tabs[to + 1]?.path ?? null) : ws.tabs[to].path);
      }
      focus(i + d);
    } else if (e.key === "Enter") {
      e.preventDefault();
      show(path);
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault();
      close(path);
      focus(i);
    }
  }

  $effect(() => {
    // the open note's row has the focus at first (keyboard), and is in sight
    requestAnimationFrame(() => {
      const on = box?.querySelector<HTMLElement>(".trow.on");
      on?.scrollIntoView({ block: "nearest" });
      if (!phone) on?.focus();
    });
  });
</script>

<Dialog title="Note tabs" sub={ws.tabs.length === 1 ? "1 note open" : `${ws.tabs.length} notes open`} {onclose}>
  {#if ws.tabs.length}
    <div class="tlist" role="listbox" aria-label="Note tabs" bind:this={box}>
      {#each ws.tabs as t, i (t.path)}
        <div class="trow" class:on={t.path === ws.active} class:lifted={lift?.path === t.path} data-tab={t.path} role="option" aria-selected={t.path === ws.active} tabindex="0"
          style={lift?.path === t.path ? `transform:translateY(${lift.dy}px)` : swipe?.path === t.path ? `transform:translateX(${swipe.dx}px);opacity:${Math.max(0.3, 1 + swipe.dx / 300)}` : ""}
          onpointerdown={(e) => down(e, t.path)} onpointermove={move} onpointerup={up} onpointercancel={cancel}
          oncontextmenu={(e) => e.preventDefault()}
          onclick={() => tap(t.path)} onkeydown={(e) => key(e, t.path, i)} title={t.path}>
          <span class="ttxt">
            <span class="tname">{titleOf(t.path)}</span>
            <span class="tmeta">{whereOf(t.path)}{#if stateOf(t.state)}<span class:bad={t.state === "failed"}> · {stateOf(t.state)}</span>{/if}</span>
          </span>
          <button class="ghost icon x" onclick={(e) => { e.stopPropagation(); close(t.path); }} aria-label="Close {titleOf(t.path)}" title="Close (Delete)" tabindex="-1"><span use:icon={["x", 18]}></span></button>
        </div>
      {/each}
    </div>
    <p class="muted small hint">{phone ? "Hold and drag to move a tab. Swipe one to the left to close it." : "Hold and drag, or Alt+↑ ↓, to move a tab. Delete closes it."}</p>
  {:else}
    <p class="muted">No note is open.</p>
  {/if}
  {#snippet actions()}
    <!-- 0.45.0 (his "removing friction"): a new empty note in one tap, its title ready to type -->
    <button class="primary" onclick={() => { onclose(); void ws.newNote().then(onopen); }}><span use:icon={["file-plus", 16]}></span> New note</button>
    <button class="ghost" onclick={() => { onclose(); onnew(); }}><span use:icon={["plus", 16]}></span> New tab</button>
    {#if ws.tabs.length > 1 && ws.active}<button class="ghost" onclick={() => void ws.closeOthers(ws.active!)}>Close the others</button>{/if}
    {#if ws.closedTabs.length}<button class="ghost" onclick={() => { if (ws.reopenClosed()) { onopen(); onclose(); } }}><span use:icon={["rotate-ccw", 16]}></span> Reopen</button>{/if}
  {/snippet}
</Dialog>

<style>
  .tlist {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .trow {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 52px;
    padding: 4px 4px 4px 12px;
    border-radius: var(--radius, 10px);
    cursor: pointer;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
  }
  .trow:hover {
    background: color-mix(in srgb, var(--accent-soft) 50%, transparent);
  }
  /* the open note: a soft fill and a bolder name (his rule; an edge would mean a colour) */
  .trow.on {
    background: var(--accent-soft);
  }
  .trow.on .tname {
    font-weight: 650;
  }
  .trow.lifted {
    position: relative;
    z-index: 2;
    background: var(--paper);
    box-shadow: var(--shadow);
  }
  .ttxt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }
  .tname,
  .tmeta {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tname {
    font-size: var(--fs-ui, 15px);
  }
  .tmeta {
    font-size: var(--fs-small, 12px);
    color: var(--muted);
  }
  .tmeta .bad {
    color: var(--bad);
  }
  .trow .x {
    flex: none;
    width: 40px;
    height: 40px;
    border: 0;
    background: transparent;
    color: var(--muted);
  }
  .trow .x:hover {
    color: var(--text);
  }
  .hint {
    margin: 2px 0 0;
  }
</style>
