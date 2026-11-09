<script lang="ts">
  // Settings: collapsible sections, each control explained in one plain sentence. These settings belong to this
  // device (the laptop and the phone can each have their own).
  import { host, type AppInfo } from "../host";
  import { settings, saveSettings, type Theme, type LineWidth, type Font, type Mode } from "../state/settings.svelte";
  import { ws } from "../state/workspace.svelte";
  import FolderPicker from "../kit/FolderPicker.svelte";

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
  .size {
    min-width: 28px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
</style>
