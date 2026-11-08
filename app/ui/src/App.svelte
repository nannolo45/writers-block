<script lang="ts">
  // Phase 0: an almost empty app with the pages for the spikes (PLAN, section 12, Phase 0).
  import { onMount } from "svelte";
  import { appInfo, type AppInfo } from "./host";
  import Storage from "./spikes/Storage.svelte";
  import Keyboard from "./spikes/Keyboard.svelte";

  type Page = "storage" | "keyboard";
  let page = $state<Page>("storage");
  let info = $state<AppInfo | null>(null);

  onMount(async () => {
    info = await appInfo();
  });
</script>

<header>
  <strong>Writer's Block</strong>
  <span class="muted">{info ? `${info.version} · ${info.os} ${info.arch}` : ""}</span>
  <nav class="row">
    <button class="pill" aria-pressed={page === "storage"} onclick={() => (page = "storage")}>1 · Storage</button>
    <button class="pill" aria-pressed={page === "keyboard"} onclick={() => (page = "keyboard")}>2 · Keyboard</button>
  </nav>
</header>

<main>
  {#if page === "storage"}
    <Storage />
  {:else}
    <Keyboard />
  {/if}
</main>

<style>
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px 12px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--line);
    background: var(--bg-2);
  }
  nav {
    margin-left: auto;
  }
  main {
    padding: 12px 12px 80px; /* room for the toolbar above the keyboard */
    max-width: 900px;
    margin: 0 auto;
  }
</style>
