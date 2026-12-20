<script lang="ts">
  // 0.45.0 (his note: "adding a new note is much simpler [in Obsidian], it opens to a screen with multi choice and if
  // new note is selected it simply creates an empty one. Removing friction is the name of the game"): a new tab, or a
  // note area with nothing open, shows these choices instead of a search to fill in. New note makes an empty
  // "Untitled" note at once, its title ready to type over. Keys: ↑ ↓ move, Enter picks, Esc goes back to the note.
  import { icon } from "../kit/icon";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { commands, pretty } from "../state/commands.svelte";
  import { parentOf } from "@wb/core";

  let { phone = false }: { phone?: boolean } = $props();

  let box: HTMLDivElement | undefined = $state();

  type Choice = { id: string; icon: string; label: string; keys?: string };
  const choices: Choice[] = [
    { id: "note.new", icon: "file-plus", label: "New note" },
    { id: "note.quick", icon: "inbox", label: "New quick note" },
    { id: "files.newCanvas", icon: "layout-dashboard", label: "New canvas" },
    { id: "files.newBoard", icon: "columns-2", label: "New board in columns" },
    { id: "go.openInTab", icon: "file-search", label: "Open a note…", keys: "go.switcher" },
  ];
  const keysOf = (id: string) => (phone ? "" : pretty(commands.keysOf(id)));

  /** The notes changed last, not open in a tab: one tap back into the writing. */
  const recent = $derived.by(() => {
    const open = new Set(ws.tabs.map((t) => t.path));
    return ws.entries
      .filter((e) => e.kind === "file" && /\.md$/i.test(e.path) && !open.has(e.path) && !e.path.startsWith("_") && !e.path.includes("/_"))
      .sort((a, b) => (b.mtime ?? 0) - (a.mtime ?? 0))
      .slice(0, 5);
  });
  const whereOf = (p: string) => {
    const dir = parentOf(p);
    return dir ? dir.split("/").slice(-2).join(" › ") : "";
  };

  function pick(id: string) {
    ws.blankTab = false;
    commands.run(id);
  }
  function openRecent(path: string) {
    ws.blankTab = false;
    ws.openNote(path, true);
  }
  function back() {
    ws.blankTab = false;
  }

  function key(e: KeyboardEvent) {
    const items = [...(box?.querySelectorAll<HTMLButtonElement>("button.ch") ?? [])];
    const i = items.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      const n = items.length;
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + n) % n]?.focus();
    } else if (e.key === "Escape" && ws.blankTab && ws.active) {
      e.preventDefault();
      back();
    }
  }

  $effect(() => {
    // the first choice takes the keys at once, so Enter makes a note (not on the phone: no keyboard popping up)
    if (!phone) box?.querySelector<HTMLButtonElement>("button.ch")?.focus();
  });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="ntab" bind:this={box} onkeydown={key}>
  <div class="list" role="menu" aria-label="New tab">
    {#each choices as c (c.id)}
      <button class="ch" class:first={c.id === "note.new"} role="menuitem" onclick={() => pick(c.id)}>
        <span class="ic" use:icon={[c.icon, 20]}></span>
        <span class="lb">{c.label}</span>
        {#if keysOf(c.keys ?? c.id)}<kbd>{keysOf(c.keys ?? c.id)}</kbd>{/if}
      </button>
    {/each}
  </div>
  {#if recent.length}
    <div class="sec">Recent</div>
    <div class="list" role="menu" aria-label="Recent notes">
      {#each recent as r (r.path)}
        <button class="ch" role="menuitem" onclick={() => openRecent(r.path)}>
          <span class="ic" use:icon={["file-text", 20]}></span>
          <span class="lb">{titleOf(r.path)}{#if whereOf(r.path)}<span class="wh">{whereOf(r.path)}</span>{/if}</span>
        </button>
      {/each}
    </div>
  {/if}
  {#if ws.blankTab && ws.active}
    <button class="close" onclick={back}>Back to {titleOf(ws.active)}</button>
  {/if}
</div>

<style>
  .ntab {
    max-width: 420px;
    margin: 12vh auto 40px;
    padding: 0 20px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .ch {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    height: auto;
    min-height: 48px;
    padding: 8px 14px;
    border: 0;
    border-radius: var(--radius);
    background: transparent;
    color: var(--text);
    font-size: var(--fs-head, 16px);
    text-align: left;
  }
  .ch:hover,
  .ch:focus-visible {
    background: var(--bg-2);
    outline: none;
  }
  .ch.first {
    background: var(--accent-soft);
    font-weight: 600;
  }
  .ic {
    flex: none;
    display: inline-flex;
    color: var(--muted);
  }
  .first .ic {
    color: var(--accent-ink);
  }
  .lb {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  .wh {
    font-size: var(--fs-small, 13px);
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  kbd {
    flex: none;
    font: inherit;
    font-size: var(--fs-small, 13px);
    color: var(--muted);
  }
  .sec {
    margin: 18px 14px 2px;
    font-size: var(--fs-small, 13px);
    color: var(--muted);
  }
  .close {
    align-self: center;
    margin-top: 18px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font-size: var(--fs-ui, 15px);
  }
  :global(body.is-mobile) .ntab {
    margin-top: 6vh;
  }
  :global(body.is-mobile) .ch {
    min-height: 54px;
  }
</style>
