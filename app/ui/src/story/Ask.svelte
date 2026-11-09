<script lang="ts" module>
  import type { story } from "@wb/core";
  export type AskSpec =
    | { kind: "text"; title: string; label: string; value?: string; placeholder?: string; multiline?: boolean; ok?: string; remove?: () => void; done: (v: string) => void }
    | { kind: "character"; ch: story.Character; isNew: boolean; done: (c: story.Character) => void; remove?: () => void }
    | { kind: "pick"; title: string; placeholder: string; items: { path: string; name: string; where: string }[]; done: (path: string) => void };
</script>

<script lang="ts">
  // Story Planner's small dialogs, in the app's one dialog (kit/Dialog): a short text (premise, place, idea,
  // plotline), a character, and choosing a note or a folder by typing part of its name.
  import { untrack } from "svelte";
  import Dialog from "../kit/Dialog.svelte";

  let { spec, onclose }: { spec: AskSpec; onclose: () => void } = $props();

  // A dialog is opened for one question: what it starts with is read once.
  const first = untrack(() => spec);
  let value = $state(first.kind === "text" ? (first.value ?? "") : "");
  let ch = $state(first.kind === "character" ? { ...first.ch, change: first.ch.change ?? "" } : { id: "", name: "", wants: "", because: "", but: "", change: "" });
  let query = $state("");
  let input: HTMLInputElement | HTMLTextAreaElement | undefined = $state();

  $effect(() => {
    setTimeout(() => input?.focus(), 30);
  });

  function okText() {
    if (spec.kind !== "text") return;
    const v = value.trim();
    if (!v) return void input?.focus();
    onclose();
    spec.done(v);
  }
  function okChar() {
    if (spec.kind !== "character") return;
    if (!ch.name.trim()) return void input?.focus();
    onclose();
    spec.done({ ...ch, name: ch.name.trim(), wants: ch.wants.trim(), because: ch.because.trim(), but: ch.but.trim(), change: (ch.change ?? "").trim() });
  }
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const matches = $derived(
    spec.kind === "pick"
      ? spec.items.filter((i) => !query.trim() || norm(i.path).includes(norm(query.trim()))).slice(0, 200)
      : [],
  );
</script>

{#if spec.kind === "text"}
  <Dialog title={spec.title} {onclose}>
    <label class="field">
      <span class="label">{spec.label}</span>
      {#if spec.multiline}
        <textarea rows="3" placeholder={spec.placeholder ?? ""} bind:value bind:this={input}></textarea>
      {:else}
        <input type="text" placeholder={spec.placeholder ?? ""} bind:value bind:this={input} onkeydown={(e) => e.key === "Enter" && okText()} />
      {/if}
    </label>
    {#if spec.remove}
      {@const rm = spec.remove}
      <button class="quiet" onclick={() => { onclose(); rm(); }}>Remove</button>
    {/if}
    {#snippet actions()}
      <button onclick={onclose}>Cancel</button>
      <button class="primary" onclick={okText}>{spec.kind === "text" ? (spec.ok ?? "Save") : "Save"}</button>
    {/snippet}
  </Dialog>
{:else if spec.kind === "character"}
  <Dialog title={spec.isNew ? "New character" : spec.ch.name} {onclose}>
    <label class="field"><span class="label">Name</span><input type="text" placeholder="Giovanni" bind:value={ch.name} bind:this={input} /></label>
    <label class="field"><span class="label">Wants</span><input type="text" placeholder="What they want" bind:value={ch.wants} /></label>
    <label class="field"><span class="label">Because</span><input type="text" placeholder="Why they want it" bind:value={ch.because} /></label>
    <label class="field"><span class="label">But</span><input type="text" placeholder="What stands in the way" bind:value={ch.but} /></label>
    <label class="field"><span class="label">Change</span><input type="text" placeholder="How they are different at the end" bind:value={ch.change} /></label>
    {#if spec.remove}
      {@const rm = spec.remove}
      <button class="quiet" onclick={() => { onclose(); rm(); }}>Remove from the plan</button>
    {/if}
    {#snippet actions()}
      <button onclick={onclose}>Cancel</button>
      <button class="primary" onclick={okChar}>Save</button>
    {/snippet}
  </Dialog>
{:else}
  <Dialog title={spec.title} {onclose}>
    <input type="text" placeholder={spec.placeholder} bind:value={query} bind:this={input} aria-label={spec.placeholder}
      onkeydown={(e) => { if (e.key === "Enter" && matches[0] && spec.kind === "pick") { const d = spec.done; const p = matches[0].path; onclose(); d(p); } }} />
    <div class="plist">
      {#each matches as m (m.path)}
        <button class="pitem" onclick={() => { if (spec.kind === "pick") { const d = spec.done; onclose(); d(m.path); } }}><span>{m.name}</span><span class="muted">{m.where}</span></button>
      {:else}
        <p class="muted">Nothing matches.</p>
      {/each}
    </div>
  </Dialog>
{/if}

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  textarea {
    padding: 8px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
    resize: vertical;
  }
  .quiet {
    align-self: flex-start;
    border-color: transparent;
    background: transparent;
    color: var(--bad);
  }
  .plist {
    display: flex;
    flex-direction: column;
    max-height: 50vh;
    overflow-y: auto;
  }
  .pitem {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    justify-content: center;
    height: auto;
    min-height: var(--btn);
    padding: 4px 10px;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    background: transparent;
    text-align: left;
  }
  .pitem .muted {
    font-size: 12px;
  }
</style>
