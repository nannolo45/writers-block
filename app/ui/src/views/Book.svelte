<script lang="ts">
  // Publish mode's book page (Phase 6): the real book as Publish will make it (laid out by Typst in Rust), one page
  // at a time, beside the text on the laptop and as its own screen on the phone. It follows the open chapter, is laid
  // out again a moment after typing or a change in Book settings, and makes the book with Publish.
  import { untrack } from "svelte";
  import { publish, FORMAT_NAMES } from "../state/publish.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import type { Work } from "../state/works.svelte";

  let { work, onedit, onsettings }: { work: Work; onedit?: (path: string) => void; onsettings?: () => void } = $props();

  const b = $derived(publish.settingsOf(work));
  const layout = $derived(publish.of === work.path ? publish.layout : null);
  let svg = $state("");

  // the first layout, and again when the work's settings change (its file was written, here or by a sync)
  $effect(() => {
    void work.data?.book;
    void work.data?.title;
    void work.data?.subtitle;
    void work.data?.author;
    void work.data?.cover;
    untrack(() => publish.soon(work, publish.of === work.path ? 400 : 0));
  });
  // typing in a chapter of the book: laid out again after a pause
  $effect(() => {
    void ws.stats.characters;
    const a = untrack(() => ws.active);
    if (a && a.startsWith(work.path + "/")) untrack(() => publish.soon(work));
  });
  // the open chapter's first page comes into view when another chapter is opened
  $effect(() => {
    const a = ws.active;
    const map = publish.pageOf;
    if (a && map.has(a) && a !== publish.followed && publish.of === work.path) {
      publish.followed = a;
      untrack(() => publish.go(map.get(a)!));
    }
  });
  $effect(() => {
    const n = publish.page;
    const l = layout;
    if (!l) return;
    void publish.svg(n).then((s) => {
      if (publish.page === n && publish.layout === l) {
        svg = s;
      }
    });
  });

  const chapter = $derived(layout ? publish.noteAt(publish.page) : null);
  function key(e: KeyboardEvent) {
    if (e.key === "ArrowRight" || e.key === "PageDown") publish.go(publish.page + 1);
    else if (e.key === "ArrowLeft" || e.key === "PageUp") publish.go(publish.page - 1);
    else if (e.key === "Home") publish.go(0);
    else if (e.key === "End" && layout) publish.go(layout.pages - 1);
    else return;
    e.preventDefault();
  }
</script>

<div class="book">
  <div class="bar row">
    <button class="ghost icon" onclick={() => publish.go(publish.page - 1)} disabled={!layout || publish.page === 0} aria-label="Previous page">‹</button>
    <span class="where muted small" aria-live="polite">{layout ? `Page ${publish.page + 1} of ${layout.pages}` : publish.busy ? "Laying out the book…" : ""}</span>
    <button class="ghost icon" onclick={() => publish.go(publish.page + 1)} disabled={!layout || publish.page >= layout.pages - 1} aria-label="Next page">›</button>
    <span class="grow"></span>
    {#if publish.busy && layout}<span class="muted small">Updating…</span>{/if}
    {#if onsettings}<button class="ghost small" onclick={onsettings}>Book settings</button>{/if}
    <button class="primary small" onclick={() => void publish.publish(work)} disabled={publish.publishing}>{publish.publishing ? "Publishing…" : `Publish ${FORMAT_NAMES[b.format]}`}</button>
  </div>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
  <div class="stage" tabindex="0" role="region" aria-label="The book's page" onkeydown={key}>
    {#if publish.error && publish.of !== work.path}
      <p class="bad small">{publish.error}</p>
    {:else if layout}
      <div class="page" style="aspect-ratio: {layout.width} / {layout.height}" data-page={publish.page + 1}>{@html svg}</div>
    {:else}
      <p class="muted small">Laying out “{work.title}”…</p>
    {/if}
    {#if publish.error && layout}<p class="bad small">The last change could not be laid out: {publish.error}</p>{/if}
  </div>
  {#if layout}
    <div class="foot row">
      <input type="range" min="1" max={layout.pages} value={publish.page + 1} oninput={(e) => publish.go(Number((e.currentTarget as HTMLInputElement).value) - 1)} aria-label="Go to page" class="grow" />
      {#if chapter && onedit}<button class="ghost small" onclick={() => onedit(chapter)} title="Open this chapter's note">Edit “{titleOf(chapter)}”</button>{/if}
    </div>
    {#if b.format !== "pdf"}<p class="muted small note">The page shows the PDF; {FORMAT_NAMES[b.format]} has the same chapters, front and back matter, and flows to the reader's screen.</p>{/if}
  {/if}
</div>

<style>
  .book {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
    gap: 6px;
  }
  .bar,
  .foot {
    gap: 4px;
    padding: 0 8px;
    align-items: center;
  }
  .bar {
    padding-top: 6px;
  }
  .stage {
    flex: 1;
    min-height: 0;
    overflow: auto;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 10px 14px;
    background: var(--bg-2);
    outline: none;
  }
  .page {
    width: min(100%, 520px);
    max-height: 100%;
    background: #fff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.18), 0 6px 18px rgba(0, 0, 0, 0.1);
  }
  .page :global(svg) {
    display: block;
    width: 100%;
    height: auto;
  }
  .small {
    font-size: 12px;
  }
  .note {
    margin: 0 10px 8px;
  }
  .bad {
    color: var(--bad, #c8463f);
  }
  .where {
    min-width: 7em;
    text-align: center;
  }
</style>
