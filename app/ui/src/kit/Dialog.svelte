<script lang="ts">
  // One dialog for the whole app: in the middle of the window on the laptop, a sheet from the bottom on the phone
  // (above the keyboard, scrolling inside if it is long). Esc or a tap outside closes it.
  import type { Snippet } from "svelte";

  let { title, sub = "", onclose, children, actions }: { title: string; sub?: string; onclose: () => void; children: Snippet; actions?: Snippet } = $props();
  const phone = document.body.classList.contains("is-mobile");

  function key(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation();
      onclose();
    }
  }
</script>

<svelte:window onkeydown={key} />

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="dialog-veil" class:phone onclick={onclose}>
  <div class="dialog" role="dialog" aria-label={title} aria-modal="true" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <div class="dhead">
      <strong>{title}</strong>
      {#if sub}<span class="muted">{sub}</span>{/if}
    </div>
    <div class="dbody">{@render children()}</div>
    {#if actions}<div class="dacts">{@render actions()}</div>{/if}
  </div>
</div>

<style>
  .dialog-veil {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgb(0 0 0 / 0.25);
  }
  .dialog-veil.phone {
    align-items: flex-end;
  }
  .dialog {
    width: min(440px, 94vw);
    max-height: min(640px, 90vh);
    display: flex;
    flex-direction: column;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--line);
    outline: none;
  }
  .phone .dialog {
    width: 100%;
    max-height: 88vh;
    border-radius: 14px 14px 0 0;
    padding-bottom: env(safe-area-inset-bottom);
  }
  .dhead {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 14px 16px 8px;
  }
  .dhead strong {
    font-size: 15px;
  }
  .dhead .muted {
    font-size: 13px;
  }
  .dbody {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 4px 16px 12px;
  }
  .dacts {
    display: flex;
    gap: 8px;
    justify-content: flex-end;
    flex-wrap: wrap;
    padding: 10px 16px 14px;
    border-top: 1px solid var(--line);
  }
</style>
