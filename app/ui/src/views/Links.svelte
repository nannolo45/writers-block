<script lang="ts">
  // The Links panel (right, Phase 5; Note Links' panel rebuilt): what the open note links to, the notes linking to
  // it with the line where they do, and the notes naming it without a link. A tap opens the note there; a link to a
  // note not written yet makes it. Sections fold; the filter narrows all three.
  import { host } from "../host";
  import { links } from "../state/links.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { links as L } from "@wb/core";

  let { path }: { path: string } = $props();

  let data = $state<L.NoteLinks | null>(null);
  let error = $state<string>("");
  let filter = $state("");
  let closed: Record<string, boolean> = $state({});

  $effect(() => {
    void links.version;
    void links.ready;
    const p = path;
    host.index
      .links(p)
      .then((d) => {
        if (p === path) {
          data = d;
          error = "";
        }
      })
      .catch((e) => (error = e instanceof Error ? e.message : String(e)));
  });

  const f = $derived(L.fold(filter.trim()));
  const keep = (name: string) => !f || L.fold(name).includes(f);
  const dir = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
  const outgoing = $derived((data?.outgoing ?? []).filter((o) => keep(o.path ? L.linkName(o.path) : o.target)));
  const back = $derived((data?.backlinks ?? []).filter((b) => keep(titleOf(b.path))));
  const unlinked = $derived((data?.unlinked ?? []).filter((b) => keep(titleOf(b.path))));

  function openOut(o: L.OutLink) {
    void links.open(o.target, path);
  }
</script>

<div class="links">
  <input type="search" bind:value={filter} placeholder="Filter" aria-label="Filter the links" />
  {#if error}
    <p class="muted pad">{error}</p>
  {:else if !data}
    <p class="muted pad">{links.ready ? "Looking…" : "Reading the vault for links…"}</p>
  {:else}
    {#snippet head(id: string, label: string, n: number)}
      <button class="head" aria-expanded={!closed[id]} onclick={() => (closed[id] = !closed[id])}>
        <span class="tw">{closed[id] ? "›" : "⌄"}</span>{label} <span class="muted">{n}</span>
      </button>
    {/snippet}

    {@render head("out", "Links to", outgoing.length)}
    {#if !closed.out}
      {#each outgoing as o (o.path ?? o.target)}
        <button class="row" class:faded={!o.path} onclick={() => openOut(o)} title={o.path ? o.path : `“${o.target}” is not written yet: tap to make it`}>
          <span class="name">{o.path ? L.linkName(o.path) : o.target}</span>
          {#if o.count > 1}<span class="muted n">×{o.count}</span>{/if}
          <span class="muted where">{o.path ? dir(o.path) : "not written yet"}</span>
        </button>
      {:else}
        <p class="muted pad small">This note links to no other.</p>
      {/each}
    {/if}

    {@render head("back", "Linked from", back.length)}
    {#if !closed.back}
      {#each back as b (b.path)}
        <div class="file">
          <button class="row" onclick={() => links.openPath(b.path)}>
            <span class="name">{titleOf(b.path)}</span>
            <span class="muted where">{dir(b.path)}</span>
          </button>
          {#each b.lines as [line, text] (line)}
            <button class="line" onclick={() => links.openAt(b.path, line)}>{text}</button>
          {/each}
        </div>
      {:else}
        <p class="muted pad small">No note links here yet.</p>
      {/each}
    {/if}

    {@render head("unl", "Named without a link", unlinked.length)}
    {#if !closed.unl}
      {#each unlinked as b (b.path)}
        <div class="file">
          <div class="rowline">
            <button class="row" onclick={() => links.openPath(b.path)}>
              <span class="name">{titleOf(b.path)}</span>
              <span class="muted where">{dir(b.path)}</span>
            </button>
            {#if b.lines.length > 1}<button class="linkit" onclick={() => void links.linkIt(b.path, path)} title="Link every “{titleOf(path)}” in {titleOf(b.path)}">Link all</button>{/if}
          </div>
          {#each b.lines as [line, text] (line)}
            <div class="rowline">
              <button class="line" onclick={() => links.openAt(b.path, line)}>{text}</button>
              <button class="linkit" onclick={() => void links.linkIt(b.path, path, { line })} aria-label="Link it: {text}">Link it</button>
            </div>
          {/each}
        </div>
      {:else}
        <p class="muted pad small">No other note names “{titleOf(path)}”.</p>
      {/each}
    {/if}
  {/if}
</div>

<style>
  .rowline {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .rowline > :first-child {
    flex: 1;
    min-width: 0;
  }
  .linkit {
    flex: none;
    border: 1px solid var(--line);
    border-radius: 999px;
    background: transparent;
    color: var(--accent-ink);
    font-size: 12px;
    padding: 2px 10px;
    min-height: 26px;
  }
  .links {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    padding: 8px 6px 24px;
    gap: 2px;
  }
  input {
    margin: 0 4px 6px;
  }
  .pad {
    padding: 4px 10px;
  }
  .small {
    font-size: 13px;
    margin: 0;
  }
  button {
    flex: none;
    height: auto;
    min-height: 30px;
    border: 0;
    background: transparent;
    text-align: left;
    border-radius: 6px;
    color: var(--text);
  }
  button:hover {
    background: var(--bg-2);
  }
  .head {
    font-weight: 600;
    margin-top: 8px;
    padding: 4px 8px;
  }
  .tw {
    display: inline-block;
    width: 14px;
    color: var(--muted);
  }
  .row {
    display: flex;
    align-items: baseline;
    gap: 6px;
    padding: 4px 8px 4px 22px;
  }
  .name {
    flex: none;
    max-width: 70%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .where {
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .faded .name {
    color: var(--muted);
    font-style: italic;
  }
  .line {
    display: block;
    width: 100%;
    padding: 2px 8px 2px 34px;
    min-height: 0;
    font-size: 13px;
    line-height: 1.45;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
