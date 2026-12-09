<script lang="ts" module>
  export interface MenuItem {
    label: string;
    run: () => void;
    danger?: boolean;
    /** The shortcut, shown at the right ("Ctrl+Shift+F"). */
    keys?: string;
    /** A tick before the name (a mode that is on). */
    on?: boolean;
    /** A thin line before this item: the start of a group. */
    sep?: boolean;
    disabled?: boolean;
    /** 0.27.1: an icon before the name (drawn in the look's own icon set). */
    icon?: string;
  }
  let downOnVeil = false;
</script>

<script lang="ts">
  // One menu for the whole app: beside the pointer on the laptop, a sheet from the bottom on the phone. Groups are
  // separated by a thin line, the shortcut sits beside each item (APP_DESIGN, section 5.3). ↑ ↓ move, Enter picks.
  import { onMount, tick } from "svelte";
  import { icon as ico } from "./icon";

  let { items, x = 0, y = 0, width = 0, title = "", onclose, top: topSlot }: { items: MenuItem[]; x?: number; y?: number; width?: number; title?: string; onclose: () => void; top?: import("svelte").Snippet } = $props();
  const phone = document.body.classList.contains("is-mobile");
  let el: HTMLDivElement | undefined = $state();
  // 0.27.3: the long press that opened the menu goes on, and the phone then sends its own "contextmenu" to whatever is
  // under the finger: the veil. That closed the menu at once (his "long press works only the first time"). Only a
  // right-click well after opening, outside the menu, closes it now.
  const openedAt = Date.now();
  let left = $state(0);
  let top = $state(0);

  $effect(() => {
    if (!el || phone) return;
    // Kept inside the window.
    const r = el.getBoundingClientRect();
    left = Math.max(4, Math.min(x, window.innerWidth - r.width - 4));
    top = Math.max(4, Math.min(y, window.innerHeight - r.height - 4));
  });

  onMount(async () => {
    await tick();
    if (!phone && !topSlot) el?.focus();
  });

  function pick(i: MenuItem) {
    if (i.disabled) return;
    onclose();
    i.run();
  }

  function key(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onclose();
      return;
    }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    const all = [...(el?.querySelectorAll<HTMLButtonElement>("button[role=menuitem]:not(:disabled)") ?? [])];
    if (!all.length) return;
    e.preventDefault();
    const i = all.indexOf(document.activeElement as HTMLButtonElement);
    const j = i < 0 ? (e.key === "ArrowDown" ? 0 : all.length - 1) : (i + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length;
    all[j].focus();
  }
</script>

<svelte:window onkeydown={key} />

<!-- 0.26.2: the finger lifted after a long press sends a click to the veil that just appeared; only a press that
     starts on the veil closes the menu -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="veil" class:phone onpointerdown={(e) => (downOnVeil = e.target === e.currentTarget)} onclick={(e) => { if (downOnVeil && e.target === e.currentTarget) onclose(); downOnVeil = false; }} oncontextmenu={(e) => { e.preventDefault(); if (e.target === e.currentTarget && (e as unknown as PointerEvent).pointerType !== "touch" && Date.now() - openedAt > 700) onclose(); }}>
  <div class="menu" role="menu" tabindex="-1" aria-label={title || "Menu"} bind:this={el} style={phone ? "" : `left:${left}px;top:${top}px${width ? `;width:${width}px;min-width:0` : ""}`} onclick={(e) => e.stopPropagation()}>
    {#if title}<div class="head">{title}</div>{/if}
    {#if topSlot}{@render topSlot()}{/if}
    {#each items as i, n (n)}
      {#if i.sep && n > 0}<div class="sep" role="separator"></div>{/if}
      <button role="menuitem" class:danger={i.danger} disabled={i.disabled} onclick={() => pick(i)}>
        <span class="tick" aria-hidden="true">{i.on ? "✓" : ""}</span>
        {#if i.icon}<span class="mico" aria-hidden="true" use:ico={[i.icon, 16]}></span>{/if}
        <span class="lbl">{i.label}</span>
        {#if i.keys && !phone}<span class="keys">{i.keys}</span>{/if}
      </button>
    {/each}
    {#if phone}<button class="cancel" role="menuitem" onclick={onclose}>Cancel</button>{/if}
  </div>
</div>

<style>
  .veil {
    position: fixed;
    inset: 0;
    z-index: 50;
  }
  .veil.phone {
    background: rgb(0 0 0 / 0.25);
    display: flex;
    align-items: flex-end;
  }
  .menu {
    position: fixed;
    min-width: 210px;
    max-width: min(380px, 94vw);
    max-height: calc(100vh - 8px);
    overflow-y: auto;
    padding: 4px;
    background: var(--raised, var(--paper));
    border: 1px solid var(--line);
    border-radius: var(--radius);
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.14);
    display: flex;
    flex-direction: column;
    outline: none;
  }
  .phone .menu {
    position: static;
    width: 100%;
    max-width: none;
    max-height: 80vh;
    border-radius: 14px 14px 0 0;
    padding: 6px 8px calc(8px + env(safe-area-inset-bottom));
  }
  .head {
    padding: 8px 10px 6px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .mico {
    flex: none;
    display: flex;
    color: var(--muted);
  }
  .sep {
    height: 1px;
    background: var(--line);
    margin: 4px 6px;
    flex: none;
  }
  button {
    flex: none;
    display: flex;
    align-items: center;
    gap: 6px;
    border: 0;
    background: transparent;
    text-align: left;
    border-radius: 6px;
    padding: 0 10px 0 4px;
  }
  button:hover:not(:disabled),
  button:focus-visible {
    background: var(--bg-2);
    outline: none;
  }
  .tick {
    width: 14px;
    flex: none;
    text-align: center;
    color: var(--accent-ink);
    font-size: 12px;
  }
  .lbl {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .keys {
    flex: none;
    color: var(--muted);
    font-size: 11.5px;
    padding-left: 16px;
  }
  .danger {
    color: var(--bad);
  }
  .cancel {
    margin-top: 4px;
    justify-content: center;
    border-top: 1px solid var(--line);
    border-radius: 0;
  }
</style>
