<script lang="ts">
  // "Move to…": the other way to move items than dragging (File Organizer's). Every folder in his order, a box to
  // narrow it down, and the vault's top level; the items go to the end of the folder chosen.
  import type { org } from "@wb/core";
  import Dialog from "../kit/Dialog.svelte";
  import { organizer } from "../state/organizer.svelte";

  let { paths, onclose }: { paths: string[]; onclose: () => void } = $props();
  const store = organizer.store!;
  let q = $state("");

  const folders = $derived.by(() => {
    void organizer.rev;
    const out: { path: string; name: string; depth: number }[] = [{ path: "/", name: "The top of the vault", depth: 0 }];
    const walk = (n: org.Node, depth: number) => {
      for (const c of store.ordered(n)) {
        if (!c.folder) continue;
        out.push({ path: c.path, name: c.name, depth });
        walk(c, depth + 1);
      }
    };
    walk(organizer.tree().root, 0);
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return words.length ? out.filter((f) => f.path !== "/" && words.every((w) => f.path.toLowerCase().includes(w))) : out;
  });
  // A folder cannot go into itself, and moving to where it already is does nothing.
  const blocked = (dir: string) => paths.some((p) => dir === p || dir.startsWith(p + "/"));

  async function pick(dir: string) {
    const nodes = paths.map((p) => organizer.tree().get(p)).filter((n): n is org.Node => !!n);
    onclose();
    if (nodes.length === 1) await store.moveItem(nodes[0], dir, Number.MAX_SAFE_INTEGER);
    else await store.moveItems(nodes, dir, Number.MAX_SAFE_INTEGER);
  }
</script>

<Dialog title="Move to…" sub={paths.length === 1 ? paths[0].split("/").pop()!.replace(/\.md$/i, "") : `${paths.length} items`} {onclose}>
  <input class="q" placeholder="Find a folder" bind:value={q} />
  <div class="list">
    {#each folders as f (f.path)}
      <button class="f" disabled={blocked(f.path)} style="padding-left: {10 + (q ? 0 : f.depth * 14)}px" onclick={() => pick(f.path)}>
        {q ? f.path : f.name}
      </button>
    {/each}
  </div>
</Dialog>

<style>
  .q {
    width: 100%;
    margin-bottom: 8px;
  }
  .list {
    display: flex;
    flex-direction: column;
    max-height: 50vh;
    overflow-y: auto;
    min-width: min(380px, 86vw);
  }
  .f {
    text-align: left;
    border: 0;
    background: transparent;
    border-radius: 6px;
    min-height: 32px;
  }
  .f:hover:not(:disabled) {
    background: var(--bg-2);
  }
</style>
