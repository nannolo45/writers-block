<script lang="ts" module>
  export interface Rule {
    kind: string;
    join: "and" | "or";
  }
</script>

<script lang="ts">
  import Pick from "./Pick.svelte";
  // The rule builder (APP_DESIGN, section 9.2): a chain of rules, each joined to the one before by "and" or "or",
  // read left to right as File Organizer reads them ("Editing it, or adding a comment"). One component for what
  // counts as modified, the sync's ask rules and Check my note's checks.
  let { kinds, rules, onchange, empty = "Nothing chosen: the usual rule applies." }: { kinds: [string, string][]; rules: Rule[]; onchange: (r: Rule[]) => void; empty?: string } = $props();

  const set = (i: number, patch: Partial<Rule>) => onchange(rules.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const remove = (i: number) => onchange(rules.filter((_, j) => j !== i));
  const add = () => {
    const free = kinds.find(([k]) => !rules.some((r) => r.kind === k)) ?? kinds[0];
    onchange([...rules, { kind: free[0], join: "or" }]);
  };
</script>

<div class="rules">
  {#each rules as r, i (i)}
    <div class="rule row">
      {#if i > 0}
        <Pick label="Joined by" value={r.join} options={[["or", "or"], ["and", "and"]]} onpick={(v) => set(i, { join: v as Rule["join"] })} />
      {:else}<span class="first">When</span>{/if}
      <span class="grow"><Pick label="Rule {i + 1}" value={r.kind} options={kinds} onpick={(v) => set(i, { kind: v })} /></span>
      <button class="x" onclick={() => remove(i)} aria-label="Remove this rule">×</button>
    </div>
  {:else}
    <p class="muted small">{empty}</p>
  {/each}
  <div class="row"><button class="small" onclick={add}>+ Rule</button></div>
</div>

<style>
  .rules {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .rule {
    gap: 6px;
    flex-wrap: nowrap;
  }
  .first {
    width: 64px;
    flex: none;
    font-size: 13px;
    color: var(--muted);
    text-align: right;
    padding-right: 4px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .x {
    min-width: 32px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
  }
  .small {
    height: 28px;
    font-size: 12.5px;
  }
</style>
