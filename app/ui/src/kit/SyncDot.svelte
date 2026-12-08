<script lang="ts">
  // The sync dot (APP_DESIGN 5.1, fix 10): a dot that says how the sync stands, green when synced, pulsing while it
  // runs, red when it failed or waits for an OK. Tap: the Sync sheet. With `word`, the dot's word beside it
  // ("Synced 14:32"), as in the laptop's status line; without, a dot alone with a large tap area (the phone's
  // headers). Screen readers hear "Sync: Synced 14:32" either way.
  import { sync } from "../state/sync.svelte";
  import { ui } from "../state/ui.svelte";

  let { word = false }: { word?: boolean } = $props();
</script>

{#if sync.dot}
  <button class="syncdot" class:word onclick={() => (ui.syncSheet = true)} aria-label="Sync: {sync.word}" title={sync.word}>
    <span class="sdot {sync.dot}"></span>{#if word}<span class="w">{sync.word}</span>{/if}
  </button>
{/if}

<style>
  .syncdot {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-width: 40px;
    height: 40px;
    padding: 0 6px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 12px;
    flex: none;
  }
  .syncdot.word {
    min-width: 0;
    height: auto;
    min-height: 28px;
    padding: 0 2px;
  }
  .sdot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex: none;
    background: var(--muted);
  }
  .word .sdot {
    width: 8px;
    height: 8px;
  }
  .sdot.ok {
    background: var(--ok);
  }
  .sdot.busy {
    background: var(--accent);
    animation: pulse 1s ease-in-out infinite alternate;
  }
  .sdot.needs {
    background: var(--bad);
  }
  @keyframes pulse {
    to {
      opacity: 0.3;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .sdot.busy {
      animation: none;
    }
  }
</style>
