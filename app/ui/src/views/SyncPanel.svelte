<script lang="ts">
  // The sync panel: what is happening now, Sync now, what waits for an OK, this session's runs, and the two
  // repairs (make one side exactly like the other), each shown as a list before anything is done.
  import { sync } from "../state/sync.svelte";
  import type { PlanView, SyncMode } from "../host";

  let { onclose, onsetup }: { onclose: () => void; onsetup: () => void } = $props();

  let unticked: Set<string> = $state(new Set());
  let repair: { mode: SyncMode; view: PlanView } | null = $state(null);
  let repairOff: Set<string> = $state(new Set());
  let looking = $state(false);
  let lookError = $state("");

  const lines = (v: PlanView) => [
    ...v.receive.map(([p, k]) => ({ path: p, what: k === "new" ? "Receiving, new" : k === "copy" ? "Receiving; yours kept as a copy" : "Receiving" })),
    ...v.receive_delete.map((p) => ({ path: p, what: "Deleting here (kept in the trash)" })),
    ...v.send.map(([p, k]) => ({ path: p, what: k === "new" ? "Sending, new" : "Sending" })),
    ...v.send_delete.map((p) => ({ path: p, what: "Deleting on GitHub (kept in the trash)" })),
  ];

  function toggle(set: Set<string>, p: string): Set<string> {
    const n = new Set(set);
    if (n.has(p)) n.delete(p);
    else n.add(p);
    return n;
  }

  async function approveHeld() {
    const paths = lines(sync.held).map((l) => l.path);
    await sync.run({ approved: { paths, excluded: [...unticked] } });
    unticked = new Set();
  }

  async function lookAt(mode: SyncMode) {
    looking = true;
    lookError = "";
    try {
      const s = await sync.preview(mode);
      repair = { mode, view: s.view };
      repairOff = new Set();
    } catch (e) {
      lookError = String(e instanceof Error ? e.message : e).replace(/^Error: /, "");
    } finally {
      looking = false;
    }
  }

  async function doRepair() {
    if (!repair) return;
    const paths = lines(repair.view).map((l) => l.path);
    const mode = repair.mode;
    repair = null;
    await sync.run({ mode, repair: true, recheck: true, approved: { paths, excluded: [...repairOff] } });
  }

  const when = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
  const pct = (x: number) => `${Math.round(Math.max(0, Math.min(1, x)) * 100)}%`;
</script>

<div class="panel">
  <div class="head row">
    <strong class="grow">Sync</strong>
    <button onclick={onclose}>Close</button>
  </div>

  {#if !sync.configured}
    <p>Sync keeps this vault the same on your devices through your GitHub repository. Nothing is ever lost: deleted files go to the trash, here and on GitHub, and a note changed on two devices is merged.</p>
    <button class="primary" onclick={onsetup}>Set up sync</button>
  {:else}
    <div class="now">
      <div class="row">
        <span class="grow" class:bad={!!sync.error}>{sync.error ? `Sync failed: ${sync.error}` : sync.label}</span>
        <button class="primary" onclick={() => sync.run({ recheck: true })} disabled={sync.running}>{sync.running ? "Syncing…" : "Sync now"}</button>
      </div>
      {#if sync.running && sync.progress}
        <div class="bars">
          <span class="muted">Receiving</span><div class="bar"><div style:width={pct(sync.progress.pull ?? 0)}></div></div>
          <span class="muted">Sending</span><div class="bar"><div style:width={pct(sync.progress.push ?? 0)}></div></div>
        </div>
      {/if}
      <p class="muted">
        {sync.info?.settings.paused
          ? "Auto sync is off: only Sync now syncs."
          : "Syncs by itself when the app opens, a few seconds after you stop typing, when you leave the app, and every 5 minutes."}
        {sync.info?.settings.repo ? ` Repository ${sync.info.settings.repo}, branch ${sync.info.settings.branch}.` : ""}
      </p>
    </div>

    {#if sync.waiting}
      <details class="section" open>
        <summary>Waiting for your OK · {sync.waiting}</summary>
        <div class="body">
          <p class="muted">Your rules hold these back until you say. Untick what should wait.</p>
          <ul class="files">
            {#each lines(sync.held) as l (l.what + l.path)}
              <li><label><input type="checkbox" checked={!unticked.has(l.path)} onchange={() => (unticked = toggle(unticked, l.path))} /> <span class="path">{l.path}</span> <span class="muted">{l.what}</span></label></li>
            {/each}
          </ul>
          <div class="row"><button class="primary" onclick={approveHeld} disabled={sync.running}>Do these</button></div>
        </div>
      </details>
    {/if}

    <details class="section" open>
      <summary>This session</summary>
      <div class="body">
        {#if !sync.log.length}
          <p class="muted">{sync.info?.last ? `Last sync ${new Date(sync.info.last.at).toLocaleString()}: ${sync.info.last.text}` : "Nothing synced yet since the app opened."}</p>
        {/if}
        {#each sync.log as l (l.at)}
          <details class="entry">
            <summary><span class="muted">{when(l.at)}</span> <span class:bad={!l.ok}>{l.text}</span></summary>
            {#if l.detail.length}<ul class="files">{#each l.detail as d}<li class="path">{d}</li>{/each}</ul>{/if}
          </details>
        {/each}
      </div>
    </details>

    <details class="section">
      <summary>Repair</summary>
      <div class="body">
        <p class="muted">Makes one side exactly like the other. You see the list first; files that change here are kept in the trash.</p>
        <div class="row">
          <button onclick={() => lookAt("pull")} disabled={looking || sync.running}>Make this device match GitHub</button>
          <button onclick={() => lookAt("push")} disabled={looking || sync.running}>Make GitHub match this device</button>
        </div>
        {#if looking}<p class="muted">Looking at GitHub…</p>{/if}
        {#if lookError}<p class="bad">{lookError}</p>{/if}
        {#if repair}
          {#if !lines(repair.view).length}
            <p>Nothing to change: this device and GitHub already match.</p>
          {:else}
            <ul class="files">
              {#each lines(repair.view) as l (l.what + l.path)}
                <li><label><input type="checkbox" checked={!repairOff.has(l.path)} onchange={() => (repairOff = toggle(repairOff, l.path))} /> <span class="path">{l.path}</span> <span class="muted">{l.what}</span></label></li>
              {/each}
            </ul>
            <div class="row">
              <button class="primary" onclick={doRepair}>{repair.mode === "pull" ? "Match GitHub" : "Send"}</button>
              <button onclick={() => (repair = null)}>Cancel</button>
            </div>
          {/if}
        {/if}
      </div>
    </details>
  {/if}
</div>

<style>
  .panel {
    max-width: 640px;
    margin: 0 auto;
    padding: 10px 16px 48px;
  }
  .head {
    margin-bottom: 8px;
  }
  .now {
    padding: 4px 0 8px;
  }
  .now .row {
    flex-wrap: nowrap;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .bars {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 6px 10px;
    align-items: center;
    margin: 10px 0 4px;
    font-size: 12px;
  }
  .bar {
    height: 6px;
    border-radius: 3px;
    background: var(--line);
    overflow: hidden;
  }
  .bar > div {
    height: 100%;
    background: var(--accent);
    transition: width 0.2s;
  }
  .files {
    list-style: none;
    margin: 6px 0;
    padding: 0;
    max-height: 40vh;
    overflow-y: auto;
  }
  .files li {
    padding: 3px 0;
    border-bottom: 1px solid var(--line);
    font-size: 13px;
  }
  .files label {
    display: flex;
    gap: 8px;
    align-items: baseline;
    flex-wrap: wrap;
    min-height: 28px;
  }
  .path {
    word-break: break-word;
  }
  .entry summary {
    cursor: pointer;
    padding: 4px 0;
    list-style: none;
  }
  .entry summary::-webkit-details-marker {
    display: none;
  }
  .entry summary::before {
    content: "›";
    display: inline-block;
    width: 12px;
    color: var(--muted);
    transition: transform 0.12s;
  }
  .entry[open] summary::before {
    transform: rotate(90deg);
  }
  p {
    margin: 8px 0;
  }
</style>
