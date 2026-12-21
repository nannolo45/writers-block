<script lang="ts">
  // Settings › Buttons (APP_DESIGN, section 6): one place for his arrangements.
  // - The file list's toolbar, as in File Organizer: the order, which show, how big, where a new row starts, with a
  //   live preview at the real width of the laptop's sidebar, a tablet and a phone. Kept in the plugin's own file.
  // - The note header: commands as buttons beside ⋯ (at most 8 on the laptop, 4 on the phone). Kept in
  //   `_app/interface.md`, so they follow him to every device.
  // - The screens' rows on the phone: part="screens" (Settings › Buttons and keys › Screens).
  import { org } from "@wb/core";
  import { organizer } from "../state/organizer.svelte";
  import { settings, saveSettings, NOTE_ROW, MODE_ROWS } from "../state/settings.svelte";
  import { commands } from "../state/commands.svelte";
  import { iface, HEADER_MAX, KEYBOARD_DEFAULT } from "../state/interface.svelte";
  import SortList from "../kit/SortList.svelte";
  import Toggle from "../kit/Toggle.svelte";
  import Pick from "../kit/Pick.svelte";
  import { icon } from "../kit/icon";
  import PlaceMock from "../kit/PlaceMock.svelte";
  import ArrangeToolbar from "../kit/ArrangeToolbar.svelte";

  const isPhone = document.body.classList.contains("is-mobile");

  const SCREEN_NAMES: Record<string, string> = { files: "Files", note: "Note", panels: "Panels", plan: "Plan", map: "Map", manuscript: "Manuscript", board: "Board", pane: "Board", revision: "Revision", versions: "Versions", binder: "Binder", order: "Order", submissions: "Submissions", book: "Book", booksettings: "Book settings", bible: "Bible" };
  const MODES: [string, string][] = [["plan", "Plan"], ["write", "Write"], ["edit", "Edit"], ["order", "Order"], ["submit", "Submit"]];
  const ROWS: [string, string][] = [["note", "A note"], ...MODES.map(([m, n]) => [m, `A work, ${n}`] as [string, string])];
  const usualRows = $derived(settings.noteRow.join() === NOTE_ROW.join() && Object.entries(MODE_ROWS).every(([m, r]) => settings.modeRows[m]?.join() === r.join()));
  function setMode(m: string, o: string[]) {
    settings.modeRows = { ...settings.modeRows, [m]: o };
    saveSettings();
  }
  let { part = "buttons" }: { part?: "buttons" | "screens" } = $props();
  // 0.27: one place open at a time, one row open inside it (his ask: tap a row to change it, drag to move it).
  let place: string | null = $state(null);
  let row: string | null = $state(null);
  let arranging = $state(false); // 0.48.0: Toolbar and View, the one list in three shelves
  function openPlace(id: string) {
    place = place === id ? null : id;
    row = null;
  }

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
  function moveTo<T>(list: T[], from: number, to: number): T[] {
    const l = [...list];
    if (to < 0 || to >= l.length || from === to) return l;
    const [x] = l.splice(from, 1);
    l.splice(to, 0, x);
    return l;
  }
  function move(i: number, d: number) {
    save(moveTo(items.map((x) => ({ ...x })), i, i + d));
  }
  function usual() {
    const st = organizer.store;
    if (!st) return;
    delete st.toolbars.main;
    st.setToolbar("main", st.toolbar()); // the usual buttons, still in use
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
    iface.setHeader(where, moveTo(iface.data.header[where], i, i + d));
  }
  // ── the toolbar above the phone's keyboard ──────────────────────────────────────────────────────────────────
  const forKeyboard = $derived(withIcon.filter((c) => c.group === "Note" || c.group === "Work" || c.group === "Tools" || c.group === "View"));
  function moveKey(i: number, d: number) {
    iface.setKeyboard(moveTo(iface.data.keyboard, i, i + d));
  }
  const cmdName = (id: string) => commands.get(id)?.name ?? id;
  const cmdIcon = (id: string) => commands.get(id)?.icon ?? "circle";
  const rowOf = (m: string) => (m === "note" ? settings.noteRow : settings.modeRows[m]) ?? [];
  function setRow(m: string, o: string[]) {
    if (m === "note") set("noteRow", o);
    else setMode(m, o);
  }
  const usualKeys = $derived(iface.data.keyboard.join() === KEYBOARD_DEFAULT.join());
  const set = <K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) => {
    settings[k] = v;
    saveSettings();
  };
</script>

{#snippet strip(ids: string[], ico: (id: string) => string)}
  <span class="strip" aria-hidden="true">{#each ids.slice(0, 8) as id (id)}<span use:icon={[ico(id), 15]}></span>{/each}</span>
{/snippet}

{#snippet head(id: string, title: string, hint: string, ids: string[], ico: (id: string) => string)}
  <button class="phead" aria-expanded={place === id} onclick={() => openPlace(id)} data-place={id}>
    <span class="ptext"><span class="ptitle">{title}</span><span class="phint">{hint}</span></span>
    {@render strip(ids, ico)}
    <span class="chev" use:icon={[place === id ? "chevron-up" : "chevron-down", 18]}></span>
  </button>
{/snippet}

{#snippet moveBtns(n: string, i: number, len: number, mv: (i: number, d: number) => void)}
  <button class="small ghost" disabled={i === 0} onclick={() => mv(i, -1)} aria-label="Move {n} earlier">Earlier</button>
  <button class="small ghost" disabled={i === len - 1} onclick={() => mv(i, 1)} aria-label="Move {n} later">Later</button>
{/snippet}

{#if part === "buttons"}
  <!-- 0.46.0 (his note: confusing what changes what, and where): each place opens on a picture of the screen with it lit; the picture follows every change -->
  <p class="muted intro">Pick a place: a picture shows where it is on the screen and changes as you do. Tap a button to change it, hold ⋮⋮ to move it.</p>

  <div class="place" class:open={place === "toolbar"}>
    {@render head("toolbar", "Folders toolbar", `${items.filter((x) => x.on).length} buttons ${(settings.filesBar ?? "top") === "top" ? "above" : "beside"} the list in Folders`, items.filter((x) => x.on).map((x) => x.id), (id) => info(id).icon)}
    {#if place === "toolbar"}
      <!-- 0.45.2 / 0.45.3 (his notes): one toolbar, always the one arranged here; on top, or a column on either side -->
      <div class="pbody">
        <PlaceMock device={isPhone ? "phone" : "laptop"} spot="files" side={settings.filesBar ?? "top"} rows={rows.map((r) => r.map((b) => info(b.id).icon))} hl={row ? info(row).icon : null} />
        <p class="lab">Where it sits</p>
        <div class="row" role="radiogroup" aria-label="Where the Folders toolbar sits">
          {#each [["top", "On top"], ["left", "Left side"], ["right", "Right side"]] as [v, label] (v)}
            <button class="pill" role="radio" aria-checked={(settings.filesBar ?? "top") === v} onclick={() => { settings.filesBar = v as "top" | "left" | "right"; saveSettings(); }}>{label}</button>
          {/each}
        </div>
      </div>
      <div class="pbody">
        <button class="arrange" onclick={() => (arranging = true)}><span use:icon={["square-mouse-pointer", 20]}></span>Arrange the toolbar and View…</button>
        <p class="muted">Each button, its size and rows:</p>
        <SortList label="Folders toolbar" ids={items.map((x) => x.id)} name={(id) => info(id).label} ico={(id) => info(id).icon}
          dim={(id) => !items.find((x) => x.id === id)?.on}
          note={(id) => { const x = items.find((y) => y.id === id); return !x?.on ? (org.IN_VIEW.includes(id) && !x?.hide ? "In View" : "Hidden") : x.nl ? "New row" : ""; }}
          bind:open={row} onmove={(id, to) => save(moveTo(items, items.findIndex((x) => x.id === id), to))}>
          {#snippet edit(id, i)}
            {@const it = items[i]}
            <Toggle label="On the toolbar" checked={it.on} onchange={(v) => patch(i, { on: v, hide: undefined })} />
            <div class="sizes" role="radiogroup" aria-label="Size of {info(id).label}">
              {#each [["s", "Small"], ["m", "Medium"], ["l", "Big"]] as [v, l] (v)}
                <button class="pill" role="radio" aria-checked={it.size === v} onclick={() => patch(i, { size: v as "s" })}>{l}</button>
              {/each}
            </div>
            {#if i > 0}<Toggle label="Starts a new row" checked={!!it.nl} onchange={(v) => patch(i, { nl: v ? true : undefined })} />{/if}
          {/snippet}
        </SortList>
        <button class="link" onclick={usual}>Back to the usual toolbar</button>
      </div>
    {/if}
  </div>

  {#each [["laptop", "Laptop top bar"], ["phone", "Phone note header"]] as [where, title] (where)}
    {@const w = where as "laptop" | "phone"}
    {@const ids = iface.data.header[w]}
    <div class="place" class:open={place === w}>
      {@render head(w, title, ids.length ? `${ids.length} of ${HEADER_MAX[w]} ${w === "laptop" ? "beside ⚙ and ⋮" : "beside the tab count"}` : "None yet", ids, cmdIcon)}
      {#if place === w}
        <div class="pbody">
          <PlaceMock device={w} spot={w === "laptop" ? "topbar" : "header"} rows={[ids.map(cmdIcon)]} hl={row ? cmdIcon(row) : null} />
          <SortList label={title} {ids} name={cmdName} ico={cmdIcon} bind:open={row} onmove={(id, to) => iface.setHeader(w, moveTo(ids, ids.indexOf(id), to))}>
            {#snippet edit(id, i)}
              <div class="row">
                {@render moveBtns(cmdName(id), i, ids.length, (i, d) => moveHeader(w, i, d))}
                <button class="small ghost" onclick={() => iface.setHeader(w, ids.filter((x) => x !== id))} aria-label="Remove {cmdName(id)}">Remove</button>
              </div>
            {/snippet}
          </SortList>
          {#if ids.length < HEADER_MAX[w]}
            <div class="add"><Pick action lead="plus" placeholder="Add a button" label="Add a button to the {w === 'laptop' ? 'laptop’s top bar' : 'phone’s header'}" options={withIcon.filter((c) => !ids.includes(c.id)).map((c) => [c.id, c.name, c.group, c.icon])} onpick={(v) => addHeader(w, v)} /></div>
          {/if}
        </div>
      {/if}
    </div>
  {/each}

  <div class="place" class:open={place === "keyboard"}>
    {@render head("keyboard", "Keyboard toolbar", "On the phone, above the keyboard while you type", iface.data.keyboard, cmdIcon)}
    {#if place === "keyboard"}
      <div class="pbody">
        <PlaceMock device="phone" spot="keyboard" rows={[iface.data.keyboard.map(cmdIcon)]} hl={row ? cmdIcon(row) : null} />
        <SortList label="Keyboard toolbar" ids={iface.data.keyboard} name={cmdName} ico={cmdIcon} bind:open={row} onmove={(id, to) => iface.setKeyboard(moveTo(iface.data.keyboard, iface.data.keyboard.indexOf(id), to))}>
          {#snippet edit(id, i)}
            <div class="row">
              {@render moveBtns(cmdName(id), i, iface.data.keyboard.length, moveKey)}
              <button class="small ghost" onclick={() => iface.setKeyboard(iface.data.keyboard.filter((x) => x !== id))} aria-label="Remove {cmdName(id)}">Remove</button>
            </div>
          {/snippet}
        </SortList>
        <div class="add"><Pick action lead="plus" placeholder="Add a button" label="Add a button to the keyboard toolbar" options={forKeyboard.filter((c) => !iface.data.keyboard.includes(c.id)).map((c) => [c.id, c.name, c.group, c.icon])} onpick={(v) => iface.setKeyboard([...iface.data.keyboard, v])} /></div>
        {#if !usualKeys}<button class="link" onclick={() => iface.setKeyboard([...KEYBOARD_DEFAULT])}>Back to the usual keyboard toolbar</button>{/if}
      </div>
    {/if}
  </div>
{:else}
  <p class="muted intro">The names in the Screen row at the top of the phone, for a note and for each stage of a work. The picture shows the row as it will look.</p>
  {#each ROWS as [m, title] (m)}
    {@const ids = rowOf(m)}
    <div class="place" class:open={place === m}>
      <button class="phead" aria-expanded={place === m} onclick={() => openPlace(m)} data-place={m}>
        <span class="ptext"><span class="ptitle">{title}</span><span class="phint">{ids.map((x) => SCREEN_NAMES[x] ?? x).join(" · ")}</span></span>
        <span class="chev" use:icon={[place === m ? "chevron-up" : "chevron-down", 18]}></span>
      </button>
      {#if place === m}
        <div class="pbody">
          <PlaceMock device="phone" spot="screens" names={ids.map((x) => SCREEN_NAMES[x] ?? x)} hlName={row ? (SCREEN_NAMES[row] ?? row) : null} />
          <SortList label="Screens of {title.toLowerCase()}" {ids} name={(x) => SCREEN_NAMES[x] ?? x} bind:open={row} onmove={(id, to) => setRow(m, moveTo(ids, ids.indexOf(id), to))}>
            {#snippet edit(id, i)}
              <div class="row">{@render moveBtns(SCREEN_NAMES[id] ?? id, i, ids.length, (i, d) => setRow(m, moveTo(ids, i, i + d)))}</div>
            {/snippet}
          </SortList>
        </div>
      {/if}
    </div>
  {/each}
  {#if !usualRows}
    <button class="link" onclick={() => { set("noteRow", [...NOTE_ROW]); settings.modeRows = structuredClone(MODE_ROWS); saveSettings(); }}>Back to the usual order</button>
  {/if}
{/if}

{#if arranging}<ArrangeToolbar {items} onchange={(n) => (save(n), organizer.rev++)} onclose={() => (arranging = false)} />{/if}

<style>
  .arrange {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 48px;
    padding: 0 14px;
    margin-bottom: 8px;
    border: 0;
    border-radius: var(--radius, 10px);
    background: var(--accent-soft);
    color: var(--accent-ink);
    font: inherit;
    font-weight: 600;
  }
  .intro {
    margin: 4px 0 12px;
    font-size: 13px;
  }
  .small {
    font-size: 12px;
  }
  .place {
    border-radius: 12px;
    margin-bottom: 6px;
    background: color-mix(in srgb, var(--text) 4%, transparent);
  }
  .phead {
    width: 100%;
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 58px;
    padding: 8px 12px 8px 14px;
    border: 0;
    background: transparent;
    color: var(--text);
    font: inherit;
    text-align: left;
  }
  .ptext {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .ptitle {
    font-size: 15px;
    font-weight: 600;
  }
  .phint {
    font-size: 12.5px;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .strip {
    flex: none;
    display: flex;
    gap: 6px;
    max-width: 40%;
    overflow: hidden;
    mask-image: linear-gradient(to right, #000 75%, transparent);
    color: var(--muted);
  }
  .chev {
    flex: none;
    display: flex;
    color: var(--muted);
  }
  .pbody {
    padding: 0 6px 10px;
  }
  .preview {
    border-radius: 10px;
    padding: 6px 8px;
    background: var(--bg);
    margin: 0 0 8px 8px;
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
    flex: 1 1 32px;
    min-width: 0;
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--muted);
  }
  .tbtn.size-m {
    flex: 1.6 1 56px;
  }
  .tbtn.size-l {
    flex: 2.2 1 84px;
  }
  .tbtn :global(svg) {
    max-width: 100%;
  }
  .sizes {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
    margin: 2px 0 4px;
  }
  .row {
    display: flex;
    gap: 6px;
    flex-wrap: wrap;
  }
  .add {
    margin: 8px 0 0;
  }
  .link {
    display: block;
    margin: 8px 0 0 10px;
    padding: 4px;
    border: 0;
    background: transparent;
    color: var(--muted);
    font: inherit;
    font-size: 13px;
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
