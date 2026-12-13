<script lang="ts">
  import { icon } from "../kit/icon";
  // Settings › Shortcuts: every command with its shortcut. "Change", then press the new keys; a shortcut that
  // another command has is moved here, and the screen says from which one. "Back to the usual" undoes his changes.
  import { commands, comboOf, pretty, GROUPS, type Command, type Group } from "../state/commands.svelte";
  import { settings } from "../state/settings.svelte";

  let q = $state("");
  let recording: string | null = $state(null);
  let note = $state("");
  const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const shown = $derived(commands.list.filter((c) => !q.trim() || fold(c.name + " " + c.group).includes(fold(q.trim()))));

  function press(e: KeyboardEvent, c: Command) {
    if (recording !== c.id) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      recording = null;
      return;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
      commands.setKeys(c.id, "");
      recording = null;
      note = `“${c.name}” has no shortcut now.`;
      return;
    }
    const combo = comboOf(e);
    if (!combo) return; // a modifier alone: wait for the key
    if (!combo.includes("Mod") && !combo.includes("Alt") && !/^F\d+$/.test(combo)) {
      note = "A shortcut needs Ctrl (⌘ on a Mac) or Alt, or one of the F keys, so typing never sets it off.";
      return;
    }
    const other = commands.takenBy(combo, c.id);
    commands.setKeys(c.id, combo);
    recording = null;
    note = other ? `${pretty(combo)} was “${other.name}”'s: it is “${c.name}”'s now, and “${other.name}” has none.` : `“${c.name}”: ${pretty(combo)}.`;
  }
  const changed = (c: Command) => settings.shortcuts[c.id] !== undefined;

  // 0.36.2: each group is a card of its own that folds (all closed at first, so the screen is a short index of the
  // groups); finding a command opens every group with a match. Which ones are open is kept while the app runs.
  const ICONS: Record<Group, string> = { Note: "file-text", View: "layout", Work: "book-open", Tools: "settings-2", Files: "folder", Go: "arrow-right", App: "command" };
  const searching = $derived(!!q.trim());
  const isOpen = (g: Group) => searching || openGroups.has(g);
  const allOpen = $derived(GROUPS.every((g) => openGroups.has(g)));
  function toggle(g: Group) {
    const n = new Set(openGroups);
    if (n.has(g)) n.delete(g);
    else n.add(g);
    openGroups = n;
    kept = n;
  }
  function all(open: boolean) {
    openGroups = new Set(open ? GROUPS : []);
    kept = openGroups;
  }
  let openGroups: Set<Group> = $state(new Set(kept));
</script>

<script lang="ts" module>
  import type { Group as G } from "../state/commands.svelte";
  let kept: Set<G> = new Set();
</script>

<div class="shortcuts">
  <label class="wbfind"><span use:icon={["search", 18]}></span><input type="text" bind:value={q} placeholder="Find a command" aria-label="Find a command" />{#if q}<button class="wbclear" onclick={() => (q = "")} aria-label="Clear"><span use:icon={["x", 16]}></span></button>{/if}</label>
  {#if note}<p class="note" role="status">{note}</p>{/if}
  {#if !searching}
    <div class="foldall"><button class="small ghost" onclick={() => all(!allOpen)}><span use:icon={[allOpen ? "chevrons-down-up" : "chevrons-up-down", 15]}></span>{allOpen ? "Close all" : "Open all"}</button></div>
  {/if}
  {#if searching && !shown.length}<p class="muted none-found">No command has “{q.trim()}” in its name.</p>{/if}
  {#each GROUPS as g (g)}
    {@const cs = shown.filter((c) => c.group === g)}
    {#if cs.length}
      <section class="grp" class:open={isOpen(g)}>
      <button class="ghead" aria-expanded={isOpen(g)} onclick={() => toggle(g)} disabled={searching}>
        <span class="gicon" use:icon={[ICONS[g], 18]}></span>
        <strong class="gname">{g}</strong>
        <span class="gcount">{cs.length}</span>
        <span class="chev" use:icon={["chevron-right", 18]}></span>
      </button>
      {#if isOpen(g)}
      <div class="gbody">
      {#each cs as c (c.id)}
        <div class="sc row">
          <span class="grow">{c.name}</span>
          {#if recording === c.id}
            <!-- svelte-ignore a11y_autofocus -->
            <button class="rec" autofocus onkeydown={(e) => press(e, c)} onblur={() => (recording = null)}>Press the keys… (Esc: cancel)</button>
          {:else}
            <kbd class:none={!commands.keysOf(c)} class:mine={changed(c)}>{pretty(commands.keysOf(c)) || "None"}</kbd>
            <button class="small" onclick={() => ((recording = c.id), (note = ""))} aria-label="Change the shortcut of {c.name}">Change</button>
            {#if changed(c)}<button class="small ghost" onclick={() => commands.resetKeys(c.id)} aria-label="The usual shortcut for {c.name}">Usual</button>{/if}
          {/if}
        </div>
      {/each}
      </div>
      {/if}
      </section>
    {/if}
  {/each}
  {#if Object.keys(settings.shortcuts).length}
    <div class="row"><button onclick={() => commands.resetKeys()}>Back to the usual shortcuts</button></div>
  {/if}
</div>

<style>
  .shortcuts {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .foldall {
    display: flex;
    justify-content: flex-end;
    margin: -2px 0 -4px;
  }
  .foldall button {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .none-found {
    margin: 6px 2px;
  }
  /* a group = one card: its header (icon, name, how many, ›) and, when open, its shortcuts inside */
  .grp {
    background: var(--bg-2);
    border-radius: var(--radius-card, var(--radius, 10px));
    overflow: clip; /* not hidden: the open group's header stays on top while its rows scroll by */
  }
  .ghead {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    height: auto;
    min-height: 52px;
    padding: 0 14px;
    border: 0;
    border-radius: 0;
    background: var(--bg-2);
    color: var(--text);
    text-align: left;
  }
  .grp.open .ghead {
    position: sticky;
    top: 45px; /* under Settings' own tabs (.stabs: 4 + 40 + 1 px), which stay on top too */
    z-index: 1;
    background: color-mix(in srgb, var(--accent-soft) 70%, var(--bg-2));
  }
  .ghead:disabled {
    opacity: 1;
    cursor: default;
  }
  .gicon {
    display: inline-flex;
    color: var(--accent-ink, var(--accent));
  }
  .gname {
    flex: 1;
    font-size: 17px;
    font-weight: 650;
  }
  .gcount {
    min-width: 24px;
    padding: 0 7px;
    border-radius: 999px;
    background: color-mix(in srgb, var(--text) 8%, transparent);
    color: var(--muted);
    font-size: 12px;
    line-height: 22px;
    text-align: center;
  }
  .chev {
    display: inline-flex;
    color: var(--muted);
    transition: transform 0.15s;
  }
  .grp.open .chev {
    transform: rotate(90deg);
  }
  .grp.open .gname {
    color: var(--accent-ink, var(--accent));
  }
  .gbody {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin: 0 8px 8px;
    padding: 4px 10px;
    border-radius: var(--radius, 10px);
    background: var(--paper);
  }
  .sc {
    gap: 6px;
    min-height: 40px;
    flex-wrap: nowrap;
  }
  .sc .grow {
    overflow-wrap: anywhere;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  kbd {
    font: inherit;
    font-size: 12px;
    border: 1px solid var(--line);
    border-radius: 5px;
    padding: 0 6px;
    line-height: 22px;
    white-space: nowrap;
  }
  kbd.none {
    color: var(--muted);
    border-style: dashed;
  }
  kbd.mine {
    border-color: var(--accent);
  }
  .small {
    height: 28px;
    padding: 0 10px;
    font-size: 12.5px;
  }
  .ghost {
    border: 0;
    background: transparent;
    color: var(--muted);
  }
  .rec {
    height: 28px;
    font-size: 12.5px;
    border-color: var(--accent);
    background: var(--accent-soft);
  }
  .note {
    margin: 6px 0;
    font-size: 13px;
    color: var(--accent-ink);
  }
</style>
