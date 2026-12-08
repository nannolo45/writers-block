<script lang="ts">
  // The Note Board (APP_DESIGN 5.7, decision 4: Pin to the board puts a note on the Library's board), rebuilt from the
  // plugin note-board 1.3.11 with its behaviour kept: the chosen notes as cards, like Google Keep, pinned ones on top;
  // drag a card (press and hold on the phone) to arrange them, onto a pinned card to pin it; tap to open; search the
  // board; + adds notes. The board is the plugin's own file (`_note-board/board.md`), so Obsidian shows the same.
  import { board as B } from "@wb/core";
  import { noteBoard } from "../state/board.svelte";
  import { titleOf } from "../state/workspace.svelte";
  import { icon } from "../kit/icon";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import Switcher from "../kit/Switcher.svelte";

  let { onopen }: { onopen: (path: string) => void } = $props();
  const phone = document.body.classList.contains("is-mobile");
  let q = $state("");
  let picking = $state(false);
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  let width = $state(800);
  /** While dragging: the order and pins being tried, before they are kept. */
  type Trial = { files: string[]; pinned: Set<string> };
  let work = $state<Trial | null>(null);
  let dragging: string | null = $state(null);
  let ghost: { path: string; x: number; y: number; w: number } | null = $state(null);

  const cols = $derived(Math.max(2, Math.floor(width / (phone ? 160 : 230))));
  const blocks = $derived(Object.fromEntries(noteBoard.files.map((f) => [f, B.cardBlocks(noteBoard.texts[f] ?? "")])));
  const shown = $derived.by(() => {
    const files = work?.files ?? noteBoard.files;
    const s = q.trim().toLowerCase();
    return files.filter((f) => !s || `${titleOf(f)}\n${noteBoard.texts[f] ?? ""}`.toLowerCase().includes(s));
  });
  const pinSet = $derived(work?.pinned ?? new Set(noteBoard.pinned));
  /** Cards into columns: each to the shortest so far, by an estimate of its height (the plugin measures). */
  function columns(list: string[]): string[][] {
    const out = Array.from({ length: cols }, () => [] as string[]);
    const h = Array(cols).fill(0);
    for (const f of list) {
      const bl = blocks[f] ?? [];
      const est = 56 + Math.min(220, bl.reduce((n, b) => n + 18 * Math.max(1, Math.ceil(b.text.length / (phone ? 22 : 32))), 0));
      let i = 0;
      for (let k = 1; k < cols; k++) if (h[k] < h[i]) i = k;
      out[i].push(f);
      h[i] += est + 8;
    }
    return out;
  }
  const pinned = $derived(shown.filter((f) => pinSet.has(f)));
  const others = $derived(shown.filter((f) => !pinSet.has(f)));

  function cardMenu(e: MouseEvent, path: string) {
    e.preventDefault();
    e.stopPropagation();
    const on = noteBoard.isPinned(path);
    menu = {
      title: titleOf(path),
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: "Open", run: () => onopen(path) },
        { label: on ? "Unpin" : "Pin", run: () => noteBoard.togglePin(path) },
        { label: "Remove from the board", sep: true, run: () => noteBoard.remove([path]) },
      ],
    };
  }

  // ── dragging cards around (the plugin's: a mouse drags at once, a finger after holding 0.38 s) ──
  /** When the last drag ended: the click that follows it is not a tap. */
  let dragEnded = 0;
  let lastPointer = "mouse";
  function down(e: PointerEvent, path: string) {
    lastPointer = e.pointerType;
    dragEnded = 0; // a new press: its click is a tap
    if (q || (e.target as HTMLElement).closest(".cbtn")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const card = e.currentTarget as HTMLElement;
    let sx = e.clientX,
      sy = e.clientY,
      ox = 0,
      oy = 0,
      lastTarget = "",
      lastBefore = false,
      started = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let scroller: ReturnType<typeof setInterval> | null = null;
    let py = sy;
    // the page scrolls while a card is held near its top or bottom edge (the plugin's)
    let pane: HTMLElement | null = card.parentElement;
    while (pane && !(pane.scrollHeight > pane.clientHeight && /auto|scroll/.test(getComputedStyle(pane).overflowY))) pane = pane.parentElement;
    const begin = () => {
      started = true;
      const r = card.getBoundingClientRect();
      ox = sx - r.left;
      oy = sy - r.top;
      work = { files: [...noteBoard.files], pinned: new Set(noteBoard.pinned) };
      dragging = path;
      ghost = { path, x: r.left, y: r.top, w: r.width };
      if (pane) {
        const box = pane;
        scroller = setInterval(() => {
          const b = box.getBoundingClientRect();
          if (py < b.top + 56) box.scrollTop -= 12;
          else if (py > b.bottom - 56) box.scrollTop += 12;
        }, 30);
      }
      try {
        navigator.vibrate?.(12);
      } catch {
        /* not there */
      }
    };
    const move = (ev: PointerEvent) => {
      py = ev.clientY;
      if (!started) {
        const d = Math.hypot(ev.clientX - sx, ev.clientY - sy);
        if (ev.pointerType === "mouse" ? d > 6 : d > 10) {
          if (ev.pointerType === "mouse") {
            sx = ev.clientX;
            sy = ev.clientY;
            begin();
          } else return stop(); // a finger that moves first is scrolling
        }
        if (!started) return;
      }
      ev.preventDefault();
      ghost = { path, x: ev.clientX - ox, y: ev.clientY - oy, w: ghost?.w ?? 200 };
      const over = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>(".nbcard");
      const tp = over?.dataset.path;
      if (!over || !tp || tp === path || !work) return;
      const r = over.getBoundingClientRect();
      const before = ev.clientY < r.top + r.height / 2;
      if (tp === lastTarget && before === lastBefore) return;
      lastTarget = tp;
      lastBefore = before;
      const files = work.files.filter((x) => x !== path);
      files.splice(files.indexOf(tp) + (before ? 0 : 1), 0, path);
      const pins = new Set(work.pinned);
      if (pins.has(tp)) pins.add(path);
      else pins.delete(path);
      work = { files, pinned: pins };
    };
    const stop = () => {
      if (timer) clearTimeout(timer);
      if (scroller) clearInterval(scroller);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
    };
    const up = () => {
      stop();
      const w = work;
      if (started) {
        dragEnded = Date.now();
        if (w) noteBoard.arrange(w.files, w.files.filter((x) => w.pinned.has(x)));
      }
      work = null;
      dragging = null;
      ghost = null;
    };
    const cancel = () => {
      stop();
      work = null;
      dragging = null;
      ghost = null;
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    if (e.pointerType !== "mouse") timer = setTimeout(begin, 380);
    else e.preventDefault(); // no text selected around the card while dragging it
  }
  function tap(path: string) {
    if (Date.now() - dragEnded < 400) return;
    onopen(path);
  }
</script>

{#snippet card(path: string)}
  {@const on = pinSet.has(path)}
  {@const bl = blocks[path] ?? []}
  <!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
  <div
    class="nbcard"
    class:pinned={on}
    class:drag={dragging === path}
    data-path={path}
    role="button"
    tabindex="0"
    aria-label={titleOf(path)}
    onclick={() => tap(path)}
    onkeydown={(e) => {
      if (e.key === "Enter" && e.target === e.currentTarget) onopen(path);
    }}
    onpointerdown={(e) => down(e, path)}
    oncontextmenu={(e) => {
      if (lastPointer === "mouse") cardMenu(e, path);
      else e.preventDefault();
    }}
  >
    <div class="chead">
      <strong class="ctitle">{titleOf(path)}</strong>
      <button class="cbtn" class:on aria-label={on ? "Unpin" : "Pin"} title={on ? "Unpin" : "Pin"} onclick={(e) => { e.stopPropagation(); noteBoard.togglePin(path); }}><span use:icon={on ? "pin-off" : "pin"}></span></button>
      <button class="cbtn" aria-label="More" onclick={(e) => cardMenu(e, path)}><span use:icon={"more-vertical"}></span></button>
    </div>
    <div class="ctext">
      {#each bl as b, i (i)}
        {#if b.kind === "h"}<p class="h">{b.text}</p>
        {:else if b.kind === "task"}<p class="li" style="padding-left:{(b.depth ?? 0) * 12}px"><span class="box" class:done={b.done}>{b.done ? "☑" : "☐"}</span> <span class:struck={b.done}>{b.text}</span></p>
        {:else if b.kind === "li"}<p class="li" style="padding-left:{(b.depth ?? 0) * 12}px">• {b.text}</p>
        {:else if b.kind === "quote"}<p class="quote">{b.text}</p>
        {:else}<p>{b.text}</p>{/if}
      {:else}
        <p class="empty">{noteBoard.texts[path] === undefined ? "…" : "Empty note"}</p>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet grid(list: string[])}
  <div class="grid">
    {#each columns(list) as col, i (i)}
      <div class="col">
        {#each col as path (path)}{@render card(path)}{/each}
      </div>
    {/each}
  </div>
{/snippet}

<section class="nboard" aria-label="Note Board" bind:clientWidth={width} data-no-swipe-x>
  <div class="bar">
    <h2>Note Board <span class="muted small">{noteBoard.files.length || ""}</span></h2>
    {#if noteBoard.files.length}
      <label class="search">
        <span use:icon={"search"}></span>
        <input type="search" bind:value={q} placeholder="Search the board" aria-label="Search the board" />
        {#if q}<button class="cbtn" aria-label="Clear" onclick={() => (q = "")}><span use:icon={"x"}></span></button>{/if}
      </label>
    {/if}
    <button class="add" aria-label="Add notes to the board" title="Add notes" onclick={() => (picking = true)}><span use:icon={"plus"}></span></button>
  </div>
  {#if !shown.length}
    <p class="muted hint">
      {q ? "Nothing on the board matches." : phone ? "Notes you want at hand, as cards. Tap + to add notes, or long-press a note or folder in Files and choose “Add to Note Board”." : "Notes you want at hand, as cards. Click + to add notes, or choose “Add to Note Board” from a note's ⋯ menu or a note or folder in Files."}
    </p>
  {:else}
    {#if pinned.length}
      <p class="label">Pinned</p>
      {@render grid(pinned)}
      {#if others.length}<p class="label">Others</p>{/if}
    {/if}
    {#if others.length}{@render grid(others)}{/if}
  {/if}
</section>

{#if ghost}
  <div class="nbcard ghost" style="left:{ghost.x}px;top:{ghost.y}px;width:{ghost.w}px">
    <div class="chead"><strong class="ctitle">{titleOf(ghost.path)}</strong></div>
  </div>
{/if}
{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}
{#if picking}
  <Switcher placeholder="Add a note to the board…" skip={noteBoard.files} onpick={(p) => noteBoard.addOne(p)} onclose={() => (picking = false)} />
{/if}

<style>
  .nboard {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .bar {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .bar h2 {
    flex: 1;
    margin: 0;
    font-family: var(--title-font);
    font-size: 17px;
    font-weight: 600;
    white-space: nowrap;
  }
  .search {
    flex: 0 1 260px;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    height: 34px;
    padding: 0 6px 0 12px;
    border-radius: 17px;
    background: var(--bg-2, var(--accent-soft));
    color: var(--muted);
  }
  .search input {
    flex: 1;
    min-width: 0;
    border: 0;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 13px;
    outline: none;
    height: 100%;
  }
  .add {
    flex: none;
    width: 34px;
    height: 34px;
    min-height: 34px;
    padding: 0;
    border: 0;
    border-radius: 17px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: var(--accent);
    color: var(--on-accent, #fff);
  }
  .label {
    margin: 4px 2px 0;
    font-size: 11.5px;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .hint {
    margin: 0;
    font-size: 13px;
  }
  .small {
    font-size: 12px;
  }
  .grid {
    display: flex;
    gap: 8px;
    align-items: flex-start;
  }
  .col {
    flex: 1 1 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .nbcard {
    position: relative;
    border: 1px solid var(--line);
    border-radius: var(--radius-card, 14px);
    background: var(--raised);
    box-shadow: var(--shadow);
    padding: 10px 12px 8px;
    cursor: pointer;
    overflow: hidden;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
    -webkit-touch-callout: none;
    color: var(--text);
  }
  .nbcard:hover {
    border-color: color-mix(in srgb, var(--accent) 50%, var(--line));
  }
  .nbcard.pinned {
    border-color: var(--accent);
  }
  .nbcard.drag {
    opacity: 0.25;
  }
  .nbcard.ghost {
    position: fixed;
    z-index: 80;
    pointer-events: none;
    opacity: 0.92;
    box-shadow: 0 10px 28px rgb(0 0 0 / 0.35);
    transform: rotate(1.5deg);
  }
  .chead {
    display: flex;
    align-items: flex-start;
    gap: 2px;
  }
  .ctitle {
    flex: 1;
    min-width: 0;
    font-family: var(--title-font);
    font-weight: 600;
    font-size: 14.5px;
    line-height: 1.3;
    padding: 2px 0 6px;
    overflow: hidden;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
  }
  .cbtn {
    flex: none;
    width: 26px;
    height: 26px;
    min-height: 26px;
    padding: 0;
    margin-top: -2px;
    border: 0;
    border-radius: 13px;
    background: transparent;
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
    opacity: 0.75;
  }
  .cbtn:hover {
    background: var(--accent-soft);
    opacity: 1;
  }
  .cbtn.on {
    color: var(--accent-ink);
    opacity: 1;
  }
  :global(body.is-mobile) .cbtn {
    width: 32px;
    height: 32px;
    border-radius: 16px;
  }
  .ctext {
    max-height: 220px;
    overflow: hidden;
    font-size: 13px;
    line-height: 1.45;
    pointer-events: none;
    -webkit-mask-image: linear-gradient(#000 82%, transparent);
    mask-image: linear-gradient(#000 82%, transparent);
  }
  .ctext p {
    margin: 0 0 0.45em;
  }
  .ctext .h {
    font-weight: 600;
  }
  .ctext .li {
    margin-bottom: 0.15em;
  }
  .ctext .quote {
    border-left: 3px solid var(--line);
    padding-left: 8px;
    color: var(--muted);
  }
  .struck {
    text-decoration: line-through;
    color: var(--muted);
  }
  .empty {
    color: var(--muted);
    font-style: italic;
  }
</style>
