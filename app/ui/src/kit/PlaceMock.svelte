<script lang="ts">
  // 0.46.0 (his ask: "the whole section for keys and buttons and toolbars is very confusing as to what changes what
  // and where… add visual cues, like stylized mockups showing the button or buttons you are about to change and the
  // layout you just selected updating"): a small drawing of the phone or laptop with the place being arranged lit in
  // the accent, drawn from the live settings, so every change shows at once. `hl` rings the button being changed.
  import { icon } from "./icon";

  type Spot = "files" | "header" | "topbar" | "keyboard" | "screens";
  let {
    device = "phone",
    spot,
    rows = [],
    hl = null,
    side = "top",
    names = [],
    hlName = null,
  }: {
    device?: "phone" | "laptop";
    spot: Spot;
    /** The place's buttons as icon names, in rows (one row for every place but the Folders toolbar). */
    rows?: string[][];
    /** The icon name of the button being changed. */
    hl?: string | null;
    side?: "top" | "left" | "right";
    /** The Screen row's names (spot "screens"). */
    names?: string[];
    hlName?: string | null;
  } = $props();

  const flat = $derived(rows.flat());
  const screenNames = $derived(spot === "screens" && names.length ? names : ["Library", "Files", "Note", "Panels"]);
</script>

{#snippet btns(list: string[], size = 11, empty = true)}
  {#each list as ic, i (ic + i)}
    <span class="mi" class:hl={hl === ic}><span use:icon={[ic, size]}></span></span>
  {:else}
    {#if empty}<span class="none">no buttons</span>{/if}
  {/each}
{/snippet}

{#snippet lines(n: number, short = false)}
  {#each Array(n) as _, i (i)}<i class="ln" style="width:{short ? 40 + ((i * 23) % 40) : 70 + ((i * 17) % 28)}%"></i>{/each}
{/snippet}

<div class="mock {device}" aria-hidden="true">
  {#if device === "phone"}
    <div class="screen">
      <div class="srow" class:lit={spot === "screens"}>
        {#each screenNames.slice(0, 4) as n, i (n + i)}<span class="sn" class:on={spot === "screens" ? hlName === n : n === (spot === "files" ? "Files" : "Note")}>{n}</span>{/each}
        <span class="app"><i class="dot"></i><span use:icon={["settings", 9]}></span><span use:icon={["more-vertical", 9]}></span></span>
      </div>
      {#if spot === "files" || spot === "screens"}
        <div class="body files" class:sidel={spot === "files" && side === "left"} class:sider={spot === "files" && side === "right"}>
          {#if spot === "files"}
            <div class="tbar" class:col={side !== "top"} class:lit={true}>
              {#each rows as r, ri (ri)}<div class="trow">{@render btns(r)}</div>{:else}<div class="trow">{@render btns([])}</div>{/each}
            </div>
          {/if}
          <div class="main">
            <i class="find"></i>
            {#each Array(10) as _, i (i)}<div class="item"><span class="fi" use:icon={[i < 3 ? "folder" : "file-text", 9]}></span><i class="ln" style="width:{45 + ((i * 19) % 40)}%"></i></div>{/each}
          </div>
        </div>
      {:else}
        <div class="nhead" class:lit={spot === "header"}>
          <span class="where"><i class="ln" style="width:70%"></i></span>
          {#if spot === "header"}{@render btns(flat)}{/if}
          <span class="tabc">2</span>
        </div>
        <div class="body note">
          <i class="ttl"></i>
          {@render lines(spot === "keyboard" ? 4 : 8)}
        </div>
        {#if spot === "keyboard"}
          <div class="kbar lit">{@render btns(flat.slice(0, 7))}</div>
          <div class="keys">{#each Array(30) as _, i (i)}<i></i>{/each}</div>
        {/if}
      {/if}
    </div>
  {:else}
    <div class="screen">
      <div class="lbar" class:lit={spot === "topbar"}>
        <span class="tab lib">Library</span><span class="tab on">Note</span><span class="grow"></span>
        {#if spot === "topbar"}{@render btns(flat)}{/if}
        <span use:icon={["settings", 10]}></span><span use:icon={["more-vertical", 10]}></span>
      </div>
      <div class="lmain">
        <div class="side" class:sidel={spot === "files" && side === "left"} class:sider={spot === "files" && side === "right"}>
          <div class="tbar" class:col={spot === "files" && side !== "top"} class:lit={spot === "files"}>{#if spot === "files"}{#each rows.length ? rows.slice(0, 2) : [[]] as r, ri (ri)}<div class="trow">{@render btns(r, 9)}</div>{/each}{:else}<div class="trow">{#each ["file-plus", "folder-plus", "layout-grid", "sliders-horizontal"] as ic (ic)}<span class="mi"><span use:icon={[ic, 9]}></span></span>{/each}</div>{/if}</div>
          <div class="main">{#each Array(6) as _, i (i)}<div class="item"><span class="fi" use:icon={[i < 2 ? "folder" : "file-text", 8]}></span><i class="ln" style="width:{50 + ((i * 19) % 40)}%"></i></div>{/each}</div>
        </div>
        <div class="note"><i class="ttl"></i>{@render lines(6)}</div>
      </div>
    </div>
  {/if}
</div>

<style>
  .mock {
    display: flex;
    justify-content: center;
    padding: 10px 0 12px;
    --lit: var(--accent-ink, var(--accent));
    --ink: color-mix(in srgb, var(--muted) 55%, transparent);
  }
  .screen {
    position: relative;
    background: var(--bg);
    border: 1.5px solid color-mix(in srgb, var(--muted) 40%, transparent);
    overflow: hidden;
    display: flex;
    flex-direction: column;
    color: var(--muted);
    font: 600 8px/1 var(--font);
  }
  .phone .screen {
    width: 170px;
    height: 250px;
    border-radius: 18px;
    padding: 8px 6px 6px;
  }
  .laptop .screen {
    width: 300px;
    height: 180px;
    border-radius: 8px;
  }
  .lit {
    outline: 2px solid var(--lit);
    outline-offset: -2px;
    background: color-mix(in srgb, var(--lit) 14%, transparent) !important;
    color: var(--text) !important;
    border-radius: 6px;
  }
  .ln {
    display: block;
    height: 4px;
    border-radius: 2px;
    background: var(--ink);
    margin: 4px 0;
  }
  .srow {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 3px 2px;
    margin-bottom: 6px;
  }
  .sn {
    flex: 1;
    text-align: center;
    padding: 3px 0;
    border-radius: 5px;
    white-space: nowrap;
    overflow: hidden;
  }
  .sn.on {
    background: color-mix(in srgb, var(--text) 12%, transparent);
    color: var(--text);
  }
  .srow.lit .sn.on {
    background: var(--lit);
    color: var(--paper);
  }
  .app {
    display: flex;
    align-items: center;
    gap: 3px;
    padding-left: 2px;
  }
  .dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--muted);
  }
  .body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .body.files {
    flex-direction: column;
  }
  .side.sidel {
    flex-direction: row;
  }
  .side.sider {
    flex-direction: row-reverse;
  }
  .body.sidel {
    flex-direction: row;
  }
  .body.sider {
    flex-direction: row-reverse;
  }
  .tbar {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 3px;
    margin-bottom: 4px;
  }
  .tbar.col .trow {
    flex-direction: column;
  }
  .tbar.col {
    flex-direction: row;
    margin: 0 4px;
    align-self: flex-start;
  }
  .trow {
    display: flex;
    justify-content: space-around;
    align-items: center;
    gap: 3px;
  }
  .mi {
    display: inline-flex;
    padding: 2px;
    border-radius: 50%;
  }
  .mi.hl {
    background: var(--lit);
    color: var(--paper);
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--lit) 35%, transparent);
  }
  .none {
    font-weight: 500;
    opacity: 0.8;
  }
  .main {
    flex: 1;
    min-width: 0;
  }
  .find {
    display: block;
    height: 10px;
    border-radius: 5px;
    background: color-mix(in srgb, var(--text) 8%, transparent);
    margin: 0 2px 6px;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 2px 4px;
  }
  .item .ln {
    margin: 0;
  }
  .fi {
    display: inline-flex;
    flex: none;
  }
  .nhead {
    display: flex;
    align-items: center;
    gap: 3px;
    padding: 4px;
    margin-bottom: 6px;
  }
  .where {
    flex: 1;
  }
  .tabc {
    border: 1px solid currentColor;
    border-radius: 3px;
    padding: 1px 3px;
    font-size: 7px;
  }
  .note {
    padding: 0 6px;
  }
  .ttl {
    display: block;
    height: 8px;
    width: 50%;
    border-radius: 3px;
    background: color-mix(in srgb, var(--text) 35%, transparent);
    margin: 4px 0 8px;
  }
  .kbar {
    display: flex;
    justify-content: space-around;
    padding: 4px 2px;
    margin: 4px 0 3px;
  }
  .keys {
    display: grid;
    grid-template-columns: repeat(10, 1fr);
    gap: 2px;
    padding: 2px;
  }
  .keys i {
    height: 12px;
    border-radius: 2px;
    background: color-mix(in srgb, var(--text) 10%, transparent);
  }
  .lbar {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 5px 6px;
    background: var(--bg-2);
  }
  .tab {
    padding: 3px 8px;
    border-radius: 4px;
  }
  .tab.on {
    background: color-mix(in srgb, var(--text) 10%, transparent);
    color: var(--text);
  }
  .grow {
    flex: 1;
  }
  .lmain {
    flex: 1;
    display: flex;
    min-height: 0;
  }
  .side {
    display: flex;
    flex-direction: column;
    width: 38%;
    padding: 4px;
    background: var(--bg-2);
  }
  .lmain .note {
    flex: 1;
    padding: 6px 14px;
  }
</style>
