<script lang="ts">
  // The command palette (Ctrl/Cmd+K, or Ctrl/Cmd+P as in Obsidian): type part of a name, see the shortcut, Enter
  // runs it. Every command that applies now is here, so nothing hidden from sight is out of reach.
  import { onMount, tick } from "svelte";
  import { commands, pretty, type Command } from "../state/commands.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const phone = document.body.classList.contains("is-mobile");
  let q = $state("");
  let at = $state(0);
  let input: HTMLInputElement | undefined = $state();
  let listEl: HTMLDivElement | undefined = $state();

  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  /** Every word typed must start a word of the name (or of its group): "fi al" finds "Find in all notes". */
  function score(c: Command, words: string[]): number {
    const name = fold(commands.nameOf(c));
    const hay = name + " " + fold(c.group);
    let s = 0;
    for (const w of words) {
      const i = hay.indexOf(w);
      if (i < 0) return -1;
      s += i === 0 ? 0 : /\s/.test(hay[i - 1]) ? 1 : 3;
    }
    return s;
  }
  const shown = $derived.by(() => {
    const words = fold(q).split(/\s+/).filter(Boolean);
    const all = commands.list.filter((c) => commands.applies(c) && c.id !== "app.palette");
    if (!words.length) return all;
    return all
      .map((c) => ({ c, s: score(c, words) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => a.s - b.s)
      .map((x) => x.c);
  });
  $effect(() => {
    void q;
    at = 0;
  });
  $effect(() => {
    void at;
    listEl?.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  });

  onMount(async () => {
    await tick();
    input?.focus();
  });

  function go(c: Command | undefined) {
    if (!c) return;
    onclose();
    void c.run();
  }
  function key(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onclose();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      at = Math.min(shown.length - 1, at + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      at = Math.max(0, at - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(shown[at]);
    }
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="veil" class:phone onclick={onclose}>
  <div class="palette" role="dialog" aria-label="Commands" tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <input bind:this={input} bind:value={q} onkeydown={key} placeholder="Type a command…" aria-label="Type a command" aria-controls="palette-list" autocomplete="off" spellcheck="false" />
    <div class="list" id="palette-list" role="listbox" bind:this={listEl}>
      {#each shown as c, i (c.id)}
        <button role="option" aria-selected={i === at} class:on={i === at} onclick={() => go(c)} onmousemove={() => (at = i)}>
          <span class="grp">{c.group}</span>
          <span class="nm">{commands.nameOf(c)}{#if c.on?.()}<span class="tick"> ✓</span>{/if}</span>
          {#if commands.keysOf(c)}<kbd>{pretty(commands.keysOf(c))}</kbd>{/if}
        </button>
      {:else}
        <p class="muted none">No command by that name.</p>
      {/each}
    </div>
  </div>
</div>

<style>
  .veil {
    position: fixed;
    inset: 0;
    z-index: 70;
    background: rgb(0 0 0 / 0.18);
    display: flex;
    justify-content: center;
    align-items: flex-start;
    padding-top: 12vh;
  }
  .veil.phone {
    padding-top: calc(env(safe-area-inset-top) + 8px);
  }
  .palette {
    width: min(560px, 94vw);
    max-height: 70vh;
    display: flex;
    flex-direction: column;
    background: var(--raised, var(--paper));
    border: 1px solid var(--line);
    border-radius: 14px;
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.2);
    overflow: hidden;
  }
  input {
    flex: none;
    height: 46px;
    border: 0;
    border-bottom: 1px solid var(--line);
    padding: 0 16px;
    font: inherit;
    font-size: 15px;
    background: transparent;
    color: var(--text);
    outline: none;
  }
  .list {
    overflow-y: auto;
    padding: 4px;
  }
  button {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    border: 0;
    background: transparent;
    text-align: left;
    border-radius: 8px;
    padding: 0 10px;
    min-height: 38px;
  }
  button.on {
    background: var(--accent-soft);
  }
  .grp {
    flex: none;
    width: 52px;
    font-size: 11px;
    color: var(--muted);
  }
  .nm {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tick {
    color: var(--accent-ink);
  }
  kbd {
    flex: none;
    font: inherit;
    font-size: 11.5px;
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 5px;
    padding: 0 6px;
    line-height: 20px;
  }
  .none {
    padding: 12px;
    margin: 0;
  }
</style>
