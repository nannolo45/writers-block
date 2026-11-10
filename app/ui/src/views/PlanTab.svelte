<script lang="ts">
  // The Plan tab (decision 12), beside Submissions: the planned stories and works, each with its kind, and Plan a
  // story on top, which asks which note (or a new story) and its kind. Empty: "Nothing planned yet".
  import { works as W } from "@wb/core";
  import { works, type Work } from "../state/works.svelte";
  import { ws } from "../state/workspace.svelte";
  import { planner } from "../story/controller.svelte";
  import { pickFolder, pickNote } from "../story/ask";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import NewWork from "./NewWork.svelte";
  import { icon } from "../kit/icon";

  let { onopen = () => {} }: { onopen?: () => void } = $props();
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  let making = $state(false);

  /** Works that can be planned, and every story with a plan. */
  const planned = $derived.by(() => {
    void planner.plansTick;
    const withPlan = new Set(planner.all().map((p) => p.folder));
    return works.list.filter((w) => withPlan.has(w.path) || works.modesOf(w).includes("plan")).sort((a, b) => a.title.localeCompare(b.title));
  });
  const blocks = (w: Work) => planner.all().find((p) => p.folder === w.path)?.blocks.length ?? 0;

  async function plan(path: string, folder: boolean, x: number, y: number) {
    const w = works.find(path);
    if (w) return open(w);
    const kinds = W.KINDS.filter((k) => k.planner && (folder ? k.is === "folder" || k.id === "short" : k.is === "note" || k.id === "novel"));
    setTimeout(() => {
      menu = {
        title: "What is it?",
        x,
        y,
        items: kinds.map((k) => ({
          label: k.name,
          run: async () => {
            await works.mark(path, k.id);
            await works.enter(path, works.modesOf(works.find(path)).includes("plan") ? "plan" : "write");
            onopen();
          },
        })),
      };
    });
  }
  async function open(w: Work) {
    await works.enter(w.path, works.modesOf(w).includes("plan") ? "plan" : works.modesOf(w)[0]);
    onopen();
  }
  function start(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const x = r.left,
      y = r.bottom;
    const items: MenuItem[] = [];
    const a = ws.active;
    if (a && !works.workOf(a)) items.push({ label: "This note", run: () => void plan(a, false, x, y) });
    items.push({ label: "Another note…", run: () => pickNote("", new Set(), (p) => void plan(p, false, x, y)) });
    items.push({ label: "A folder…", run: () => pickFolder((p) => void plan(p, true, x, y)) });
    items.push({ label: "A new story…", sep: true, run: () => (making = true) });
    menu = { title: "Plan a story", x, y, items };
  }
</script>

<div class="plantab">
  <button class="primary big" onclick={start}><span use:icon={"plus"}></span> Plan a story</button>
  {#each planned as w (w.path)}
    <button class="prow" class:on={works.open === w.path} onclick={() => void open(w)}>
      <span class="grow"><strong>{w.title}</strong><span class="muted small">{W.kindName(w.kind)}{blocks(w) ? ` · ${blocks(w)} ${blocks(w) === 1 ? "block" : "blocks"}` : ""}{works.open === w.path ? ` · ${W.MODE_NAMES[works.mode]}` : ""}</span></span>
      <span class="muted">Open ›</span>
    </button>
  {:else}
    <p class="muted empty">Nothing planned yet. Plan a story from one of your notes, a folder, or a new story.</p>
  {/each}
</div>

{#if menu}<Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />{/if}
{#if making}<NewWork kind="short" onclose={() => (making = false)} />{/if}

<style>
  .plantab {
    flex: 1;
    overflow: auto;
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 10px 8px;
  }
  .big {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 38px;
    margin-bottom: 8px;
    border-radius: 12px;
  }
  .prow {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 48px;
    padding: 6px 10px;
    border: 0;
    border-radius: 10px;
    background: transparent;
    color: var(--text);
    text-align: left;
    height: auto;
  }
  .prow:hover,
  .prow.on {
    background: var(--accent-soft);
  }
  .grow {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
  }
  .small {
    font-size: 12px;
  }
  .empty {
    padding: 8px 4px;
  }
</style>
