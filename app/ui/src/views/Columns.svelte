<script lang="ts">
  // A free board in columns (APP_DESIGN 5.5, Phase 6B): a note in the Kanban plugin's Markdown (core/kanban) shown as
  // columns of cards, so the boards he made with Obsidian's Kanban open here as they are, and the plugin reads back
  // what is changed here. Cards are dragged within a column or to another (mouse: press and drag; phone: press and
  // hold, then drag), written in place, ticked done, archived; a card's [[links]] open their notes. Columns are added,
  // renamed, moved and deleted from their menus. The note stays a note: Show as text gives the editor back.
  import { onMount, onDestroy, tick, untrack } from "svelte";
  import { kanban as K } from "@wb/core";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { boards } from "../state/kanban.svelte";
  import { links } from "../state/links.svelte";
  import { icon } from "../kit/icon";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";

  let { path }: { path: string } = $props();
  const phone = document.body.classList.contains("is-mobile");

  let board = $state<K.KanbanBoard | null>(null);
  let editing = $state<{ lane: number; card: number } | null>(null);
  let draft = $state("");
  let adding = $state<number | null>(null);
  let laneEdit = $state<number | null>(null);
  let laneDraft = $state("");
  let showArchive = $state(false);
  let menu = $state<{ items: MenuItem[]; x: number; y: number; title?: string } | null>(null);
  /** A card being dragged, where it would land, and its ghost under the pointer. */
  let drag = $state<{ lane: number; card: number; to: { lane: number; card: number } | null; x: number; y: number; w: number; text: string } | null>(null);
  let wrap: HTMLDivElement | undefined = $state();

  const readOnly = $derived(!!board?.loose.length);

  async function read() {
    const s = await ws.session(path);
    show(s.text);
  }
  function show(text: string) {
    board = K.parseKanban(text);
  }
  /** Writes the board into the note (its session saves it, and the editor's text follows). */
  async function write() {
    if (!board || readOnly) return;
    const text = K.writeKanban(board);
    const s = await ws.session(path);
    if (s.text === text) return;
    s.edit(text);
    ws.hooks.reloaded(path, text);
    boards.wrote(path, text);
  }
  const outside = (p: string, text: string) => {
    if (p === path && !drag && !editing) show(text);
  };
  onMount(() => {
    void read();
    ws.reloadFollowers.add(outside);
  });
  onDestroy(() => ws.reloadFollowers.delete(outside));
  let shown = untrack(() => path);
  $effect(() => {
    const p = path;
    untrack(() => {
      if (p !== shown) {
        shown = p;
        editing = null;
        adding = null;
        void read();
      }
    });
  });

  // ── changes ─────────────────────────────────────────────────────────────────────────────────────────────────
  function focusNow(el: HTMLTextAreaElement | HTMLInputElement) {
    requestAnimationFrame(() => {
      el.focus();
      el.select?.();
    });
  }
  function startEdit(lane: number, card: number) {
    if (readOnly) return;
    editing = { lane, card };
    draft = board!.lanes[lane].cards[card].text;
  }
  function endEdit() {
    const e = editing;
    editing = null;
    if (!e || !board) return;
    const c = board.lanes[e.lane]?.cards[e.card];
    if (!c) return;
    const t = draft.trim();
    if (!t) board.lanes[e.lane].cards.splice(e.card, 1);
    else if (t !== c.text) c.text = t;
    else return;
    void write();
  }
  function addCard(lane: number) {
    const t = draft.trim();
    if (t && board) {
      board.lanes[lane].cards.push({ check: board.lanes[lane].complete ? "x" : " ", text: t });
      void write();
    }
    draft = "";
  }
  function cardKey(e: KeyboardEvent, done: () => void, cancel: () => void) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      done();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancel();
    }
  }
  function toggleDone(lane: number, card: number) {
    if (readOnly || !board) return;
    const c = board.lanes[lane].cards[card];
    c.check = c.check === " " ? "x" : " ";
    void write();
  }
  function addLane() {
    if (!board || readOnly) return;
    board.lanes.push({ title: "New column", complete: false, cards: [] });
    void write();
    laneEdit = board.lanes.length - 1;
    laneDraft = "New column";
    void tick().then(() => wrap?.scrollTo({ left: wrap.scrollWidth, behavior: "smooth" }));
  }
  function endLane() {
    const i = laneEdit;
    laneEdit = null;
    if (i === null || !board) return;
    const t = laneDraft.trim();
    if (t && t !== board.lanes[i].title) {
      board.lanes[i].title = t;
      void write();
    }
  }

  function cardMenu(e: MouseEvent, lane: number, card: number) {
    e.preventDefault();
    if (readOnly || !board) return;
    const c = board.lanes[lane].cards[card];
    const others = board.lanes.map((l, i) => ({ l, i })).filter((x) => x.i !== lane);
    menu = {
      title: c.text.split("\n")[0].slice(0, 60),
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: "Edit", run: () => startEdit(lane, card) },
        { label: c.check === " " ? "Mark done" : "Mark not done", run: () => toggleDone(lane, card) },
        ...others.map((o, k) => ({ label: `Move to “${o.l.title}”`, sep: k === 0, run: () => (K.moveCard(board!, { lane, card }, { lane: o.i, card: o.l.cards.length }), void write()) })),
        { label: "Archive", sep: true, run: () => (board!.archive.push(...board!.lanes[lane].cards.splice(card, 1)), void write()) },
        { label: "Delete", danger: true, run: () => (board!.lanes[lane].cards.splice(card, 1), void write()) },
      ],
    };
  }
  function laneMenu(e: MouseEvent, i: number) {
    e.preventDefault();
    if (readOnly || !board) return;
    const l = board.lanes[i];
    const n = l.cards.length;
    menu = {
      title: l.title,
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: "Rename", run: () => ((laneEdit = i), (laneDraft = l.title)) },
        { label: "Cards here are done", on: l.complete, run: () => ((l.complete = !l.complete), void write()) },
        { label: "Move left", disabled: i === 0, sep: true, run: () => (K.moveLane(board!, i, i - 1), void write()) },
        { label: "Move right", disabled: i === board.lanes.length - 1, run: () => (K.moveLane(board!, i, i + 2), void write()) },
        ...(n ? [{ label: `Archive its ${n === 1 ? "card" : `${n} cards`}`, sep: true, run: () => (board!.archive.push(...l.cards.splice(0)), void write()) }] : []),
        { label: n ? `Delete it with its ${n === 1 ? "card" : `${n} cards`}` : "Delete", danger: true, sep: !n, run: () => (board!.lanes.splice(i, 1), void write()) },
      ],
    };
  }
  function archiveMenu(e: MouseEvent, k: number) {
    e.preventDefault();
    if (readOnly || !board || !board.lanes.length) return;
    menu = {
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: `Back to “${board.lanes[0].title}”`, run: () => (board!.lanes[0].cards.push(...board!.archive.splice(k, 1)), void write()) },
        { label: "Delete", danger: true, run: () => (board!.archive.splice(k, 1), void write()) },
      ],
    };
  }

  // ── dragging cards ──────────────────────────────────────────────────────────────────────────────────────────
  let press: { lane: number; card: number; x: number; y: number; id: number; touch: boolean; timer: ReturnType<typeof setTimeout> | null; el: HTMLElement } | null = null;
  function down(e: PointerEvent, lane: number, card: number) {
    if (readOnly || e.button !== 0 || editing) return;
    if ((e.target as Element).closest("button, a, input, textarea, .link")) return;
    const el = e.currentTarget as HTMLElement;
    press = { lane, card, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType !== "mouse", timer: null, el };
    if (press.touch) press.timer = setTimeout(() => begin(e.clientX, e.clientY), 350);
  }
  function begin(x: number, y: number) {
    if (!press || !board) return;
    const r = press.el.getBoundingClientRect();
    drag = { lane: press.lane, card: press.card, to: { lane: press.lane, card: press.card }, x, y, w: r.width, text: board.lanes[press.lane].cards[press.card].text };
    navigator.vibrate?.(15);
  }
  function move(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return;
    if (!drag) {
      const far = Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6;
      if (press.touch) {
        // a finger moving before the hold: the page scrolls
        if (far) cancel();
        return;
      }
      if (!far) return;
      begin(e.clientX, e.clientY);
    }
    e.preventDefault();
    drag!.x = e.clientX;
    drag!.y = e.clientY;
    drag!.to = target(e.clientX, e.clientY);
    // near the edges the columns scroll along
    if (wrap) {
      const r = wrap.getBoundingClientRect();
      if (e.clientX < r.left + 40) wrap.scrollLeft -= 12;
      else if (e.clientX > r.right - 40) wrap.scrollLeft += 12;
    }
  }
  function target(x: number, y: number): { lane: number; card: number } | null {
    const lanes = [...(wrap?.querySelectorAll<HTMLElement>(".lane[data-lane]") ?? [])];
    const lane = lanes.find((l) => {
      const r = l.getBoundingClientRect();
      return x >= r.left && x <= r.right;
    });
    if (!lane) return null;
    const li = Number(lane.dataset.lane);
    const cards = [...lane.querySelectorAll<HTMLElement>(".card[data-card]")].filter((c) => !c.classList.contains("lifted"));
    let ci = cards.length;
    for (let k = 0; k < cards.length; k++) {
      const r = cards[k].getBoundingClientRect();
      if (y < r.top + r.height / 2) {
        ci = k;
        break;
      }
    }
    // indexes among all cards (the lifted one counted)
    const real = ci < cards.length ? Number(cards[ci].dataset.card) : board!.lanes[li].cards.length;
    return { lane: li, card: real };
  }
  function up(e: PointerEvent) {
    if (!press || e.pointerId !== press.id) return;
    if (drag && drag.to && board) {
      const to = drag.to;
      if (to.lane !== drag.lane || (to.card !== drag.card && to.card !== drag.card + 1)) {
        K.moveCard(board, { lane: drag.lane, card: drag.card }, to);
        void write();
      }
    }
    cancel();
  }
  function cancel() {
    if (press?.timer) clearTimeout(press.timer);
    press = null;
    drag = null;
  }
  // a hold on the phone: the page must not scroll while a card is carried
  function touchMove(e: TouchEvent) {
    if (drag) e.preventDefault();
  }

  /** A card's text in pieces: plain words, and [[links]] to tap. */
  function pieces(t: string): { text: string; link?: string }[] {
    const out: { text: string; link?: string }[] = [];
    let at = 0;
    for (const m of t.matchAll(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g)) {
      if (m.index! > at) out.push({ text: t.slice(at, m.index) });
      out.push({ text: m[2] ?? m[1].replace(/#.*$/, "").split("/").pop()!, link: m[1] });
      at = m.index! + m[0].length;
    }
    if (at < t.length) out.push({ text: t.slice(at) });
    return out;
  }
  const clean = (s: string) => s.replace(/\s\^[\w-]+$/, "");
</script>

<svelte:window onpointermove={move} onpointerup={up} onpointercancel={cancel} />

<div class="columns-view" class:phone>
  <div class="kbar">
    <span class="kico" use:icon={"kanban"}></span>
    <strong class="grow kname">{phone ? "" : titleOf(path)}</strong>
    {#if !readOnly}<button class="ghost" onclick={addLane} title="Add a column"><span use:icon={"plus"}></span>{#if !phone}<span>Column</span>{/if}</button>{/if}
    {#if board?.archive.length}<button class="ghost" class:on={showArchive} onclick={() => (showArchive = !showArchive)} title="Cards put away">Archive {board.archive.length}</button>{/if}
    <button class="ghost" onclick={() => boards.toggle(path)} title="The board as the note's text">Show as text</button>
  </div>
  {#if readOnly}
    <p class="loose muted">Some lines of this note are not cards (“{board!.loose[0].slice(0, 60)}”), so the board is shown but not changed here, or they would be lost. Show as text to change it.</p>
  {/if}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="lanes" bind:this={wrap} ontouchmove={touchMove}>
    {#if board}
      {#each board.lanes as lane, li (li)}
        <section class="lane" data-lane={li} class:target={drag?.to?.lane === li} aria-label={lane.title}>
          <header class="lhead" oncontextmenu={(e) => laneMenu(e, li)}>
            {#if laneEdit === li}
              <input class="ltitle-in" bind:value={laneDraft} use:focusNow onblur={endLane} onkeydown={(e) => cardKey(e, endLane, () => (laneEdit = null))} aria-label="The column's name" />
            {:else}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <strong class="ltitle grow" ondblclick={() => !readOnly && ((laneEdit = li), (laneDraft = lane.title))}>{lane.title}</strong>
              <span class="muted small">{lane.cards.length}</span>
              {#if !readOnly}<button class="ghost small" onclick={(e) => laneMenu(e, li)} aria-label="Column {lane.title}: more">⋯</button>{/if}
            {/if}
          </header>
          <div class="cards">
            {#each lane.cards as c, ci (ci)}
              {#if drag?.to && drag.to.lane === li && drag.to.card === ci && !(drag.lane === li && (drag.card === ci || drag.card === ci - 1))}<div class="slot"></div>{/if}
              {#if editing && editing.lane === li && editing.card === ci}
                <textarea class="cedit" bind:value={draft} use:focusNow onblur={endEdit} onkeydown={(e) => cardKey(e, endEdit, () => (editing = null))} aria-label="The card's text"></textarea>
              {:else}
                <!-- svelte-ignore a11y_no_static_element_interactions -->
                <div class="card" class:done={c.check !== " "} class:lifted={drag?.lane === li && drag.card === ci} data-card={ci} onpointerdown={(e) => down(e, li, ci)} oncontextmenu={(e) => cardMenu(e, li, ci)} ondblclick={() => startEdit(li, ci)}>
                  <button class="box" onclick={() => toggleDone(li, ci)} aria-label={c.check === " " ? "Mark done" : "Mark not done"} disabled={readOnly}>{c.check === " " ? "" : "✓"}</button>
                  <div class="ctext">
                    {#each clean(c.text).split("\n") as line, k (k)}
                      <p>{#each pieces(line) as p, j (j)}{#if p.link}<button class="link" onclick={() => void links.open(p.link!, path, !phone)}>{p.text}</button>{:else}{p.text}{/if}{/each}</p>
                    {/each}
                  </div>
                  {#if phone && !readOnly}<button class="ghost small more" onclick={(e) => cardMenu(e, li, ci)} aria-label="Card: more">⋯</button>{/if}
                </div>
              {/if}
            {/each}
            {#if drag?.to && drag.to.lane === li && drag.to.card === lane.cards.length && !(drag.lane === li && drag.card === lane.cards.length - 1)}<div class="slot"></div>{/if}
          </div>
          {#if !readOnly}
            {#if adding === li}
              <textarea class="cedit" bind:value={draft} use:focusNow placeholder="The card's text" onblur={() => (addCard(li), (adding = null))} onkeydown={(e) => cardKey(e, () => addCard(li), () => ((draft = ""), (adding = null)))} aria-label="New card"></textarea>
            {:else}
              <button class="ghost addc" onclick={() => ((adding = li), (draft = ""))}>+ Add a card</button>
            {/if}
          {/if}
        </section>
      {/each}
      {#if showArchive}
        <section class="lane archive" aria-label="Archive">
          <header class="lhead"><strong class="ltitle grow">Archive</strong><span class="muted small">{board.archive.length}</span></header>
          <div class="cards">
            {#each board.archive as c, k (k)}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <div class="card done" oncontextmenu={(e) => archiveMenu(e, k)}>
                <div class="ctext">{#each clean(c.text).split("\n") as line, j (j)}<p>{line}</p>{/each}</div>
                {#if !readOnly}<button class="ghost small more" onclick={(e) => archiveMenu(e, k)} aria-label="Archived card: more">⋯</button>{/if}
              </div>
            {/each}
          </div>
        </section>
      {/if}
      {#if !board.lanes.length}<p class="muted empty">No columns yet. Add one with + Column.</p>{/if}
    {/if}
  </div>
</div>

{#if drag}
  <div class="ghostcard" style="left:{drag.x - 20}px;top:{drag.y - 16}px;width:{drag.w}px">{clean(drag.text).split("\n")[0]}</div>
{/if}
{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}

<style>
  .columns-view {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    background: var(--bg);
    flex: 1;
  }
  .kbar {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 6px 12px;
    border-bottom: 1px solid var(--line);
  }
  .kname {
    font-family: var(--title-font);
    font-size: 18px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .kico {
    color: var(--muted);
    display: inline-flex;
    margin-right: 4px;
  }
  .ghost {
    border: 0;
    background: transparent;
    color: var(--text);
    padding: 0 8px;
    height: 30px;
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border-radius: 8px;
    white-space: nowrap;
  }
  .ghost:hover,
  .ghost.on {
    background: var(--line);
  }
  .small {
    font-size: 12px;
  }
  .loose {
    margin: 8px 12px 0;
    font-size: 13px;
  }
  .lanes {
    flex: 1;
    min-height: 0;
    display: flex;
    gap: 12px;
    padding: 12px;
    overflow-x: auto;
    overflow-y: hidden;
    align-items: flex-start;
  }
  .lane {
    flex: none;
    width: 272px;
    max-height: 100%;
    display: flex;
    flex-direction: column;
    background: var(--bg-2);
    border-radius: var(--radius-card);
    border: 1px solid var(--line);
  }
  .phone .lane {
    width: 78vw;
  }
  .lane.target {
    border-color: var(--accent);
  }
  .lhead {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 6px 6px 12px;
  }
  .ltitle {
    font-family: var(--title-font);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .ltitle-in {
    flex: 1;
    font: inherit;
  }
  .cards {
    overflow-y: auto;
    padding: 2px 8px 4px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-height: 24px;
  }
  .card {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    padding: 8px 8px 8px 8px;
    box-shadow: var(--shadow);
    cursor: grab;
    user-select: none;
    -webkit-user-select: none;
    touch-action: pan-x pan-y;
    font-size: 14px;
    line-height: 1.4;
  }
  .card.lifted {
    opacity: 0.35;
  }
  .card.done .ctext {
    color: var(--muted);
    text-decoration: line-through;
  }
  .ctext {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .ctext p {
    margin: 0;
  }
  .box {
    flex: 0 0 18px;
    width: 18px;
    min-width: 18px;
    max-width: 18px;
    height: 18px;
    min-height: 0;
    padding: 0;
    border-radius: 5px;
    border: 1.5px solid var(--muted);
    background: transparent;
    font-size: 12px;
    line-height: 1;
    color: var(--ok);
    display: grid;
    place-items: center;
    margin-top: 1px;
  }
  .link {
    border: 0;
    background: none;
    padding: 0;
    color: var(--accent-ink);
    text-decoration: underline;
    font: inherit;
    cursor: pointer;
  }
  .more {
    height: 22px;
    padding: 0 4px;
  }
  .slot {
    height: 6px;
    border-radius: 3px;
    background: var(--accent);
  }
  .cedit {
    width: 100%;
    min-height: 64px;
    font: inherit;
    font-size: 14px;
    box-sizing: border-box;
    border-radius: var(--radius);
    padding: 8px;
  }
  .lane > .cedit {
    margin: 0 8px 8px;
    width: calc(100% - 16px);
  }
  .addc {
    margin: 2px 6px 8px;
    justify-content: flex-start;
    color: var(--muted);
  }
  .ghostcard {
    position: fixed;
    z-index: 50;
    pointer-events: none;
    background: var(--paper);
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    padding: 8px 12px;
    box-shadow: 0 8px 24px rgb(0 0 0 / 0.18);
    font-size: 14px;
    transform: rotate(-2deg);
    box-sizing: border-box;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .empty {
    padding: 24px;
  }
</style>
