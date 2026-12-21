<script lang="ts">
  // 0.37.0 (his ask): Settings › General › Parts of the app. The official name of each part, on pictures of the app
  // (laptop, phone), numbered; tap a number or a name to mark it on both. The names are in kit/parts.ts.
  import { pictures, partsOf } from "../kit/parts";
  import { commands, pretty } from "../state/commands.svelte";
  import { isPhone } from "../device";

  let device: "laptop" | "phone" = $state(isPhone ? "phone" : "laptop");
  let marked: number | null = $state(null);
  let big: string | null = $state(null);
  const pics = $derived(pictures(device));
  const list = $derived(partsOf(device));
  const keyOf = (id?: string) => (id && commands.keysOf(id) ? pretty(commands.keysOf(id)) : "");
  const mark = (n: number) => (marked = marked === n ? null : n);
  const bigPic = $derived(pics.find((p) => p.id === big));
</script>

<p class="muted intro">The name of each part of the app. Menus, hints and shortcuts use these names.</p>
<div class="row devs" role="group" aria-label="Device">
  <button class="pill" aria-pressed={device === "laptop"} onclick={() => { device = "laptop"; marked = null; }}>Laptop</button>
  <button class="pill" aria-pressed={device === "phone"} onclick={() => { device = "phone"; marked = null; }}>Phone</button>
</div>

<div class="pics" class:phone={device === "phone"}>
  {#each pics as p (p.id)}
    <figure class="pic" data-pic={p.id}>
      <div class="frame" style="aspect-ratio:{p.w} / {p.h}">
        <button class="open" onclick={() => (big = p.id)} aria-label="Show {p.name} larger"><img src={p.src} alt={p.name} loading="lazy" draggable="false" /></button>
        {#each p.parts as s (s.n)}
          <button class="spot" class:on={marked === s.n} style="left:{s.x}%;top:{s.y}%" onclick={() => mark(s.n)} aria-label="{s.n}: {s.part.name}" title={s.part.name}>{s.n}</button>
        {/each}
      </div>
      {#if device === "phone"}<figcaption class="muted small">{p.name.replace("Phone: ", "")}</figcaption>{/if}
    </figure>
  {/each}
</div>

<ol class="names" aria-label="Parts of the app">
  {#each list as { n, part } (n)}
    <li>
      <button class="name" class:on={marked === n} onclick={() => mark(n)} data-part={part.id}>
        <span class="num">{n}</span>
        <span class="txt"><strong>{part.name}</strong>{#if keyOf(part.key)}<span class="key">{keyOf(part.key)}</span>{/if}<span class="muted what">{part.what}</span></span>
      </button>
    </li>
  {/each}
</ol>

{#if bigPic}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="veil bigveil" onclick={() => (big = null)}>
    <div class="bigpic" role="dialog" aria-label={bigPic.name}>
      <img src={bigPic.src} alt={bigPic.name} draggable="false" />
      {#each bigPic.parts as s (s.n)}
        <span class="spot" class:on={marked === s.n} style="left:{s.x}%;top:{s.y}%">{s.n}</span>
      {/each}
    </div>
  </div>
{/if}

<svelte:window onkeydown={(e) => { if (big && e.key === "Escape") { e.stopPropagation(); big = null; } }} />

<style>
  .intro {
    margin: 0 0 10px;
  }
  .devs {
    gap: 8px;
    margin-bottom: 12px;
  }
  .pics {
    display: flex;
    gap: 10px;
  }
  .pic {
    margin: 0;
    flex: 1 1 0;
    min-width: 0;
  }
  .pics.phone .pic {
    max-width: 220px;
  }
  figcaption {
    text-align: center;
    margin-top: 4px;
  }
  .frame {
    position: relative;
    width: 100%;
  }
  .open {
    display: block;
    width: 100%;
    height: 100%;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 8px;
    overflow: hidden;
    background: none;
    cursor: zoom-in;
  }
  img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
  .frame {
    container-type: inline-size;
  }
  .spot {
    position: absolute;
    transform: translate(-50%, -50%);
    box-sizing: border-box;
    width: clamp(15px, 2.6cqw, 24px);
    height: clamp(15px, 2.6cqw, 24px);
    min-width: 0;
    min-height: 0;
    max-height: none;
    padding: 0;
    margin: 0;
    border-radius: 50%;
    border: 1.5px solid var(--paper, #fff);
    background: var(--accent);
    color: var(--paper, #fff);
    font: 600 clamp(9px, 1.4cqw, 12px) / 1 var(--font);
    font-size: clamp(9px, 1.4cqw, 12px) !important; /* 0.45.3: the phone's bigger button text must not swell the numbers */
    line-height: 1 !important;
    display: grid;
    place-items: center;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.3);
    transition: transform 0.15s;
  }
  .pics.phone .spot {
    width: clamp(15px, 9cqw, 22px);
    height: clamp(15px, 9cqw, 22px);
    font-size: clamp(9px, 5cqw, 11px) !important;
  }
  .spot.on {
    transform: translate(-50%, -50%) scale(1.5);
    z-index: 1;
  }
  .names {
    list-style: none;
    margin: 14px 0 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
    gap: 2px 12px;
  }
  .name {
    display: flex;
    gap: 10px;
    align-items: flex-start;
    width: 100%;
    text-align: left;
    padding: 7px 8px;
    border: 0;
    border-radius: var(--radius, 8px);
    background: none;
    color: var(--text);
    min-height: 0;
    height: auto;
    font: inherit;
  }
  .name.on {
    background: var(--accent-soft);
  }
  .num {
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    background: var(--accent);
    color: var(--paper, #fff);
    font: 600 11px/22px var(--font);
    text-align: center;
  }
  .txt {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 2px 8px;
    min-width: 0;
  }
  .key {
    font-size: var(--fs-small, 12px);
    color: var(--muted);
    font-family: var(--mono);
  }
  .what {
    flex-basis: 100%;
    font-size: var(--fs-small, 13px);
  }
  .bigveil {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: grid;
    place-items: center;
    background: rgb(0 0 0 / 0.55);
    padding: 16px;
  }
  .bigpic {
    position: relative;
    max-width: min(100%, 1280px);
    max-height: 100%;
    height: auto;
    width: auto;
  }
  .bigpic .spot {
    width: 24px;
    height: 24px;
    font-size: 12px !important;
  }
  .bigpic img {
    height: auto;
    max-height: calc(100vh - 32px);
    width: auto;
    max-width: 100%;
    border-radius: 8px;
  }
</style>
