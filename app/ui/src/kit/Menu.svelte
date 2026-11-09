<script lang="ts" module>
  export interface MenuItem {
    label: string;
    run: () => void;
    danger?: boolean;
  }
</script>

<script lang="ts">
  // One menu for the whole app: beside the pointer on the laptop, a sheet from the bottom on the phone.
  let { items, x = 0, y = 0, title = "", onclose }: { items: MenuItem[]; x?: number; y?: number; title?: string; onclose: () => void } = $props();
  const phone = document.body.classList.contains("is-mobile");
  let el: HTMLDivElement | undefined = $state();
  let left = $state(0);
  let top = $state(0);

  $effect(() => {
    if (!el || phone) return;
    // Kept inside the window.
    const r = el.getBoundingClientRect();
    left = Math.max(4, Math.min(x, window.innerWidth - r.width - 4));
    top = Math.max(4, Math.min(y, window.innerHeight - r.height - 4));
  });

  function pick(i: MenuItem) {
    onclose();
    i.run();
  }

  function key(e: KeyboardEvent) {
    if (e.key === "Escape") onclose();
  }
</script>

<svelte:window onkeydown={key} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="veil" class:phone onclick={onclose} oncontextmenu={(e) => { e.preventDefault(); onclose(); }}>
  <div class="menu" role="menu" tabindex="-1" bind:this={el} style={phone ? "" : `left:${left}px;top:${top}px`} onclick={(e) => e.stopPropagation()}>
    {#if title}<div class="head">{title}</div>{/if}
    {#each items as i}
      <button role="menuitem" class:danger={i.danger} onclick={() => pick(i)}>{i.label}</button>
    {/each}
    {#if phone}<button class="cancel" onclick={onclose}>Cancel</button>{/if}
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
    min-width: 190px;
    padding: 4px;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    box-shadow: 0 6px 24px rgb(0 0 0 / 0.14);
    display: flex;
    flex-direction: column;
  }
  .phone .menu {
    position: static;
    width: 100%;
    border-radius: 14px 14px 0 0;
    padding: 6px 8px calc(8px + env(safe-area-inset-bottom));
  }
  .head {
    padding: 8px 10px 6px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  button {
    border: 0;
    background: transparent;
    text-align: left;
    border-radius: 6px;
  }
  button:hover {
    background: var(--bg-2);
  }
  .danger {
    color: var(--bad);
  }
  .cancel {
    margin-top: 4px;
    text-align: center;
    border-top: 1px solid var(--line);
    border-radius: 0;
  }
</style>
