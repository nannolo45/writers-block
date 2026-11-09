<script lang="ts">
  // Spike 1: can the app list and read the whole vault folder on the phone, and how fast?
  // Plan target (section 9): opening the vault with the index built in under 1.5 s on the phone.
  import { onMount } from "svelte";
  import { defaultVault, inTauri, spikeScan, type ScanResult } from "../host";
  import FolderPicker from "../kit/FolderPicker.svelte";

  const KEY = "wb.spike1.folder";
  let path = $state("");
  let choosing = $state(false);
  let busy = $state(false);
  let result = $state<ScanResult | null>(null);
  let error = $state("");

  onMount(async () => {
    // The folder chosen last time on this device, or Documents/Vault.
    let saved: string | null = null;
    try {
      saved = localStorage.getItem(KEY);
    } catch {}
    path = saved || (await defaultVault());
  });

  function choose(p: string) {
    choosing = false;
    path = p;
    try {
      localStorage.setItem(KEY, p);
    } catch {}
    // A new folder: the old result no longer applies, so read the new one straight away.
    result = null;
    if (inTauri) run();
  }

  async function run() {
    busy = true;
    error = "";
    result = null;
    try {
      result = await spikeScan(path.trim(), true);
    } catch (e) {
      error = String(e);
    } finally {
      busy = false;
    }
  }

  const mb = (b: number) => (b / 1048576).toFixed(1);
  let report = $derived(
    result
      ? `Spike 1 · ${result.files} files, ${result.folders} folders, ${result.markdown} notes, ${mb(result.bytes)} MB · listed in ${result.list_ms} ms, read in ${result.read_ms} ms` +
          (result.errors.length ? ` · ${result.errors.length} errors: ${result.errors.join("; ")}` : "")
      : "",
  );
</script>

<details class="section" open>
  <summary>Spike 1 · Storage</summary>
  <div class="body">
    <p class="muted">
      Lists every folder and file of the vault and reads every note once. Tap the folder to choose another. On the
      phone the app asks once for <em>All files access</em>: turn it on for Writer’s Block, then come back.
    </p>
    <div class="row">
      <button class="folder" onclick={() => (choosing = true)} aria-label="Vault folder: tap to choose">
        <span class="mono">{path ? "\u200e" + path + "\u200e" : "Choose a folder"}</span><span class="muted">Change</span>
      </button>
      <button class="primary" onclick={run} disabled={busy || !inTauri}>{busy ? "Reading…" : "Read the vault"}</button>
    </div>
    {#if !inTauri}<p class="muted">Runs only inside the app.</p>{/if}
    {#if error}<p class="bad">{error}</p>{/if}
    {#if result}
      <table>
        <tbody>
          <tr><td>Files</td><td>{result.files}</td></tr>
          <tr><td>Folders</td><td>{result.folders}</td></tr>
          <tr><td>Notes (.md)</td><td>{result.markdown}</td></tr>
          <tr><td>Size of the notes</td><td>{mb(result.bytes)} MB</td></tr>
          <tr><td>Listing everything</td><td class={result.list_ms < 1500 ? "ok" : "bad"}>{result.list_ms} ms</td></tr>
          <tr><td>Reading every note</td><td>{result.read_ms} ms</td></tr>
          <tr><td>Problems</td><td class={result.errors.length ? "bad" : "ok"}>{result.errors.length || "none"}</td></tr>
        </tbody>
      </table>
      <p class="muted">Screenshot this, or copy the line below into the chat.</p>
      <p class="mono">{report}</p>
    {/if}
  </div>
</details>

{#if choosing}
  <FolderPicker title="Choose the vault folder" start={path} onchoose={choose} oncancel={() => (choosing = false)} />
{/if}

<style>
  .folder {
    flex: 1 1 260px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    min-width: 0;
    text-align: left;
  }
  .folder .mono {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    direction: rtl;
  }
  table {
    border-collapse: collapse;
    margin-top: 10px;
  }
  td {
    padding: 4px 16px 4px 0;
    border-bottom: 1px solid var(--line);
  }
  td:last-child {
    font-variant-numeric: tabular-nums;
  }
</style>
