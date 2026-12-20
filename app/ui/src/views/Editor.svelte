<script lang="ts">
  // The writing view: the note's title (rename by typing it), CodeMirror with live preview, and on the phone a
  // toolbar right above the keyboard. One CodeMirror view; each open note keeps its own state (text, undo, cursor)
  // and scroll position while another is shown.
  import { onDestroy, onMount, untrack } from "svelte";
  import type { EditorState } from "@codemirror/state";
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
  import { goalOf, works as Wk } from "@wb/core";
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
  import { picture, attachFile } from "../editor/files";
  import { tiles, MAIN } from "../state/tiles.svelte";
  import { format } from "../editor/format";
  import { commands, pretty } from "../state/commands.svelte";
  import { iface } from "../state/interface.svelte";
  import { HoldDrag } from "../kit/holdDrag.svelte";
  import { icon } from "../kit/icon";
  import { sync } from "../state/sync.svelte";
  import SyncDot from "../kit/SyncDot.svelte";
  import NewTab from "./NewTab.svelte";

  let { phone = false, onbible = () => {}, onstory = () => {} }: { phone?: boolean; onbible?: (entry: string) => void; onstory?: () => void } = $props();

  let host: HTMLDivElement;
  let scroller: HTMLDivElement;
  let titleInput: HTMLTextAreaElement | undefined = $state();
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

  // ── pictures shown in the note, files pasted and dropped (editor/files.ts, shared with the tiles) ──
  const attach = (file: File) => (shown ? attachFile(shown, file) : Promise.resolve(null));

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

  /** 0.36.1 (his ask): right-click on selected words (laptop): Comment on them; a misspelled word keeps its own menu. */
  function selectionMenu(e: MouseEvent) {
    if (phone || e.defaultPrevented || !view) return;
    const sel = view.state.selection.main;
    if (sel.empty) return;
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY });
    if (pos === null || pos < sel.from || pos > sel.to) return;
    e.preventDefault();
    const text = view.state.sliceDoc(sel.from, sel.to);
    menu = {
      title: "",
      x: e.clientX,
      y: e.clientY,
      items: [
        { label: "Comment on the selection", icon: "message-square-plus", keys: pretty(commands.keysOf("note.comment")), run: () => void commands.run("note.comment") },
        { label: "Copy", icon: "copy", sep: true, run: () => void navigator.clipboard?.writeText(text) },
      ],
    };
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

  /** 0.32.0 (Lettera's letter line): the note's `place:` property, and the day it was last changed. */
  let notePlace = $state("");
  const noteDay = $derived.by(() => {
    const e = shown ? ws.entries.find((x) => x.path === shown) : null;
    return new Date(e?.mtime || Date.now()).toLocaleDateString("en-GB", { day: "numeric", month: "long" });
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
      notePlace = /^---\n[\s\S]*?^(?:place|luogo|ort):[ \t]*"?([^"\n]+?)"?[ \t]*$[\s\S]*?^---/m.exec(text.slice(0, 4000))?.[1] ?? "";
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

  /** 0.34.0 (his note: a long title was cut off): the title wraps onto as many lines as it needs. */
  function fitTitle() {
    if (!titleInput) return;
    titleInput.style.height = "auto";
    titleInput.style.height = `${titleInput.scrollHeight}px`;
  }
  $effect(() => {
    void title;
    void settings.textSize;
    requestAnimationFrame(fitTitle);
  });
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

  const keepFocus = (e: PointerEvent) => e.preventDefault();

  function placeBar() {
    const vv = window.visualViewport;
    barBottom = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  }

  onMount(() => {
    view = new EditorView({ parent: host, state: noteState("", live(), handlers) });
    tiles.mainScroller = scroller;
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
      format(kind) {
        // another editor (a tile beside it) has the cursor: the shortcut is its own, not this note's
        if (!view || !shown || (document.activeElement?.closest(".cm-editor") && !view.hasFocus)) return;
        format(view, kind);
      },
      undo() {
        if (view) undo(view);
      },
      redo() {
        if (view) redo(view);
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

  /** The toolbar above the keyboard: his commands (Settings › Buttons), those that apply now. */
  const kbButtons = $derived.by(() => {
    void commands.list;
    void planner.plansTick;
    void shown;
    return iface.data.keyboard.map((id) => commands.get(id)).filter((c) => !!c && commands.applies(c)) as NonNullable<ReturnType<typeof commands.get>>[];
  });
  const barUp = $derived(phone && focused && !!shown);
  $effect(() => {
    const el = scroller;
    if (!el) return;
    el.addEventListener("wb-block", blockMenu);
    return () => el.removeEventListener("wb-block", blockMenu);
  });
  /** 0.28.1: a story block's mark, tapped: what it is, and what to do with it. */
  function blockMenu(e: Event) {
    const d = (e as CustomEvent<{ label: string; at: number; x: number; y: number }>).detail;
    const w = works.workOf(shown);
    menu = {
      title: `Story block “${d.label}”`,
      x: d.x,
      y: d.y,
      items: [
        { label: "A part of your story, planned in Plan", disabled: true, run: () => {} },
        { label: "Readers and exports don't see this mark", disabled: true, run: () => {} },
        ...(w ? [{ label: "See it in Plan", icon: "map", run: () => void works.enter(w.path, "plan") }, { label: "Move it on the board (Edit)", icon: "columns-2", run: () => void works.enter(w.path, "edit") }] : []),
        { label: "Show the mark to edit it", icon: "pen-line", sep: true, run: () => { view?.dispatch({ selection: { anchor: d.at } }); view?.focus(); } },
      ],
    };
  }
  // 0.28.1 (his note: the row only scrolled by its scrollbar): no free sideways scrolling. Icons only.
  // 0.43.3 (his ask, the one exception to "no sideways scrolling"): the buttons come in pages as wide as the bar; a
  // swipe left or right moves one page and snaps into place, dots show which page is open (tap a dot to go there).
  let kbW = $state(0);
  const kbFit = $derived(Math.max(1, Math.floor((kbW + 4) / 52)));
  const kbPages = $derived.by(() => {
    const out: (typeof kbButtons)[] = [];
    for (let i = 0; i < kbButtons.length; i += kbFit) out.push(kbButtons.slice(i, i + kbFit));
    return out.length ? out : [[]];
  });
  let kbPage = $state(0);
  const kbAt = $derived(Math.min(kbPage, kbPages.length - 1));
  // a new note, or the keyboard coming up again: back to the first page
  $effect(() => { void shown; if (barUp) kbPage = 0; });
  /** The finger on the bar: a sideways move past 10px (and more sideways than up) is a swipe, not a tap or a hold. */
  let kbSwipe: { x: number; y: number; t: number; pid: number; on: boolean } | null = null;
  let kbDx = $state(0);
  let kbSwiping = $state(false);
  let kbSwiped = false;
  function kbDown(e: PointerEvent) {
    e.preventDefault(); // a touch between the buttons keeps the keyboard up too
    kbSwipe = { x: e.clientX, y: e.clientY, t: e.timeStamp, pid: e.pointerId, on: false };
  }
  function kbMove(e: PointerEvent) {
    const s = kbSwipe;
    if (!s || s.pid !== e.pointerId || kbDrag.lift) return;
    const dx = e.clientX - s.x;
    if (!s.on) {
      if (Math.abs(dx) < 10 || Math.abs(dx) < Math.abs(e.clientY - s.y)) return;
      if (kbPages.length < 2) { kbSwipe = null; return; }
      s.on = true;
      kbSwiping = true;
      kbDrag.cancel();
      try { (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); } catch { /* gone */ }
    }
    // past the first or the last page the bar follows the finger only a little, then springs back
    const edge = (kbAt === 0 && dx > 0) || (kbAt === kbPages.length - 1 && dx < 0);
    kbDx = edge ? dx / 4 : dx;
  }
  function kbUp(e: PointerEvent) {
    const s = kbSwipe;
    kbSwipe = null;
    if (!s?.on) return;
    const dx = e.clientX - s.x;
    const fast = Math.abs(dx) / Math.max(1, e.timeStamp - s.t) > 0.4;
    if (Math.abs(dx) > kbW * 0.2 || (fast && Math.abs(dx) > 24)) kbPage = Math.max(0, Math.min(kbPages.length - 1, kbAt + (dx < 0 ? 1 : -1)));
    kbDx = 0;
    kbSwiping = false;
    kbSwiped = true;
    setTimeout(() => (kbSwiped = false), 0);
  }
  function kbCancel() {
    kbSwipe = null;
    kbDx = 0;
    kbSwiping = false;
  }
  // 0.29.2 (his ask): long press a button and drag it to rearrange the toolbar in place (saved as in Settings › Buttons);
  // 0.43.3: within the page it is on
  const kbDrag = new HoldDrag((id, before) => {
    const all = iface.data.keyboard.filter((x) => x !== id);
    let at = before ? all.indexOf(before) : -1;
    if (at < 0) { const last = (kbPages[kbAt] ?? []).filter((c) => c.id !== id).at(-1)?.id; at = last ? all.indexOf(last) + 1 : all.length; }
    all.splice(at, 0, id);
    iface.setKeyboard(all);
  });

  const tab = $derived(ws.tabs.find((t) => t.path === shown));
  /** 0.35.0 (design H): "Part 3 of Amare e tutto il resto ›" under the title of a story's part; it opens the Story panel. */
  const partOf = $derived.by(() => {
    if (!shown) return "";
    void works.rev;
    const w = works.workOf(shown);
    if (!w || w.kind === "notes" || w.kind === "none") return "";
    if (!w.folder) {
      const at = works.stageOf(w);
      return `${Wk.kindName(w.kind)}${at ? `, at ${Wk.MODE_NAMES[at]}` : ""}`;
    }
    const parts = works.notesOf(w).filter((n) => !n.folder && n.chapter);
    const i = parts.findIndex((n) => n.path === shown);
    return i >= 0 ? `Part ${i + 1} of ${w.title}` : `In ${w.title}`;
  });
  /** The note is on screen (not a new tab's choices, 0.45.0). */
  const vis = $derived(!!shown && !ws.blankTab);
  $effect(() => {
    if (ws.blankTab) view?.contentDOM.blur();
  });
  const saveText = $derived(!tab ? "" : tab.state === "saved" ? "Saved" : tab.state === "saving" ? "Saving…" : tab.state === "failed" ? "Not saved yet" : "Unsaved");
</script>

<div class="note" class:empty={!vis}>
  <div class="scroll" class:barup={barUp} class:spellup={barUp && !!phoneMiss} bind:this={scroller} onscroll={() => tiles.scrolled(MAIN, scroller)}>
    {#if vis}
      <div class="ndate" aria-hidden="true">{notePlace ? `${notePlace}, ` : ""}{noteDay}</div>
      <textarea
        class="title"
        bind:this={titleInput}
        bind:value={title}
        onblur={rename}
        onkeydown={titleKey}
        aria-label="Note title"
        spellcheck="false"
        autocomplete="off"
        rows="1"
        oninput={fitTitle}
      ></textarea>
      {#if partOf}<button class="partof" onclick={onstory} title="The story's timeline">{partOf} <span use:icon={["chevron-right", 13]}></span></button>{/if}
      {#if phone}
        <div class="meta muted">
          {#if ws.stats.poem}{ws.stats.poem + " · "}{/if}{ws.stats.words.toLocaleString()}{ws.stats.goal ? ` of ${ws.stats.goal.toLocaleString()}` : ""} words{settings.dailyGoal ? ` · ${writing.today.toLocaleString()} of ${settings.dailyGoal.toLocaleString()} today` : ""} · <span class:bad={tab?.state === "failed"}>{saveText}</span>{#if sync.dot}{" · "}<SyncDot word />{/if}
        </div>
      {/if}
    {/if}
    {#if vis && versionsState.compare?.path === shown}
      <div class="comparing row">
        <span class="grow">Changes since <strong>{versionsState.compare.version.name}</strong>: <span class="k add">added</span> <span class="k del">gone</span> <span class="k move">moved</span></span>
        <button class="ghost" onclick={() => (versionsState.compare = null)}>Stop showing</button>
      </div>
    {/if}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="cm" bind:this={host} class:hidden={!vis} oncontextmenu={selectionMenu}></div>
    {#if vis}
      <!-- 0.32.0: the goal line at the end of the note. 0.42.1 (his question "what's the line?"): the line only shows with a goal to fill -->
      <div class="nfoot">
        <span>{ws.stats.words.toLocaleString()} words</span>
        {#if settings.dailyGoal}
          <span class="g"><i style="width:{Math.min(100, (writing.today / settings.dailyGoal) * 100)}%"></i></span>
          <span>{writing.today.toLocaleString()} of {settings.dailyGoal.toLocaleString()} today</span>
        {:else if ws.stats.goal}
          <span class="g"><i style="width:{Math.min(100, (ws.stats.words / ws.stats.goal) * 100)}%"></i></span>
          <span>of {ws.stats.goal.toLocaleString()}</span>
        {/if}
      </div>
    {/if}
    {#if !vis}
      <NewTab {phone} />
    {/if}
  </div>
  {#if barUp}
    {#if phoneMiss}
      {@const m = phoneMiss}
      <div class="bar bbar spellbar row" style="bottom: {barBottom + (kbPages.length > 1 ? 58 : 52)}px" aria-label="Spelling of “{m.word}”">
        {#each m.suggestions.slice(0, 3) as s}
          <button class="pill" onpointerdown={keepFocus} onclick={() => { replaceWord(m.from, m.to, m.word, s); phoneMiss = null; }}>{s}</button>
        {:else}
          <span class="muted small">No suggestions</span>
        {/each}
        <span class="grow"></span>
        <button class="pill" onpointerdown={keepFocus} onclick={() => { void writing.addWord(m.word); phoneMiss = null; }} aria-label="Add “{m.word}” to my dictionary">+ Dictionary</button>
      </div>
    {/if}
    <div class="bar bbar row" style="bottom: {barBottom}px" role="toolbar" aria-label="Formatting">
      <!-- svelte-ignore a11y_no_static_element_interactions -->
      <div class="kb" bind:clientWidth={kbW} onpointerdown={kbDown} onpointermove={kbMove} onpointerup={kbUp} onpointercancel={kbCancel} onclickcapture={(e) => { if (kbSwiped) { e.stopPropagation(); e.preventDefault(); } }}>
        <div class="track" class:swiping={kbSwiping} style="transform: translateX({-kbAt * kbW + kbDx}px)">
          {#each kbPages as pg, i (i)}
            <div class="kpage" class:dotted={kbPages.length > 1} style="width: {kbW}px; grid-template-columns: repeat({kbFit}, 1fr)" inert={i !== kbAt} aria-hidden={i !== kbAt}>
              {#each pg as c (c.id)}
                <button class="bitem" class:on={c.on?.()} class:lifted={kbDrag.lift?.id === c.id} data-hold-id={c.id} style={kbDrag.style(c.id)}
                  onpointerdown={(e) => { keepFocus(e); kbDrag.down(e, c.id); }} onpointermove={kbDrag.move} onpointerup={kbDrag.up} onpointercancel={kbDrag.cancel}
                  oncontextmenu={(e) => e.preventDefault()} onclick={() => kbDrag.tap(() => void c.run())} aria-label={commands.nameOf(c)} title={commands.nameOf(c)}>
                  <span use:icon={[c.icon ?? "circle", 22]}></span>
                </button>
              {/each}
            </div>
          {/each}
        </div>
        {#if kbPages.length > 1}
          <div class="kdots">
            {#each kbPages as _, i (i)}
              <button class="kdot" class:at={i === kbAt} onpointerdown={keepFocus} onclick={() => (kbPage = i)} aria-label="Buttons, page {i + 1} of {kbPages.length}" aria-current={i === kbAt ? "true" : undefined}><i></i></button>
            {/each}
          </div>
        {/if}
      </div>
      <!-- 0.28.3 (his note): no hide-keyboard button; the phone's own back closes the keyboard -->
    </div>
  {/if}
</div>

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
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
    resize: none;
    overflow: hidden;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    max-width: var(--line-width);
    margin: 0 auto 6px;
    padding: 0 2px;
    border: 0;
    background: transparent;
    color: var(--text);
    font: 560 calc(var(--text-size) * 1.6) / 1.25 var(--title-font);
    outline: none;
  }
  .partof {
    display: flex;
    align-items: center;
    gap: 4px;
    max-width: var(--line-width);
    margin: -2px auto 10px;
    padding: 2px 2px;
    border: 0;
    background: none;
    font: 500 12.5px/1.3 var(--font);
    color: var(--accent-ink, var(--accent));
    cursor: pointer;
    width: 100%;
    text-align: left;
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
  .ndate,
  .nfoot {
    display: none;
  }
  .nfoot {
    align-items: center;
    gap: 10px;
    max-width: var(--line-width);
    margin: 22px auto 40px;
    padding: 0 2px;
    font: 400 12px var(--font);
    color: var(--muted);
  }
  .nfoot .g {
    flex: 1;
    height: 2px;
    background: var(--line);
  }
  .nfoot .g i {
    display: block;
    height: 100%;
    background: var(--accent-2, var(--accent));
  }
  .ndate {
    max-width: var(--line-width);
    margin: 0 auto 10px;
    text-align: right;
    font: italic 400 13px var(--editor-font);
    color: var(--muted);
  }
  .cm.hidden {
    display: none;
  }
  .bar {
    position: fixed;
    left: 0;
    right: 0;
    gap: 6px;
    flex-wrap: nowrap;
    z-index: 20;
  }
  .bar .kb {
    flex: 1;
    min-width: 0;
    position: relative;
    overflow: hidden;
    touch-action: none;
  }
  /* 0.43.3: the pages side by side; only the open one shows, a swipe slides to the next and snaps */
  .bar .track {
    display: flex;
    transition: transform 0.22s cubic-bezier(0.2, 0.8, 0.2, 1);
    will-change: transform;
  }
  .bar .track.swiping {
    transition: none;
  }
  .bar .kpage {
    flex: none;
    display: grid;
    justify-items: center;
    align-items: center;
  }
  .bar .kpage.dotted {
    padding-bottom: 6px;
  }
  .bar .kdots {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    display: flex;
    justify-content: center;
  }
  .bar .kdot {
    min-width: 18px;
    width: 18px;
    height: 8px;
    padding: 0;
    border: 0;
    background: transparent;
  }
  .bar .kdot i {
    display: block;
    width: 5px;
    height: 5px;
    margin: 0 auto;
    border-radius: 50%;
    background: color-mix(in srgb, var(--text) 28%, transparent);
    transition: background 0.2s, width 0.2s;
  }
  .bar .kdot.at i {
    width: 12px;
    border-radius: 3px;
    background: var(--accent-ink, var(--accent));
  }
  /* 0.28.1 (his ask: "a bit bigger"): 48px buttons, 22px icons */
  .bar button {
    flex: none;
    min-width: 48px;
    height: 48px;
    padding: 0 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    -webkit-touch-callout: none;
  }
  .bar button:active:not(.on) {
    background: color-mix(in srgb, var(--text) 8%, transparent);
  }
  .bar button.lifted {
    position: relative;
    z-index: 3;
    background: var(--paper);
    box-shadow: var(--shadow, 0 4px 14px rgb(0 0 0 / 0.2));
  }
  .scroll.barup {
    padding-bottom: 68px;
  }
  .scroll.spellup {
    padding-bottom: 120px;
  }
  .spellbar {
    padding-bottom: 6px;
    gap: 6px;
    flex-wrap: wrap;
    overflow: hidden;
  }
  .spellbar .pill {
    flex: none;
    max-width: 40vw;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .small {
    font-size: 12px;
  }
  .grow {
    flex: 1;
  }
</style>
