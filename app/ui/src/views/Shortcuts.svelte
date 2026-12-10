<script lang="ts">
  import { icon } from "../kit/icon";
  // Settings › Shortcuts: every command with its shortcut. "Change", then press the new keys; a shortcut that
  // another command has is moved here, and the screen says from which one. "Back to the usual" undoes his changes.
  import { commands, comboOf, pretty, GROUPS, type Command } from "../state/commands.svelte";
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
</script>

<div class="shortcuts">
  <label class="wbfind"><span use:icon={["search", 18]}></span><input type="text" bind:value={q} placeholder="Find a command" aria-label="Find a command" />{#if q}<button class="wbclear" onclick={() => (q = "")} aria-label="Clear"><span use:icon={["x", 16]}></span></button>{/if}</label>
  {#if note}<p class="note" role="status">{note}</p>{/if}
  {#each GROUPS as g (g)}
    {@const cs = shown.filter((c) => c.group === g)}
    {#if cs.length}
      <p class="label-small">{g}</p>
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
    gap: 2px;
  }
  .wide {
    width: 100%;
  }
  .label-small {
    margin: 12px 0 2px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
  }
  .sc {
    gap: 6px;
    min-height: 36px;
    flex-wrap: nowrap;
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
