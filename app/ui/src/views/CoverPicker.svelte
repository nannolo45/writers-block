<script lang="ts">
  // A work's cover (APP_DESIGN, section 4, `cover`): one of the vault's pictures, those inside the work first. Kept in
  // the work's `_works` file; the picture itself stays where it is.
  import Dialog from "../kit/Dialog.svelte";
  import { picture, PICTURE } from "../kit/picture";
  import { works, type Work } from "../state/works.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { links as L } from "@wb/core";

  let { work, onclose }: { work: Work; onclose: () => void } = $props();
  let filter = $state("");

  const inside = (p: string) => work.folder && p.startsWith(work.path + "/");
  const all = $derived(
    ws.entries
      .filter((e) => e.kind === "file" && PICTURE.test(e.path) && !e.path.split("/").some((s) => s.startsWith(".")) && !e.path.startsWith("_trash/"))
      .map((e) => e.path)
      .sort((a, b) => Number(inside(b)) - Number(inside(a)) || a.localeCompare(b)),
  );
  const shown = $derived(filter.trim() ? all.filter((p) => L.fold(p).includes(L.fold(filter.trim()))) : all);

  async function choose(p: string | null) {
    await works.setCover(work, p);
    onclose();
  }
</script>

<Dialog title="A cover for “{work.title}”" sub="One of the pictures in your vault" {onclose}>
  {#if all.length}
    <input type="search" bind:value={filter} placeholder="Filter" aria-label="Filter the pictures" />
    <div class="grid">
      {#each shown.slice(0, 60) as p (p)}
        <button class="pic" class:on={work.data?.cover === p} onclick={() => void choose(p)} aria-label="Cover: {titleOf(p)}" title={p}>
          <img use:picture={p} alt="" />
          <span class="small">{L.linkName(p)}</span>
        </button>
      {/each}
    </div>
  {:else}
    <p class="muted">There are no pictures in the vault yet. Paste or drop one into a note, then choose it here.</p>
  {/if}
  {#snippet actions()}
    {#if work.data?.cover}<button onclick={() => void choose(null)}>No cover</button>{/if}
    <button class="ghost" onclick={onclose}>Cancel</button>
  {/snippet}
</Dialog>

<style>
  input {
    width: 100%;
    margin-bottom: 10px;
    box-sizing: border-box;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
    gap: 8px;
    max-height: 50vh;
    overflow-y: auto;
  }
  .pic {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    height: auto;
    padding: 6px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--raised);
  }
  .pic.on {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-soft);
  }
  .pic img {
    width: 100%;
    aspect-ratio: 2 / 3;
    object-fit: cover;
    border-radius: 6px;
  }
  .small {
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
