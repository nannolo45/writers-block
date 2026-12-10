<script lang="ts">
  // New work… (APP_DESIGN, section 4): asks the kind, the name and where it goes, then makes the folder or note from
  // the kind's template and opens the work.
  import { works as W } from "@wb/core";
  import Dialog from "../kit/Dialog.svelte";
  import Pick from "../kit/Pick.svelte";
  import { works } from "../state/works.svelte";
  import { ws } from "../state/workspace.svelte";

  let { onclose, kind: start = "short", where: startWhere = "" }: { onclose: () => void; kind?: W.KnownKind; where?: string } = $props();
  // svelte-ignore state_referenced_locally
  let kind: W.KnownKind = $state(start);
  let name = $state("");
  // svelte-ignore state_referenced_locally
  let where = $state(startWhere);
  let busy = $state(false);
  const folders = $derived(ws.entries.filter((e) => e.kind === "folder" && !e.path.split("/").some((p) => p.startsWith("_") || p.startsWith("."))).map((e) => e.path).sort((a, b) => a.localeCompare(b)));
  const info = $derived(W.kindInfo(kind)!);

  async function make() {
    if (!name.trim() || busy) return;
    busy = true;
    try {
      const made = await works.create(kind, name.trim(), where);
      onclose();
      if (made) await works.enter(made);
    } catch (e) {
      ws.say(`Could not make it: ${String(e instanceof Error ? e.message : e)}`);
      busy = false;
    }
  }
</script>

<Dialog title="New work" {onclose}>
  <div class="form">
    <div class="kinds" role="radiogroup" aria-label="Kind">
      {#each W.KINDS as k (k.id)}
        <button class="kind" class:on={kind === k.id} role="radio" aria-checked={kind === k.id} onclick={() => (kind = k.id)}>{k.name}</button>
      {/each}
    </div>
    <p class="muted small">
      {info.is === "folder" ? "A folder" : "One note"}{kind === "novel" ? ", with a first chapter and a Bible folder" : ""}. It starts with {W.modesOf(kind).map((m) => W.MODE_NAMES[m]).join(", ") || "the folder's notes"}.
    </p>
    <label>Name <!-- svelte-ignore a11y_autofocus --><input bind:value={name} autofocus onkeydown={(e) => e.key === "Enter" && void make()} aria-label="Name" /></label>
    <div class="where">Where
      <Pick label="Where" value={where} lead="folder" options={[["", "The top of the vault"], ...folders.map((f) => [f, f] as [string, string])]} onpick={(v) => (where = v)} />
    </div>
  </div>
  {#snippet actions()}
    <button class="primary" disabled={!name.trim() || busy} onclick={() => void make()}>Make it</button>
    <button class="ghost" onclick={onclose}>Cancel</button>
  {/snippet}
</Dialog>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: min(420px, 86vw);
  }
  .kinds {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .kind {
    border-radius: var(--pill);
    height: 32px;
    padding: 0 14px;
  }
  .kind.on {
    border-color: var(--accent);
    background: var(--accent-soft);
    color: var(--text);
  }
  label,
  .where {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .small {
    font-size: 12px;
    margin: 0;
  }
</style>
