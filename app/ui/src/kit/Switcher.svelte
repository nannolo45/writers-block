<script lang="ts">
  // The quick switcher (Ctrl/Cmd+O, Phase 5): type part of a note's name or one of its aliases, Enter opens it;
  // Ctrl/Cmd+Enter in a new tab. With nothing typed, the notes changed last. When no note has that name, Enter makes
  // one.
  import { onMount, tick } from "svelte";
  import { links as L } from "@wb/core";
  import { links, type NameItem } from "../state/links.svelte";
  import { ws } from "../state/workspace.svelte";
  import { canvases, isCanvas } from "../state/canvas.svelte";
  import { icon as ico } from "./icon";
  import { pretty } from "../state/commands.svelte";

  // As a picker (the Note Board's +, tiling's Add a note): `onpick` gets each note chosen, the list stays open for the
  // next one, and the notes in `skip` are left out; Esc when done.
  // `only` says which files are offered: notes by default; the quick switcher adds canvases, the Canvas pictures.
  let { onclose, onpick, skip = [], placeholder = "Open a note…", only = (x: NameItem) => x.note, newTab: alwaysNew = false }: { onclose: () => void; onpick?: (path: string) => void; skip?: string[]; placeholder?: string; only?: (x: NameItem) => boolean; newTab?: boolean } = $props();
  let taken: string[] = $state([]);
  const phone = document.body.classList.contains("is-mobile");
  let q = $state("");
  let at = $state(0);
  let all: NameItem[] = $state([]);
  let input: HTMLInputElement | undefined = $state();
  let listEl: HTMLDivElement | undefined = $state();

  function score(name: string, words: string[]): number {
    const hay = L.fold(name);
    let s = 0;
    for (const w of words) {
      const hits = L.wordHits(hay, w);
      if (hits.length) s += hits[0] === 0 ? 0 : 1;
      else if (hay.includes(w)) s += 4;
      else return -1;
    }
    return s;
  }

  const shown = $derived.by(() => {
    const out = new Set([...skip, ...taken]);
    const notes = all.filter((x) => only(x) && !out.has(x.path));
    const words = L.termsOf(q).map(L.fold);
    if (!words.length) {
      const seen = new Set<string>();
      return notes.filter((x) => !x.alias && !seen.has(x.path) && seen.add(x.path)).slice(0, 50);
    }
    return notes
      .map((x, i) => ({ x, s: score(x.name, words), i }))
      .filter((o) => o.s >= 0)
      .sort((a, b) => a.s - b.s || a.i - b.i)
      .map((o) => o.x)
      .slice(0, 80);
  });
  const fresh = $derived(!onpick && q.trim() !== "" && !shown.some((x) => L.fold(x.name) === L.fold(q.trim())));
  const count = $derived(shown.length + (fresh ? 1 : 0));

  $effect(() => {
    void q;
    at = 0;
  });
  $effect(() => {
    void at;
    listEl?.querySelector(".on")?.scrollIntoView({ block: "nearest" });
  });

  onMount(async () => {
    all = await links.items();
    await tick();
    input?.focus();
  });

  async function go(i: number, newTab: boolean) {
    newTab = newTab || alwaysNew; // 0.27.2: the tab row's + (Ctrl+T) always opens a new tab
    if (onpick) {
      const x = shown[i];
      if (!x) return;
      taken = [...taken, x.path];
      onpick(x.path);
      q = "";
      input?.focus();
      return;
    }
    if (i < shown.length) {
      onclose();
      if (isCanvas(shown[i].path)) canvases.open(shown[i].path);
      else ws.openNote(shown[i].path, newTab);
    } else if (fresh) {
      onclose();
      const name = q.trim().replace(/[\\:*?"<>|]/g, " ").trim();
      if (!name) return;
      const path = await ws.platform!.create(name.endsWith(".md") ? name : `${name}.md`, "");
      await ws.refresh();
      ws.openNote(path, newTab);
    }
  }
  function key(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onclose();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      // the order on screen: the notes, then the new note (when offered)
      e.preventDefault();
      const order = [...shown.map((_, i) => i), ...(fresh ? [shown.length] : [])];
      const i = order.indexOf(at);
      at = order[Math.max(0, Math.min(order.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))] ?? 0;
    } else if (e.key === "Enter") {
      e.preventDefault();
      void go(at, e.ctrlKey || e.metaKey);
    }
  }
  const dir = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="veil" class:phone onclick={onclose}>
  <div class="box" role="dialog" aria-label={placeholder} tabindex="-1" onclick={(e) => e.stopPropagation()}>
    <div class="top">
      <label class="wbfind"><span use:ico={["search", 18]}></span><input bind:this={input} bind:value={q} onkeydown={key} placeholder={placeholder} aria-label={placeholder} aria-controls="switcher-list" autocomplete="off" spellcheck="false" />{#if q}<button class="wbclear" onclick={() => { q = ""; input?.focus(); }} aria-label="Clear"><span use:ico={["x", 16]}></span></button>{/if}</label>
    </div>
    <div class="list" id="switcher-list" role="listbox" bind:this={listEl}>
      {#if shown.length}<p class="wbsec">{q.trim() ? "Notes" : "Changed lately"}</p>{/if}
      {#each shown as x, i (x.path + "|" + (x.alias ?? ""))}
        <button class="wbres" role="option" aria-selected={i === at} class:on={i === at} onclick={(e) => go(i, e.ctrlKey || e.metaKey)} onmousemove={() => (at = i)}>
          <span class="wbico" use:ico={[isCanvas(x.path) ? "layout-dashboard" : "file-text", 18]}></span>
          <span class="wbtxt"><span class="wbt">{x.name}{#if x.alias}<span class="muted"> → {L.linkName(x.path)}</span>{/if}</span><span class="wbm">{dir(x.path) || "The top of the vault"}</span></span>
        </button>
      {/each}
      {#if fresh}
        <!-- 0.30.0: a new note by this name, after the notes that match, with its own icon -->
        <button class="wbres" role="option" aria-selected={at === shown.length} class:on={at === shown.length} onclick={() => go(shown.length, false)} onmousemove={() => (at = shown.length)}>
          <span class="wbico" use:ico={["file-plus", 18]}></span>
          <span class="wbtxt"><span class="wbt">New note “{q.trim()}”</span><span class="wbm">{alwaysNew ? "in a new tab" : "at the top of the vault"}</span></span>
        </button>
      {/if}
      {#if !count}<p class="muted none">{onpick && q ? "No other note has that name." : "No notes yet."}</p>{/if}
    </div>
    {#if onpick}
      <div class="done"><span class="muted">{taken.length ? `${taken.length} added` : "Pick as many as you like"}</span><button class="primary" onclick={onclose}>Done</button></div>
    {:else if !phone}
      <div class="wbhint"><span><kbd>↑ ↓</kbd> move</span><span><kbd>Enter</kbd> open</span>{#if !alwaysNew}<span><kbd>{pretty("Mod+Enter")}</kbd> in a new tab</span>{/if}<span><kbd>Esc</kbd> close</span></div>
    {/if}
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
  .box {
    width: min(600px, 94vw);
    max-height: 72vh;
    display: flex;
    flex-direction: column;
    background: var(--raised, var(--paper));
    border: 1px solid var(--line);
    border-radius: 14px;
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.2);
    overflow: hidden;
  }
  .top {
    flex: none;
    padding: 10px;
  }
  .list {
    overflow-y: auto;
    padding: 0 6px 6px;
  }
  .done {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 8px 10px 8px 16px;
    border-top: 1px solid var(--line);
  }
  .done button {
    padding: 0 16px;
    min-height: 34px;
  }
  .none {
    padding: 12px;
    margin: 0;
  }
</style>
