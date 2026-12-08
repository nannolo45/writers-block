<script lang="ts">
  // Settings › Buttons (APP_DESIGN, section 6): one place for his arrangements.
  // - The file list's toolbar, as in File Organizer: the order, which show, how big, where a new row starts, with a
  //   live preview at the real width of the laptop's sidebar, a tablet and a phone. Kept in the plugin's own file.
  // - The note header: commands as buttons beside ⋯ (at most 8 on the laptop, 4 on the phone). Kept in
  //   `_app/interface.md`, so they follow him to every device.
  // - The screens' rows on the phone (Settings › Screens before).
  import { org } from "@wb/core";
  import { organizer } from "../state/organizer.svelte";
  import { settings, saveSettings, NOTE_ROW, MODE_ROWS } from "../state/settings.svelte";
  import { commands } from "../state/commands.svelte";
  import { iface, HEADER_MAX, KEYBOARD_DEFAULT } from "../state/interface.svelte";
  import RowOrder from "../kit/RowOrder.svelte";
  import { icon } from "../kit/icon";

  const SCREEN_NAMES: Record<string, string> = { files: "Files", note: "Note", panels: "Panels", plan: "Plan", map: "Map", manuscript: "Manuscript", board: "Board", pane: "Board", revision: "Revision", versions: "Versions", binder: "Binder", order: "Order", submissions: "Submissions", book: "Book", booksettings: "Book settings", bible: "Bible" };
  const MODES: [string, string][] = [["plan", "Plan"], ["write", "Write"], ["edit", "Edit"], ["order", "Order"], ["submit", "Submit"]];
  const usualRows = $derived(settings.noteRow.join() === NOTE_ROW.join() && Object.entries(MODE_ROWS).every(([m, r]) => settings.modeRows[m]?.join() === r.join()));
  function setMode(m: string, o: string[]) {
    settings.modeRows = { ...settings.modeRows, [m]: o };
    saveSettings();
  }
  const WIDTHS: [string, number][] = [["Laptop sidebar", 270], ["Tablet", 320], ["Phone", 390]];
  let width = $state(270);

  const items = $derived.by(() => {
    void organizer.rev;
    return organizer.store?.toolbar() ?? [];
  });
  const rows = $derived(org.rowsOf(items));
  const info = (id: string) => org.BUTTONS.find((b) => b.id === id)!;
  const iconSize = (s: "s" | "m" | "l", phoneW: boolean) => (s === "l" ? (phoneW ? 34 : 30) : s === "m" ? (phoneW ? 27 : 24) : phoneW ? 18 : 16);

  function save(next: org.ToolbarItem[]) {
    organizer.store?.setToolbar("main", next);
  }
  function patch(i: number, p: Partial<org.ToolbarItem>) {
    save(items.map((x, j) => (j === i ? { ...x, ...p } : x)));
  }
  function move(i: number, d: number) {
    const l = items.map((x) => ({ ...x }));
    const j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    save(l);
  }
  function usual() {
    if (!organizer.store) return;
    delete organizer.store.toolbars.main;
    void organizer.store.saveCategories();
  }

  // ── the note header ───────────────────────────────────────────────────────────────────────────────────────
  const withIcon = $derived(commands.list.filter((c) => c.icon && c.id !== "view.files" && c.id !== "view.panel"));
  function addHeader(where: "laptop" | "phone", id: string) {
    if (!id) return;
    const cur = iface.data.header[where];
    if (cur.includes(id) || cur.length >= HEADER_MAX[where]) return;
    iface.setHeader(where, [...cur, id]);
  }
  function moveHeader(where: "laptop" | "phone", i: number, d: number) {
    const l = [...iface.data.header[where]];
    const j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    iface.setHeader(where, l);
  }
  // ── the toolbar above the phone's keyboard ──────────────────────────────────────────────────────────────────
  const forKeyboard = $derived(withIcon.filter((c) => c.group === "Note" || c.group === "Work" || c.group === "Tools"));
  function moveKey(i: number, d: number) {
    const l = [...iface.data.keyboard];
    const j = i + d;
    if (j < 0 || j >= l.length) return;
    [l[i], l[j]] = [l[j], l[i]];
    iface.setKeyboard(l);
  }
  const usualKeys = $derived(iface.data.keyboard.join() === KEYBOARD_DEFAULT.join());
  const set = <K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) => {
    settings[k] = v;
    saveSettings();
  };
</script>

<p class="label-small">The file list's toolbar</p>
<p class="muted">As in File Organizer: the order of the buttons, which show, how big, and where a new row starts. The preview shows it at the real width; Obsidian shows the same.</p>
<div class="row seg">
  {#each WIDTHS as [label, w] (w)}<button class="pill" aria-pressed={width === w} onclick={() => (width = w)}>{label}</button>{/each}
</div>
<div class="preview" style="width:{width}px" aria-label="Preview of the toolbar">
  {#each rows as line, li (li)}
    <div class="tb">
      {#each line as b (b.id)}
        <span class="tbtn size-{b.size}" title={info(b.id).label}><span use:icon={[info(b.id).icon, iconSize(b.size, width >= 390)]}></span></span>
      {/each}
    </div>
  {:else}
    <p class="muted small">No buttons shown.</p>
  {/each}
</div>
<div class="tblist">
  {#each items as it, i (it.id)}
    {#if it.nl && i > 0}<div class="newrow muted small">New row</div>{/if}
    <div class="tbrow row" class:off={!it.on}>
      <span class="ic" use:icon={info(it.id).icon}></span>
      <span class="grow">{info(it.id).label}</span>
      <select value={it.size} onchange={(e) => patch(i, { size: e.currentTarget.value as "s" })} aria-label="Size of {info(it.id).label}">
        <option value="s">Small</option>
        <option value="m">Medium</option>
        <option value="l">Big</option>
      </select>
      <label class="mini" title="Shown"><input type="checkbox" checked={it.on} onchange={(e) => patch(i, { on: e.currentTarget.checked })} aria-label="Show {info(it.id).label}" /></label>
      <button class="mini" class:on={it.nl} disabled={i === 0} onclick={() => patch(i, { nl: it.nl ? undefined : true })} aria-label="Start a new row at {info(it.id).label}" title="Starts a new row"><span use:icon={"corner-down-left"}></span></button>
      <button class="mini" disabled={i === 0} onclick={() => move(i, -1)} aria-label="Move {info(it.id).label} up"><span use:icon={"arrow-up"}></span></button>
      <button class="mini" disabled={i === items.length - 1} onclick={() => move(i, 1)} aria-label="Move {info(it.id).label} down"><span use:icon={"arrow-down"}></span></button>
    </div>
  {/each}
</div>
<div class="row"><button onclick={usual}>Back to the usual toolbar</button></div>

{#each [["laptop", "The note header on the laptop"], ["phone", "The note header on the phone"]] as [where, title] (where)}
  {@const w = where as "laptop" | "phone"}
  <p class="label-small">{title}</p>
  <p class="muted">Commands as buttons beside ⋯, at most {HEADER_MAX[w]}. Everything else stays in ⋯ and the palette (Ctrl/Cmd+K).</p>
  <div class="hlist">
    {#each iface.data.header[w] as id, i (id)}
      {@const c = commands.get(id)}
      <div class="tbrow row">
        <span class="ic" use:icon={c?.icon ?? "circle"}></span>
        <span class="grow">{c?.name ?? id}</span>
        <button class="mini" disabled={i === 0} onclick={() => moveHeader(w, i, -1)} aria-label="Earlier"><span use:icon={"arrow-up"}></span></button>
        <button class="mini" disabled={i === iface.data.header[w].length - 1} onclick={() => moveHeader(w, i, 1)} aria-label="Later"><span use:icon={"arrow-down"}></span></button>
        <button class="mini" onclick={() => iface.setHeader(w, iface.data.header[w].filter((x) => x !== id))} aria-label="Remove {c?.name ?? id}"><span use:icon={"x"}></span></button>
      </div>
    {:else}
      <p class="muted small">No buttons yet.</p>
    {/each}
  </div>
  {#if iface.data.header[w].length < HEADER_MAX[w]}
    <select class="add" value="" onchange={(e) => { addHeader(w, e.currentTarget.value); e.currentTarget.value = ""; }} aria-label="Add a button to the {w}'s header">
      <option value="">Add a button…</option>
      {#each withIcon.filter((c) => !iface.data.header[w].includes(c.id)) as c (c.id)}<option value={c.id}>{c.group} · {c.name}</option>{/each}
    </select>
  {/if}
{/each}

<p class="label-small">The toolbar above the keyboard (phone)</p>
<p class="muted">Shown while you type on the phone. A button shows only where it works: Make block only in a story. When they don't fit, the row scrolls sideways.</p>
<div class="hlist">
  {#each iface.data.keyboard as id, i (id)}
    {@const c = commands.get(id)}
    <div class="tbrow row">
      <span class="ic" use:icon={c?.icon ?? "circle"}></span>
      <span class="grow">{c?.name ?? id}</span>
      <button class="mini" disabled={i === 0} onclick={() => moveKey(i, -1)} aria-label="Move {c?.name ?? id} earlier"><span use:icon={"arrow-up"}></span></button>
      <button class="mini" disabled={i === iface.data.keyboard.length - 1} onclick={() => moveKey(i, 1)} aria-label="Move {c?.name ?? id} later"><span use:icon={"arrow-down"}></span></button>
      <button class="mini" onclick={() => iface.setKeyboard(iface.data.keyboard.filter((x) => x !== id))} aria-label="Remove {c?.name ?? id}"><span use:icon={"x"}></span></button>
    </div>
  {:else}
    <p class="muted small">No buttons: only the button that hides the keyboard shows.</p>
  {/each}
</div>
<select class="add" value="" onchange={(e) => { if (e.currentTarget.value) iface.setKeyboard([...iface.data.keyboard, e.currentTarget.value]); e.currentTarget.value = ""; }} aria-label="Add a button to the toolbar above the keyboard">
  <option value="">Add a button…</option>
  {#each forKeyboard.filter((c) => !iface.data.keyboard.includes(c.id)) as c (c.id)}<option value={c.id}>{c.group} · {c.name}</option>{/each}
</select>
{#if !usualKeys}
  <div class="row"><button onclick={() => iface.setKeyboard([...KEYBOARD_DEFAULT])}>Back to the usual keyboard toolbar</button></div>
{/if}

<p class="label-small">The screens on the phone</p>
<p class="muted">The order of the screens you swipe between. Drag a name, or use its arrows. The laptop shows the same screens side by side.</p>
<p class="muted small">A note (the Library comes first)</p>
<RowOrder names={SCREEN_NAMES} order={settings.noteRow} onchange={(o) => set("noteRow", o)} />
{#each MODES as [m, name] (m)}
  <p class="muted small">A work, {name}</p>
  <RowOrder names={SCREEN_NAMES} order={settings.modeRows[m]} onchange={(o) => setMode(m, o)} />
{/each}
{#if !usualRows}
  <div class="row"><button onclick={() => { set("noteRow", [...NOTE_ROW]); settings.modeRows = structuredClone(MODE_ROWS); saveSettings(); }}>Back to the usual order</button></div>
{/if}

<style>
  .label-small {
    margin: 16px 0 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
  }
  .small {
    font-size: 12px;
  }
  .seg {
    gap: 6px;
    margin-bottom: 8px;
  }
  .preview {
    max-width: 100%;
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 6px 8px;
    background: var(--bg);
    margin-bottom: 10px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .tb {
    display: flex;
    flex-wrap: nowrap;
    gap: 2px;
  }
  .tbtn {
    flex: 1 1 36px;
    min-width: 0;
    height: 40px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
  }
  .tbtn.size-m {
    flex: 1.6 1 64px;
  }
  .tbtn.size-l {
    flex: 2.2 1 96px;
  }
  .tbtn :global(svg) {
    max-width: 100%;
  }
  .tblist,
  .hlist {
    display: flex;
    flex-direction: column;
  }
  .tbrow {
    gap: 4px;
    flex-wrap: nowrap;
    min-height: 38px;
    border-bottom: 1px solid var(--line);
  }
  .tbrow.off {
    opacity: 0.5;
  }
  .newrow {
    padding: 6px 0 2px;
  }
  .ic {
    display: flex;
    width: 24px;
    color: var(--muted);
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  select {
    height: 30px;
    font: inherit;
    font-size: 13px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--paper);
    color: var(--text);
  }
  select.add {
    margin-top: 6px;
    width: 100%;
    height: 34px;
  }
  .mini {
    min-width: 30px;
    height: 30px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 0;
    background: transparent;
    color: var(--muted);
    flex: none;
  }
  .mini.on {
    color: var(--accent-ink);
  }
  .mini:disabled {
    opacity: 0.3;
  }
</style>
