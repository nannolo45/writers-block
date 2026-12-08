<script lang="ts">
  // The Bible tab (right panel, Phase 5; APP_DESIGN, section 5.4): the people, places and things of the open note's
  // work. First those named in this note, then the rest; each card says where else it is named, chapter by chapter,
  // and a tap opens the note at that line. Story Planner's characters and places with no entry yet can get one.
  import { bible } from "../state/bible.svelte";
  import { links } from "../state/links.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { planner } from "../story/controller.svelte";
  import { works as W } from "@wb/core";

  let { path }: { path: string } = $props();
  let open: Record<string, boolean> = $state({});
  let others = $state(false);
  let adding = $state(false);
  let newName = $state("");

  $effect(() => {
    void links.version;
    void links.ready;
    void planner.plansTick;
    void bible.load(path);
  });
  $effect(() => {
    const f = bible.focus;
    if (!f) return;
    open[f] = true;
    others = true;
    requestAnimationFrame(() => document.querySelector(`.bible [data-entry="${CSS.escape(f)}"]`)?.scrollIntoView({ block: "nearest" }));
    bible.focus = null;
  });

  const s = $derived(bible.now);
  const here = $derived(s ? s.entries.filter((e) => (s.mentions.get(e.path) ?? []).some((m) => m.path === path)) : []);
  const rest = $derived(s ? s.entries.filter((e) => !here.includes(e)) : []);
  const GROUP: Record<string, string> = { People: "Person", Places: "Place", Things: "Thing" };

  function byNote(list: W.Mentioned[]): [string, W.Mentioned[]][] {
    const m = new Map<string, W.Mentioned[]>();
    for (const x of list) m.set(x.path, [...(m.get(x.path) ?? []), x]);
    return [...m];
  }
  async function make(name: string, kind: "character" | "place" | null, from?: object) {
    const p = await bible.make(name, kind, from);
    if (p) links.openPath(p);
  }
  async function addNew() {
    const n = newName.trim();
    adding = false;
    newName = "";
    if (n) await make(n, "character");
  }
</script>

<div class="bible">
  {#if !s}
    <p class="muted pad">Reading the bible…</p>
  {:else}
    {#snippet card(e: W.BibleEntry)}
      {@const ms = s.mentions.get(e.path) ?? []}
      {@const inNote = ms.filter((m) => m.path === path).length}
      <div class="card" data-entry={e.path}>
        <button class="top" aria-expanded={!!open[e.path]} onclick={() => (open[e.path] = !open[e.path])}>
          <span class="nm">{e.name}</span>
          {#if e.aliases.length}<span class="muted al">{e.aliases.join(", ")}</span>{/if}
          <span class="grow"></span>
          <span class="muted n">{inNote ? `${inNote} here · ` : ""}{ms.length}</span>
        </button>
        {#if open[e.path]}
          <div class="body">
            <p class="muted small">{GROUP[e.group] ?? e.group}{e.plan ? `${e.group ? " · " : ""}in the plan` : ""}</p>
            <div class="acts">
              <button class="lnk" onclick={() => links.openPath(e.path)}>Open the entry</button>
              {#if inNote}<button class="lnk" onclick={() => void links.linkIt(path, e.path, { first: true })} title="The first “{e.name}” in this note without a link becomes a link to the entry">Link it here</button>{/if}
            </div>
            {#each byNote(ms) as [note, list] (note)}
              <button class="lnk ch" onclick={() => links.openOffset(list[0].path, list[0].from, list[0].to)}>
                <span>{titleOf(note)}</span><span class="muted">×{list.length}</span>
              </button>
              <button class="line" onclick={() => links.openOffset(list[0].path, list[0].from, list[0].to)}>{list[0].text}</button>
            {:else}
              <p class="muted small">Not named in the work's notes yet.</p>
            {/each}
          </div>
        {/if}
      </div>
    {/snippet}

    <p class="head">In this note <span class="muted">{here.length}</span></p>
    {#each here as e (e.path)}
      {@render card(e)}
    {:else}
      <p class="muted pad small">{s.entries.length ? "No one from the bible is named here." : `The bible is empty: its entries are notes in “${s.folder}”.`}</p>
    {/each}

    {#if rest.length}
      <button class="head fold" aria-expanded={others} onclick={() => (others = !others)}>{others ? "⌄" : "›"} Everyone else <span class="muted">{rest.length}</span></button>
      {#if others}
        {#each rest as e (e.path)}{@render card(e)}{/each}
      {/if}
    {/if}

    {#if s.missing.length}
      <p class="head">In the plan, with no entry</p>
      {#each s.missing as m (m.kind + m.id)}
        <div class="row">
          <span class="grow">{m.name} <span class="muted small">{m.kind === "place" ? "place" : "character"}</span></span>
          <button class="ghost" onclick={() => make(m.name, m.kind, m)}>Make its entry</button>
        </div>
      {/each}
    {/if}

    {#if adding}
      <!-- svelte-ignore a11y_autofocus -->
      <input autofocus bind:value={newName} placeholder="Name" aria-label="Name of the new entry" onkeydown={(e) => (e.key === "Enter" ? addNew() : e.key === "Escape" && (adding = false))} onblur={addNew} />
    {:else}
      <button class="ghost add" onclick={() => (adding = true)}>New entry…</button>
    {/if}
  {/if}
</div>

<style>
  .bible {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    padding: 8px 8px 24px;
    gap: 4px;
  }
  .pad {
    padding: 4px 6px;
  }
  .small {
    font-size: 12.5px;
    margin: 0;
  }
  .head {
    font-weight: 600;
    margin: 10px 4px 2px;
  }
  button {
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
  .fold {
    padding: 4px;
  }
  .card {
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--paper);
  }
  .top {
    width: 100%;
    display: flex;
    align-items: baseline;
    gap: 8px;
    padding: 6px 10px;
  }
  .nm {
    font-weight: 600;
  }
  .al {
    font-size: 12.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .grow {
    flex: 1;
  }
  .n {
    font-size: 12px;
    flex: none;
  }
  .body {
    padding: 0 10px 8px;
    display: flex;
    flex-direction: column;
  }
  .lnk {
    color: var(--accent-ink);
    padding: 2px 4px;
    min-height: 26px;
  }
  .acts {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .ch {
    display: flex;
    gap: 6px;
    color: var(--text);
    font-weight: 500;
  }
  .line {
    display: block;
    width: 100%;
    padding: 0 4px 4px 14px;
    min-height: 0;
    font-size: 13px;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 0 4px;
  }
  .add {
    align-self: flex-start;
    margin-top: 8px;
  }
  input {
    margin-top: 8px;
  }
</style>
