<script lang="ts" module>
  /** One stop of the tour: the part it shows (by selector), its name and what to know about it. `before` moves the
   *  app to where the part is (a phone screen, the laptop's column) and may say the step does not apply here. */
  export interface TourStep {
    title: string;
    text: string;
    /** The element to light up; none (or not found) shows the card in the middle. */
    sel?: string;
    /** A key to show beside the title, already pretty. */
    keys?: string;
    /** Whether the stop applies at all (asked once, when the tour starts). */
    when?: () => boolean;
    before?: () => void | false | Promise<void | false>;
  }
</script>

<script lang="ts">
  // 0.41.0 (his ask: after the first setup, show people around the app): a tour over the real app. Each step dims
  // everything but one part (named as in Settings › General › Parts, kit/parts.ts) and says what it is for in a card
  // with Back / Next at its bottom, in reach of the thumb. Keys: → or Enter next, ← back, Esc ends.
  import { onMount, tick } from "svelte";

  let { steps, onclose }: { steps: TourStep[]; onclose: () => void } = $props();
  const phone = document.body.classList.contains("is-mobile");

  let at = $state(0);
  let shown: number[] = $state([]); // the steps that apply here, by index into `steps`
  let rect = $state<DOMRect | null>(null);
  let cardH = $state(160);
  let vw = $state(innerWidth);
  let vh = $state(innerHeight);
  let busy = false;
  let cardEl: HTMLElement | undefined = $state();

  const step = $derived(steps[at]);
  const pos = $derived(shown.indexOf(at));
  const total = $derived(shown.length || steps.length);

  let queued: (() => void) | null = null;
  async function go(i: number, dir: 1 | -1) {
    if (busy) {
      // a tap while the app moves counts once it has: taps are never lost
      queued = () => void go(at + dir, dir);
      return;
    }
    busy = true;
    try {
      while (i >= 0 && i < steps.length) {
        const ok = (await steps[i].before?.()) !== false;
        if (ok) break;
        shown = shown.filter((n) => n !== i);
        i += dir;
      }
      if (i < 0) i = shown[0] ?? 0;
      if (i >= steps.length) return onclose();
      if (!shown.includes(i)) shown = [...shown, i].sort((a, b) => a - b);
      at = i;
      await tick();
      // give a screen change (the phone's swipe, a column opening) time to settle before measuring
      await new Promise((r) => setTimeout(r, phone ? 380 : 220));
      measure();
      cardEl?.querySelector<HTMLElement>(".tnext")?.focus({ preventScroll: true });
    } finally {
      busy = false;
      const q = queued;
      queued = null;
      q?.();
    }
  }
  function measure() {
    vw = innerWidth;
    vh = innerHeight;
    const s = steps[at]?.sel;
    const el = s ? [...document.querySelectorAll<HTMLElement>(s)].find((e) => e.getClientRects().length && e.offsetParent !== null) : null;
    const r = el?.getBoundingClientRect();
    rect = r && r.width > 2 && r.height > 2 ? r : null;
  }
  const next = () => void go(at + 1, 1);
  const prev = () => at > 0 && void go(at - 1, -1);

  onMount(() => {
    // Which steps apply is only known by asking each one in turn: count them all as they come.
    shown = steps.map((_, i) => i);
    void go(0, 1);
    const onResize = () => measure();
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  });

  function key(e: KeyboardEvent) {
    const k = e.key;
    const onButton = !!(e.target as HTMLElement)?.closest?.(".tcard button");
    if (k === "Tab" || ((k === "Enter" || k === " ") && onButton)) return;
    if (k === "Escape") onclose();
    else if (k === "ArrowRight" || k === "Enter") next();
    else if (k === "ArrowLeft") prev();
    // nothing else reaches the app while the tour runs
    e.preventDefault();
    e.stopPropagation();
  }

  /** The lit part, a little larger than the element, kept on screen. */
  const PAD = 6;
  const hole = $derived.by(() => {
    if (!rect) return null;
    const x = Math.max(3, rect.left - PAD);
    const y = Math.max(3, rect.top - PAD);
    return { x, y, w: Math.min(vw - 3, rect.right + PAD) - x, h: Math.min(vh - 3, rect.bottom + PAD) - y };
  });
  /** The card: under the part if it fits, else over it, else at the bottom (the phone) or inside the part. */
  const cardW = $derived(Math.min(phone ? vw - 24 : 380, vw - 24));
  const card = $derived.by(() => {
    const gap = 12;
    if (!hole) return { left: (vw - cardW) / 2, top: phone ? vh - cardH - 24 : (vh - cardH) / 2 };
    const cx = hole.x + hole.w / 2;
    const left = Math.min(Math.max(12, cx - cardW / 2), vw - cardW - 12);
    const below = hole.y + hole.h + gap;
    const above = hole.y - gap - cardH;
    if (phone) {
      // the phone: the card keeps to the bottom unless the part is there
      const bottom = vh - cardH - 24;
      if (hole.y + hole.h < bottom - gap) return { left, top: bottom };
      return { left, top: Math.max(12, above) };
    }
    if (below + cardH < vh - 12) return { left, top: below };
    if (above > 12) return { left, top: above };
    return { left, top: Math.max(12, hole.y + hole.h - cardH - 24) };
  });
</script>

<svelte:window onkeydowncapture={key} />

<div class="tour" role="dialog" aria-modal="true" aria-label="Tour of the app">
  <!-- the veil takes every tap, so nothing behind changes while the tour runs -->
  <div class="tcatch" aria-hidden="true"></div>
  {#if hole}
    <div class="thole" style="left:{hole.x}px;top:{hole.y}px;width:{hole.w}px;height:{hole.h}px"></div>
  {:else}
    <div class="tdim"></div>
  {/if}
  <div class="tcard" bind:this={cardEl} bind:clientHeight={cardH} style="left:{card.left}px;top:{card.top}px;width:{cardW}px">
    <div class="thead">
      <span class="tcount">{pos + 1} of {total}</span>
      <button class="ghost tend" onclick={onclose}>End tour</button>
    </div>
    <h2>{step.title}{#if step.keys}<kbd>{step.keys}</kbd>{/if}</h2>
    <p>{step.text}</p>
    <div class="tdots" aria-hidden="true">
      {#each shown as n (n)}<i class:on={n === at}></i>{/each}
    </div>
    <div class="tacts">
      <button class="ghost" onclick={prev} disabled={pos <= 0}>Back</button>
      <button class="primary tnext" onclick={next}>{pos >= total - 1 ? "Done" : "Next"}</button>
    </div>
  </div>
</div>

<style>
  .tour {
    position: fixed;
    inset: 0;
    z-index: 90;
  }
  .tcatch {
    position: absolute;
    inset: 0;
  }
  .tdim {
    position: absolute;
    inset: 0;
    background: rgb(0 0 0 / 0.5);
  }
  .thole {
    position: absolute;
    border-radius: var(--radius);
    box-shadow:
      0 0 0 2px var(--accent),
      0 0 0 200vmax rgb(0 0 0 / 0.5);
    transition: all 0.25s ease;
    pointer-events: none;
  }
  .tcard {
    position: absolute;
    box-sizing: border-box;
    padding: 14px 16px 12px;
    background: var(--paper);
    color: var(--text);
    border-radius: var(--radius-card, 14px);
    box-shadow: 0 8px 30px rgb(0 0 0 / 0.28);
    transition:
      top 0.25s ease,
      left 0.25s ease;
  }
  .thead {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .tcount {
    font-size: 12px;
    color: var(--muted);
  }
  .tend {
    font-size: 13px;
    padding: 2px 6px;
    min-height: 0;
  }
  h2 {
    margin: 4px 0 6px;
    font: 600 19px/1.25 var(--title-font);
    display: flex;
    align-items: baseline;
    gap: 8px;
    flex-wrap: wrap;
  }
  kbd {
    font: 500 12px var(--font);
    color: var(--muted);
    background: var(--bg-2);
    border-radius: 5px;
    padding: 1px 6px;
  }
  p {
    margin: 0 0 10px;
    line-height: 1.45;
    font-size: 15px;
  }
  .tdots {
    display: flex;
    gap: 5px;
    margin-bottom: 10px;
  }
  .tdots i {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--line);
  }
  .tdots i.on {
    background: var(--accent);
  }
  .tacts {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .tacts button {
    min-width: 84px;
  }
  :global(body.is-mobile) .tacts button {
    min-height: 44px;
    flex: 1;
  }
</style>
