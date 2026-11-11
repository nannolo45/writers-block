<script lang="ts">
  // The centre with notes side by side (Notes tiling, rebuilt; Tiles on the phone): the main note (the `main`
  // snippet: the app's own editor, which every panel and command works on) and the tiles beside it, in columns, rows
  // or a grid. When nothing is tiled only the main note shows, as before. The bar over the main note: the layout,
  // Add a note, link the scrolling of all, and ⋯ (save or open a layout, tile the open tabs, close the tiles).
  import type { Snippet } from "svelte";
  import { tiles, TILE_LAYOUTS, MAIN, linkColor } from "../state/tiles.svelte";
  import { settings, type TileLayout } from "../state/settings.svelte";
  import { ws } from "../state/workspace.svelte";
  import TileEditor from "./TileEditor.svelte";
  import Switcher from "../kit/Switcher.svelte";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import Dialog from "../kit/Dialog.svelte";
  import { icon } from "../kit/icon";

  let { main, hide = false }: { main: Snippet; hide?: boolean } = $props();
  const phone = document.body.classList.contains("is-mobile");
  const on = $derived(!hide && settings.tiles.files.length > 0);
  const layout = $derived(settings.tiles.layout);
  const cols = $derived(Math.max(2, Math.ceil(Math.sqrt(settings.tiles.files.length + 1))));
  const mainGroup = $derived(settings.tiles.groups[MAIN]);
  const allLinked = $derived(on && [MAIN, ...settings.tiles.files].every((k) => settings.tiles.groups[k] !== undefined && settings.tiles.groups[k] === settings.tiles.groups[MAIN]));
  let picking = $state(false);
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  let naming: string | null = $state(null);

  function more(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const saved = settings.tileLayouts;
    menu = {
      title: "Tiles",
      x: r.left,
      y: r.bottom + 4,
      items: [
        ...(Object.keys(TILE_LAYOUTS) as TileLayout[]).map((l) => ({ label: TILE_LAYOUTS[l], on: layout === l, run: () => tiles.setLayout(l) })),
        { label: allLinked ? "Unlink the scrolling of all tiles" : "Link the scrolling of all tiles", sep: true, run: () => (allLinked ? tiles.unlinkAll() : tiles.linkAll()) },
        { label: "Tile all open tabs", run: () => tiles.tileTabs() },
        { label: "Save the tiles as a layout…", sep: true, run: () => (naming = "") },
        ...saved.map((l) => ({ label: `Open “${l.name}”`, run: () => tiles.openLayout(l.name) })),
        { label: "Close all tiles", sep: true, run: () => tiles.closeAll() },
      ],
    };
  }
</script>

<div class="tiled {layout}" class:on style="--cols:{cols}" data-no-swipe-x={on && layout === "columns" ? true : undefined}>
  <div class="tile mainpane" class:linked={on && mainGroup !== undefined} style={mainGroup !== undefined ? `--link:${linkColor(mainGroup)}` : ""}>
    {#if on}
      <div class="tbar" role="toolbar" aria-label="Tiles">
        {#if mainGroup !== undefined}<span class="chip" aria-label="Linked scrolling"><span use:icon={["link", 13]}></span></span>{/if}
        <span class="muted small main">Main note</span>
        {#if !phone}
          <span class="seg" role="group" aria-label="Layout">
            {#each Object.keys(TILE_LAYOUTS) as l (l)}
              <button class:on={layout === l} aria-pressed={layout === l} title={TILE_LAYOUTS[l as TileLayout]} aria-label={TILE_LAYOUTS[l as TileLayout]} onclick={() => tiles.setLayout(l as TileLayout)}><span use:icon={[l === "columns" ? "columns-2" : l === "rows" ? "rows-2" : "layout-grid", 15]}></span></button>
            {/each}
          </span>
        {/if}
        <button class="tb" class:on={allLinked} aria-pressed={allLinked} onclick={() => (allLinked ? tiles.unlinkAll() : tiles.linkAll())} aria-label={allLinked ? "Unlink the scrolling" : "Link the scrolling of all tiles"} title={allLinked ? "Unlink the scrolling" : "Scroll all together"}><span use:icon={["link", 15]}></span></button>
        <button class="tb" onclick={() => (picking = true)} aria-label="Add a note beside" title="Add a note beside"><span use:icon={["plus", 16]}></span></button>
        <button class="tb" onclick={more} aria-label="Tiles menu" title="More"><span use:icon={["more-horizontal", 16]}></span></button>
      </div>
    {/if}
    {@render main()}
  </div>
  {#if on}
    {#each settings.tiles.files as p (p)}
      <TileEditor path={p} />
    {/each}
  {/if}
</div>

{#if picking}
  <Switcher placeholder="Open a note beside…" skip={[...(ws.active ? [ws.active] : []), ...settings.tiles.files]} onpick={(p) => tiles.add([p])} onclose={() => (picking = false)} />
{/if}
{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}
{#if naming !== null}
  <Dialog title="Save the tiles as a layout" onclose={() => (naming = null)}>
    <!-- svelte-ignore a11y_autofocus -->
    <input class="name" bind:value={naming} autofocus aria-label="Name of the layout" placeholder="Name" onkeydown={(e) => { if (e.key === "Enter" && naming?.trim()) { tiles.saveLayout(naming.trim()); naming = null; } }} />
    {#snippet actions()}
      <button class="primary" disabled={!naming?.trim()} onclick={() => { if (naming?.trim()) tiles.saveLayout(naming.trim()); naming = null; }}>Save</button>
      <button class="ghost" onclick={() => (naming = null)}>Cancel</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .tiled {
    flex: 1;
    min-height: 0;
    min-width: 0;
    display: flex;
  }
  .tiled > :global(.tile) {
    flex: 1;
    min-width: 0;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .mainpane {
    position: relative;
  }
  .mainpane.linked {
    box-shadow: inset 0 2px 0 var(--link);
  }
  /* side by side: as many as fit, then the row scrolls sideways (on the phone one tile per screen width) */
  .tiled.on.columns {
    overflow-x: auto;
    overflow-y: hidden;
    scroll-snap-type: x proximity;
  }
  .tiled.on.columns > :global(.tile) {
    flex: 1 0 340px;
    border-right: 1px solid var(--line);
    scroll-snap-align: start;
  }
  :global(body.is-mobile) .tiled.on.columns > :global(.tile) {
    flex-basis: 92vw;
  }
  .tiled.on.columns > :global(.tile.folded) {
    flex: 0 0 34px;
    min-width: 34px;
  }
  .tiled.on.columns > :global(.tile.folded .strip) {
    writing-mode: vertical-rl;
    height: 100%;
    padding: 10px 6px;
    align-items: flex-start;
  }
  /* stacked: each tile takes most of the height; the column scrolls */
  .tiled.on.rows {
    flex-direction: column;
    overflow-y: auto;
  }
  .tiled.on.rows > :global(.tile) {
    flex: 0 0 62%;
    min-height: 240px;
    border-bottom: 1px solid var(--line);
  }
  .tiled.on.rows > :global(.tile.mainpane) {
    flex-basis: 70%;
  }
  .tiled.on.rows > :global(.tile.folded) {
    flex: 0 0 auto;
    min-height: 0;
  }
  .tiled.on.grid {
    display: grid;
    grid-template-columns: repeat(var(--cols, 2), minmax(0, 1fr));
    grid-auto-rows: minmax(280px, 1fr);
    overflow: auto;
  }
  .tiled.on.grid > :global(.tile) {
    border-right: 1px solid var(--line);
    border-bottom: 1px solid var(--line);
  }
  .tbar {
    flex: none;
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 36px;
    padding: 2px 4px 2px 12px;
    border-bottom: 1px solid var(--line);
    background: var(--bg);
  }
  .main {
    flex: 1;
  }
  .small {
    font-size: 12px;
  }
  .chip {
    display: inline-flex;
    color: var(--link);
    margin-right: 4px;
  }
  .seg {
    display: inline-flex;
    border: 1px solid var(--line);
    border-radius: var(--pill, 999px);
    overflow: hidden;
    margin-right: 4px;
  }
  .seg button {
    border: 0;
    border-radius: 0;
    height: 28px;
    min-height: 28px;
    width: 32px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    color: var(--muted);
  }
  .seg button.on {
    background: var(--accent-soft);
    color: var(--text);
  }
  .tb {
    flex: none;
    width: 30px;
    height: 30px;
    min-height: 30px;
    padding: 0;
    border: 0;
    border-radius: 15px;
    background: transparent;
    color: var(--muted);
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .tb:hover,
  .tb.on {
    background: var(--accent-soft);
    color: var(--text);
  }
  :global(body.is-mobile) .tb {
    width: 36px;
    height: 36px;
    border-radius: 18px;
  }
  .name {
    width: 100%;
    box-sizing: border-box;
  }
</style>
