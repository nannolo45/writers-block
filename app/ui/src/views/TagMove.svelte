<script lang="ts">
  // Tools › Turn #tags into tags (Phase 5; his answer of 10 Nov: one kind of tags). The #tags written in the notes
  // become File Organizer's tags on those notes, once: a preview first (which tags, how many notes, whether each
  // joins a tag he has or makes a new one, and the lines that change), then one button. Taking the #tags out of the
  // text is his choice; each changed note's text from before is kept in its History.
  import Dialog from "../kit/Dialog.svelte";
  import { host } from "../host";
  import { links as L } from "@wb/core";
  import { organizer } from "../state/organizer.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";

  let { onclose }: { onclose: () => void } = $props();

  let notes: { path: string; text: string; tags: L.TagUse[] }[] | null = $state(null);
  let remove = $state(true);
  let busy = $state(false);
  let done = $state("");
  let error = $state("");

  $effect(() => {
    void (async () => {
      try {
        await ws.saveAll();
        const found = await host.index.hashtags();
        const out: typeof notes = [];
        for (const f of found) {
          const text = await ws.platform!.read(f.path);
          // Read again here: the index may be a moment behind the note.
          if (text !== null) out.push({ path: f.path, text, tags: L.parseNote(text).tags });
        }
        notes = out.filter((n) => n.tags.length);
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
    })();
  });

  const plan = $derived(notes ? L.planTagMove(notes, remove) : null);
  /** The tag he already has with that path ("mare/notte"), matched without case, or null: a new one is made. */
  function existing(tag: string): string | null {
    const s = organizer.store;
    if (!s) return null;
    let parent: string | null = null;
    let name = "";
    for (const part of tag.split("/").filter(Boolean)) {
      const c: { id: string } | undefined = s.childrenOf(parent).find((x) => x.name.toLowerCase() === part.toLowerCase());
      if (!c) return null;
      parent = c.id;
      name = s.tagPath(c.id);
    }
    return name || null;
  }

  async function apply() {
    const s = organizer.store;
    if (!plan || !s) return;
    busy = true;
    try {
      for (const t of plan.tags) {
        const c = s.createTag(t.tag);
        if (c) s.toggleTag(t.paths, c.id, true);
      }
      for (const e of plan.edits) {
        await host.writeBecause(e.path, e.text, "before turning #tags into tags");
        await ws.reloadIfOpen(e.path);
      }
      const n = new Set(plan.tags.flatMap((t) => t.paths)).size;
      done = `${plan.tags.length === 1 ? "1 tag" : `${plan.tags.length} tags`} put on ${n === 1 ? "1 note" : `${n} notes`}${plan.edits.length ? `; the #tags taken out of ${plan.edits.length === 1 ? "1 note" : `${plan.edits.length} notes`}, each one's text from before kept in its History` : ""}.`;
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title="Turn #tags into tags" sub="Once, with a preview" {onclose}>
  {#if error}
    <p class="bad">{error}</p>
  {:else if done}
    <p>{done}</p>
  {:else if !plan}
    <p class="muted">Looking for #tags in your notes…</p>
  {:else if !plan.tags.length}
    <p class="muted">No note has #tags written in its text. Your tags are all in the file list already.</p>
  {:else}
    <p class="muted">These #tags are written in your notes. Each becomes a tag in the file list, on the notes that have it; a #tag with a / makes a tag inside another, as in the tags tree.</p>
    <ul class="tags">
      {#each plan.tags as t (t.tag)}
        {@const has = existing(t.tag)}
        <li>
          <strong>#{t.tag}</strong>
          <span class="muted">{t.paths.length === 1 ? "1 note" : `${t.paths.length} notes`} · {has ? `joins your tag “${has}”` : "a new tag"}</span>
        </li>
      {/each}
    </ul>
    <label class="row"><input type="checkbox" bind:checked={remove} /> Also take the #tags out of the notes' text</label>
    {#if remove && plan.edits.length}
      <p class="muted small">{plan.edits.length === 1 ? "1 note changes" : `${plan.edits.length} notes change`}; the first lines:</p>
      <div class="diff">
        {#each plan.edits.slice(0, 6) as e (e.path)}
          <p class="nm">{titleOf(e.path)}</p>
          {#each e.lines.slice(0, 3) as [n, a, b] (n)}
            <p class="was">{a}</p>
            <p class="now">{b || "(empty line)"}</p>
          {/each}
        {/each}
      </div>
    {/if}
  {/if}
  {#snippet actions()}
    {#if done || error || !plan?.tags.length}
      <button class="primary" onclick={onclose}>Close</button>
    {:else}
      <button class="ghost" onclick={onclose}>Not now</button>
      <button class="primary" onclick={apply} disabled={busy || !organizer.store}>Move {plan.tags.length === 1 ? "1 tag" : `${plan.tags.length} tags`}</button>
    {/if}
  {/snippet}
</Dialog>

<style>
  .tags {
    list-style: none;
    padding: 0;
    margin: 8px 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    max-height: 30vh;
    overflow-y: auto;
  }
  .tags li {
    display: flex;
    gap: 8px;
    align-items: baseline;
    flex-wrap: wrap;
  }
  .row {
    display: flex;
    gap: 8px;
    align-items: center;
    margin: 8px 0;
  }
  .small {
    font-size: 12.5px;
  }
  .diff {
    max-height: 26vh;
    overflow-y: auto;
    font-size: 13px;
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 6px 8px;
  }
  .diff p {
    margin: 0;
    white-space: pre-wrap;
  }
  .nm {
    font-weight: 600;
    margin-top: 4px !important;
  }
  .was {
    color: var(--muted);
    text-decoration: line-through;
  }
  .bad {
    color: var(--danger, #b3261e);
  }
</style>
