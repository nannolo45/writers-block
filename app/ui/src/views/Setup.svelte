<script lang="ts">
  // 0.41.0 (his ask: a first setup that guides, then a tour): what a new install shows before the app. Three short
  // steps, one screen each, Back / Next at the bottom in reach of the thumb:
  //   1. a look (applied at once, so the setup itself shows it) and light or dark;
  //   2. the vault: open the folder found at Documents/Vault, make it, or choose another (Obsidian's works);
  //   3. ready: the tour of the app (kit/Tour.svelte), or straight to writing.
  // A saved vault that no longer opens comes back here on step 2, with the reason.
  import { onMount, untrack } from "svelte";
  import { host, listFolders, type FolderListing } from "../host";
  import { settings, saveSettings, type Theme } from "../state/settings.svelte";
  import { LOOKS, lookOf, prefsOf } from "../kit/looks";
  import FolderPicker from "../kit/FolderPicker.svelte";
  import { icon } from "../kit/icon";

  let {
    start,
    error = "",
    opened,
    onvault,
    onfinish,
  }: {
    /** The suggested vault folder (Documents/Vault). */
    start: string;
    /** Why the last folder did not open. */
    error?: string;
    /** The vault is open: the setup is on its last step. */
    opened: boolean;
    /** Opens (after making, if asked) a folder as the vault; true when it opened. */
    onvault: (path: string) => Promise<boolean>;
    /** The setup is over; `tour`: show the tour of the app. */
    onfinish: (tour: boolean) => void;
  } = $props();

  const STEPS = ["Look", "Your vault", "Ready"];
  let step = $state(untrack(() => error) ? 1 : 0);
  $effect(() => {
    if (opened) step = 2;
  });
  let choosing = $state(false);
  let busy = $state(false);
  let found: FolderListing | null = $state(null);
  let problem = $state("");
  $effect(() => {
    problem = error;
  });

  onMount(async () => {
    try {
      found = await listFolders(start);
    } catch {
      found = null; // not there yet: offered as a new vault
    }
  });

  // ── 1. the look ──
  const look = $derived(lookOf(settings.look));
  type Shade = "system" | "light" | "dark";
  const SHADES: [Shade, string][] = [["system", "Same as the device"], ["light", "Light"], ["dark", "Dark"]];
  const shade = $derived.by((): Shade => {
    if (look.id === "classic") return settings.theme === "system" ? "system" : settings.theme === "night" ? "dark" : "light";
    const m = prefsOf(look.id, settings.lookPrefs).mode;
    return m === "light" || m === "dark" ? m : "system";
  });
  function pickLook(id: string) {
    const was = shade;
    settings.look = id;
    setShade(was, id);
  }
  function setShade(s: Shade, id = settings.look) {
    if (id === "classic") settings.theme = ({ system: "system", light: "paper", dark: "night" } as Record<Shade, Theme>)[s];
    else settings.lookPrefs = { ...settings.lookPrefs, [id]: { ...prefsOf(id, settings.lookPrefs), mode: s } };
    saveSettings();
  }

  // ── 2. the vault ──
  const shortPath = (p: string) => p.replace(/^\/storage\/emulated\/0\//, "").replace(/^\/home\/[^/]+\//, "~/").replace(/^[A-Z]:\\Users\\[^\\]+\\/i, "");
  async function use(path: string, make: boolean) {
    busy = true;
    problem = "";
    try {
      const p = make ? await host.makeFolder(path) : path;
      if (!(await onvault(p))) problem = problem || error || "That folder did not open.";
    } catch (e) {
      problem = String(e instanceof Error ? e.message : e).replace(/^Error: /, "");
    } finally {
      busy = false;
    }
  }

  function key(e: KeyboardEvent) {
    if (choosing || busy) return;
    if (e.key === "Enter" && step === 0 && !(e.target as HTMLElement)?.closest?.("button")) step = 1;
  }
</script>

<svelte:window onkeydown={key} />

<div class="setup">
  <div class="sbody">
    {#if step === 0}
      <h1>Writer’s Block</h1>
      <p class="lead">Welcome. Three short steps and you are writing.</p>
      <h2>Choose a look</h2>
      <p class="muted">It changes at once. You can change it, and everything about it, in Settings › Look.</p>
      <div class="looks" role="radiogroup" aria-label="Look">
        {#each LOOKS as l (l.id)}
          <button class="lookrow" role="radio" aria-checked={settings.look === l.id} onclick={() => pickLook(l.id)}>
            <span class="lsw" aria-hidden="true" style="background:{l.swatch[0]}"><span style="background:{l.swatch[1]}"></span><span style="background:{l.swatch[2]}"></span></span>
            <span class="ltext"><strong>{l.name}</strong><span class="muted">{l.pitch}</span></span>
          </button>
        {/each}
      </div>
      <p class="lab">Light or dark</p>
      <div class="shades" role="radiogroup" aria-label="Light or dark">
        {#each SHADES as [v, label] (v)}
          <button class="pill" role="radio" aria-checked={shade === v} onclick={() => setShade(v)}>{label}</button>
        {/each}
      </div>
    {:else if step === 1}
      <h2>Where your writing lives</h2>
      <p>Every note is a plain text file in one folder, your <strong>vault</strong>. Obsidian and other apps can open the same files.</p>
      <div class="opts">
        <button class="opt" disabled={busy} onclick={() => void use(start, !found)}>
          <span class="oi" use:icon={[found ? "folder-open" : "folder-plus", 22]}></span>
          <span class="ltext">
            <strong>{found ? "Open the vault found here" : "Make a new vault"}</strong>
            <span class="muted mono">{shortPath(start)}{found ? (found.notes ? ` · ${found.notes} notes` : "") : ""}</span>
          </span>
        </button>
        <button class="opt" disabled={busy} onclick={() => (choosing = true)}>
          <span class="oi" use:icon={["folder", 22]}></span>
          <span class="ltext"><strong>Choose another folder…</strong><span class="muted">An Obsidian vault, a folder on a card or a drive</span></span>
        </button>
      </div>
      {#if busy}<p class="muted" role="status">Opening…</p>{/if}
      {#if problem}<p class="bad" role="alert">{problem}</p>{/if}
      <p class="muted small">To have the same notes on your other devices, set up Sync after this, in Settings › Sync.</p>
    {:else}
      <h2>You are ready</h2>
      <p>A short tour shows the parts of the app and what each one is for. It takes about a minute, and you can take it again from the More menu (⋮) › App.</p>
      <div class="opts">
        <button class="opt main" onclick={() => onfinish(true)}>
          <span class="oi" use:icon={["map", 22]}></span>
          <span class="ltext"><strong>Show me around</strong><span class="muted">The tour of the app</span></span>
        </button>
        <button class="opt" onclick={() => onfinish(false)}>
          <span class="oi" use:icon={["pen-line", 22]}></span>
          <span class="ltext"><strong>Start writing</strong><span class="muted">Skip the tour</span></span>
        </button>
      </div>
    {/if}
  </div>

  <!-- the step's controls at the bottom, in reach on the phone -->
  <footer class="sfoot">
    <span class="sstep">Step {step + 1} of {STEPS.length} · {STEPS[step]}</span>
    <span class="sdots" aria-hidden="true">{#each STEPS as _, i (i)}<i class:on={i === step} class:done={i < step}></i>{/each}</span>
    <span class="sacts">
      {#if step === 1}<button class="ghost" onclick={() => (step = 0)} disabled={busy}>Back</button>{/if}
      {#if step === 0}<button class="primary" onclick={() => (step = 1)}>Next</button>{/if}
    </span>
  </footer>
</div>

{#if choosing}
  <FolderPicker title="Choose the vault folder" start={found ? start : start.replace(/[\\/][^\\/]*$/, "") || start} onchoose={(p) => { choosing = false; void use(p, false); }} oncancel={() => (choosing = false)} />
{/if}

<style>
  .setup {
    height: 100vh;
    height: 100dvh;
    display: flex;
    flex-direction: column;
    background: var(--bg);
    color: var(--text);
  }
  .sbody {
    flex: 1;
    overflow-y: auto;
    width: 100%;
    max-width: 560px;
    margin: 0 auto;
    box-sizing: border-box;
    padding: calc(6vh + env(safe-area-inset-top)) 20px 20px;
  }
  h1 {
    font: 560 32px/1.1 var(--title-font);
    margin: 0 0 6px;
    color: var(--accent-ink);
  }
  .lead {
    font-size: 17px;
    margin: 0 0 22px;
  }
  h2 {
    font: 600 22px/1.2 var(--title-font);
    margin: 0 0 6px;
  }
  .sbody > p {
    line-height: 1.5;
  }
  .lab {
    margin: 18px 0 8px;
    font-weight: 600;
  }
  .looks,
  .opts {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 12px;
  }
  .lookrow,
  .opt {
    display: flex;
    align-items: center;
    gap: 14px;
    text-align: left;
    padding: 12px 14px;
    min-height: 56px;
    height: auto;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    color: var(--text);
    white-space: normal;
  }
  .lookrow[aria-checked="true"] {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
    background: var(--accent-soft);
  }
  .opt.main {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .oi {
    color: var(--accent-ink);
    flex: none;
  }
  .ltext {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .ltext .muted {
    font-size: 13px;
    line-height: 1.35;
    overflow-wrap: anywhere;
  }
  .lsw {
    flex: none;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    position: relative;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12);
    overflow: hidden;
  }
  .lsw span {
    position: absolute;
    width: 50%;
    height: 50%;
    right: 0;
    bottom: 0;
  }
  .lsw span:first-child {
    right: 50%;
  }
  .shades {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }
  .shades .pill[aria-checked="true"] {
    background: var(--accent-soft);
    border-color: var(--accent);
    color: var(--accent-ink);
  }
  .sfoot {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 16px calc(10px + env(safe-area-inset-bottom));
    background: var(--bg-2);
    min-height: 60px;
    box-sizing: border-box;
  }
  .sstep {
    font-size: 13px;
    color: var(--muted);
    flex: 1;
    min-width: 0;
  }
  .sdots {
    display: flex;
    gap: 6px;
  }
  .sdots i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--line);
  }
  .sdots i.done {
    background: var(--accent-soft);
  }
  .sdots i.on {
    background: var(--accent);
  }
  .sacts {
    flex: 1;
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }
  .sacts button {
    min-width: 96px;
    min-height: 44px;
  }
  .bad {
    color: var(--bad);
  }
  .small {
    font-size: 13px;
  }
  .mono {
    font-family: var(--mono);
  }
</style>
