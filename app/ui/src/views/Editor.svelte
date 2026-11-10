<script lang="ts">
  // The writing view: the note's title (rename by typing it), CodeMirror with live preview, and on the phone a
  // toolbar right above the keyboard. One CodeMirror view; each open note keeps its own state (text, undo, cursor)
  // and scroll position while another is shown.
  import { onDestroy, onMount, untrack } from "svelte";
  import { EditorSelection, type EditorState } from "@codemirror/state";
  import { EditorView } from "@codemirror/view";
  import { undo, redo } from "@codemirror/commands";
  import { openSearchPanel } from "@codemirror/search";
  import { counts, countsOfReaderText, readerText } from "@wb/core";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { settings } from "../state/settings.svelte";
  import { modeSlot, noteState, setToolOptions, tools, toolsSlot, type EditorHandlers, type ToolOptions } from "../editor/setup";
  import { choicesIn, nextChoice } from "../editor/tools";
  import { missAt, recheck, type Miss } from "../editor/spell";
  import { ui } from "../state/ui.svelte";
  import { writing } from "../state/writing.svelte";
  import { goalOf } from "@wb/core";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import { mode, redrawHeads } from "../editor/live";
  import { poemLang, poemSlot, poemTools } from "../editor/poem";
  import { poemSummary } from "@wb/core";
  import { planner } from "../story/controller.svelte";
  import { works } from "../state/works.svelte";
  import { links } from "../state/links.svelte";
  import { bible } from "../state/bible.svelte";
  import { bibleChanged } from "../editor/bible";
  import { host as appHost } from "../host";
  import { comments } from "../state/comments.svelte";
  import { versionsState } from "../state/versions.svelte";
  import { setMarks, readMarks, type Mark } from "../editor/comments";
  import { setDiff } from "../editor/versions";
  import { vdiff } from "@wb/core";

  let { phone = false, onbible = () => {} }: { phone?: boolean; onbible?: (entry: string) => void } = $props();

  let host: HTMLDivElement;
  let scroller: HTMLDivElement;
  let titleInput: HTMLInputElement | undefined = $state();
  let view: EditorView | null = null;
  let shown: string | null = $state(null);
  let title = $state("");
  let focused = $state(false);
  let barBottom = $state(0);
  const states = new Map<string, EditorState>();
  const scrolls = new Map<string, number>();
  let countTimer: ReturnType<typeof setTimeout> | null = null;

  const live = () => settings.mode === "live";

  const handlers: EditorHandlers = {
    onText(text) {
      if (shown) ws.sessionNow(shown)?.edit(text);
      recount(text.length > 40000 ? 400 : 150);
      afterEdit();
    },
    openComment(id) {
      comments.focusId = id;
      comments.wantPanel++;
    },
    onSelection() {
      recount(150);
      lookAtCursor();
    },
    openLink: {
      note: (target, newTab) => openTarget(target, newTab),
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
      langs: (text) => writing.langsFor(text).length ? writing.langsFor(text) : settings.languages,
      quotes: (lang) => writing.quotesFor(lang),
    },
    ownSpelling: () => settings.spelling,
    links: {
      items: () => links.items(),
      wikiTarget: (path) => links.resolver().wikiTarget(path),
      async headings(target) {
        const path = target.trim() ? links.resolve(target, shown ?? "") : shown;
        return path ? appHost.index.headings(path) : [];
      },
      picture: (target, from) => picture(target, from),
      current: () => shown,
      attach: (file) => attach(file),
    },
    bible: {
      names: () => bible.marks(shown),
      open: (entry) => {
        bible.focus = entry;
        onbible(entry);
      },
    },
  };
  // The marked names follow the bible and the setting.
  $effect(() => {
    void bible.now;
    void settings.markNames;
    if (settings.markNames && shown) void bible.load(shown);
    untrack(() => view?.dispatch({ effects: bibleChanged.of(null) }));
  });

  // ── pictures: shown in the note (Blob addresses, made once per picture), pasted and dropped ─────────────────
  const pictures = new Map<string, Promise<string | null>>();
  function picture(target: string, from: string): Promise<string | null> {
    const path = links.resolve(target, from);
    if (!path) return Promise.resolve(null);
    let p = pictures.get(path);
    if (!p) {
      p = ws.platform!.readBytes(path).then((b) => {
        if (!b) return null;
        const type = /\.svg$/i.test(path) ? "image/svg+xml" : "";
        return URL.createObjectURL(new Blob([b as BlobPart], type ? { type } : {}));
      });
      pictures.set(path, p);
    }
    return p;
  }
  $effect(() => ws.follow((c) => {
    for (const k of [c.path, c.type === "renamed" ? c.from : ""]) {
      const old = pictures.get(k);
      if (old) {
        pictures.delete(k);
        void old.then((u) => u && URL.revokeObjectURL(u));
      }
    }
  }));

  const stamp = () => new Date().toISOString().replace(/\D/g, "").slice(0, 14);
  async function attach(file: File): Promise<string | null> {
    if (!shown) return null;
    const note = shown;
    const folder = settings.attachments.trim().replace(/^\/+|\/+$/g, "") || (note.includes("/") ? note.slice(0, note.lastIndexOf("/")) : "");
    const ext = (/\.[^.]+$/.exec(file.name)?.[0] ?? (file.type === "image/jpeg" ? ".jpg" : `.${file.type.split("/")[1] || "png"}`)).toLowerCase();
    const base = file.name && file.name !== "image.png" ? file.name.replace(/\.[^.]+$/, "") : `Pasted image ${stamp()}`;
    const clean = base.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim() || `Pasted image ${stamp()}`;
    const taken = new Set(ws.entries.map((e) => e.path.toLowerCase()));
    let path = "";
    for (let n = 1; ; n++) {
      path = `${folder ? folder + "/" : ""}${clean}${n > 1 ? ` ${n}` : ""}${ext}`;
      if (!taken.has(path.toLowerCase())) break;
    }
    try {
      if (folder && !ws.entries.some((e) => e.path === folder)) await ws.platform!.mkdir(folder).catch(() => {});
      await ws.platform!.writeBytes(path, new Uint8Array(await file.arrayBuffer()));
      await ws.refresh();
    } catch (e) {
      ws.say(`The file could not be saved: ${e instanceof Error ? e.message : e}`);
      return null;
    }
    const target = links.resolver().wikiTarget(path);
    return /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i.test(path) ? `![[${target}]]` : `[[${target}]]`;
  }

  // ── spelling: suggestions (right-click on the laptop; the bar above the keyboard on the phone) ─────────────
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  let phoneMiss: (Miss & { suggestions: string[] }) | null = $state(null);

  function replaceWord(from: number, to: number, word: string, by: string) {
    if (!view || view.state.sliceDoc(from, to) !== word) return;
    view.dispatch({ changes: { from, to, insert: by }, selection: { anchor: from + by.length }, userEvent: "input.spell" });
    view.focus();
  }

  async function spellMenu(word: string, from: number, to: number, x: number, y: number) {
    const langs = writing.langsFor(view?.state.doc.toString() ?? "");
    const sugg = await writing.suggest(word, langs);
    const items: MenuItem[] = sugg.map((s) => ({ label: s, run: () => replaceWord(from, to, word, s) }));
    if (!sugg.length) items.push({ label: "No suggestions", run: () => {} });
    items.push({ label: `Add “${word}” to my dictionary`, run: () => void writing.addWord(word) });
    items.push({ label: `Ignore “${word}” for now`, run: () => writing.ignore(word) });
    menu = { items, x, y, title: "" };
  }

  let missTimer: ReturnType<typeof setTimeout> | null = null;
  function lookAtCursor() {
    if (!phone || !view) return;
    if (missTimer) clearTimeout(missTimer);
    missTimer = setTimeout(async () => {
      if (!view) return;
      const sel = view.state.selection.main;
      const m = sel.empty ? missAt(view, sel.head) : null;
      if (!m) {
        phoneMiss = null;
        return;
      }
      if (phoneMiss && phoneMiss.from === m.from && phoneMiss.word === m.word) return;
      const sugg = await writing.suggest(m.word, writing.langsFor(view.state.doc.toString()));
      phoneMiss = { ...m, suggestions: sugg.slice(0, 4) };
    }, 250);
  }

  $effect(() => {
    void writing.version;
    untrack(() => view && recheck(view));
  });

  // ── comments in the text: placed from their anchors when the note shows or its comments change; where they
  // ended up after typing is written back a moment later (only when their words or surroundings changed) ──────
  let placing = 0;
  async function placeComments() {
    if (!view || !shown || !comments.store) return;
    const path = shown;
    const n = ++placing;
    const doc = view.state.doc.toString();
    const list = await comments.place(path, doc);
    if (n !== placing || !view || shown !== path || view.state.doc.toString() !== doc) return;
    const store = comments.store;
    const marks: Mark[] = [];
    for (const p of list) {
      if (!p.at || store.isHidden(p.thread.status)) continue;
      marks.push({ id: p.thread.id, from: p.at.from, to: p.at.to, color: store.categoryOf(p.thread.category).color, closed: store.isClosed(p.thread.status) });
    }
    view.dispatch({ effects: setMarks.of(marks) });
    comments.setPlaced(path, list);
  }
  $effect(() => {
    void comments.tick;
    void shown;
    untrack(() => void placeComments());
  });
  let anchorTimer: ReturnType<typeof setTimeout> | null = null;
  let diffTimer: ReturnType<typeof setTimeout> | null = null;
  function afterEdit() {
    if (anchorTimer) clearTimeout(anchorTimer);
    anchorTimer = setTimeout(() => {
      anchorTimer = null;
      if (!view || !shown || !comments.store) return;
      const where = readMarks(view.state);
      const doc = view.state.doc.toString();
      const at = new Map(where.map((m) => [m.id, m]));
      comments.setPlaced(shown, comments.placed.map((p) => ({ thread: p.thread, at: at.has(p.thread.id) ? { from: at.get(p.thread.id)!.from, to: at.get(p.thread.id)!.to } : comments.store!.isHidden(p.thread.status) ? p.at : null })));
      if (where.length) void comments.store.syncAnchors(shown, where, doc);
    }, 1500);
    if (versionsState.compare?.path === shown) {
      if (diffTimer) clearTimeout(diffTimer);
      diffTimer = setTimeout(drawDiff, 700);
    }
  }

  // ── a version's differences shown in the note ──────────────────────────────────────────────────────────────
  function drawDiff() {
    diffTimer = null;
    if (!view) return;
    const c = versionsState.compare;
    if (!c || c.path !== shown) return void view.dispatch({ effects: setDiff.of(null) });
    view.dispatch({ effects: setDiff.of(vdiff.inlineMarks(c.version.content, view.state.doc.toString())) });
  }
  $effect(() => {
    void versionsState.compare;
    void shown;
    untrack(drawDiff);
  });

  function recount(ms: number) {
    if (countTimer) clearTimeout(countTimer);
    countTimer = setTimeout(() => {
      countTimer = null;
      if (!view) return;
      const s = view.state;
      const c = counts(s.doc.toString());
      const sel = s.selection.ranges.reduce((n, r) => (r.empty ? n : n + countsOfReaderText(readerText(s.sliceDoc(r.from, r.to))).words), 0);
      const text = s.doc.toString();
      ws.stats = { words: c.words, characters: c.characters, selected: sel, choices: choicesIn(text).length, goal: goalOf(text), poem: poemOn() ? poemText : "" };
      if (shown) writing.count(shown, c.words);
    }, ms);
  }

  /** [[Target]] → the note with that name (or path), nearest to the open note first. */
  function openTarget(target: string, newTab = false) {
    void links.open(target, shown ?? ws.active ?? "", newTab);
  }

  async function show(path: string | null) {
    if (view && shown) {
      states.set(shown, view.state);
      scrolls.set(shown, scroller.scrollTop);
    }
    if (!path) {
      shown = null;
      return;
    }
    const s = await ws.session(path);
    if (ws.active !== path || !view) return;
    let st = states.get(path) ?? noteState(s.text, live(), handlers);
    if (st.doc.toString() !== s.text) st = st.update({ changes: { from: 0, to: st.doc.length, insert: s.text } }).state;
    st = st.update({ effects: [modeSlot.reconfigure(mode(live())), toolsSlot.reconfigure(tools(toolOpts())), poemSlot.reconfigure(poemFor(path, st.doc.toString()))] }).state;
    view.setState(st);
    shown = path;
    title = titleOf(path);
    requestAnimationFrame(() => (scroller.scrollTop = scrolls.get(path) ?? 0));
    recount(0);
  }

  $effect(() => {
    const path = ws.active;
    untrack(() => void show(path));
  });

  // ── poem mode: on by choice (⋯ › Poem mode), and always for a note of a poem story ─────────────────────────
  let poemText = "";
  // poem mode is always on in a poem: a poem story, or a note that is a poem work (Phase 4C)
  const poemOn = (path = shown) => settings.poemMode || (!!path && (planner.plansTick, planner.isPoem(path) || works.workOf(path)?.kind === "poem"));
  function poemFor(path: string, text: string) {
    if (!poemOn(path)) return [];
    return poemTools(poemLang(writing.langsFor(text).length ? writing.langsFor(text) : settings.languages), (p) => {
      poemText = poemSummary(p);
    });
  }
  $effect(() => {
    const on = poemOn(shown);
    void on;
    untrack(() => {
      if (!view || !shown) return;
      view.dispatch({ effects: poemSlot.reconfigure(poemFor(shown, view.state.doc.toString())) });
      recount(0);
    });
  });

  const toolOpts = (): ToolOptions => ({ dim: ui.focus ? settings.focusDim : "off", typewriter: settings.typewriter });
  $effect(() => {
    const o = toolOpts();
    setToolOptions(o);
    untrack(() => view?.dispatch({ effects: toolsSlot.reconfigure(tools(o)) }));
  });

  $effect(() => {
    const l = settings.mode === "live";
    untrack(() => view?.dispatch({ effects: modeSlot.reconfigure(mode(l)) }));
  });

  $effect(() => {
    if (shown) title = titleOf(shown);
  });

  $effect(() => {
    if (titleInput && shown && ws.wantTitle === shown) {
      ws.wantTitle = null;
      titleInput.focus();
      titleInput.select();
    }
  });

  async function rename() {
    if (!shown) return;
    const want = title.trim();
    if (!want || want === titleOf(shown)) {
      title = titleOf(shown);
      return;
    }
    const to = await ws.rename(shown, want);
    if (!to) title = titleOf(shown);
  }

  function titleKey(e: KeyboardEvent) {
    if (e.key === "Enter") {
      e.preventDefault();
      (e.target as HTMLInputElement).blur();
      view?.focus();
    } else if (e.key === "Escape") {
      title = shown ? titleOf(shown) : "";
      (e.target as HTMLInputElement).blur();
    }
  }

  // Toolbar above the keyboard (phone): wrap the selection, a heading, undo, redo.
  function wrap(mark: string) {
    if (!view) return;
    view.dispatch(
      view.state.changeByRange((r) => ({
        changes: [
          { from: r.from, insert: mark },
          { from: r.to, insert: mark },
        ],
        range: EditorSelection.range(r.from + mark.length, r.to + mark.length),
      })),
    );
    view.focus();
  }
  function heading() {
    if (!view) return;
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    const m = /^(#{1,6}) /.exec(line.text);
    const change = m ? (m[1].length >= 3 ? { from: line.from, to: line.from + m[0].length, insert: "" } : { from: line.from, insert: "#" }) : { from: line.from, insert: "## " };
    view.dispatch({ changes: change });
    view.focus();
  }
  const keepFocus = (e: PointerEvent) => e.preventDefault();

  function placeBar() {
    const vv = window.visualViewport;
    barBottom = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  }

  onMount(() => {
    view = new EditorView({ parent: host, state: noteState("", live(), handlers) });
    view.contentDOM.addEventListener("focus", () => (focused = true));
    view.contentDOM.addEventListener("blur", () => setTimeout(() => (focused = view?.hasFocus ?? false), 150));
    ws.hooks = {
      reloaded(path, text) {
        if (path === shown && view) {
          const sel = view.state.selection.main;
          const head = Math.min(sel.head, text.length);
          view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, selection: { anchor: head } });
        } else {
          const st = states.get(path);
          if (st) states.set(path, st.update({ changes: { from: 0, to: st.doc.length, insert: text } }).state);
        }
      },
      moved(from, to) {
        for (const map of [states, scrolls] as Map<string, unknown>[]) {
          if (map.has(from)) {
            map.set(to, map.get(from));
            map.delete(from);
          }
        }
        if (shown === from) shown = to;
      },
      select(from, to) {
        if (!view) return;
        const n = view.state.doc.length;
        view.dispatch({ selection: { anchor: Math.min(from, n), head: Math.min(to, n) }, effects: EditorView.scrollIntoView(Math.min(from, n), { y: "center" }) });
        view.focus();
      },
      apply(changes, label) {
        if (!view || !changes.length) return;
        view.dispatch({ changes, userEvent: label });
      },
      text: () => view?.state.doc.toString() ?? null,
      selection: () => (view && shown ? { from: view.state.selection.main.from, to: view.state.selection.main.to } : null),
      scrollTo(pos) {
        if (!view) return;
        view.dispatch({ effects: EditorView.scrollIntoView(Math.min(pos, view.state.doc.length), { y: "start", yMargin: 40 }) });
      },
      redraw() {
        view?.dispatch({ effects: redrawHeads.of(null) });
      },
      find() {
        if (view) openSearchPanel(view);
      },
      nextChoice() {
        if (view) nextChoice(view);
        view?.focus();
      },
      focusTitle() {
        titleInput?.focus();
        titleInput?.select();
      },
    };
    void show(ws.active);
    window.visualViewport?.addEventListener("resize", placeBar);
    window.visualViewport?.addEventListener("scroll", placeBar);
    placeBar();
  });

  onDestroy(() => {
    if (view && shown) states.set(shown, view.state);
    view?.destroy();
    view = null;
    window.visualViewport?.removeEventListener("resize", placeBar);
    window.visualViewport?.removeEventListener("scroll", placeBar);
  });

  const tab = $derived(ws.tabs.find((t) => t.path === shown));
  const saveText = $derived(!tab ? "" : tab.state === "saved" ? "Saved" : tab.state === "saving" ? "Saving…" : tab.state === "failed" ? "Not saved yet" : "Unsaved");
</script>

<div class="note" class:empty={!shown}>
  <div class="scroll" bind:this={scroller}>
    {#if shown}
      <input
        class="title"
        bind:this={titleInput}
        bind:value={title}
        onblur={rename}
        onkeydown={titleKey}
        aria-label="Note title"
        spellcheck="false"
        autocomplete="off"
      />
      {#if phone}
        <div class="meta muted">
          {#if ws.stats.poem}{ws.stats.poem + " · "}{/if}{ws.stats.words.toLocaleString()}{ws.stats.goal ? ` of ${ws.stats.goal.toLocaleString()}` : ""} words{settings.dailyGoal ? ` · ${writing.today.toLocaleString()} of ${settings.dailyGoal.toLocaleString()} today` : ""} · <span class:bad={tab?.state === "failed"}>{saveText}</span>
        </div>
      {/if}
    {/if}
    {#if shown && versionsState.compare?.path === shown}
      <div class="comparing row">
        <span class="grow">Changes since <strong>{versionsState.compare.version.name}</strong>: <span class="k add">added</span> <span class="k del">gone</span> <span class="k move">moved</span></span>
        <button class="ghost" onclick={() => (versionsState.compare = null)}>Stop showing</button>
      </div>
    {/if}
    <div class="cm" bind:this={host} class:hidden={!shown}></div>
    {#if !shown}
      <div class="nothing muted">
        <p>No note open.</p>
        <button onclick={() => ws.newNote()}>New note</button>
      </div>
    {/if}
  </div>
  {#if phone && focused && shown}
    {#if phoneMiss}
      {@const m = phoneMiss}
      <div class="bar spellbar row" style="bottom: {barBottom + 52}px" aria-label="Spelling of “{m.word}”">
        {#each m.suggestions as s}
          <button class="pill" onpointerdown={keepFocus} onclick={() => { replaceWord(m.from, m.to, m.word, s); phoneMiss = null; }}>{s}</button>
        {:else}
          <span class="muted small">No suggestions</span>
        {/each}
        <span class="grow"></span>
        <button class="pill" onpointerdown={keepFocus} onclick={() => { void writing.addWord(m.word); phoneMiss = null; }} aria-label="Add “{m.word}” to my dictionary">+ Dictionary</button>
      </div>
    {/if}
    <div class="bar row" style="bottom: {barBottom}px">
      <button onpointerdown={keepFocus} onclick={() => wrap("**")} aria-label="Bold"><b>B</b></button>
      <button onpointerdown={keepFocus} onclick={() => wrap("*")} aria-label="Italic"><i>I</i></button>
      <button onpointerdown={keepFocus} onclick={heading} aria-label="Heading">H</button>
      <button onpointerdown={keepFocus} onclick={() => view && undo(view)} aria-label="Undo">↶</button>
      <button onpointerdown={keepFocus} onclick={() => view && redo(view)} aria-label="Redo">↷</button>
      <button class="done" onpointerdown={keepFocus} onclick={() => view?.contentDOM.blur()} aria-label="Hide keyboard">⌄</button>
    </div>
  {/if}
</div>

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} onclose={() => (menu = null)} />
{/if}

<style>
  .note {
    position: relative;
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    background: var(--paper);
  }
  .scroll {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    overflow-x: hidden;
    padding: 24px 28px 0;
    -webkit-overflow-scrolling: touch;
  }
  :global(body.is-mobile) .scroll {
    padding: 14px 16px 0;
  }
  .title {
    display: block;
    width: 100%;
    max-width: var(--line-width);
    margin: 0 auto 6px;
    padding: 0 2px;
    border: 0;
    background: transparent;
    color: var(--text);
    font: 560 calc(var(--text-size) * 1.6) / 1.25 var(--title-font);
    outline: none;
  }
  .title:focus {
    box-shadow: 0 1px 0 var(--line);
  }
  .meta {
    max-width: var(--line-width);
    margin: 0 auto 10px;
    padding: 0 2px;
    font-size: 12px;
  }
  .comparing {
    position: sticky;
    top: 0;
    z-index: 5;
    max-width: var(--line-width);
    margin: 0 auto 8px;
    padding: 6px 10px;
    gap: 8px;
    border: 1px solid var(--line);
    border-radius: 10px;
    background: var(--bg-2);
    font-size: 13px;
  }
  .comparing .k {
    padding: 0 4px;
    border-radius: 3px;
  }
  .comparing .add {
    background: color-mix(in srgb, #4caf7d 26%, transparent);
  }
  .comparing .del {
    color: #c8463f;
    text-decoration: line-through;
  }
  .comparing .move {
    background: color-mix(in srgb, #5b9bd5 22%, transparent);
    font-style: italic;
  }
  .cm.hidden {
    display: none;
  }
  .nothing {
    text-align: center;
    margin-top: 20vh;
  }
  .bar {
    position: fixed;
    left: 0;
    right: 0;
    gap: 6px;
    flex-wrap: nowrap;
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
    background: var(--bg-2);
    border-top: 1px solid var(--line);
    z-index: 20;
  }
  .bar .done {
    margin-left: auto;
  }
  .spellbar {
    border-top: 1px solid var(--line);
    padding-bottom: 6px;
    overflow-x: auto;
    gap: 6px;
  }
  .spellbar .pill {
    flex: none;
  }
  .small {
    font-size: 12px;
  }
  .grow {
    flex: 1;
  }
</style>
