<script lang="ts" module>
  /** [value, label, group?, icon?] */
  export type PickOption = [string, string, string?, string?];
</script>

<script lang="ts">
  // 0.30.0 (his note: "this option picker is very ugly and not in line with the rest of the theme"): the app's own
  // picker in place of the system's grey list. A button in the look, showing what is chosen; pressing it opens the
  // app's menu (a sheet on the phone), pressing it again closes it. Long lists with groups open a group at a time
  // ("Note ›", "‹ Back"), so nothing scrolls far.
  import Menu, { type MenuItem } from "./Menu.svelte";
  import { icon as ico } from "./icon";

  let {
    value = "",
    options,
    onpick,
    label,
    placeholder = "Choose…",
    lead = "",
    action = false,
  }: {
    value?: string;
    options: PickOption[];
    onpick: (v: string) => void;
    /** What is being chosen (read aloud, and the menu's title). */
    label: string;
    placeholder?: string;
    /** An icon before the text. */
    lead?: string;
    /** An action ("Add a button"): the button keeps its own text, nothing stays chosen. */
    action?: boolean;
  } = $props();

  let open: { x: number; y: number; w: number; group: string | null } | null = $state(null);
  let at = { x: 0, y: 0, w: 0 };
  const shown = $derived(action ? placeholder : (options.find(([v]) => v === value)?.[1] ?? placeholder));
  const groups = $derived([...new Set(options.map((o) => o[2]).filter((g): g is string => !!g))]);
  const grouped = $derived(groups.length > 1 && options.length > 12);

  function items(group: string | null): MenuItem[] {
    if (grouped && group === null)
      return groups.map((g) => ({ label: `${g} ›`, icon: options.find((o) => o[2] === g)?.[3], run: () => setTimeout(() => (open = { ...at, group: g })) }));
    const list = options.filter((o) => !grouped || o[2] === group);
    return [
      ...(grouped ? [{ label: "‹ Back", run: () => setTimeout(() => (open = { ...at, group: null })) } as MenuItem] : []),
      ...list.map(([v, l, , i]) => ({ label: l, icon: i, on: !action && v === value, run: () => onpick(v) })),
    ];
  }
  function toggle(e: MouseEvent) {
    if (open) {
      open = null;
      return;
    }
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    at = { x: r.left, y: r.bottom + 4, w: r.width };
    open = { ...at, group: null };
  }
</script>

<button class="pick" class:action type="button" aria-haspopup="menu" aria-expanded={!!open} aria-label={action ? label : `${label}: ${shown}`} onclick={toggle}>
  {#if lead}<span class="lead" use:ico={[lead, 16]}></span>{/if}
  <span class="txt">{shown}</span>
  {#if !action}<span class="chev" use:ico={[open ? "chevron-up" : "chevron-down", 16]}></span>{/if}
</button>
{#if open}
  <Menu title={open.group ?? (action ? placeholder : label)} x={open.x} y={open.y} width={Math.max(open.w, 220)} items={items(open.group)} onclose={() => (open = null)} />
{/if}

<style>
  .pick {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    max-width: 100%;
    min-width: 0;
    height: var(--btn, 36px);
    padding: 0 10px 0 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius, 10px);
    background: var(--bg-2);
    color: var(--text);
    font: inherit;
    text-align: left;
  }
  .pick:hover {
    border-color: var(--accent);
  }
  .pick.action {
    background: transparent;
    border-style: dashed;
    color: var(--accent-ink);
  }
  .txt {
    flex: 1;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .lead,
  .chev {
    display: flex;
    flex: none;
    color: var(--muted);
  }
  .pick.action .lead {
    color: inherit;
  }
</style>
