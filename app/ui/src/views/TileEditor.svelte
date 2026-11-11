<script lang="ts">
  // One tile beside the main note (Notes tiling, rebuilt): the note in the real editor (live preview, spelling,
  // smart typography, links, pictures), saved as he types like any note. Its head: the name, the link chip when its
  // scrolling is linked, fold, ⋯ (make it the main note, link, move, close) and ×. Dragging the head moves the tile.
  import { onDestroy, untrack } from "svelte";
  import { EditorView } from "@codemirror/view";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { settings } from "../state/settings.svelte";
  import { writing } from "../state/writing.svelte";
  import { links } from "../state/links.svelte";
  import { bible } from "../state/bible.svelte";
  import { tiles, MAIN, linkColor } from "../state/tiles.svelte";
  import { modeSlot, noteState, type EditorHandlers } from "../editor/setup";
  import { mode } from "../editor/live";
  import { bibleChanged } from "../editor/bible";
  import { picture, attachFile } from "../editor/files";
  import { host as appHost } from "../host";
  import { icon } from "../kit/icon";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";

  let { path }: { path: string } = $props();
  let host: HTMLDivElement | undefined = $state();
  let scroller: HTMLDivElement | undefined = $state();
  let view: EditorView | null = null;
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  /** The path this tile's editor was made for (a rename moves it along). */
  let at = untrack(() => path);
  const main = $derived(ws.active === path);
  const folded = $derived((void settings.tiles, tiles.isFolded(path)));
  const group = $derived((void settings.tiles, tiles.group(path)));

  const handlers: EditorHandlers = {
    onText(text) {
      ws.sessionNow(at)?.edit(text);
    },
    onSelection() {},
    openComment() {
      // comments belong to the main note's panel: this note becomes the main note
      tiles.makeMain(at);
    },
    openLink: {
      note: (target, newTab) => void links.open(target, at, newTab),
      web: (url) => void appHost.openWeb(url),
    },
    spell: {
      speller: writing.speller,
      langs: (text) => writing.langsFor(text),
      rules: () => ({ minLength: settings.minLength, skipCaps: settings.skipCaps, skipMixed: settings.skipMixed }),
      menu: (word, from, to, x, y) => void spellMenu(word, from, to, x, y),
    },
    typing: {
      on: () => settings.typography,
      langs: (text) => (writing.langsFor(text).length ? writing.langsFor(text) : settings.languages),
      quotes: (lang) => writing.quotesFor(lang),
    },
    ownSpelling: () => settings.spelling,
    links: {
      items: () => links.items(),
      wikiTarget: (p) => links.resolver().wikiTarget(p),
      headings: async (target) => {
        const p = target.trim() ? links.resolve(target, at) : at;
        return p ? appHost.index.headings(p) : [];
      },
      picture: (target, from) => picture(target, from),
      current: () => at,
      attach: (file) => attachFile(at, file),
    },
    bible: {
      names: () => bible.marks(at),
      open: (entry) => {
        bible.focus = entry;
      },
    },
  };

  async function spellMenu(word: string, from: number, to: number, x: number, y: number) {
    const sugg = await writing.suggest(word, writing.langsFor(view?.state.doc.toString() ?? ""));
    const replace = (by: string) => {
      if (!view || view.state.sliceDoc(from, to) !== word) return;
      view.dispatch({ changes: { from, to, insert: by }, selection: { anchor: from + by.length }, userEvent: "input.spell" });
      view.focus();
    };
    const items: MenuItem[] = sugg.map((s) => ({ label: s, run: () => replace(s) }));
    if (!sugg.length) items.push({ label: "No suggestions", run: () => {} });
    items.push({ label: `Add “${word}” to my dictionary`, run: () => void writing.addWord(word) });
    items.push({ label: `Ignore “${word}” for now`, run: () => writing.ignore(word) });
    menu = { items, x, y, title: "" };
  }

  async function build() {
    if (view || !host || main || folded) return;
    const s = await ws.session(at);
    if (view || !host || ws.active === at || folded) return;
    view = new EditorView({ parent: host, state: noteState(s.text, settings.mode === "live", handlers) });
  }
  function drop() {
    // what was typed reaches the session (it saves on its own)
    if (view) ws.sessionNow(at)?.edit(view.state.doc.toString());
    view?.destroy();
    view = null;
  }
  // The editor is made when the tile shows its text, and let go when it folds or its note becomes the main note.
  $effect(() => {
    const h = host;
    const off = main || folded;
    untrack(() => {
      if (off || (view && view.dom.parentElement !== h)) drop();
      if (!off && h) void build();
    });
  });
  $effect(() => {
    const l = settings.mode === "live";
    untrack(() => view?.dispatch({ effects: modeSlot.reconfigure(mode(l)) }));
  });
  $effect(() => {
    void bible.now;
    void settings.markNames;
    untrack(() => view?.dispatch({ effects: bibleChanged.of(null) }));
  });
  const onReload = (p: string, text: string) => {
    if (p !== at || !view) return;
    const head = Math.min(view.state.selection.main.head, text.length);
    view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: head } });
  };
  const onMoved = (from: string, to: string) => {
    if (at === from) at = to;
    else if (at.startsWith(from + "/")) at = to + at.slice(from.length);
  };
  ws.reloadFollowers.add(onReload);
  ws.movedFollowers.add(onMoved);
  $effect(() => {
    // the path given changed under the same tile (a rename from outside)
    if (path !== at) at = path;
  });
  $effect(() => {
    tiles.register(path, scroller ?? null);
    return () => tiles.register(path, null);
  });
  onDestroy(() => {
    ws.reloadFollowers.delete(onReload);
    ws.movedFollowers.delete(onMoved);
    drop();
  });

  function more(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const i = tiles.files.indexOf(path);
    const n = tiles.files.length;
    const g = tiles.group(path);
    const items: MenuItem[] = [
      { label: "Make it the main note", run: () => tiles.makeMain(path) },
      { label: folded ? "Unfold" : "Fold", run: () => tiles.fold(path, !folded) },
      ...(i > 0 ? [{ label: tiles.layout === "rows" ? "Move up" : "Move left", sep: true, run: () => tiles.move(path, -1) }] : []),
      ...(i < n - 1 ? [{ label: tiles.layout === "rows" ? "Move down" : "Move right", sep: i === 0, run: () => tiles.move(path, 1) }] : []),
      ...tiles.mates(path).map((m, k) => ({ label: `Scroll with “${m.name}”`, sep: k === 0, on: g !== undefined && tiles.group(m.key) === g, run: () => (g !== undefined && tiles.group(m.key) === g ? tiles.unlink([path]) : tiles.link([path, m.key])) })),
      ...(g !== undefined ? [{ label: "Scroll on its own", run: () => tiles.unlink([path]) }] : []),
      { label: "Close this tile", sep: true, run: () => tiles.remove([path]) },
    ];
    menu = { items, x: r.left, y: r.bottom + 4, title: titleOf(path) };
  }

  // ── dragging the head moves the tile (a mouse at once; a finger after holding) ──
  let dragOver: string | null = $state(null);
  function headDown(e: PointerEvent) {
    if ((e.target as HTMLElement).closest("button")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const sx = e.clientX,
      sy = e.clientY;
    let started = false;
    let timer: ReturnType<typeof setTimeout> | null = e.pointerType === "mouse" ? null : setTimeout(() => (started = true), 380);
    const move = (ev: PointerEvent) => {
      if (!started) {
        if (Math.hypot(ev.clientX - sx, ev.clientY - sy) < 8) return;
        if (ev.pointerType !== "mouse") return stop();
        started = true;
      }
      ev.preventDefault();
      const over = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest<HTMLElement>(".tile[data-path]");
      dragOver = over && over.dataset.path !== path ? over.dataset.path! : null;
      document.querySelectorAll(".tile.dropping").forEach((x) => x.classList.remove("dropping"));
      if (over && dragOver) over.classList.add("dropping");
    };
    const stop = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", stop);
      document.querySelectorAll(".tile.dropping").forEach((x) => x.classList.remove("dropping"));
    };
    const up = () => {
      const to = dragOver;
      stop();
      dragOver = null;
      if (started && to) tiles.moveTo(path, to);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", stop);
  }
</script>

<div class="tile" class:folded data-path={path} style={group !== undefined ? `--link:${linkColor(group)}` : ""} class:linked={group !== undefined}>
  {#if folded}
    <button class="strip" onclick={() => tiles.fold(path, false)} aria-label="Unfold “{titleOf(path)}”" title="Unfold"><span>{titleOf(path)}</span></button>
  {:else}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="thead" onpointerdown={headDown}>
      {#if group !== undefined}<span class="chip" title="Scrolls with the tiles of the same colour" aria-label="Linked scrolling"><span use:icon={["link", 13]}></span></span>{/if}
      <strong class="tname" title={path}>{titleOf(path)}</strong>
      <button class="tb" onclick={() => tiles.fold(path, true)} aria-label="Fold" title="Fold"><span use:icon={["chevrons-down-up", 15]}></span></button>
      <button class="tb" onclick={more} aria-label="Tile menu" title="More"><span use:icon={["more-horizontal", 15]}></span></button>
      <button class="tb" onclick={() => tiles.remove([path])} aria-label="Close this tile" title="Close"><span use:icon={["x", 15]}></span></button>
    </div>
    {#if main}
      <div class="ismain muted">
        <p>“{titleOf(path)}” is the main note now.</p>
        <button class="ghost" onclick={() => tiles.remove([path])}>Close this tile</button>
      </div>
    {:else}
      <div class="scroll" bind:this={scroller} onscroll={() => scroller && tiles.scrolled(path, scroller)}>
        <div class="cm" bind:this={host}></div>
      </div>
    {/if}
  {/if}
</div>

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}

<style>
  .tile {
    position: relative;
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
    background: var(--paper);
    overflow: hidden;
  }
  .tile.linked {
    box-shadow: inset 0 2px 0 var(--link);
  }
  :global(.tile.dropping) {
    outline: 2px dashed var(--accent);
    outline-offset: -4px;
  }
  .thead {
    flex: none;
    display: flex;
    align-items: center;
    gap: 2px;
    min-height: 36px;
    padding: 2px 4px 2px 12px;
    border-bottom: 1px solid var(--line);
    background: var(--bg);
    cursor: grab;
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }
  .tname {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: var(--title-font);
    font-weight: 600;
    font-size: 14px;
  }
  .chip {
    display: inline-flex;
    color: var(--link);
    margin-right: 4px;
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
  .tb:hover {
    background: var(--accent-soft);
    color: var(--text);
  }
  :global(body.is-mobile) .tb {
    width: 36px;
    height: 36px;
    border-radius: 18px;
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 14px 20px 40px;
    -webkit-overflow-scrolling: touch;
  }
  :global(body.is-mobile) .tile .scroll {
    padding: 10px 14px 30px;
  }
  .ismain {
    flex: 1;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 8px;
    padding: 20px;
    text-align: center;
  }
  .strip {
    flex: 1;
    display: flex;
    align-items: center;
    width: 100%;
    min-height: 34px;
    padding: 6px 12px;
    border: 0;
    border-radius: 0;
    background: var(--bg);
    color: var(--muted);
    font-size: 13px;
    text-align: left;
  }
  .strip span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
</style>
