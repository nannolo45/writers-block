<script lang="ts">
  // The right panel's Versions (APP_DESIGN, section 5.1): the note's named versions (Note Versions' own files, so
  // Obsidian shows them too), a way to the story's versions when the note is part of a story, and, collapsed at the
  // end, "Every save on this device" (the local History). One place for everything kept of a note.
  import { listVersions, addVersion, wordCount, type Version } from "@wb/core";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { planner } from "../story/controller.svelte";
  import History from "./History.svelte";
  import Dialog from "../kit/Dialog.svelte";

  let { path, history = false, onclose }: { path: string; history?: boolean; onclose: () => void } = $props();
  let list: Version[] = $state([]);
  let loading = $state(true);
  let viewing: Version | null = $state(null);
  let naming: string | null = $state(null);
  let historyOpen = $state(false);
  $effect.pre(() => {
    historyOpen = history;
  });
  let tick = $state(0);

  async function load() {
    if (!ws.platform) return;
    const all = await listVersions(ws.platform, path);
    list = all.sort((a, b) => b.order - a.order || b.created.localeCompare(a.created));
    loading = false;
  }
  $effect(() => {
    void path;
    void tick;
    void load();
  });
  // A version saved elsewhere (Submissions, a sync, Obsidian) shows at once.
  $effect(() => ws.follow((c) => {
    if (c.path.startsWith("_versions/")) tick++;
  }));

  const story = $derived(planner.storyOfNote(path));
  const when = (iso: string) => {
    const d = new Date(iso);
    return isNaN(+d) ? iso : d.toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  };

  async function save() {
    const name = (naming ?? "").trim();
    naming = null;
    if (!ws.platform) return;
    await ws.flushAll();
    const text = await ws.platform.read(path);
    if (text === null) return;
    const v = await addVersion(ws.platform, path, name || defaultName(), "", text);
    ws.say(`Saved the version “${v.name}”.`);
    tick++;
  }
  function defaultName() {
    return `Version of ${new Date().toLocaleDateString(undefined, { day: "numeric", month: "short" })}`;
  }
  async function putBack(v: Version) {
    if (!ws.platform) return;
    await ws.flushAll();
    const now = await ws.platform.read(path);
    if (now !== null && now !== v.content) await addVersion(ws.platform, path, `Before restoring ${v.name}`, "Kept by itself before a version was restored.", now);
    await ws.restore(path, v.content);
    viewing = null;
    tick++;
  }
</script>

<div class="versions">
  {#if viewing}
    <div class="vhead row">
      <button class="ghost" onclick={() => (viewing = null)}>‹ Versions</button>
      <span class="grow"></span>
      <button class="primary" onclick={() => void putBack(viewing!)}>Put this version back</button>
    </div>
    <div class="vinfo">
      <strong>{viewing.name}</strong>
      <span class="muted small">{when(viewing.created)} · {wordCount(viewing.content).toLocaleString()} words · read only</span>
      {#if viewing.note}<p class="muted small">{viewing.note}</p>{/if}
    </div>
    <pre class="text">{viewing.content}</pre>
  {:else}
    <div class="vhead row">
      <span class="grow muted small">Named versions of “{titleOf(path)}”</span>
      <button onclick={() => (naming = defaultName())}>Save a version…</button>
    </div>
    {#if story}
      <button class="storyline" onclick={() => void planner.showStory(story)}>This note is part of a story: its versions hold the text, map, plan and revision too. <u>Open the story's Versions</u></button>
    {/if}
    <div class="list">
      {#each list as v (v.id)}
        <button class="card" onclick={() => (viewing = v)}>
          <span class="nm">{#if v.star}★ {/if}{v.name}</span>
          <span class="muted small">{when(v.created)}{v.note ? " · " + v.note : ""}</span>
        </button>
      {:else}
        <p class="muted small empty">{loading ? "Reading…" : "No named versions yet. Save one to keep this text as it is now; sync keeps a version by itself when two devices changed the same words."}</p>
      {/each}
    </div>
    <details class="section hist" bind:open={historyOpen}>
      <summary>Every save on this device</summary>
      {#if historyOpen}<div class="hbody"><History {path} {onclose} /></div>{/if}
    </details>
  {/if}
</div>

{#if naming !== null}
  <Dialog title="Save a version" onclose={() => (naming = null)}>
    <label class="ask">
      <span class="muted small">Its name</span>
      <!-- svelte-ignore a11y_autofocus -->
      <input type="text" autofocus bind:value={naming} onkeydown={(e) => e.key === "Enter" && void save()} />
    </label>
    {#snippet actions()}
      <button onclick={() => (naming = null)}>Cancel</button>
      <button class="primary" onclick={() => void save()}>Save</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .versions {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
  .vhead {
    gap: 6px;
    padding: 8px 10px;
    flex-wrap: nowrap;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .small {
    font-size: 12px;
  }
  .ghost {
    border: 0;
    background: transparent;
  }
  .storyline {
    margin: 0 10px 6px;
    height: auto;
    padding: 8px 10px;
    text-align: left;
    font-size: 12.5px;
    color: var(--muted);
    background: var(--bg-2);
    border: 0;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 0 10px 8px;
  }
  .card {
    height: auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 1px;
    padding: 8px 10px;
    text-align: left;
    border-radius: 10px;
  }
  .nm {
    font-weight: 600;
  }
  .empty {
    padding: 4px 2px;
  }
  .hist {
    margin: 4px 10px 10px;
  }
  .hbody {
    display: flex;
    flex-direction: column;
    min-height: 240px;
  }
  .vinfo {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 0 12px 8px;
  }
  .text {
    margin: 0 10px 12px;
    padding: 12px;
    white-space: pre-wrap;
    font: 14px/1.55 var(--editor-font);
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .ask {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-width: min(360px, 80vw);
  }
</style>
