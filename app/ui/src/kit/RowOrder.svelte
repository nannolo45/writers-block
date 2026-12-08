<script lang="ts">
  // Settings › Screens: the order of a row of screens on the phone (PLAN, section 7, "The rows"). Drag a name with
  // the mouse or a finger, or use the arrows; the preview under it shows the row at phone width, as the phone shows
  // it, swiping from the first screen to the last.
  let { names, order, onchange }: { names: Record<string, string>; order: string[]; onchange: (o: string[]) => void } = $props();

  let dragging: string | null = $state(null);
  let over = $state(-1);
  let box: HTMLDivElement;

  function move(id: string, to: number) {
    const rest = order.filter((x) => x !== id);
    const at = Math.max(0, Math.min(rest.length, to));
    onchange([...rest.slice(0, at), id, ...rest.slice(at)]);
  }

  /** Where in the row a point falls: before the first chip whose middle is past it. */
  function slotAt(x: number, y: number): number {
    const chips = [...box.querySelectorAll<HTMLElement>(".chip:not(.lifted)")];
    for (let i = 0; i < chips.length; i++) {
      const r = chips[i].getBoundingClientRect();
      if (y < r.top - 4) return i;
      if (y <= r.bottom + 4 && x < r.left + r.width / 2) return i;
    }
    return chips.length;
  }

  function down(e: PointerEvent, id: string) {
    if ((e.target as HTMLElement).closest("button")) return;
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    const sx = e.clientX,
      sy = e.clientY;
    let moved = false;
    try {
      el.setPointerCapture(e.pointerId);
    } catch {
      /* the moves still come while the pointer is over it */
    }
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 5) return;
      moved = true;
      dragging = id;
      el.style.transform = `translate(${ev.clientX - sx}px, ${ev.clientY - sy}px)`;
      over = slotAt(ev.clientX, ev.clientY);
    };
    const up = () => {
      el.removeEventListener("pointermove", mv);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      el.style.transform = "";
      if (moved && over >= 0) move(id, over);
      dragging = null;
      over = -1;
    };
    el.addEventListener("pointermove", mv);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }
</script>

<div class="order" bind:this={box} data-no-swipe role="list">
  {#each order as id, i (id)}
    {#if dragging && over === i}<span class="slot"></span>{/if}
    <div class="chip" class:lifted={dragging === id} onpointerdown={(e) => down(e, id)} role="listitem">
      <button class="arrow" disabled={i === 0} onclick={() => move(id, i - 1)} aria-label="Move {names[id]} left">‹</button>
      <span class="label">{names[id] ?? id}</span>
      <button class="arrow" disabled={i === order.length - 1} onclick={() => move(id, i + 1)} aria-label="Move {names[id]} right">›</button>
    </div>
  {/each}
  {#if dragging && over === order.length}<span class="slot"></span>{/if}
</div>
<div class="preview" aria-label="Preview at phone width">
  <div class="phone">
    <div class="names">
      {#each order as id, i (id)}<span class:on={i === 0}>{names[id] ?? id}</span>{/each}
    </div>
    <div class="screen muted">{names[order[0]] ?? ""} · swipe left for {names[order[1]] ?? ""}</div>
  </div>
</div>

<style>
  .order {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: center;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    height: var(--btn);
    padding: 0 2px;
    border: 1px solid var(--line);
    border-radius: var(--pill);
    background: var(--paper);
    cursor: grab;
    touch-action: none;
    user-select: none;
  }
  .chip.lifted {
    position: relative;
    z-index: 2;
    box-shadow: 0 6px 16px rgb(0 0 0 / 0.2);
    cursor: grabbing;
  }
  .label {
    padding: 0 4px;
    font-size: 13px;
  }
  .arrow {
    height: calc(var(--btn) - 8px);
    min-width: calc(var(--btn) - 8px);
    padding: 0;
    border: 0;
    border-radius: var(--pill);
    background: transparent;
    color: var(--muted);
  }
  .slot {
    width: 3px;
    height: var(--btn);
    border-radius: 2px;
    background: var(--accent);
  }
  .preview {
    margin-top: 8px;
  }
  .phone {
    width: min(390px, 100%);
    border: 1px solid var(--line);
    border-radius: 12px;
    overflow: hidden;
    background: var(--bg);
  }
  .names {
    display: flex;
    gap: 2px;
    padding: 3px 8px;
    background: var(--bg-2);
    border-bottom: 1px solid var(--line);
    overflow: hidden;
    white-space: nowrap;
  }
  .names span {
    flex: none;
    padding: 3px 10px;
    border-radius: var(--pill);
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .names span.on {
    background: var(--accent-soft);
    color: var(--text);
  }
  .screen {
    padding: 14px 12px;
    font-size: 12px;
  }
</style>
