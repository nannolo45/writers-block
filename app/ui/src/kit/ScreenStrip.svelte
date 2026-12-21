<script lang="ts" module>
  export type StripScreen = { id: string; name: string };
</script>

<script lang="ts">
  // The screen strip (PLAN, section 7, "Swiping between screens"): the phone shows one screen of a row at a time,
  // and a swipe left or right moves one screen. The screen follows the finger and snaps into place. The screens'
  // names sit in a thin row on top; tap a name to jump there, or swipe along the row.
  //
  // Swipes that belong to the screen win: nothing moves when the finger starts on something that handles its own
  // drags (`touch-action: none`, `data-no-swipe`, a text field, something that scrolls sideways), while text is
  // selected, after a long press, or when the move is more down than across. The screen edges are left to Android's
  // back gesture. Every screen stays built while hidden, so the note keeps its cursor and scroll.
  //
  // At rest no screen is moved with a transform: a transform would make the screen the frame of everything
  // `position: fixed` inside it (menus, the toolbar above the keyboard).
  import type { Snippet } from "svelte";
  import { onMount } from "svelte";
  import { icon } from "./icon";
  // Each screen's icon: shown only by looks that draw the row as a bar of icons (Studio Pop, kit/looks.css).
  const ICONS: Record<string, string> = {
    library: "library", files: "folder", note: "pen-line", panels: "panel-right", plan: "list-tree", map: "map",
    manuscript: "scroll-text", board: "kanban", pane: "kanban", order: "list-ordered", revision: "highlighter",
    versions: "history", binder: "book-open", submissions: "send", bible: "users", book: "book", booksettings: "settings-2",
  };

  let {
    screens,
    current,
    onchange,
    screen,
    end,
  }: {
    screens: StripScreen[];
    current: string;
    onchange: (id: string) => void;
    screen: Snippet<[string]>;
    /** 0.45.3: what belongs to the whole app (sync, Settings, More) at the end of the row */
    end?: Snippet;
  } = $props();

  // While he types, a row of names drawn at the bottom (some looks) steps aside, so it never sits between the
  // text and the keyboard toolbar. Typing: an editable thing has focus and the screen got shorter (the keyboard).
  let typing = $state(false);
  onMount(() => {
    let tall = window.innerHeight;
    const check = () => {
      const vv = window.visualViewport;
      const h = vv ? vv.height : window.innerHeight;
      tall = Math.max(tall, window.innerHeight);
      const el = document.activeElement as HTMLElement | null;
      const editable = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA)$/.test(el.tagName));
      typing = editable && h < tall - 120;
    };
    const later = () => setTimeout(check, 60);
    window.visualViewport?.addEventListener("resize", check);
    window.addEventListener("resize", check);
    document.addEventListener("focusin", later);
    document.addEventListener("focusout", later);
    const turned = () => (tall = 0);
    window.screen.orientation?.addEventListener?.("change", turned);
    return () => {
      window.visualViewport?.removeEventListener("resize", check);
      window.removeEventListener("resize", check);
      document.removeEventListener("focusin", later);
      document.removeEventListener("focusout", later);
      window.screen.orientation?.removeEventListener?.("change", turned);
    };
  });
  const EDGE = 28; // px from each side of the screen, left to Android
  const DECIDE = 10; // px of movement before deciding swipe or not
  const LONG = 350; // ms: a press held this long is a long press (selection, menu), never a swipe

  let root: HTMLDivElement;
  // The row of names: when they do not all fit (a story's row has eight), the row slides so the current one is in
  // the middle; at either end it stops at the first or the last name.
  let namesBox: HTMLDivElement | undefined = $state();
  let namesTrack: HTMLDivElement | undefined = $state();
  let namesX = $state(0);
  function placeNames() {
    if (!namesBox || !namesTrack) return;
    const w = namesBox.clientWidth;
    const t = namesTrack.scrollWidth;
    if (t <= w) return void (namesX = (w - t) / 2);
    const b = namesTrack.children[index] as HTMLElement | undefined;
    if (!b) return;
    const want = b.offsetLeft + b.offsetWidth / 2 - w / 2;
    namesX = -Math.max(0, Math.min(t - w, want));
  }
  $effect(() => {
    void index;
    void screens.length;
    requestAnimationFrame(placeNames);
  });
  $effect(() => {
    if (!namesBox) return;
    const ro = new ResizeObserver(placeNames);
    ro.observe(namesBox);
    return () => ro.disconnect();
  });
  let box: HTMLElement;
  let dx = $state(0);
  let dragging = $state(false);
  let settling = $state(false);
  let settleTimer: ReturnType<typeof setTimeout> | null = null;
  let justSwiped = false;

  const index = $derived(Math.max(0, screens.findIndex((s) => s.id === current)));

  type Track = { id: number; x0: number; y0: number; t0: number; lastX: number; lastT: number; v: number; state: "maybe" | "swipe" };
  let track: Track | null = null;

  function blocked(target: EventTarget | null, x: number): boolean {
    const w = box.clientWidth;
    const left = box.getBoundingClientRect().left;
    if (x - left < EDGE || left + w - x < EDGE) return true;
    const sel = document.getSelection();
    if (sel && !sel.isCollapsed && root.contains(sel.anchorNode)) return true;
    for (let el = target as HTMLElement | null; el && el !== root; el = el.parentElement) {
      if (el.dataset?.noSwipe !== undefined) return true;
      if (el.dataset?.stripNames !== undefined) return false; // the row of names always swipes
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return true;
      const cs = getComputedStyle(el);
      if (cs.touchAction === "none" || cs.touchAction === "pan-x") return true;
      if ((cs.overflowX === "auto" || cs.overflowX === "scroll") && el.scrollWidth > el.clientWidth + 8) return true; // a few pixels too wide is not a row to scroll
    }
    return false;
  }

  function down(e: PointerEvent) {
    if (e.pointerType === "mouse" || !e.isPrimary || screens.length < 2) return;
    if (blocked(e.target, e.clientX)) return;
    track = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: e.timeStamp, lastX: e.clientX, lastT: e.timeStamp, v: 0, state: "maybe" };
  }

  function move(e: PointerEvent) {
    const t = track;
    if (!t || e.pointerId !== t.id) return;
    const mx = e.clientX - t.x0;
    const my = e.clientY - t.y0;
    if (t.state === "maybe") {
      if (Math.abs(mx) < DECIDE && Math.abs(my) < DECIDE) {
        if (e.timeStamp - t.t0 > LONG) track = null;
        return;
      }
      if (e.timeStamp - t.t0 > LONG || Math.abs(mx) < Math.abs(my) * 1.2) {
        track = null;
        return;
      }
      t.state = "swipe";
      dragging = true;
      if (settleTimer) clearTimeout(settleTimer);
      settling = false;
      try {
        root.setPointerCapture(e.pointerId);
      } catch {
        /* the pointer may already be gone */
      }
      (document.activeElement as HTMLElement | null)?.blur?.();
    }
    const dt = e.timeStamp - t.lastT;
    if (dt > 0) t.v = 0.7 * ((e.clientX - t.lastX) / dt) + 0.3 * t.v;
    t.lastX = e.clientX;
    t.lastT = e.timeStamp;
    const atEnd = (mx > 0 && index === 0) || (mx < 0 && index === screens.length - 1);
    dx = atEnd ? mx / 3 : mx;
  }

  function up(e: PointerEvent) {
    const t = track;
    if (!t || e.pointerId !== t.id) return;
    track = null;
    if (t.state !== "swipe") return;
    justSwiped = true;
    setTimeout(() => (justSwiped = false), 0);
    const w = box.clientWidth || 1;
    let to = index;
    const fling = Math.abs(t.v) > 0.35;
    if ((dx < -w * 0.25 || (fling && t.v < 0)) && index < screens.length - 1) to = index + 1;
    else if ((dx > w * 0.25 || (fling && t.v > 0)) && index > 0) to = index - 1;
    settle();
    if (to !== index) onchange(screens[to].id);
  }

  function cancel(e: PointerEvent) {
    if (!track || e.pointerId !== track.id) return;
    const was = track.state;
    track = null;
    if (was === "swipe") settle();
  }

  function settle() {
    dragging = false;
    settling = true;
    dx = 0;
    if (settleTimer) clearTimeout(settleTimer);
    settleTimer = setTimeout(() => (settling = false), 260);
  }

  /** A tap that ends a swipe must not also press what it ended on. */
  function click(e: MouseEvent) {
    if (justSwiped) {
      e.stopPropagation();
      e.preventDefault();
    }
  }

  // A jump by name or by Back also slides, so the eye sees where the screen went.
  let last = -1;
  $effect.pre(() => {
    const i = index;
    if (last >= 0 && last !== i && !dragging) {
      settling = true;
      if (settleTimer) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => (settling = false), 260);
    }
    last = i;
  });

  const moving = $derived(dragging || settling);
  function place(i: number) {
    if (!moving) return i === index ? "" : `transform: translateX(${(i - index) * 100}%)`;
    return `transform: translateX(calc(${(i - index) * 100}% + ${dx}px))`;
  }
</script>

<div
  class="strip"
  class:dragging
  class:typing
  bind:this={root}
  onpointerdowncapture={down}
  onpointermovecapture={move}
  onpointerupcapture={up}
  onpointercancelcapture={cancel}
  onclickcapture={click}
>
  {#if screens.length > 1}
    <nav class="landmark" aria-label="Screens">
    <div class="names" data-strip-names role="tablist" aria-label="Screens" bind:this={namesBox}>
      <div class="track" bind:this={namesTrack} style="transform: translateX({namesX}px)">
        {#each screens as s, i (s.id)}
          <button class="name" class:on={i === index} role="tab" aria-selected={i === index} onclick={() => onchange(s.id)}><span class="nico" use:icon={[ICONS[s.id] ?? "circle", 20]}></span><span class="nlabel">{s.name}</span></button>
        {/each}
      </div>
      {#if end}<div class="send">{@render end()}</div>{/if}
    </div>
    </nav>
  {/if}
  <main
    class="screens"
    bind:this={box}
  >
    {#each screens as s, i (s.id)}
      {@const near = Math.abs(i - index) <= 1}
      <div
        class="screen"
        class:here={i === index}
        class:shown={i === index || (moving && near)}
        class:animate={settling && !dragging}
        style={place(i)}
        inert={i !== index}
        aria-hidden={i !== index}
        data-screen={s.id}
        role="region"
        aria-label="{s.name} screen"
      >
        {@render screen(s.id)}
      </div>
    {/each}
  </main>
</div>

<style>
  .landmark {
    display: contents;
  }
  .strip {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
  .strip.dragging {
    user-select: none;
    -webkit-user-select: none;
  }
  .names {
    flex: none;
    display: flex;
    padding: 3px 0;
    background: var(--bg-2);
    border-bottom: 1px solid var(--line);
    overflow: hidden;
    touch-action: pan-y;
  }
  /* 0.45.3 (his note: the Files toolbar is for views and new files): the app-wide buttons end the Screen row */
  .send {
    flex: none;
    display: flex;
    align-items: center;
    gap: 0;
    margin-left: 2px;
  }
  .send :global(button) {
    min-width: 36px;
    padding: 0 4px;
  }
  .track {
    min-width: 0;
    display: flex;
    gap: 2px;
    padding: 0 8px;
    transition: transform 0.2s ease;
  }
  .name {
    flex: none;
    height: 26px;
    padding: 0 12px;
    border: 0;
    border-radius: var(--pill);
    background: transparent;
    color: var(--muted);
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
  }
  .nico {
    display: none;
  }
  .name.on {
    background: var(--accent-soft);
    color: var(--text);
  }
  .screens {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: clip;
    touch-action: pan-y;
  }
  /* Sideways moves are the strip's; up and down still scroll. Screens that handle their own drags set
     touch-action: none on those parts, which the strip sees and leaves alone. */
  :global(:where([data-screen]) *) {
    touch-action: pan-y;
  }
  .screen {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    visibility: hidden;
    background: var(--bg);
  }
  .screen.shown {
    visibility: visible;
  }
  .screen.animate {
    transition: transform 0.24s cubic-bezier(0.2, 0.7, 0.2, 1);
  }
  @media (prefers-reduced-motion: reduce) {
    .screen.animate {
      transition: none;
    }
  }
</style>
