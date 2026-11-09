<script lang="ts">
  // A note's local history: every text it had before a save, newest first. Tap one to read it; "Put this text back"
  // restores it, and the current text is kept in the history first, so nothing is lost either way.
  import { onMount } from "svelte";
  import { host, type Kept } from "../host";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { wordCount } from "@wb/core";

  let { path, onclose }: { path: string; onclose: () => void } = $props();
  let list: Kept[] = $state([]);
  let loading = $state(true);
  let picked: Kept | null = $state(null);
  let text = $state("");

  const REASONS: Record<string, string> = {
    "before saving": "Before a save",
    "before recovery": "Before unsaved text was put back",
    "unsaved text, recovered": "Unsaved text, kept when the app reopened",
    "before restoring": "Before an older text was put back",
    "before sync received another version": "Before a sync brought the text from another device",
    "before sync": "Before a sync",
    "removed": "Before a sync removed it",
    "before sync moved it": "Before a sync moved it",
  };
  /** Reasons the sync writes with a device's name in them. */
  function why(r: string): string {
    if (REASONS[r]) return REASONS[r];
    let m = /^before merging with (.+)$/.exec(r);
    if (m) return `Before the edits from ${m[1]} were merged in`;
    m = /^from (.+), before merging$/.exec(r);
    if (m) return `The text from ${m[1]}, before merging`;
    m = /^from (.+), replaced by a later edit here$/.exec(r);
    if (m) return `The text from ${m[1]}, replaced by a later edit here`;
    if (r.startsWith("before sync deleted it")) return "Before a sync deleted it (a copy is in the trash)";
    return r.charAt(0).toUpperCase() + r.slice(1);
  }

  onMount(async () => {
    const s = ws.sessionNow(path);
    if (s) await s.flush();
    list = await host.historyList(path);
    loading = false;
  });

  function when(ms: number) {
    const d = new Date(ms);
    const today = new Date();
    const same = d.toDateString() === today.toDateString();
    const time = d.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    return same ? `Today ${time}` : `${d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: d.getFullYear() === today.getFullYear() ? undefined : "numeric" })} ${time}`;
  }

  async function pick(k: Kept) {
    picked = k;
    text = await host.historyRead(k.id);
  }

  async function restore() {
    await ws.restore(path, text);
    onclose();
  }
</script>

<div class="history">
  <div class="head row">
    {#if picked}
      <button onclick={() => (picked = null)} aria-label="Back to the list">‹ Back</button>
      <span class="what">{when(picked.at)}</span>
    {:else}
      <span class="what">History of “{titleOf(path)}”</span>
    {/if}
    <span class="grow"></span>
    <button onclick={onclose}>Close</button>
  </div>

  {#if picked}
    <p class="muted note">{why(picked.reason)} · {wordCount(text).toLocaleString()} words</p>
    <pre class="text">{text}</pre>
    <div class="actions row">
      <button class="primary" onclick={restore}>Put this text back</button>
      <span class="muted">The current text is kept here first.</span>
    </div>
  {:else if loading}
    <p class="muted note">Reading…</p>
  {:else if list.length === 0}
    <p class="muted note">Nothing kept yet. Each time this note is saved on this device, the text before is kept here.</p>
  {:else}
    <div class="list">
      {#each list as k (k.id)}
        <button class="item" onclick={() => pick(k)}>
          <span>{when(k.at)}</span>
          <span class="muted">{why(k.reason)} · {(k.size / 1024).toFixed(k.size < 10240 ? 1 : 0)} KB</span>
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .history {
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: 1;
    max-width: 760px;
    width: 100%;
    margin: 0 auto;
  }
  .head {
    flex-wrap: nowrap;
    padding: 8px 12px;
    border-bottom: 1px solid var(--line);
  }
  .what {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .grow {
    flex: 1;
  }
  .note {
    padding: 0 16px;
  }
  .list {
    overflow-y: auto;
    padding: 6px 8px 24px;
  }
  .item {
    width: 100%;
    height: auto;
    min-height: var(--btn);
    padding: 8px 10px;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    background: transparent;
    text-align: left;
  }
  .item .muted {
    font-size: 12px;
  }
  .text {
    flex: 1;
    overflow: auto;
    margin: 0 16px;
    padding: 14px;
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: var(--radius);
    white-space: pre-wrap;
    word-wrap: break-word;
    font: var(--text-size) / 1.6 var(--editor-font);
  }
  .actions {
    padding: 10px 16px calc(12px + env(safe-area-inset-bottom));
  }
</style>
