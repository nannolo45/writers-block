<script lang="ts">
  // Settings: collapsible sections, each control explained in one plain sentence. These settings belong to this
  // device (the laptop and the phone can each have their own).
  import { host, type AppInfo } from "../host";
  import { settings, saveSettings, type Theme, type LineWidth, type Font, type Mode } from "../state/settings.svelte";
  import { ws } from "../state/workspace.svelte";
  import FolderPicker from "../kit/FolderPicker.svelte";
  import { sync } from "../state/sync.svelte";
  import type { RepoInfo, SyncSettings } from "../host";
  import { writing } from "../state/writing.svelte";
  import { LANGUAGES } from "@wb/core";
  import RowOrder from "../kit/RowOrder.svelte";
  import { NOTE_ROW, STORY_ROW } from "../state/settings.svelte";

  const SCREEN_NAMES: Record<string, string> = { files: "Files", note: "Note", panels: "Panels", plan: "Plan", map: "Map", manuscript: "Manuscript", board: "Board", revision: "Revision", versions: "Versions" };

  let { info }: { info: AppInfo | null } = $props();
  let choosing = $state(false);

  function set<K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) {
    settings[k] = v;
    saveSettings();
  }

  async function choose(path: string) {
    choosing = false;
    if (path !== ws.root) await ws.open(path);
  }

  const themes: [Theme, string][] = [["system", "Same as the device"], ["light", "Light"], ["dark", "Dark"], ["sepia", "Sepia"]];
  const widths: [LineWidth, string][] = [["narrow", "Narrow"], ["medium", "Medium"], ["wide", "Wide"], ["full", "Full"]];
  const fonts: [Font, string][] = [["serif", "Serif"], ["sans", "Sans"], ["mono", "Mono"]];
  const modes: [Mode, string][] = [["live", "Live preview"], ["source", "Source"]];
  // Sync: edited here, saved with Save (the token is never shown again once saved).
  let draft = $state<SyncSettings | null>(null);
  let token = $state("");
  let checked = $state<RepoInfo | null>(null);
  let syncMsg = $state("");
  let syncBad = $state(false);
  let busy = $state(false);
  $effect(() => {
    if (sync.info && !draft) draft = { ...sync.info.settings };
  });
  const repoOk = $derived(/^[\w.-]+\/[\w.-]+$/.test(draft?.repo.trim() ?? ""));

  function tell(text: string, bad = false) {
    syncMsg = text;
    syncBad = bad;
  }
  const err = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/^Error: /, "");
  function clean(d: SyncSettings): SyncSettings {
    const repo = d.repo.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/^\/+|\/+$/g, "");
    return { ...d, repo, branch: d.branch.trim() || "main", device: d.device.trim() };
  }
  async function saveSync() {
    if (!draft) return;
    busy = true;
    try {
      draft = clean(draft);
      await sync.save(draft, token.trim() || undefined);
      token = "";
      tell(sync.configured ? "Saved." : "Saved. Add the repository and a token to start syncing.");
    } catch (e) {
      tell(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function checkSync() {
    if (!draft) return;
    busy = true;
    checked = null;
    try {
      checked = await host.syncCheck(clean(draft), token.trim() || undefined);
      tell(checked.can_push ? `Found ${checked.full_name}${checked.private ? " (private)" : ""}. This token may send to it.` : `Found ${checked.full_name}, but this token may only read it: it needs “Contents: read and write”.`, !checked.can_push);
    } catch (e) {
      tell(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function fromObsidian() {
    busy = true;
    try {
      await sync.fromObsidian();
      draft = sync.info ? { ...sync.info.settings } : draft;
      tell(`Taken from Obsidian: ${draft?.repo}${sync.info?.known ? `, and what ${sync.info.known.toLocaleString()} files were at the last sync there` : ""}. Turn Simple GitHub Sync off on this device: only one sync may run on a device.`);
    } catch (e) {
      tell(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function setPaused(paused: boolean) {
    if (!draft) return;
    draft.paused = paused;
    await sync.save(clean(draft));
  }

  function toggleLang(code: string) {
    const on = settings.languages.includes(code);
    if (on && settings.languages.length === 1) return; // at least one
    settings.languages = on ? settings.languages.filter((l) => l !== code) : [...settings.languages, code];
    saveSettings();
    writing.languagesChanged();
  }
  function setSpelling(on: boolean) {
    set("spelling", on);
    writing.languagesChanged();
  }
  const dims: ["off" | "paragraph" | "sentence", string][] = [["off", "Nothing"], ["paragraph", "The paragraph"], ["sentence", "The sentence"]];

  const keeps: [number, string][] = [[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "A year"]];
</script>

<div class="settings">
  <details class="section" open>
    <summary>Vault</summary>
    <div class="body">
      <p class="muted">The folder of notes this app opens. Obsidian can keep using the same folder.</p>
      <button class="folder" onclick={() => (choosing = true)} aria-label="Vault folder: tap to choose another">
        <span class="mono">{"‎" + ws.root + "‎"}</span><span class="muted">Change</span>
      </button>
      <p class="muted">The list of notes opens from what this device saw last time, then checks the vault for changes.</p>
      <button onclick={() => ws.refresh()} disabled={ws.checking}>{ws.checking ? "Checking…" : "Check for changes now"}</button>
    </div>
  </details>

  <details class="section" open>
    <summary>Sync</summary>
    <div class="body">
      <p class="muted">Keeps this vault the same on your devices through a GitHub repository. Deleted files go to the trash, here and on GitHub; a note changed on two devices is merged, and nothing is ever lost.</p>
      {#if sync.info?.obsidian && !sync.info.configured}
        <p class="muted">Simple GitHub Sync is set up in this vault's Obsidian. Take its repository, token, device name and its record of the last sync, so this app goes on from where Obsidian was.</p>
        <button class="primary" onclick={fromObsidian} disabled={busy}>Use the settings from Obsidian</button>
      {/if}
      {#if draft}
        <p class="muted">Repository, as owner/name.</p>
        <input type="text" class="wide" bind:value={draft.repo} placeholder="tom/notes" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Repository" />
        <p class="muted">Branch.</p>
        <input type="text" class="wide" bind:value={draft.branch} placeholder="main" autocapitalize="off" spellcheck="false" aria-label="Branch" />
        <p class="muted">A GitHub token with “Contents: read and write” on that repository. It stays on this device.</p>
        <input type="password" class="wide" bind:value={token} placeholder={sync.info?.has_token ? "Saved (type a new one to replace it)" : "github_pat_…"} autocomplete="off" aria-label="Token" />
        <p class="muted">This device's name, shown on GitHub and on versions made when two devices changed the same note.</p>
        <input type="text" class="wide" bind:value={draft.device} placeholder={host.inApp ? "Laptop" : "Phone"} aria-label="This device's name" />
        <div class="row gap">
          <button class="primary" onclick={saveSync} disabled={busy}>Save</button>
          <button onclick={checkSync} disabled={busy || !repoOk}>Check</button>
        </div>
        {#if syncMsg}<p class:bad={syncBad}>{syncMsg}</p>{/if}
        <p class="muted">Auto sync: when the app opens, a few seconds after you stop typing, when you leave the app, and every 5 minutes. Off: only Sync now.</p>
        <div class="row">
          <button class="pill" aria-pressed={!draft.paused} onclick={() => setPaused(false)}>On</button>
          <button class="pill" aria-pressed={draft.paused} onclick={() => setPaused(true)}>Off</button>
        </div>
      {/if}
    </div>
  </details>

  <details class="section" open>
    <summary>Writing</summary>
    <div class="body">
      <p class="muted">Check spelling as you write: words not in the dictionary get a wavy line. Right-click one (on the phone, tap it) for suggestions or to add it to your dictionary, which is a note in the vault (_dictionary/personal.md) shared with Obsidian.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.spelling} onclick={() => setSpelling(true)}>On</button>
        <button class="pill" aria-pressed={!settings.spelling} onclick={() => setSpelling(false)}>Off</button>
      </div>
      <p class="muted">The languages checked. A word right in any of them is right. A note can choose its own with a property: language: it</p>
      <div class="row">
        {#each LANGUAGES as l}
          <button class="pill" aria-pressed={settings.languages.includes(l.code)} onclick={() => toggleLang(l.code)}>{l.name}</button>
        {/each}
      </div>
      <p class="muted">Typography while typing: the language's own quotes, apostrophes (l’albero), two hyphens make a dash —, three dots an ellipsis …, &lt;&lt; and &gt;&gt; make « ». Backspace straight after puts back what you typed.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.typography} onclick={() => set("typography", true)}>On</button>
        <button class="pill" aria-pressed={!settings.typography} onclick={() => set("typography", false)}>Off</button>
      </div>
      <p class="muted">Quotes in Italian.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.quotesIt === "guillemets"} onclick={() => set("quotesIt", "guillemets")}>« »</button>
        <button class="pill" aria-pressed={settings.quotesIt === "curly"} onclick={() => set("quotesIt", "curly")}>“ ”</button>
      </div>
      <p class="muted">In focus mode (Ctrl+Shift+Enter), what stays bright while everything else is dimmed.</p>
      <div class="row">
        {#each dims as [v, label]}
          <button class="pill" aria-pressed={settings.focusDim === v} onclick={() => set("focusDim", v)}>{label}</button>
        {/each}
      </div>
      <p class="muted">Typewriter mode: the line you write stays in the middle of the screen.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.typewriter} onclick={() => set("typewriter", true)}>On</button>
        <button class="pill" aria-pressed={!settings.typewriter} onclick={() => set("typewriter", false)}>Off</button>
      </div>
      <p class="muted">Words to write each day, all notes together (0: no daily goal). A note's own goal is in its menu: Word goal.</p>
      <input type="number" min="0" step="100" value={settings.dailyGoal} onchange={(e) => set("dailyGoal", Math.max(0, Number((e.currentTarget as HTMLInputElement).value) || 0))} aria-label="Daily word goal" />
    </div>
  </details>

  <details class="section" open>
    <summary>Look</summary>
    <div class="body">
      <p class="muted">Colours of the whole app. “Same as the device” follows its light or dark setting.</p>
      <div class="row">
        {#each themes as [v, label]}
          <button class="pill" aria-pressed={settings.theme === v} onclick={() => set("theme", v)}>{label}</button>
        {/each}
      </div>
      <p class="muted">Size of the text in notes.</p>
      <div class="row">
        <button onclick={() => set("textSize", Math.max(13, settings.textSize - 1))} aria-label="Smaller text">A−</button>
        <span class="size">{settings.textSize}</span>
        <button onclick={() => set("textSize", Math.min(28, settings.textSize + 1))} aria-label="Larger text">A+</button>
      </div>
      <p class="muted">How wide a line of text may grow on a large screen.</p>
      <div class="row">
        {#each widths as [v, label]}
          <button class="pill" aria-pressed={settings.lineWidth === v} onclick={() => set("lineWidth", v)}>{label}</button>
        {/each}
      </div>
      <p class="muted">The typeface of notes.</p>
      <div class="row">
        {#each fonts as [v, label]}
          <button class="pill" aria-pressed={settings.font === v} onclick={() => set("font", v)}>{label}</button>
        {/each}
      </div>
    </div>
  </details>

  <details class="section" open>
    <summary>Editor</summary>
    <div class="body">
      <p class="muted">Live preview hides Markdown marks and hidden text except where you are typing; Source shows every character.</p>
      <div class="row">
        {#each modes as [v, label]}
          <button class="pill" aria-pressed={settings.mode === v} onclick={() => set("mode", v)}>{label}</button>
        {/each}
      </div>
      <p class="muted">Notes save by themselves a second after you stop typing, and when you leave the app.</p>
    </div>
  </details>

  <details class="section" open>
    <summary>Stories</summary>
    <div class="body">
      <p class="muted">A novel's versions: keep only the chapters that changed since the version before, so they stay small. Leave this off while Obsidian still opens this vault: the Story Planner plugin cannot read such versions. A short story is always kept whole.</p>
      <div class="row">
        <button class="pill" aria-pressed={!settings.storyChangedOnly} onclick={() => set("storyChangedOnly", false)}>Every chapter</button>
        <button class="pill" aria-pressed={settings.storyChangedOnly} onclick={() => set("storyChangedOnly", true)}>Only changed chapters</button>
      </div>
      <p class="muted">Poem mode shows line numbers, syllables and rhymes. It is always on for a note of a poem story; for other notes, ⋯ › Poem mode.</p>
      <div class="row">
        <button class="pill" aria-pressed={!settings.poemMode} onclick={() => set("poemMode", false)}>Only in poems</button>
        <button class="pill" aria-pressed={settings.poemMode} onclick={() => set("poemMode", true)}>In every note</button>
      </div>
    </div>
  </details>

  <details class="section" open>
    <summary>Screens</summary>
    <div class="body">
      <p class="muted">The order of the screens on the phone, where you swipe left and right between them. Drag a name, or use its arrows. The laptop shows the same screens side by side.</p>
      <p class="label-small">A note</p>
      <RowOrder names={SCREEN_NAMES} order={settings.noteRow} onchange={(o) => set("noteRow", o)} />
      <p class="label-small">A story</p>
      <RowOrder names={SCREEN_NAMES} order={settings.storyRow} onchange={(o) => set("storyRow", o)} />
      {#if settings.noteRow.join() !== NOTE_ROW.join() || settings.storyRow.join() !== STORY_ROW.join()}
        <div class="row"><button onclick={() => { set("noteRow", [...NOTE_ROW]); set("storyRow", [...STORY_ROW]); }}>Back to the usual order</button></div>
      {/if}
    </div>
  </details>

  <details class="section" open>
    <summary>History</summary>
    <div class="body">
      <p class="muted">Each time a note is saved, the text before is kept on this device for this long (fewer copies as they age).</p>
      <div class="row">
        {#each keeps as [v, label]}
          <button class="pill" aria-pressed={settings.keepDays === v} onclick={() => { set("keepDays", v); void host.keepDays(v); }}>{label}</button>
        {/each}
      </div>
    </div>
  </details>

  <details class="section">
    <summary>About</summary>
    <div class="body">
      <p>Writer’s Block {info?.version ?? ""} <span class="muted">· {info?.os ?? ""} {info?.arch ?? ""}</span></p>
    </div>
  </details>
</div>

{#if choosing}
  <FolderPicker title="Choose the vault folder" start={ws.root} onchoose={choose} oncancel={() => (choosing = false)} />
{/if}

<style>
  .label-small {
    margin: 10px 0 4px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .settings {
    max-width: 640px;
    margin: 0 auto;
    padding: 8px 16px 48px;
  }
  p {
    margin: 10px 0 6px;
  }
  .folder {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    text-align: left;
  }
  .folder .mono {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    direction: rtl;
  }
  .wide {
    width: 100%;
  }
  .gap {
    margin-top: 10px;
  }
  .size {
    min-width: 28px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
</style>
