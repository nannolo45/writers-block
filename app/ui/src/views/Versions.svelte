<script lang="ts">
  // The right panel's Versions (APP_DESIGN, section 5.1): the note's named versions (Note Versions' own files, so
  // Obsidian shows them too), a way to the story's versions when the note is part of a story, and, collapsed at the
  // end, "Every save on this device" (the local History). One place for everything kept of a note.
  import { listVersions, addVersion, updateVersion, removeVersion, wordCount, vdiff, type Version } from "@wb/core";
  import { versionsState } from "../state/versions.svelte";
  import { settings } from "../state/settings.svelte";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { planner } from "../story/controller.svelte";
  import History from "./History.svelte";
  import Dialog from "../kit/Dialog.svelte";
  import StageTag from "../kit/StageTag.svelte";
  import TagFilter from "../kit/TagFilter.svelte";
  import { works } from "../state/works.svelte";
  import { ui } from "../state/ui.svelte";

  let { path, history = false, onclose }: { path: string; history?: boolean; onclose: () => void } = $props();
  let list: Version[] = $state([]);
  let loading = $state(true);
  let viewing: Version | null = $state(null);
  let naming: string | null = $state(null);
  let historyOpen = $state(false);
  /** The version shown: its own text, or what changed from it to the note now. */
  let show: "text" | "changes" = $state("changes");
  let now: string | null = $state(null);
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  /** Renaming or describing a version. */
  let editingV: { v: Version; what: "name" | "note"; value: string } | null = $state(null);
  let deletingV: Version | null = $state(null);
  const phone = document.body.classList.contains("is-mobile");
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
    void versionsState.tick;
    void load();
  });
  // The note's text now, to compare a version with.
  $effect(() => {
    if (!viewing) return;
    now = ws.hooks.text();
  });
  // 0.27.2: the same version saved more than once (an import run twice: same name, time and text) shows once, with
  // how many copies; "Remove the copies" keeps one. Nothing differs between them, so nothing is lost.
  // 0.36.0: each version tagged with the stage or pass it was kept in; a tag tapped shows only those
  const storyOf = $derived((void works.rev, works.workOf(path)));
  const tagOf = (iso: string) => (storyOf ? works.tagOf(storyOf, iso) : null);
  const tags = $derived([...new Set(list.map((v) => tagOf(v.created)?.label).filter((x): x is string => !!x))]);
  const groups = $derived.by(() => {
    const out: { v: Version; copies: Version[] }[] = [];
    const at = new Map<string, number>();
    for (const v of list) {
      if (ui.tagOnly && tagOf(v.created)?.label !== ui.tagOnly) continue;
      const k = `${v.name}\u0000${v.created.slice(0, 16)}\u0000${v.content.length}\u0000${v.content}`;
      const i = at.get(k);
      if (i === undefined) {
        at.set(k, out.length);
        out.push({ v, copies: [] });
      } else out[i].copies.push(v);
    }
    return out;
  });
  // 0.43.1 (his ask): only the last few versions show; the older ones wait under one tap
  const FEW = 5;
  let older = $state(false);
  $effect.pre(() => {
    void path;
    older = false;
  });
  const shownGroups = $derived(older ? groups : groups.slice(0, FEW));
  async function removeCopies(copies: Version[]) {
    if (!ws.platform) return;
    for (const c of copies) await removeVersion(ws.platform, path, c.id);
    tick++;
  }
  const IMPORTED = /^Imported from a Scrivener snapshot\.?\s*/i;
  const seen = $derived(viewing as Version | null);
  const blocks = $derived(seen && now !== null && show === "changes" ? vdiff.buildBlocks(seen.content, now) : []);
  const stats = $derived(seen && now !== null ? vdiff.diffStats(seen.content, now) : null);
  const changed = $derived(blocks.filter((b) => b.type === "chg").length);

  function showInNote(v: Version) {
    versionsState.compare = { path, version: v };
    viewing = null;
    if (phone) onclose();
  }
  function versionMenu(e: MouseEvent, v: Version, copies: Version[] = []) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu = {
      title: v.name,
      x: r.right - 220,
      y: r.bottom + 4,
      items: [
        { label: "Show its changes in the note", run: () => showInNote(v) },
        { label: "Rename…", run: () => (editingV = { v, what: "name", value: v.name }), sep: true },
        { label: v.note ? "Change the description…" : "Add a description…", run: () => (editingV = { v, what: "note", value: v.note }) },
        { label: v.star ? "Remove the star" : "Star it", run: () => void change(v, { star: !v.star }) },
        ...(copies.length ? [{ label: `Remove the ${copies.length} identical ${copies.length === 1 ? "copy" : "copies"}`, sep: true, run: () => void removeCopies(copies) }] : []),
        { label: "Delete…", danger: true, sep: true, run: () => (deletingV = v) },
      ],
    };
  }
  async function change(v: Version, patch: { name?: string; note?: string; star?: boolean }) {
    if (!ws.platform) return;
    const back = await updateVersion(ws.platform, path, v.id, patch);
    if (back && viewing?.id === v.id) viewing = back;
    tick++;
  }
  async function saveEditV() {
    const e = editingV;
    editingV = null;
    if (!e) return;
    if (e.what === "name" && e.value.trim()) await change(e.v, { name: e.value.trim() });
    if (e.what === "note") await change(e.v, { note: e.value.trim() });
  }
  async function deleteV() {
    const v = deletingV;
    deletingV = null;
    if (!v || !ws.platform) return;
    await removeVersion(ws.platform, path, v.id);
    if (viewing?.id === v.id) viewing = null;
    if (versionsState.compare?.version.id === v.id) versionsState.compare = null;
    ws.say(`The version “${v.name}” moved to the trash.`);
    tick++;
  }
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
    const v = await addVersion(ws.platform, path, name || defaultName(), "", text, settings.author);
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
    if (now !== null && now !== v.content) await addVersion(ws.platform, path, `Before restoring ${v.name}`, "Kept by itself before a version was restored.", now, settings.author);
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
      <button class="ghost" onclick={(e) => versionMenu(e, viewing!)} aria-label="More for this version">⋯</button>
      <button class="primary" onclick={() => void putBack(viewing!)}>Put this version back</button>
    </div>
    <div class="vinfo">
      <strong>{#if viewing.star}★ {/if}{viewing.name}</strong>
      <span class="muted small">{when(viewing.created)} · {wordCount(viewing.content).toLocaleString()} words{viewing.author ? ` · ${viewing.author}` : ""} · read only</span>
      {#if viewing.note}<p class="muted small desc">{viewing.note}</p>{/if}
      {#if stats}<span class="small">{stats.added || stats.removed ? `Since then: ${stats.added} ${stats.added === 1 ? "line" : "lines"} added, ${stats.removed} removed or changed` : "The note is the same as this version."}</span>{/if}
    </div>
    <div class="vhead row">
      <div class="seg" role="group" aria-label="What to show">
        <button class="pill" aria-pressed={show === "changes"} onclick={() => (show = "changes")}>Changes to now</button>
        <button class="pill" aria-pressed={show === "text"} onclick={() => (show = "text")}>Its text</button>
      </div>
      <span class="grow"></span>
      <button onclick={() => showInNote(viewing!)} title="The note's text with what changed since this version marked in it">Show in the note</button>
    </div>
    {#if show === "text"}
      <pre class="text">{viewing.content}</pre>
    {:else if !changed}
      <p class="muted small empty pad">No changes: the note's text is this version's.</p>
    {:else}
      <div class="diff">
        {#each blocks as b, bi (bi)}
          {#if b.type === "eq"}
            {#if b.lines.length > 2 || bi === 0 || bi === blocks.length - 1}
              {#if bi > 0}<div class="ctx">{b.lines[0].text}</div>{/if}
              <div class="gap muted small">· · · {b.lines.length} {b.lines.length === 1 ? "line" : "lines"} the same</div>
              {#if bi < blocks.length - 1}<div class="ctx">{b.lines[b.lines.length - 1].text}</div>{/if}
            {:else}
              {#each b.lines as l, li (li)}<div class="ctx">{l.text}</div>{/each}
            {/if}
          {:else}
            {#each b.del as l (l.no)}
              <div class="del" class:same={l.same}>{#if l.segs}{#each l.segs as sg, si (si)}<span class:x={sg.changed}>{sg.text}</span>{/each}{:else}{l.text || " "}{/if}</div>
            {/each}
            {#each b.ins as l (l.no)}
              <div class="ins" class:same={l.same}>{#if l.segs}{#each l.segs as sg, si (si)}<span class:x={sg.changed}>{sg.text}</span>{/each}{:else}{l.text || " "}{/if}</div>
            {/each}
          {/if}
        {/each}
      </div>
    {/if}
  {:else}
    <div class="vhead row">
      <span class="grow muted small">Named versions of “{titleOf(path)}”</span>
      <button onclick={() => (naming = defaultName())}>Save a version…</button>
    </div>
    {#if story}
      <button class="storyline" onclick={() => void planner.showStory(story)}>This note is part of a story: its versions hold the text, map, plan and revision too. <u>Open the story's Versions</u></button>
    {/if}
    <TagFilter {tags} />
    <div class="list">
      {#each shownGroups as { v, copies } (v.id)}
        {@const desc = (v.note || "").split("\n")[0].replace(IMPORTED, "")}
        <div class="vrow" class:shown={versionsState.compare?.version.id === v.id && versionsState.compare.path === path}>
          <button class="vpick" onclick={() => { viewing = v; show = "changes"; }} title={v.note || v.name}>
            <span class="vl1"><span class="nm">{#if v.star}★ {/if}{v.name}</span>{#if copies.length}<span class="vcopies" title="{copies.length + 1} identical copies">×{copies.length + 1}</span>{/if}<span class="vwhen">{when(v.created)}</span></span>
            {#if desc || IMPORTED.test(v.note || "")}<span class="vl2">{#if IMPORTED.test(v.note || "")}<span class="vsrc">Scrivener</span>{/if}{desc}</span>{/if}
          </button>
          <StageTag tag={tagOf(v.created)} />
          <button class="ghost more" onclick={(e) => versionMenu(e, v, copies)} aria-label="More for {v.name}">⋯</button>
        </div>
      {:else}
        <p class="muted small empty">{loading ? "Reading…" : "No named versions yet. Save one to keep this text as it is now; sync keeps a version by itself when two devices changed the same words."}</p>
      {/each}
      {#if groups.length > FEW}
        <button class="ghost vmore" aria-expanded={older} onclick={() => (older = !older)}>
          {older ? `Show only the last ${FEW}` : `Show ${groups.length - FEW} older ${groups.length - FEW === 1 ? "version" : "versions"}`}
        </button>
      {/if}
    </div>
    <details class="section hist" bind:open={historyOpen}>
      <summary>Every save on this device</summary>
      {#if historyOpen}<div class="hbody"><History {path} {onclose} /></div>{/if}
    </details>
  {/if}
</div>

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}

{#if editingV}
  <Dialog title={editingV.what === "name" ? "Rename the version" : "Its description"} onclose={() => (editingV = null)}>
    <label class="ask">
      <span class="muted small">{editingV.what === "name" ? "Its name" : "What this version is (Obsidian's Note Versions shows it too)"}</span>
      {#if editingV.what === "name"}
        <!-- svelte-ignore a11y_autofocus -->
        <input type="text" autofocus bind:value={editingV.value} onkeydown={(e) => e.key === "Enter" && void saveEditV()} />
      {:else}
        <!-- svelte-ignore a11y_autofocus -->
        <textarea rows="4" autofocus bind:value={editingV.value}></textarea>
      {/if}
    </label>
    {#snippet actions()}
      <button onclick={() => (editingV = null)}>Cancel</button>
      <button class="primary" onclick={() => void saveEditV()}>Save</button>
    {/snippet}
  </Dialog>
{/if}

{#if deletingV}
  <Dialog title="Delete “{deletingV.name}”?" onclose={() => (deletingV = null)}>
    <p class="muted">The version moves to the trash; the note itself does not change.</p>
    {#snippet actions()}
      <button onclick={() => (deletingV = null)}>Keep it</button>
      <button class="danger" onclick={() => void deleteV()}>Delete</button>
    {/snippet}
  </Dialog>
{/if}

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
    gap: 6px;
    padding: 0 10px 8px;
  }
  /* 0.27.2: the name and when on one line, a short description under it. 0.43.1 (his ask: versions more clearly
     apart): each version a soft tile with space between, no rules */
  .vrow {
    display: flex;
    align-items: center;
    border-radius: var(--radius, 8px);
    background: var(--bg-2);
  }
  .vmore {
    align-self: flex-start;
    height: auto;
    padding: 6px 2px;
    font: 500 13px/1.4 var(--font);
    color: var(--accent-ink, var(--accent));
  }
  .vrow:hover,
  .vrow.shown {
    background: var(--accent-soft);
  }
  .vpick {
    flex: 1;
    min-width: 0;
    height: auto;
    display: flex;
    flex-direction: column;
    align-items: stretch;
    gap: 2px;
    padding: 10px 12px;
    border: 0;
    background: transparent;
    text-align: left;
    color: var(--text);
  }
  .vl1,
  .vl2 {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
    white-space: nowrap;
  }
  .vl1 .nm {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: 600;
  }
  .vwhen {
    flex: none;
    margin-left: auto;
    font-size: 12px;
    color: var(--muted);
  }
  .vcopies {
    flex: none;
    font-size: 11px;
    color: var(--accent-2-ink, var(--muted));
  }
  .vl2 {
    font-size: 12px;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .vsrc {
    flex: none;
    font-size: 10.5px;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .nm {
    font-weight: 600;
  }
  .more {
    padding: 0 8px;
    color: var(--muted);
  }
  .seg {
    display: inline-flex;
    gap: 2px;
  }
  .desc {
    margin: 2px 0;
    white-space: pre-wrap;
  }
  .pad {
    padding: 0 12px;
  }
  .diff {
    margin: 0 10px 12px;
    padding: 8px 0;
    font: 13.5px/1.5 var(--editor-font);
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 10px;
    overflow: hidden;
  }
  .diff > div {
    padding: 1px 12px;
    white-space: pre-wrap;
    word-break: break-word;
  }
  .ctx {
    color: var(--muted);
  }
  .gap {
    text-align: center;
  }
  .del {
    background: color-mix(in srgb, #e5534b 10%, transparent);
    border-left: 3px solid #e5534b;
  }
  .ins {
    background: color-mix(in srgb, #4caf7d 12%, transparent);
    border-left: 3px solid #4caf7d;
  }
  .del .x {
    background: color-mix(in srgb, #e5534b 28%, transparent);
    text-decoration: line-through;
  }
  .ins .x {
    background: color-mix(in srgb, #4caf7d 32%, transparent);
  }
  .same {
    opacity: 0.7;
  }
  textarea {
    font: inherit;
    padding: 8px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--paper);
    color: var(--text);
  }
  .empty {
    padding: 4px 2px;
  }
  .hist {
    margin: 4px 10px 10px;
    border-bottom: 0;
  }
  /* 0.28.3 (his note: "very very prominent"): a quiet line, in every look */
  :global(:root) .hist > summary {
    font: 500 13px/1.4 var(--font) !important;
    letter-spacing: 0 !important;
    text-transform: none !important;
    color: var(--muted) !important;
    padding: 6px 0;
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
