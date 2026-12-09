<script lang="ts">
  // This week (APP_DESIGN, sections 5.6 and 5.7): words a day for the last seven days, the streak, and the heatmap of
  // the last twelve weeks, from every device's `_stats` file. A work's home shows its own, with a sprint button.
  import { works as W, dayOf } from "@wb/core";
  import { works } from "../state/works.svelte";
  import { writing } from "../state/writing.svelte";

  let { days, goal = 0, sprint = false, show = ["bars", "facts", "heat"] }: { days: Record<string, number>; goal?: number; sprint?: boolean; show?: string[] } = $props();
  const today = dayOf();
  const week = $derived(W.lastDays(days, today, 7));
  const max = $derived(Math.max(goal, ...week.map((d) => d.words), 1));
  const streak = $derived(W.streak(days, today));
  const heat = $derived(W.lastDays(days, today, 84));
  const hmax = $derived(Math.max(1, ...heat.map((d) => d.words)));
  const DAY = ["S", "M", "T", "W", "T", "F", "S"];
  const dow = (d: string) => DAY[new Date(d + "T12:00:00").getDay()];
  const level = (n: number) => (n <= 0 ? 0 : Math.min(4, 1 + Math.floor((n / hmax) * 3.99)));

  let now = $state(Date.now());
  $effect(() => {
    if (!works.sprint) return;
    const t = setInterval(() => {
      now = Date.now();
      if (works.sprint && now >= works.sprint.ends) {
        const n = writing.today - works.sprint.start;
        works.sprint = null;
        alertDone(n);
      }
    }, 1000);
    return () => clearInterval(t);
  });
  let done: string | null = $state(null);
  function alertDone(n: number) {
    done = `Sprint over: ${Math.max(0, n).toLocaleString()} words.`;
  }
  const left = $derived(works.sprint ? Math.max(0, works.sprint.ends - now) : 0);
  const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
</script>

<div class="week">
  {#if show.includes("bars")}
  <div class="bars" role="img" aria-label="Words a day, the last seven days: {week.map((d) => d.words).join(', ')}">
    {#each week as d (d.day)}
      <div class="col" title="{d.day}: {d.words.toLocaleString()} words">
        <div class="bar" class:met={goal > 0 && d.words >= goal} style="height: {Math.max(2, (d.words / max) * 64)}px"></div>
        <span class="muted">{dow(d.day)}</span>
      </div>
    {/each}
  </div>
  {/if}
  {#if show.includes("facts")}
  <div class="facts">
    <span><strong>{streak}</strong> {streak === 1 ? "day" : "days"} in a row</span>
    <span class="muted">{week.reduce((a, d) => a + d.words, 0).toLocaleString()} words this week</span>
    {#if sprint}
      {#if works.sprint}
        <span class="sprint">Sprint: {mmss(left)} · {Math.max(0, writing.today - works.sprint.start).toLocaleString()} words <button class="ghost" onclick={() => (works.sprint = null)}>Stop</button></span>
      {:else}
        <span class="row">
          {#each [15, 25] as m (m)}<button class="small" onclick={() => works.startSprint(m, writing.today)}>Sprint {m} min</button>{/each}
        </span>
      {/if}
      {#if done}<span class="muted">{done}</span>{/if}
    {/if}
  </div>
  {/if}
  {#if show.includes("heat")}
  <div class="heat" aria-label="The last twelve weeks">
    {#each heat as d (d.day)}<span class="cell l{level(d.words)}" title="{d.day}: {d.words.toLocaleString()} words"></span>{/each}
  </div>
  {/if}
</div>

<style>
  .week {
    display: flex;
    flex-wrap: wrap;
    gap: 18px;
    align-items: flex-end;
  }
  .bars {
    display: flex;
    gap: 8px;
    align-items: flex-end;
    height: 84px;
  }
  .col {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    font-size: 11px;
  }
  .bar {
    width: 16px;
    border-radius: 6px 6px 3px 3px;
    background: color-mix(in srgb, var(--accent-2, var(--accent)) 55%, transparent);
  }
  .bar.met {
    background: var(--accent-2, var(--accent));
  }
  .facts {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 160px;
  }
  .heat {
    display: grid;
    grid-auto-flow: column;
    grid-template-rows: repeat(7, 10px);
    gap: 3px;
  }
  .cell {
    width: 10px;
    height: 10px;
    border-radius: 3px;
    background: var(--line);
  }
  .l1 { background: color-mix(in srgb, var(--accent-2, var(--accent)) 30%, var(--line)); }
  .l2 { background: color-mix(in srgb, var(--accent-2, var(--accent)) 55%, var(--line)); }
  .l3 { background: color-mix(in srgb, var(--accent-2, var(--accent)) 80%, var(--line)); }
  .l4 { background: var(--accent-2, var(--accent)); }
  .small {
    height: 26px;
    font-size: 12px;
  }
  .row {
    display: flex;
    gap: 6px;
  }
  .sprint {
    font-weight: 600;
  }
</style>
