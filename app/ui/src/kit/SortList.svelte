<script lang="ts">
  // 0.27: one calm list to arrange things (his ask after 0.26.3: "still very chaotic"). Each row is its icon and name;
  // drag the grip to move it (finger or mouse), Alt+↑/↓ moves the focused row, and a tap opens the row's few
  // settings under it (the `edit` snippet). No dropdowns, checkboxes or arrows on the rows themselves.
  import type { Snippet } from "svelte";
  import { icon } from "./icon";

  let {
    ids,
    name,
    ico = () => "",
    dim = () => false,
    note = () => "",
    open = $bindable(null),
    onmove,
    edit,
    label = "List",
  }: {
    ids: string[];
    name: (id: string) => string;
    ico?: (id: string) => string;
    dim?: (id: string) => boolean;
    note?: (id: string) => string;
    open?: string | null;
    onmove: (id: string, to: number) => void;
    edit?: Snippet<[string, number]>;
    label?: string;
  } = $props();

  let box: HTMLDivElement;
  let dragging: string | null = $state(null);
  let over = $state(-1);

  function slotAt(y: number): number {
    const rows = [...box.querySelectorAll<HTMLElement>(":scope > .srow:not(.lifted)")];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return rows.length;
  }

  function grab(e: PointerEvent, id: string) {
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget as HTMLElement;
    const row = handle.closest(".srow") as HTMLElement;
    const sy = e.clientY;
    let moved = false;
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {
      /* moves still arrive while over it */
    }
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientY - sy) < 4) return;
      moved = true;
      dragging = id;
      open = null;
      row.style.transform = `translateY(${ev.clientY - sy}px)`;
      over = slotAt(ev.clientY);
    };
    const up = () => {
      handle.removeEventListener("pointermove", mv);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      row.style.transform = "";
      if (moved && over >= 0) {
        const from = ids.indexOf(id);
        onmove(id, over > from ? over - 1 : over);
      }
      dragging = null;
      over = -1;
    };
    handle.addEventListener("pointermove", mv);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }

  function key(e: KeyboardEvent, id: string, i: number) {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const to = i + (e.key === "ArrowUp" ? -1 : 1);
    if (to < 0 || to >= ids.length) return;
    onmove(id, to);
    const btn = e.currentTarget as HTMLElement;
    requestAnimationFrame(() => box.querySelectorAll<HTMLElement>(":scope > .srow .spick")[to]?.focus() ?? btn.focus());
  }
</script>

<div class="slist" bind:this={box} role="list" aria-label={label} data-no-swipe>
  {#each ids as id, i (id)}
    {#if dragging && over === i && ids.indexOf(dragging) !== i}<div class="slot"></div>{/if}
    <div class="srow" class:lifted={dragging === id} class:open={open === id} class:dim={dim(id)} role="listitem">
      <div class="sline">
        <span class="grip" onpointerdown={(e) => grab(e, id)} aria-hidden="true" title="Drag to move"><span use:icon={["grip-vertical", 16]}></span></span>
        <button class="spick" onclick={() => (open = open === id ? null : id)} onkeydown={(e) => key(e, id, i)} aria-expanded={edit ? open === id : undefined} title="Tap for its settings · Alt+↑/↓ moves it">
          {#if ico(id)}<span class="sic" use:icon={[ico(id), 18]}></span>{/if}
          <span class="sname">{name(id)}</span>
          {#if note(id)}<span class="snote">{note(id)}</span>{/if}
        </button>
      </div>
      {#if open === id && edit}<div class="sedit">{@render edit(id, i)}</div>{/if}
    </div>
  {/each}
  {#if dragging && over === ids.length}<div class="slot"></div>{/if}
</div>

<style>
  .slist {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .srow {
    border-radius: 10px;
    background: transparent;
    transition: background 0.12s;
  }
  .srow.open {
    background: var(--accent-soft);
  }
  .srow.lifted {
    position: relative;
    z-index: 2;
    background: var(--paper);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.22);
  }
  .srow.dim .sname,
  .srow.dim .sic {
    opacity: 0.45;
  }
  .sline {
    display: flex;
    align-items: center;
    min-height: 46px;
  }
  .grip {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 36px;
    height: 46px;
    color: var(--muted);
    opacity: 0.6;
    cursor: grab;
    touch-action: none;
  }
  .spick {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 10px;
    height: 46px;
    padding: 0 10px 0 2px;
    border: 0;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: 15px;
    text-align: left;
  }
  .sic {
    display: flex;
    color: var(--muted);
  }
  .sname {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .snote {
    flex: none;
    font-size: 12px;
    color: var(--muted);
  }
  .sedit {
    padding: 2px 12px 12px 38px;
  }
  .slot {
    height: 3px;
    margin: 1px 8px;
    border-radius: 2px;
    background: var(--accent);
  }
</style>
