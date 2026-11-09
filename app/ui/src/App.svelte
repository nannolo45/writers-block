<script lang="ts">
  // The app's frame. Laptop: tabs on top, the file list, the note and a panel (History, Sync) side by side, a status
  // line at the bottom. Phone: the screen strip (kit/ScreenStrip): Files · Note · Panels in a row, one swipe per
  // screen, Settings over them; Android's back button goes back along the screens visited.
  // The frame never scrolls as a page: only the list or the note scrolls inside it, and a solid band sits under the
  // phone's status bar, so text never passes under the clock and the camera.
  import { onMount, untrack } from "svelte";
  import { host, type AppInfo } from "./host";
  import { settings, loadSettings, saveSettings, saveSettingsNow } from "./state/settings.svelte";
  import { ws, titleOf } from "./state/workspace.svelte";
  import FolderPicker from "./kit/FolderPicker.svelte";
  import Menu, { type MenuItem } from "./kit/Menu.svelte";
  import Files from "./views/Files.svelte";
  import Editor from "./views/Editor.svelte";
  import Settings from "./views/Settings.svelte";
  import History from "./views/History.svelte";
  import SyncPanel from "./views/SyncPanel.svelte";
  import Check from "./views/Check.svelte";
  import Submissions from "./views/Submissions.svelte";
  import { submissions } from "./state/submissions.svelte";
  import Find from "./views/Find.svelte";
  import { writing } from "./state/writing.svelte";
  import { withGoal } from "@wb/core";
  import ScreenStrip, { type StripScreen } from "./kit/ScreenStrip.svelte";
  import { ui } from "./state/ui.svelte";
  import { sync } from "./state/sync.svelte";
  import { planner } from "./story/controller.svelte";
  import StoryPane from "./story/StoryPane.svelte";
  import { storyName } from "@wb/core/src/story/index";

  const phone = document.body.classList.contains("is-mobile");
  // Laptop: what the middle shows (the note or Settings), and the panel beside it.
  let screen: "note" | "settings" | "story" = $state("note");
  type PanelTab = "history" | "sync" | "check" | "find" | "submissions";
  const PANEL_TABS: [PanelTab, string][] = [["history", "History"], ["sync", "Sync"], ["check", "Check"], ["find", "Find"], ["submissions", "Submissions"]];
  let panelTab: PanelTab = $state("sync");
  let panelOpen = $state(false);
  // Phone: the screens visited, newest last; one browser history entry per screen above the first, so Android's
  // back gesture walks back along them.
  // A note's row, or a story's when the open note is part of the open story (PLAN, section 7, "The rows"); the
  // order of each is his, in Settings › Screens.
  type Place = string;
  const NAMES: Record<string, string> = { files: "Files", note: "Note", panels: "Panels", plan: "Plan", map: "Map", manuscript: "Manuscript", board: "Board", revision: "Revision", versions: "Versions" };
  const inStory = $derived(!!planner.key && (planner.plansTick, !ws.active || planner.storyOfNote(ws.active) === planner.key));
  const ROW: StripScreen[] = $derived((inStory ? settings.storyRow : settings.noteRow).map((id) => ({ id, name: NAMES[id] ?? id })));
  /** The note's screen in the row shown: Note, or Manuscript in a story's row. */
  const noteScreen = $derived(inStory ? "manuscript" : "note");
  let visited: Place[] = $state(["files"]);
  let skipPop = false;
  const here = $derived(visited[visited.length - 1]);
  const stripAtRaw = $derived(visited.filter((p) => p !== "settings").pop() ?? "files");
  /** The screen of the row shown now: the note's screen keeps its place when the row changes. */
  const stripAt = $derived(ROW.some((r) => r.id === stripAtRaw) ? stripAtRaw : stripAtRaw === "note" || stripAtRaw === "manuscript" ? noteScreen : "files");
  let info: AppInfo | null = $state(null);
  let started = $state(false);
  let welcome = $state(false);
  let welcomeError = $state("");
  let choosing = $state(false);
  let start = $state("");
  let menu: { items: MenuItem[]; x: number; y: number } | null = $state(null);
  let tabsSheet = $state(false);

  // ── look ────────────────────────────────────────────────────────────────────────────────────────────────────
  // Line widths in the note's own text size, so the title (larger) lines up with the text.
  const WIDTH = { narrow: 34, medium: 40, wide: 50, full: 0 };
  const FONT = { serif: "var(--serif)", sans: "var(--font)", mono: "var(--mono)" };
  $effect(() => {
    const r = document.documentElement;
    r.dataset.theme = settings.theme;
    r.style.setProperty("--text-size", `${settings.textSize}px`);
    const w = WIDTH[settings.lineWidth];
    r.style.setProperty("--line-width", w ? `${w * settings.textSize}px` : "100%");
    r.style.setProperty("--editor-font", FONT[settings.font]);
  });

  // ── start ───────────────────────────────────────────────────────────────────────────────────────────────────
  async function openVault(path: string) {
    welcomeError = "";
    try {
      await ws.open(path);
      welcome = false;
      await planner.opened();
      // The vault's sync: what GitHub has comes in first, before anything typed here goes out.
      await sync.load();
      sync.auto({ recheck: true });
    } catch (e) {
      welcomeError = String(e instanceof Error ? e.message : e).replace(/^Error: /, "");
      welcome = true;
    }
  }

  onMount(async () => {
    await loadSettings();
    info = await host.info();
    start = settings.vault ?? (await host.defaultVault());
    ws.follow((c) => planner.changed(c));
    if (!host.inApp) Object.assign(window, { wbPlanner: planner, wbHooks: () => ws.hooks, wbSettings: settings }); // for screen tests
    if (settings.vault) await openVault(settings.vault);
    else if (!host.inApp) await openVault(start); // the browser's pretend vault
    else welcome = true;
    started = true;

    ws.changed = () => sync.soon();
    host.onCloseRequested(async () => {
      await ws.flushAll();
      await saveSettingsNow();
      await host.quit();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") {
        void ws.flushAll();
        void saveSettingsNow();
        sync.auto(); // what was typed goes out before the phone puts the app to sleep
      } else void ws.checkAgain().then(() => sync.auto({ recheck: true }));
    });
    window.addEventListener("pagehide", () => void ws.flushAll());
    window.addEventListener("popstate", () => {
      if (phone && ui.focus) {
        ui.focus = false;
        return;
      }
      if (!phone) screen = "note";
      else if (skipPop) skipPop = false;
      else if (visited.length > 1) visited = visited.slice(0, -1);
    });
  });

  // ── moving between screens ──────────────────────────────────────────────────────────────────────────────────
  /** Phone: show a screen. Going to one already visited goes back to it, so Back never repeats a screen. */
  function show(p: Place) {
    if (p === here) return;
    const i = visited.lastIndexOf(p);
    if (i >= 0) {
      const k = visited.length - 1 - i;
      visited = visited.slice(0, i + 1);
      skipPop = true;
      history.go(-k);
    } else {
      visited = [...visited, p];
      history.pushState({ p }, "");
    }
  }
  function back() {
    history.back();
  }
  function toNote() {
    if (phone) show(noteScreen);
    else if (screen !== "story" || planner.shownView !== "edit" || !planner.shownMs || !inStory) screen = "note";
  }

  // ── stories ─────────────────────────────────────────────────────────────────────────────────────────────────
  /** "Plan this story", "Open its story": the story comes forward (laptop: its screen; phone: Plan). */
  $effect(() => {
    if (!planner.wantShow) return;
    if (phone) untrack(() => show("plan"));
    else screen = "story";
  });
  /** Phone: the story moves the strip (Write it → Manuscript, the Versions button → Versions). */
  $effect(() => {
    const w = planner.wantScreen;
    if (w.n && phone) untrack(() => show(w.id));
  });
  $effect(() => {
    planner.phoneAt = stripAt;
    planner.drawSoon();
  });
  /** Laptop: the story's screen shows the editor beside Edit when the manuscript is on. */
  const storyEditor = $derived((screen as string) === "story" && planner.shownView === "edit" && planner.shownMs && !planner.isViewing && inStory);
  function closeStory() {
    planner.close();
    if (screen === "story") screen = "note";
  }
  function openSettings() {
    if (phone) show("settings");
    else if (screen !== "settings") {
      history.pushState({ p: "settings" }, "");
      screen = "settings";
    }
  }
  function openPanel(tab: PanelTab) {
    panelTab = tab;
    if (phone) show("panels");
    else panelOpen = true;
  }
  function closePanel() {
    if (phone) back();
    else panelOpen = false;
  }
  /** "Submit to a magazine…" (the note's menu, the file list): the panel opens at Submissions, with its dialog. */
  $effect(() => {
    if (submissions.pending !== null) openPanel("submissions");
  });

  /** The open panel tab is always in sight (five tabs scroll sideways in a narrow panel). */
  $effect(() => {
    void panelTab;
    void panelOpen;
    requestAnimationFrame(() => document.querySelector(".ptabs .pill.on")?.scrollIntoView({ block: "nearest", inline: "nearest" }));
  });

  /** Laptop: the sync button opens and closes the panel at Sync. */
  function syncButton() {
    if (panelOpen && panelTab === "sync") panelOpen = false;
    else openPanel("sync");
  }

  /** Ctrl/Cmd+Alt+← / →: the next screen of the row (phone), or the next column, opened if hidden (laptop). */
  function step(d: 1 | -1) {
    const ids = ROW.map((r) => r.id);
    if (phone) {
      const i = ids.indexOf(stripAt) + d;
      if (i >= 0 && i < ids.length) show(ids[i] as Place);
      return;
    }
    const at = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>("[data-col]")?.dataset.col ?? "note";
    const to = ids[ids.indexOf(at) + d];
    if (!to) return;
    if (to === "files" && !settings.sidebar) {
      settings.sidebar = true;
      saveSettings();
    }
    if (to === "panels") panelOpen = true;
    if (to === "note") screen = "note";
    requestAnimationFrame(() => {
      const col = document.querySelector<HTMLElement>(`[data-col="${to}"]`);
      const target =
        to === "note"
          ? col?.querySelector<HTMLElement>(".cm-content")
          : to === "files"
            ? (col?.querySelector<HTMLElement>(".item.active") ?? col?.querySelector<HTMLElement>(".item"))
            : col?.querySelector<HTMLElement>(".ptabs .pill.on");
      (target ?? col)?.focus();
    });
  }

  /** ← / → on the panel's tabs: History ⇄ Sync. */
  function ptabKey(e: KeyboardEvent) {
    if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const i = PANEL_TABS.findIndex(([t]) => t === panelTab);
    panelTab = PANEL_TABS[(i + (e.key === "ArrowLeft" ? -1 : 1) + PANEL_TABS.length) % PANEL_TABS.length][0];
    requestAnimationFrame(() => document.querySelector<HTMLElement>(".ptabs .pill.on")?.focus());
  }

  // ── focus mode: only the text ───────────────────────────────────────────────────────────────────────────────
  function toggleFocus() {
    if (!ui.focus) {
      if (phone) {
        show(noteScreen);
        history.pushState({ p: "focus" }, "");
      }
      ui.focus = true;
      requestAnimationFrame(() => document.querySelector<HTMLElement>(".cm-content")?.focus());
    } else if (phone) back();
    else ui.focus = false;
  }
  const FOCUS_ROW: StripScreen[] = $derived([{ id: noteScreen, name: NAMES[noteScreen] }]);

  // ── word goal: the note's property "goal" ───────────────────────────────────────────────────────────────────
  let goalDraft: string | null = $state(null);
  function setGoal(n: number | null) {
    goalDraft = null;
    const old = ws.hooks.text();
    if (old === null) return;
    const next = withGoal(old, n && n > 0 ? Math.round(n) : null);
    // Only the part that differs, so the cursor stays where it is.
    let a = 0;
    while (a < old.length && a < next.length && old[a] === next[a]) a++;
    let b = 0;
    while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
    ws.hooks.apply([{ from: a, to: old.length - b, insert: next.slice(a, next.length - b) }], "input.goal");
  }

  function toggleTypewriter() {
    settings.typewriter = !settings.typewriter;
    saveSettings();
  }

  // ── the laptop's tab bar: tabs shrink, then scroll; the open one is always in sight ─────────────────────────
  let tabsEl: HTMLDivElement | undefined = $state();
  let tabsOverflow = $state(false);
  function tabsWheel(e: WheelEvent) {
    if (!tabsEl || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    tabsEl.scrollLeft += e.deltaY;
    e.preventDefault();
  }
  function measureTabs() {
    if (tabsEl) tabsOverflow = tabsEl.scrollWidth > tabsEl.clientWidth + 1;
  }
  $effect(() => {
    void ws.active;
    void ws.tabs.length;
    requestAnimationFrame(() => {
      measureTabs();
      tabsEl?.querySelector(".tab.on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
  });
  function tabsList(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { items: ws.tabs.map((t) => ({ label: (t.path === ws.active ? "● " : "") + titleOf(t.path), run: () => ws.openNote(t.path) })), x: r.right - 240, y: r.bottom + 4 };
  }

  function noteMenu(e: MouseEvent) {
    const path = ws.active;
    const items: MenuItem[] = [
      { label: settings.mode === "live" ? "Show Markdown (Source)" : "Live preview", run: toggleMode },
    ];
    if (path) {
      items.push({ label: "Find in this note", run: () => ws.hooks.find() });
      items.push({ label: "Check my note", run: () => openPanel("check") });
      items.push({ label: "Submit to a magazine…", run: () => submissions.request(path) });
      items.push({ label: ws.stats.goal ? `Word goal: ${ws.stats.goal.toLocaleString()}…` : "Word goal…", run: () => (goalDraft = String(ws.stats.goal ?? "")) });
    }
    const of = path ? planner.storyOfNote(path) : null;
    if (path) items.push({ label: of ? "Open its story" : "Plan this story", run: () => void planner.showStory(of ?? path) });
    if (of) items.push({ label: "Make block (Ctrl+Shift+B)", run: () => void planner.makeBlock() });
    items.push({ label: "Find in all notes", run: () => openPanel("find") });
    items.push({ label: "Submissions", run: () => openPanel("submissions") });
    items.push({ label: ui.focus ? "Leave focus mode" : "Focus mode", run: toggleFocus });
    items.push({ label: (settings.typewriter ? "✓ " : "") + "Typewriter mode", run: toggleTypewriter });
    if (!path || !planner.isPoem(path)) items.push({ label: (settings.poemMode ? "✓ " : "") + "Poem mode", run: () => { settings.poemMode = !settings.poemMode; saveSettings(); } });
    if (ws.stats.choices) items.push({ label: `Next place to choose (${ws.stats.choices})`, run: () => ws.hooks.nextChoice() });
    if (path) {
      items.push({ label: "History of this note", run: () => openPanel("history") });
      items.push({ label: "Rename", run: () => ws.hooks.focusTitle() });
      items.push({ label: "New note", run: () => ws.newNote() });
      items.push({ label: "Close note", run: () => closeNote(path) });
      items.push({ label: "Move to the trash", run: () => ws.trash(path), danger: true });
    }
    if (!phone) items.push({ label: "Settings", run: openSettings });
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { items, x: r.right - 200, y: r.bottom + 4 };
  }

  async function closeNote(path: string) {
    await ws.closeTab(path);
    if (phone && !ws.active) back();
  }

  function toggleMode() {
    settings.mode = settings.mode === "live" ? "source" : "live";
    saveSettings();
  }

  function keys(e: KeyboardEvent) {
    const mod = e.ctrlKey || e.metaKey;
    if (ui.focus && e.key === "Escape" && !document.querySelector(".cm-panels, .veil")) {
      e.preventDefault();
      toggleFocus();
      return;
    }
    if (mod && e.shiftKey && e.key === "Enter" && ws.ready) {
      e.preventDefault();
      toggleFocus();
      return;
    }
    if (!mod || !ws.ready) return;
    if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
      e.preventDefault();
      step(e.key === "ArrowLeft" ? -1 : 1);
      return;
    }
    const k = e.key.toLowerCase();
    if (k === "b" && e.shiftKey && ws.active && planner.storyOfNote(ws.active)) {
      e.preventDefault();
      void planner.makeBlock();
      return;
    }
    if (k === "f" && e.shiftKey) {
      e.preventDefault();
      openPanel("find");
      requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".find input")?.focus());
      return;
    }
    if (k === "n" && !e.shiftKey) {
      e.preventDefault();
      void ws.newNote();
      toNote();
    } else if (k === "w" && ws.active) {
      e.preventDefault();
      void ws.closeTab(ws.active);
    } else if (k === "s") {
      e.preventDefault();
      void ws.flushAll();
    } else if (k === "e") {
      e.preventDefault();
      toggleMode();
    } else if (e.key === "Tab" && ws.tabs.length > 1) {
      e.preventDefault();
      const i = ws.tabs.findIndex((t) => t.path === ws.active);
      const n = (i + (e.shiftKey ? -1 : 1) + ws.tabs.length) % ws.tabs.length;
      ws.openNote(ws.tabs[n].path);
    } else if (k === ",") {
      e.preventDefault();
      openSettings();
    }
  }

  const activeTab = $derived(ws.tabs.find((t) => t.path === ws.active));
  const saveText = $derived(
    !activeTab ? "" : activeTab.state === "saved" ? "Saved" : activeTab.state === "saving" ? "Saving…" : activeTab.state === "failed" ? `Not saved yet: ${activeTab.error}` : "Unsaved",
  );
</script>

<svelte:window onkeydown={keys} />

<div class="safe-top"></div>

{#if !started}
  <div class="splash muted">Writer’s Block</div>
{:else if welcome}
  <div class="welcome">
    <h1>Writer’s Block</h1>
    <p>Choose the folder of your notes (your vault). The app works on the files as they are, so Obsidian can keep using them.</p>
    {#if welcomeError}<p class="bad">{welcomeError}</p>{/if}
    <button class="primary" onclick={() => (choosing = true)}>Choose the vault folder</button>
    <p class="muted mono">{start}</p>
  </div>
  {#if choosing}
    <FolderPicker title="Choose the vault folder" {start} onchoose={(p) => { choosing = false; void openVault(p); }} oncancel={() => (choosing = false)} />
  {/if}
{:else if phone}
  <div class="frame">
    <ScreenStrip screens={ui.focus ? FOCUS_ROW : ROW} current={ui.focus ? noteScreen : stripAt} onchange={(id) => show(id as Place)} screen={phoneScreen} />
    {#if here === "settings"}
      <div class="over">
        <header class="bar"><button class="ghost" onclick={back}>‹ Back</button><strong class="grow">Settings</strong></header>
        <div class="pane"><Settings {info} /></div>
      </div>
    {/if}
  </div>
{:else}
  <div class="frame" class:focus={ui.focus}>
    {#if ui.focus}<button class="ghost leave-focus" onclick={toggleFocus} title="Ctrl+Shift+Enter or Esc">Leave focus mode</button>{/if}
    <header class="bar tabs-bar">
      <button class="ghost" onclick={() => { settings.sidebar = !settings.sidebar; saveSettings(); }} aria-label="Show or hide the file list" title="File list">☰</button>
      {#if planner.key}
        <div class="tab story-tab" class:on={screen === "story"} role="tab" tabindex="0" aria-selected={screen === "story"} title="Story: {planner.key}"
          onclick={() => (screen = "story")} onkeydown={(e) => e.key === "Enter" && (screen = "story")}>
          <span class="name">Story · {storyName(planner.key)}</span>
          <button class="x" onclick={(e) => { e.stopPropagation(); closeStory(); }} aria-label="Close the story">×</button>
        </div>
      {/if}
      <div class="tabs" role="tablist" bind:this={tabsEl} onwheel={tabsWheel} onscroll={measureTabs}>
        {#each ws.tabs as t (t.path)}
          <div class="tab" class:on={t.path === ws.active && (screen === "note" || storyEditor)} role="tab" tabindex="0" aria-selected={t.path === ws.active}
            onclick={() => { ws.openNote(t.path); screen = "note"; }}
            onkeydown={(e) => e.key === "Enter" && ws.openNote(t.path)}
            onauxclick={(e) => e.button === 1 && ws.closeTab(t.path)}
            onmousedown={(e) => e.button === 1 && e.preventDefault()}
            title={t.path}>
            <span class="name">{titleOf(t.path)}</span>
            {#if t.state !== "saved"}<span class="dot" class:bad={t.state === "failed"} title={t.state}>•</span>{/if}
            <button class="x" onclick={(e) => { e.stopPropagation(); void ws.closeTab(t.path); }} aria-label="Close {titleOf(t.path)}">×</button>
          </div>
        {/each}
      </div>
      {#if tabsOverflow}<button class="ghost" onclick={tabsList} aria-label="All open notes" title="All open notes">⌄</button>{/if}
      <button class="ghost sync" class:busy={sync.running} class:bad={!!sync.error} onclick={syncButton} aria-label="Sync: {sync.label}" title={sync.label}>⟳</button>
      <button class="ghost" onclick={noteMenu} aria-label="More" title="More">⋯</button>
    </header>
    <div class="main">
      {#if settings.sidebar && !ui.focus}
        <aside data-col="files" tabindex="-1"><Files onopen={toNote} onsettings={openSettings} /></aside>
      {/if}
      <section data-col="note" class:story={screen === "story"} class:with-editor={storyEditor}>
        {#if screen === "settings"}
          <div class="pane">
            <div class="pane-head row"><strong class="grow">Settings</strong><button onclick={back}>Close</button></div>
            <Settings {info} />
          </div>
        {/if}
        <div class="editor-wrap" class:gone={screen !== "note" && !storyEditor}><Editor /></div>
        {#if screen === "story"}
          <div class="story-top"><StoryPane part="head" /></div>
          <div class="story-body"><StoryPane part="body" /></div>
        {/if}
      </section>
      {#if panelOpen && !ui.focus}
        <aside class="side" data-col="panels" tabindex="-1">{@render panelBody()}</aside>
      {/if}
    </div>
    <footer class="status row">
      <span class:bad={activeTab?.state === "failed"}>{saveText}</span>
      <span class="grow"></span>
      {#if sync.info}<button class="ghost small" class:bad={!!sync.error} onclick={() => openPanel("sync")}>{sync.label}</button>{/if}
      {#if ws.stats.choices && ws.active}<button class="ghost small choose" onclick={() => ws.hooks.nextChoice()} title="Both devices changed the same words here">{ws.stats.choices} to choose</button>{/if}
      {#if ws.active}
        {#if settings.dailyGoal}<span class="today" title="Words written today, all notes">{writing.today.toLocaleString()} of {settings.dailyGoal.toLocaleString()} today</span>{/if}
        {#if ws.stats.goal}
          <span class="goal" title="This note's word goal (its property “goal”)"><span class="gauge"><span style="width: {Math.min(100, (ws.stats.words / ws.stats.goal) * 100)}%"></span></span>{Math.round((ws.stats.words / ws.stats.goal) * 100)}%</span>
        {/if}
        {#if ws.stats.poem}<span class="poem-count" title="Poem mode: lines and stanzas, as a reader sees them">{ws.stats.poem}</span>{/if}
        <span>{ws.stats.selected ? `${ws.stats.selected.toLocaleString()} of ` : ""}{ws.stats.words.toLocaleString()}{ws.stats.goal ? ` of ${ws.stats.goal.toLocaleString()}` : ""} words · {ws.stats.characters.toLocaleString()} characters</span>
        <button class="ghost small" onclick={toggleMode} title="Ctrl+E">{settings.mode === "live" ? "Live preview" : "Source"}</button>
      {/if}
    </footer>
  </div>
{/if}


{#snippet panelBody()}
  <!-- svelte-ignore a11y_interactive_supports_focus -->
  <div class="ptabs" role="tablist" aria-label="Panels" onkeydown={ptabKey}>
    {#each PANEL_TABS as [t, label] (t)}
      <button class="pill" class:on={panelTab === t} role="tab" aria-selected={panelTab === t} tabindex={panelTab === t ? 0 : -1} onclick={() => (panelTab = t)}>{label}</button>
    {/each}
  </div>
  {#if panelTab === "check"}
    <Check />
  {:else if panelTab === "submissions"}
    <Submissions onopen={() => phone && show(noteScreen)} />
  {:else if panelTab === "find"}
    <Find onopen={() => phone && show(noteScreen)} />
  {:else if panelTab === "history"}
    {#if ws.active}
      {#key ws.active}<History path={ws.active} onclose={closePanel} />{/key}
    {:else}
      <p class="muted empty">No note open. The history of the open note shows here.</p>
    {/if}
  {:else}
    <div class="pane"><SyncPanel onclose={closePanel} onsetup={openSettings} /></div>
  {/if}
{/snippet}

{#snippet phoneScreen(id: string)}
  {#if id === "files"}
    <header class="bar">
      <strong class="grow">Writer’s Block</strong>
      {#if ws.tabs.length}<button class="ghost" onclick={() => show(noteScreen)} aria-label="Back to the open note">{titleOf(ws.active ?? ws.tabs[0].path)} ›</button>{/if}
      <button class="ghost sync" class:busy={sync.running} class:bad={!!sync.error} onclick={() => openPanel("sync")} aria-label="Sync: {sync.label}" title={sync.label}>⟳</button>
      <button class="ghost" onclick={openSettings} aria-label="Settings">⚙</button>
    </header>
    <Files onopen={() => show(noteScreen)} onsettings={openSettings} />
  {:else if id === "plan" || id === "map" || id === "board" || id === "revision" || id === "versions"}
    <StoryPane part={id} />
  {:else if id === "note" || id === "manuscript"}
    {#if ui.focus}
      <button class="ghost leave-focus" onclick={toggleFocus}>Leave focus mode</button>
    {:else}
      <header class="bar">
        <button class="ghost" onclick={() => show("files")} aria-label="Files">‹ Files</button>
        <span class="grow"></span>
        {#if id === "manuscript"}<button class="ghost make" onclick={() => void planner.makeBlock()} aria-label="Make block">✂ Make block</button>{/if}
        {#if ws.stats.choices}<button class="ghost choose" onclick={() => ws.hooks.nextChoice()} aria-label="Places to choose">{ws.stats.choices} to choose</button>{/if}
        {#if ws.tabs.length > 1}<button class="ghost count" onclick={() => (tabsSheet = true)} aria-label="Open notes">{ws.tabs.length}</button>{/if}
        <button class="ghost" onclick={noteMenu} aria-label="More">⋮</button>
      </header>
    {/if}
    <Editor phone />
  {:else}
    {@render panelBody()}
  {/if}
{/snippet}

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} onclose={() => (menu = null)} />
{/if}

{#if goalDraft !== null}
  <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
  <div class="dialog-veil" onclick={() => (goalDraft = null)}>
    <div class="dialog" role="dialog" aria-label="Word goal" tabindex="-1" onclick={(e) => e.stopPropagation()}>
      <strong>Word goal for this note</strong>
      <p class="muted">Kept in the note's properties as “goal”, so Obsidian and your other devices see it too.</p>
      <!-- svelte-ignore a11y_autofocus -->
      <input type="number" min="1" step="100" bind:value={goalDraft} autofocus onkeydown={(e) => e.key === "Enter" && setGoal(Number(goalDraft))} aria-label="Words" />
      <div class="row gap">
        <button class="primary" onclick={() => setGoal(Number(goalDraft))}>Save</button>
        {#if ws.stats.goal}<button onclick={() => setGoal(null)}>Remove</button>{/if}
        <button class="ghost" onclick={() => (goalDraft = null)}>Cancel</button>
      </div>
    </div>
  </div>
{/if}

{#if tabsSheet}
  <Menu
    title="Open notes"
    items={ws.tabs.map((t) => ({ label: (t.path === ws.active ? "● " : "") + titleOf(t.path), run: () => ws.openNote(t.path) }))}
    onclose={() => (tabsSheet = false)}
  />
{/if}

<div class="toasts" aria-live="polite">
  {#each ws.toasts as t (t.id)}
    <div class="toast row">
      <span class="grow">{t.text}</span>
      {#if t.action}<button class="ghost" onclick={() => { t.action!.run(); ws.dismiss(t.id); }}>{t.action.label}</button>{/if}
      <button class="ghost" onclick={() => ws.dismiss(t.id)} aria-label="Dismiss">×</button>
    </div>
  {/each}
</div>

<style>
  .safe-top {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: env(safe-area-inset-top);
    background: var(--bg-2);
    z-index: 100;
  }
  .frame {
    position: fixed;
    top: env(safe-area-inset-top);
    left: env(safe-area-inset-left);
    right: env(safe-area-inset-right);
    bottom: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  .bar {
    flex: none;
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: calc(var(--btn) + 10px);
    padding: 0 6px;
    background: var(--bg-2);
    border-bottom: 1px solid var(--line);
  }
  .bar strong {
    padding-left: 8px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .ghost {
    border: 0;
    background: transparent;
    padding: 0 10px;
    color: var(--text);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 55vw;
  }
  .ghost:hover {
    background: var(--line);
  }
  .count {
    border: 1px solid var(--muted);
    border-radius: 6px;
    height: 24px;
    min-width: 24px;
    padding: 0 6px;
    font-size: 12px;
  }
  .sync {
    font-size: 17px;
  }
  .sync.busy {
    animation: spin 1s linear infinite;
  }
  .sync.bad {
    color: var(--bad);
  }
  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }
  .small {
    height: 24px;
    font-size: 12px;
  }
  .main {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  aside {
    width: 270px;
    flex: none;
    display: flex;
    flex-direction: column;
    border-right: 1px solid var(--line);
    background: var(--bg);
  }
  section {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .editor-wrap {
    flex: 1;
    min-height: 0;
    display: flex;
  }
  .editor-wrap.gone {
    display: none;
  }
  /* The story's screen: its head over its body; in Edit with the manuscript on, the editor sits beside the body. */
  section.story {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
    grid-template-areas: "head" "body";
  }
  section.story.with-editor {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    grid-template-areas: "head head" "ms body";
  }
  section.story > .editor-wrap {
    grid-area: ms;
    border-right: 1px solid var(--line);
    min-width: 0;
  }
  section.story > .story-top {
    grid-area: head;
    display: flex;
  }
  section.story > .story-body {
    grid-area: body;
    display: flex;
    min-height: 0;
    min-width: 0;
  }
  .story-tab {
    flex: 0 1 220px !important;
    max-width: 240px;
    color: var(--accent);
    font-weight: 600;
  }
  .make {
    font-size: 13px;
  }
  .pane {
    flex: 1;
    overflow-y: auto;
  }
  .pane-head {
    max-width: 640px;
    margin: 0 auto;
    padding: 10px 16px 0;
  }
  .tabs-bar {
    gap: 2px;
  }
  .tabs {
    flex: 1;
    min-width: 0;
    display: flex;
    gap: 2px;
    overflow-x: auto;
    scrollbar-width: none;
    align-self: stretch;
    align-items: flex-end;
  }
  .tab {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: 0 1 200px !important;
    min-width: 96px;
    max-width: 200px;
    height: 32px;
    padding: 0 2px 0 12px;
    border: 1px solid transparent;
    border-bottom: 0;
    border-radius: 8px 8px 0 0;
    color: var(--muted);
    cursor: pointer;
    flex: none;
  }
  .tab.on {
    background: var(--paper);
    border-color: var(--line);
    color: var(--text);
    margin-bottom: -1px;
    height: 33px;
  }
  .tab .name {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tab .dot {
    color: var(--warn);
  }
  .tab .x {
    border: 0;
    background: transparent;
    height: 22px;
    min-width: 22px;
    padding: 0;
    color: var(--muted);
    opacity: 0.6;
  }
  .tab .x:hover {
    opacity: 1;
    background: var(--bg-2);
  }
  .status {
    flex: none;
    flex-wrap: nowrap;
    gap: 12px;
    padding: 2px 10px;
    min-height: 26px;
    font-size: 12px;
    color: var(--muted);
    border-top: 1px solid var(--line);
    background: var(--bg-2);
  }
  .frame.focus .tabs-bar,
  .frame.focus .status {
    display: none;
  }
  .leave-focus {
    position: absolute;
    top: calc(env(safe-area-inset-top) + 6px);
    right: 10px;
    z-index: 20;
    font-size: 12px;
    opacity: 0.25;
    transition: opacity 0.2s;
  }
  .leave-focus:hover,
  .leave-focus:focus-visible {
    opacity: 1;
  }
  .goal {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .gauge {
    width: 54px;
    height: 4px;
    border-radius: 2px;
    background: var(--line);
    overflow: hidden;
  }
  .gauge span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .dialog-veil {
    position: fixed;
    inset: 0;
    z-index: 60;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgb(0 0 0 / 0.25);
  }
  .dialog {
    width: min(360px, 92vw);
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 16px;
    border-radius: 12px;
    background: var(--bg);
    border: 1px solid var(--line);
  }
  .gap {
    gap: 8px;
  }
  .choose {
    color: var(--accent);
    font-weight: 600;
  }
  .over {
    position: absolute;
    inset: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    background: var(--bg);
  }
  .side {
    width: 360px;
    flex: none;
    display: flex;
    flex-direction: column;
    min-height: 0;
    border-left: 1px solid var(--line);
    background: var(--bg);
    outline: none;
  }
  aside {
    outline: none;
  }
  .ptabs {
    flex: none;
    display: flex;
    gap: 6px;
    align-items: center;
    min-height: calc(var(--btn) + 10px);
    padding: 0 10px;
    background: var(--bg-2);
    border-bottom: 1px solid var(--line);
    /* Five tabs on a phone: they scroll sideways rather than wrap (the strip leaves sideways scrollers alone). */
    overflow-x: auto;
    scrollbar-width: none;
  }
  .ptabs .pill {
    flex: none;
  }
  .ptabs .pill.on {
    background: var(--accent-soft);
    border-color: var(--accent);
  }
  .empty {
    padding: 16px;
  }
  .splash {
    display: grid;
    place-items: center;
    height: 100vh;
  }
  .welcome {
    max-width: 520px;
    margin: 0 auto;
    padding: calc(12vh + env(safe-area-inset-top)) 20px 20px;
  }
  .welcome h1 {
    font: 600 28px var(--serif);
  }
  .toasts {
    position: fixed;
    left: 50%;
    transform: translateX(-50%);
    bottom: calc(36px + env(safe-area-inset-bottom));
    width: min(560px, calc(100vw - 24px));
    display: flex;
    flex-direction: column;
    gap: 6px;
    z-index: 60;
    pointer-events: none;
  }
  .toast {
    pointer-events: auto;
    flex-wrap: nowrap;
    padding: 6px 6px 6px 14px;
    background: var(--text);
    color: var(--bg);
    border-radius: var(--radius);
    box-shadow: 0 4px 16px rgb(0 0 0 / 0.18);
    font-size: 13px;
  }
  .toast .ghost {
    color: var(--bg);
  }
  .toast .ghost:hover {
    background: rgb(255 255 255 / 0.15);
  }
</style>
