<script lang="ts">
  // The folder chooser: the same on the phone and the laptop. A list of places to start from, the folders inside
  // the current one, Up, and "Use this folder". A folder holding an Obsidian vault shows a "vault" badge.
  // On the laptop it is a dialog; on the phone it fills the screen from the bottom (body.is-mobile).
  import { onMount } from "svelte";
  import { folderRoots, listFolders, type FolderItem, type FolderListing } from "../host";

  interface Props {
    title?: string;
    start: string;
    onchoose: (path: string) => void;
    oncancel: () => void;
  }
  let { title = "Choose a folder", start, onchoose, oncancel }: Props = $props();

  let roots = $state<FolderItem[]>([]);
  let listing = $state<FolderListing | null>(null);
  let error = $state("");
  let busy = $state(false);

  async function open(path: string) {
    busy = true;
    error = "";
    try {
      listing = await listFolders(path);
    } catch (e) {
      error = String(e).replace(/^Error: /, "");
      // Keep the place we tried, with Up still there, and the places above.
      const cut = Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\"));
      const parent = cut > 0 ? path.slice(0, cut) : cut === 0 && path.length > 1 ? "/" : null;
      listing = { path, parent, folders: [], notes: 0, is_vault: false };
    } finally {
      busy = false;
    }
  }

  onMount(async () => {
    try {
      roots = await folderRoots();
    } catch (e) {
      // Never fail silently: say what went wrong, and still try the folder already chosen.
      error = `The places on this device could not be listed: ${String(e).replace(/^Error: /, "")}`;
    }
    // Start at the folder already chosen; if it cannot be read, at the first place (the phone, or home).
    await open(start || roots[0]?.path || "/");
    if (error && roots[0] && start !== roots[0].path) {
      const first = error;
      await open(roots[0].path);
      if (!error) error = `${first} Showing ${roots[0].name} instead.`;
    }
  });

  function key(e: KeyboardEvent) {
    if (e.key === "Escape") oncancel();
  }
</script>

<svelte:window onkeydown={key} />

<div class="backdrop" role="presentation" onclick={oncancel}></div>
<div class="picker" role="dialog" aria-modal="true" aria-label={title}>
  <header>
    <strong>{title}</strong>
    <button class="close" onclick={oncancel} aria-label="Cancel">✕</button>
  </header>

  <nav class="row places" aria-label="Places">
    {#each roots as r}
      <button class="pill" aria-pressed={listing?.path === r.path} onclick={() => open(r.path)}>{r.name}</button>
    {/each}
  </nav>

  <div class="where">
    <!-- \u200e keeps a leading "/" in place while the path is right-aligned for its end to stay in view -->
    <span class="path mono">{"\u200e" + (listing?.path ?? "") + "\u200e"}</span>
    {#if listing?.is_vault}<span class="badge">vault</span>{/if}
  </div>

  {#if error}<p class="bad">{error}</p>{/if}

  <ul class="list" aria-busy={busy}>
    {#if listing?.parent}
      <li><button class="item up" onclick={() => open(listing!.parent!)}><span class="icon">↑</span>Up</button></li>
    {/if}
    {#each listing?.folders ?? [] as f (f.path)}
      <li>
        <button class="item" onclick={() => open(f.path)}>
          <span class="icon">▸</span><span class="name">{f.name}</span>
          {#if f.is_vault}<span class="badge">vault</span>{/if}
        </button>
      </li>
    {:else}
      {#if !busy && !error}<li class="muted empty">No folders inside{listing?.notes ? ` · ${listing.notes} notes` : ""}.</li>{/if}
    {/each}
  </ul>

  <footer class="row">
    <button onclick={oncancel}>Cancel</button>
    <button class="primary" disabled={!listing || !!error} onclick={() => listing && onchoose(listing.path)}>Use this folder</button>
  </footer>
</div>

<style>
  .backdrop {
    position: fixed;
    inset: 0;
    background: rgb(0 0 0 / 0.35);
    z-index: 20;
  }
  .picker {
    position: fixed;
    z-index: 21;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: min(560px, calc(100vw - 32px));
    height: min(560px, calc(100vh - 64px));
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 12px;
    box-shadow: 0 12px 40px rgb(0 0 0 / 0.25);
  }
  /* The phone: a sheet from the bottom, nearly the whole screen, clear of the system bars. */
  :global(body.is-mobile) .picker {
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    transform: none;
    width: auto;
    height: calc(100vh - 48px - env(safe-area-inset-top));
    border-radius: 14px 14px 0 0;
    padding-bottom: calc(12px + env(safe-area-inset-bottom));
  }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .close {
    border: none;
    background: none;
  }
  .places {
    gap: 6px;
  }
  .where {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
    padding: 6px 0;
    border-bottom: 1px solid var(--line);
  }
  .path {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    direction: rtl; /* long paths keep their end, the part that matters, in view */
    text-align: left;
  }
  .list {
    flex: 1;
    overflow-y: auto;
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    height: auto;
    min-height: var(--btn);
    padding: 6px 8px;
    border: none;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    background: none;
    text-align: left;
  }
  :global(body.is-mobile) .item {
    min-height: 48px;
  }
  .item:hover {
    background: var(--bg-2);
  }
  .icon {
    width: 14px;
    color: var(--muted);
  }
  .name {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .badge {
    padding: 1px 8px;
    border-radius: var(--pill);
    background: var(--accent-soft);
    color: var(--accent-ink);
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
  .empty {
    padding: 12px 8px;
  }
  footer {
    justify-content: flex-end;
  }
</style>
