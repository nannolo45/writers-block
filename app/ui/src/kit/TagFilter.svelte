<script lang="ts">
  // 0.36.0: "Show: All · Draft · Pass 1 · Pass 2" above Comments and Versions, when they hold more than one stage.
  import { ui } from "../state/ui.svelte";
  let { tags }: { tags: string[] } = $props();
</script>

{#if tags.length > 1 || ui.tagOnly}
  <div class="tagf" role="group" aria-label="Show what was made when">
    <span class="lab">Show</span>
    <button class="tf" class:on={!ui.tagOnly} aria-pressed={!ui.tagOnly} onclick={() => (ui.tagOnly = "")}>All</button>
    {#each ui.tagOnly && !tags.includes(ui.tagOnly) ? [...tags, ui.tagOnly] : tags as t (t)}
      <button class="tf" class:on={ui.tagOnly === t} aria-pressed={ui.tagOnly === t} onclick={() => (ui.tagOnly = ui.tagOnly === t ? "" : t)}>{t}</button>
    {/each}
  </div>
{/if}

<style>
  .tagf {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    margin: 4px 0 8px;
  }
  .lab {
    font: 600 10.5px/1 var(--font);
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--muted);
    margin-right: 2px;
  }
  .tf {
    height: 30px;
    min-height: 30px;
    padding: 0 11px;
    border: 0;
    border-radius: 999px;
    background: none;
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--muted);
    font: 500 12.5px var(--font);
    cursor: pointer;
  }
  .tf.on {
    background: var(--accent-soft);
    color: var(--accent-ink, var(--accent));
    box-shadow: none;
  }
</style>
