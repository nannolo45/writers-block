<script lang="ts">
  // 0.36.0: the stage or revision pass a comment or version was made in ("Draft", "Pass 2"), on its row. A tap shows
  // only that one (Comments and Versions alike); a second tap shows everything again.
  import { ui } from "../state/ui.svelte";
  let { tag }: { tag: { label: string; title: string } | null } = $props();
</script>

{#if tag}
  <button class="stag" class:on={ui.tagOnly === tag.label} title="{tag.title} · tap to show only these" onclick={(e) => { e.stopPropagation(); ui.tagOnly = ui.tagOnly === tag.label ? "" : tag.label; }}>{tag.label}</button>
{/if}

<style>
  .stag {
    flex: none;
    height: 22px;
    min-height: 22px;
    padding: 0 7px;
    border: 0;
    border-radius: 4px;
    background: none;
    box-shadow: inset 0 0 0 1px var(--line);
    color: var(--muted);
    font: 600 10px/22px var(--font);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    cursor: pointer;
    white-space: nowrap;
  }
  .stag.on {
    background: var(--accent-soft);
    color: var(--accent-ink, var(--accent));
    box-shadow: inset 0 0 0 1px var(--accent-ink, var(--accent));
  }
</style>
