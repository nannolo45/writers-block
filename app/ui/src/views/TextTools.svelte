<script lang="ts">
  // 0.30.0 (his ask: "the note view needs easy access to some typography tools like text size, font, highlights"):
  // one small panel from the note's Aa button (laptop: its header; phone: the toolbar above the keyboard, and ⋯).
  // Size and font of the writing, the marks for the selection, the highlight's colour. Pressing Aa again closes it.
  // Pressing its buttons keeps the cursor in the note, so the phone's keyboard stays up.
  import { zoomOf, zoomReset, zoomStep } from "../kit/noteZoom";
  import { settings, saveSettings } from "../state/settings.svelte";
  import { ws } from "../state/workspace.svelte";
  import { FONTS, fontFamily, myFonts, lookOf, prefsOf, lookPalette } from "../kit/looks";
  import { icon } from "../kit/icon";
  import { commands, isMac, pretty } from "../state/commands.svelte";

  let { x = 0, y = 0, phone = false, onclose, onsettings }: { x?: number; y?: number; phone?: boolean; onclose: () => void; onsettings: () => void } = $props();

  const OLD_FONT: Record<string, string> = { serif: "literata", sans: "nunito", mono: "mono" };
  const look = $derived(lookOf(settings.look));
  const lookFont = $derived(prefsOf(look.id, settings.lookPrefs).write);
  const writeFont = $derived(settings.lookPrefs?.[look.id]?.write ?? (look.id === "classic" ? OLD_FONT[settings.font] : undefined) ?? lookFont);
  const allFonts = $derived([...FONTS.map(([v, l]) => [v, l] as [string, string]), ...myFonts()]);
  let moreFonts = $state(false);
  // The look's own font and the one in use first, then a few others; "More fonts" for all of them
  const fewFonts = $derived.by(() => {
    const first = [lookFont, writeFont];
    const rest = allFonts.filter(([v]) => !first.includes(v)).slice(0, 4);
    return [...allFonts.filter(([v]) => first.includes(v)), ...rest];
  });
  const st = $derived(settings.fontStyle?.write ?? { w: 0, i: false });

  function setFont(v: string) {
    settings.lookPrefs = { ...settings.lookPrefs, [look.id]: { ...prefsOf(look.id, settings.lookPrefs), write: v } };
    saveSettings();
  }
  function size(d: number) {
    settings.textSize = Math.max(13, Math.min(28, settings.textSize + d));
    saveSettings();
  }
  function bolder() {
    settings.fontStyle = { ...settings.fontStyle, write: { ...st, w: st.w >= 600 ? 0 : 600 } };
    saveSettings();
  }
  function italic() {
    settings.fontStyle = { ...settings.fontStyle, write: { ...st, i: !st.i } };
    saveSettings();
  }
  function hl(c: string) {
    settings.highlight = c;
    saveSettings();
  }
  const MARKS: [string, string, string][] = [
    ["format.bold", "bold", "Bold"],
    ["format.italic", "italic", "Italic"],
    ["format.strike", "strikethrough", "Strikethrough"],
    ["format.highlight", "highlighter", "Highlight"],
    ["format.heading", "heading", "Heading"],
    ["format.quote", "quote", "Quote"],
  ];
  const keysOf = (id: string) => {
    const c = commands.get(id);
    return c && commands.keysOf(c) ? ` (${pretty(commands.keysOf(c))})` : "";
  };
  const palette = $derived(lookPalette(look.id).slice(0, 6));
  const keep = (e: PointerEvent) => {
    // keep the note's cursor (and the phone's keyboard) where it is
    if (!(e.target as HTMLElement).closest("input")) e.preventDefault();
  };
  function key(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onclose();
    }
  }
</script>

<svelte:window onkeydown={key} />
<!-- svelte-ignore a11y_no_static_element_interactions, a11y_click_events_have_key_events -->
<div class="veil" class:phone onpointerdown={(e) => e.target === e.currentTarget && onclose()}></div>
<div class="tt" class:phone role="dialog" aria-label="Text tools" style={phone ? "" : `left:${Math.max(8, Math.min(x, window.innerWidth - 348))}px;top:${y}px`} onpointerdown={keep}>
  <div class="row top">
    <span class="lab">Size</span>
    <button class="bitem sq" onclick={() => size(-1)} aria-label="Smaller text" title="Smaller text">A−</button>
    <span class="num">{settings.textSize}</span>
    <button class="bitem sq" onclick={() => size(1)} aria-label="Larger text" title="Larger text">A+</button>
    <span class="grow"></span>
    <button class="bitem sq" class:on={st.w >= 600} onclick={bolder} aria-pressed={st.w >= 600} title="All the writing bolder" aria-label="All the writing bolder"><span use:icon={["bold", 16]}></span></button>
    <button class="bitem sq" class:on={st.i} onclick={italic} aria-pressed={st.i} title="All the writing in italics" aria-label="All the writing in italics"><span use:icon={["italic", 16]}></span></button>
  </div>

  <div class="row top">
    <span class="lab">Zoom</span>
    <button class="bitem sq" onclick={() => zoomStep(-1)} aria-label="Zoom out" title="Zoom out{keysOf('note.zoomOut')}"><span use:icon={["zoom-out", 16]}></span></button>
    <button class="bitem num zoomnum" onclick={zoomReset} title="Back to 100%{keysOf('note.zoomReset')}" aria-label="Zoom {zoomOf()}%, back to 100%">{zoomOf()}%</button>
    <button class="bitem sq" onclick={() => zoomStep(1)} aria-label="Zoom in" title="Zoom in{keysOf('note.zoomIn')}"><span use:icon={["zoom-in", 16]}></span></button>
    <span class="grow"></span>
    <span class="hint">{phone ? "Or two fingers on the note" : `Or ${isMac ? "⌘" : "Ctrl"} + scroll`}</span>
  </div>

  <p class="lab">Font</p>
  <div class="fonts" role="radiogroup" aria-label="Font of your writing">
    {#each moreFonts ? allFonts : fewFonts as [v, label] (v)}
      <button class="bitem font" class:on={writeFont === v} role="radio" aria-checked={writeFont === v} style="font-family:{fontFamily(v)}" onclick={() => setFont(v)}>{label}</button>
    {/each}
    {#if allFonts.length > fewFonts.length}
      <button class="bitem font more" onclick={() => (moreFonts = !moreFonts)}>{moreFonts ? "Fewer" : `More fonts (${allFonts.length - fewFonts.length})`}</button>
    {/if}
  </div>

  <p class="lab">The selection</p>
  <div class="marks">
    {#each MARKS as [id, ico, name] (id)}
      <button class="bitem sq" onclick={() => void commands.get(id)?.run()} aria-label={name} title="{name}{keysOf(id)}" disabled={!ws.active}><span use:icon={[ico, 17]}></span></button>
    {/each}
  </div>

  <p class="lab">Highlight colour</p>
  <div class="swatches" role="radiogroup" aria-label="Highlight colour">
    <button class="sw" role="radio" aria-checked={!settings.highlight} style="background:#f2c94c" onclick={() => hl("")} aria-label="Yellow" title="Yellow"></button>
    {#each palette as [name, c] (c)}
      <button class="sw" role="radio" aria-checked={settings.highlight === c} style="background:{c}" onclick={() => hl(c)} aria-label={name} title={name}></button>
    {/each}
  </div>

  <button class="link" onclick={() => { onclose(); onsettings(); }}>More in Settings › Text</button>
</div>

<style>
  .veil {
    position: fixed;
    inset: 0;
    z-index: 64;
  }
  .tt {
    position: fixed;
    z-index: 65;
    width: 340px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 12px 12px 10px;
    background: var(--raised, var(--paper));
    border: 1px solid var(--line);
    border-radius: 14px;
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.2);
    font-size: var(--fs-ui, 14px);
  }
  .tt.phone {
    left: 0;
    right: 0;
    bottom: 0;
    width: auto;
    border-radius: 16px 16px 0 0;
    padding-bottom: calc(10px + env(safe-area-inset-bottom));
  }
  .row,
  .marks,
  .swatches,
  .fonts {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 4px;
  }
  .lab {
    margin: 4px 0 0;
    font-size: var(--fs-small, 12px);
    color: var(--muted);
  }
  .top .lab {
    margin: 0 6px 0 0;
  }
  .zoomnum {
    min-width: 58px;
    padding: 0 6px;
  }
  .hint {
    font-size: var(--fs-small, 12px);
    color: var(--muted);
  }
  .grow {
    flex: 1;
  }
  .num {
    min-width: 26px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .bitem {
    height: 36px;
    padding: 0 12px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
  }
  .bitem.sq {
    width: 38px;
    padding: 0;
  }
  .tt.phone .bitem {
    height: 42px;
  }
  .tt.phone .bitem.sq {
    width: 44px;
  }
  .bitem.on {
    background: var(--accent-soft);
    color: var(--accent-ink);
  }
  :global(:root[data-bars="bold"]) .bitem.on {
    background: var(--accent-ink);
    color: var(--paper);
  }
  .bitem.font {
    font-size: 15px;
    font-weight: 400;
  }
  .bitem.more {
    font-family: var(--font);
    font-size: 12.5px;
    color: var(--muted);
  }
  .sw {
    width: 30px;
    min-width: 30px;
    height: 30px;
    padding: 0;
    border-radius: 50%;
    border: 2px solid transparent;
  }
  .sw[aria-checked="true"] {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  .link {
    align-self: flex-start;
    height: auto;
    margin-top: 6px;
    padding: 4px 0;
    border: 0;
    background: transparent;
    color: var(--accent-ink);
    font-size: var(--fs-small, 12px);
  }
</style>
