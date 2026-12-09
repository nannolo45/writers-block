<script lang="ts">
  // Settings › Files and tags: File Organizer's settings pages, on the plugin's own data (`_organizer/`), so what he
  // changes here Obsidian shows too. What a row shows, the order folders follow, what counts as modified, the tags
  // (a tree: names, colours, one inside another) and the tabs above the list (his views, Search, Submissions).
  import { org } from "@wb/core";
  import { organizer } from "../state/organizer.svelte";
  import { settings, saveSettings, type RowInfo } from "../state/settings.svelte";
  import RuleBuilder, { type Rule } from "../kit/RuleBuilder.svelte";
  import { icon } from "../kit/icon";
  import { works } from "../state/works.svelte";
  import { works as W } from "@wb/core";
  import { LOOKS, lookPalette, nextPaletteColour } from "../kit/looks";
  import Toggle from "../kit/Toggle.svelte";
  import Appearance from "./Appearance.svelte";

  /** Which part of Settings › Files and works shows here (each is a tab there, 0.24). */
  let { part }: { part: "list" | "tags" | "views" } = $props();

  const store = $derived.by(() => {
    void organizer.rev;
    return organizer.store;
  });
  const rev = () => organizer.rev;

  // 0.27: the first three show, the rest are under More
  const ROW: [keyof RowInfo, string, string][] = [
    ["tags", "Tag pills", "Beside the name"],
    ["star", "Stars", "The ★ of starred items"],
    ["modified", "When last changed", ""],
    ["note", "In Recent: when and where", ""],
    ["folder", "The folder", "In filtered lists and Starred"],
    ["wrap", "Long names wrap", "Off: cut with …"],
  ];
  function setRow(k: keyof RowInfo, v: boolean) {
    settings.fo.rowInfo[k] = v;
    settings.fo = { ...settings.fo };
    saveSettings();
  }
  function setFo<K extends keyof typeof settings.fo>(k: K, v: (typeof settings.fo)[K]) {
    settings.fo[k] = v;
    settings.fo = { ...settings.fo };
    saveSettings();
  }
  function setRules(r: Rule[]) {
    setFo("modifiedRules", r.map((x) => ({ kind: x.kind as "edit", join: x.join })));
    organizer.rulesChanged();
  }

  // ── tags ──────────────────────────────────────────────────────────────────────────────────────────────────
  // 0.26.2: each row shows a copy of its tag taken now, so a colour picked shows at once (the tags themselves are
  // plain objects, changed in place, which the page would not see)
  let tagTick = $state(0);
  let confirmOwn = $state(false);
  let moreCols = $state(false);
  // 0.26.2: a folder's tag passes to everything inside unless he says otherwise (here for all tags, or per tag)
  const PASS: Record<string, string> = { all: "everything inside", direct: "what is directly inside", none: "nothing" };
  function setPass(v: "all" | "direct" | "none") {
    settings.fo = { ...settings.fo, tagsPass: v };
    saveSettings();
    if (store) {
      store.defaultExtend = v;
      organizer.rev++; // the list redraws
    }
  }
  const ownColoured = $derived((void rev(), store?.ownColoured() ?? []));
  const lookOf = (p: string) => (void rev(), store?.look(p) ?? {});
  let colouring: string[] | null = $state(null);
  // 0.27.1: every folder (and, when searching, every note) right here, painted as the list paints it
  let find = $state("");
  let opened = $state(new Set<string>());
  function toggleOpen(p: string) {
    const n = new Set(opened);
    if (n.has(p)) n.delete(p);
    else n.add(p);
    opened = n;
  }
  const effOf = (p: string) => (void rev(), store?.effective(p) ?? ({} as Partial<org.Effective>));
  const orgRows = $derived.by(() => {
    void rev();
    if (!store) return [];
    const tree = organizer.tree();
    const out: { path: string; name: string; folder: boolean; depth: number; parent: string }[] = [];
    const q = find.trim().toLowerCase();
    const hidden = (n: org.Node) => n.name.startsWith(".") || n.name.startsWith("_");
    const nameOf = (n: org.Node) => (n.folder ? n.name : n.name.replace(/\.md$/i, ""));
    const walk = (n: org.Node, depth: number) => {
      for (const c of store!.ordered(n)) {
        if (hidden(c)) continue;
        if (q) {
          if (nameOf(c).toLowerCase().includes(q) && out.length < 30) out.push({ path: c.path, name: nameOf(c), folder: c.folder, depth: 0, parent: c.path.includes("/") ? c.path.slice(0, c.path.lastIndexOf("/")) : "" });
          if (c.folder) walk(c, depth + 1);
        } else if (c.folder) {
          out.push({ path: c.path, name: nameOf(c), folder: true, depth, parent: "" });
          if (opened.has(c.path)) walk(c, depth + 1);
        } else if (depth > 0) out.push({ path: c.path, name: nameOf(c), folder: false, depth, parent: "" });
      }
    };
    walk(tree.root, 0);
    return out;
  });
  const tree = $derived.by(() => {
    void rev();
    void tagTick;
    return (store?.tagTree() ?? []).map((t) => ({ ...t, cat: { ...t.cat } }));
  });
  let newTag = $state("");
  function addTag() {
    const c = newTag.trim() ? store?.createTag(newTag.trim()) : null;
    if (!c) return;
    // 0.26.1: a new tag takes the next colour of the look's palette
    if (!c.color) setCat(c, { color: nextPaletteColour(settings.look, store!.categories.map((x) => x.color || "")) });
    newTag = "";
  }
  function setCat(shown: org.Category, patch: Partial<org.Category>) {
    const c = store?.category(shown.id) ?? shown;
    Object.assign(c, patch);
    for (const k of Object.keys(patch) as (keyof org.Category)[]) if (patch[k] === undefined) delete c[k];
    tagTick++;
    void store?.saveCategories();
  }
  function siblings(c: org.Category) {
    return store!.childrenOf(c.parent ?? null);
  }
  function up(c: org.Category, d: number) {
    const sib = siblings(c);
    const i = sib.findIndex((x) => x.id === c.id);
    if (i + d < 0 || i + d >= sib.length) return;
    store!.moveTag(c.id, c.parent ?? null, d < 0 ? i - 1 : i + 1);
  }
  function indent(c: org.Category) {
    const sib = siblings(c);
    const prev = sib[sib.findIndex((x) => x.id === c.id) - 1];
    if (prev) store!.moveTag(c.id, prev.id, store!.childrenOf(prev.id).length);
  }
  function outdent(c: org.Category) {
    const p = c.parent ? store!.category(c.parent) : null;
    if (!p) return;
    const sib = siblings(p);
    store!.moveTag(c.id, p.parent ?? null, sib.findIndex((x) => x.id === p.id) + 1);
  }
  let confirmDelete: string | null = $state(null);
  /** The tag open for editing (one at a time, so the list stays short). */
  let editing: string | null = $state(null);
  // What a tag is: a plain tag, or a genre tag that makes works (decision 13), chosen with the tag itself (0.24).
  const kindOf = (c: org.Category) => {
    void works.rev;
    return works.store ? works.store.kindOfTag(c.id, c.name) : W.guessKind(c.name);
  };
  const KIND_LABEL: Record<string, string> = Object.fromEntries(W.KINDS.filter((k) => k.id !== "notes").map((k) => [k.id, k.plural]));
  // 0.26.1: the look's own six colours first, then the others
  const OTHER_SWATCHES = ["#e5484d", "#f76b15", "#e0a030", "#30a46c", "#12a594", "#0090ff", "#3e63dd", "#8e4ec6", "#d6409f", "#8a8f98"];
  const lookPal = $derived(lookPalette(settings.look));
  const lookName = $derived(LOOKS.find((l) => l.id === settings.look)?.name ?? "Classic");
  const SWATCHES = $derived(OTHER_SWATCHES.filter((c) => !lookPal.some(([, p]) => p.toLowerCase() === c)));
  /** How a tag looks in the file list, as the list draws it (bar, coloured name, background). */
  function preview(c: org.Category) {
    const col = c.color || "";
    return {
      bar: col && c.bar !== false ? col : "",
      name: col && c.colorText !== false ? col : "",
      bg: col && c.bgOpacity ? `color-mix(in srgb, ${col} ${c.bgOpacity}%, transparent)` : "",
    };
  }

  // ── the tabs above the list ───────────────────────────────────────────────────────────────────────────────
  const OTHERS: Record<string, [string, string]> = { "type:search": ["Search", "search"], "type:submissions-view": ["Submissions", "send"], "type:plan-view": ["Plan", "map"] };
  const tabs = $derived.by(() => {
    void rev();
    if (!store) return [];
    return store.tabIds(Object.keys(OTHERS)).map((id) => {
      if (id === "main") return { id, name: "Files", icon: "folder", view: null as org.ViewDef | null };
      if (OTHERS[id]) return { id, name: OTHERS[id][0], icon: OTHERS[id][1], view: null };
      const v = store.views.find((x) => x.id === id)!;
      return { id, name: v?.name ?? id, icon: v?.icon ?? "filter", view: v ?? null };
    });
  });
  const allFolders = $derived.by(() => {
    void rev();
    const out: string[] = [];
    const walk = (n: org.Node) => n.children.forEach((c) => c.folder && (out.push(c.path), walk(c)));
    walk(organizer.tree().root);
    return out;
  });
  function setView(v: org.ViewDef, patch: Partial<org.ViewDef>) {
    Object.assign(v, patch);
    void store?.saveCategories();
  }
  function newView() {
    if (!store) return;
    store.views.push({ id: "v" + Date.now().toString(36), name: "New view", icon: "folder", roots: [] });
    void store.saveCategories();
  }
  function deleteView(id: string) {
    if (!store) return;
    store.views = store.views.filter((v) => v.id !== id);
    store.layout.order = store.layout.order.filter((x) => x !== id);
    void store.saveCategories();
  }
  let openView: string | null = $state(null);
  const ICONS = ["folder", "book-open", "feather", "pen-line", "scroll-text", "notebook", "library", "graduation-cap", "lightbulb", "star", "heart", "bookmark", "filter", "clock", "inbox", "archive"];
</script>

{#if !store}
  <p class="muted">Open a vault first.</p>
{:else if part === "list"}
  <p class="muted intro">File Organizer: how folders and notes look in the list. Obsidian shows the same.</p>
  <p class="lab">Folders and notes</p>
  <input class="ofind" type="search" bind:value={find} placeholder="Find a folder or note…" aria-label="Find a folder or note" />
  <div class="owned" role="tree" aria-label="Folders and notes">
    {#each orgRows as r (r.path)}
      {@const e = effOf(r.path)}
      <div class="orow" style="padding-left:{r.depth * 16}px">
        {#if r.folder && !find.trim()}
          <button class="ochev" onclick={() => toggleOpen(r.path)} aria-label="{opened.has(r.path) ? 'Close' : 'Open'} {r.name}" aria-expanded={opened.has(r.path)}><span use:icon={[opened.has(r.path) ? "chevron-down" : "chevron-right", 14]}></span></button>
        {:else}<span class="ochev"></span>{/if}
        <button class="ownrow" style="background:{e.bg ?? 'transparent'}" onclick={() => (colouring = [r.path])} title="Its colours, bar, background, icon">
          <span class="obar" style="background:{e.bar && e.accent ? e.accent : 'transparent'}"></span>
          <span class="oico" style="color:{e.text ?? e.accent ?? 'var(--muted)'}" use:icon={[r.folder ? "folder" : "file-text", 16]}></span>
          <span class="oname" class:ofolder={r.folder} style="color:{e.text ?? 'inherit'}">{r.name}</span>
          {#if ownColoured.includes(r.path)}<span class="opath">own colours</span>{:else if find.trim() && r.parent}<span class="opath">{r.parent}</span>{/if}
        </button>
      </div>
    {:else}
      <p class="muted small">Nothing found.</p>
    {/each}
  </div>
  <p class="muted small">Tap one to set its colour, bar, background and icon. Its tags colour it too.</p>
  {#if ownColoured.length}
    {#if confirmOwn}
      <div class="row"><button class="small primary" onclick={() => { store!.letTagsColour(ownColoured); confirmOwn = false; }}>Take away their own colours</button><button class="small" onclick={() => (confirmOwn = false)}>Cancel</button></div>
    {:else}
      <button class="linkbtn" onclick={() => (confirmOwn = true)}>{ownColoured.length} with own colours: let their tags colour them instead…</button>
    {/if}
  {/if}

  <p class="lab">Rows show</p>
  {#each ROW.slice(0, 3) as [k, label, hint] (k)}
    <Toggle {label} {hint} checked={settings.fo.rowInfo[k]} onchange={(v) => setRow(k, v)} />
  {/each}
  <p class="lab">Folders are in</p>
  <div class="row">
    <button class="pill" aria-pressed={store.globalSort === "custom"} onclick={() => store!.setGlobalSort("custom")}>Your own order</button>
    <button class="pill" aria-pressed={store.globalSort === "obsidian"} onclick={() => store!.setGlobalSort("obsidian")}>A to Z</button>
  </div>

  <details class="tmore">
    <summary>More</summary>
    {#each ROW.slice(3) as [k, label, hint] (k)}
      <Toggle {label} {hint} checked={settings.fo.rowInfo[k]} onchange={(v) => setRow(k, v)} />
    {/each}
    <Toggle label="“Edited ↓” beside self-sorting folders" checked={settings.fo.sortLabels} onchange={(v) => setFo("sortLabels", v)} />
    <div class="row"><span class="grow">Indent</span><input type="range" min="8" max="32" step="1" value={settings.fo.indent} oninput={(e) => setFo("indent", Number(e.currentTarget.value))} aria-label="Indent" /> <span class="num">{settings.fo.indent} px</span></div>
    <label class="field passall"><span>A folder’s tag colours</span>
      <select onchange={(e) => setPass(e.currentTarget.value as "all" | "direct" | "none")} aria-label="What a folder's tag passes on">
        {#each Object.entries(PASS) as [v, label] (v)}<option value={v} selected={settings.fo.tagsPass === v}>{label}</option>{/each}
      </select>
    </label>
    <p class="lab">What counts as modified</p>
    <RuleBuilder kinds={org.KINDS} rules={settings.fo.modifiedRules} onchange={setRules} empty="Nothing chosen: editing counts." />
  </details>
  {#if colouring}<Appearance paths={colouring} onclose={() => (colouring = null)} />{/if}
{:else if part === "tags"}
  <p class="muted intro">Tap a tag to change it. Folders’ and notes’ own colours: Look › File Organizer.</p>
  <div class="tags">
    {#each tree as t (t.cat.id)}
      {@const c = t.cat}
      {@const pv = preview(c)}
      {@const kind = kindOf(c)}
      <button class="tagrow" class:open={editing === c.id} style="margin-left:{t.depth * 16}px; background:{pv.bg || 'transparent'}" onclick={() => ((editing = editing === c.id ? null : c.id), (confirmDelete = null))} aria-expanded={editing === c.id}>
        <span class="tbar" style="background:{pv.bar || 'transparent'}"></span>
        <span class="tdot" style="background:{c.color || 'transparent'}" class:none={!c.color}></span>
        <span class="tname" style="color:{pv.name || 'inherit'}">{c.name}</span>
        {#if kind}<span class="tkind">{KIND_LABEL[kind] ?? kind}</span>{/if}
        <span class="tchev" use:icon={[editing === c.id ? "chevron-up" : "chevron-down", 16]}></span>
      </button>
      {#if editing === c.id}
        <div class="tagedit" style="margin-left:{t.depth * 16}px">
          <input type="text" value={c.name} onchange={(e) => e.currentTarget.value.trim() && setCat(c, { name: e.currentTarget.value.trim() })} aria-label="Name of the tag" />
          <div class="swatches lookpal" role="radiogroup" aria-label="{lookName}'s colours for {c.name}">
            {#each lookPal as [pname, col] (col)}
              <button class="sw" role="radio" aria-checked={c.color?.toLowerCase() === col} style="background:{col}" onclick={() => setCat(c, { color: col })} aria-label="{pname} ({lookName})" title={pname}></button>
            {/each}
          </div>
          <div class="swatches" role="radiogroup" aria-label="Colour of {c.name}">
            <button class="sw none" role="radio" aria-checked={!c.color} onclick={() => setCat(c, { color: "" })} aria-label="No colour" title="No colour"><span use:icon={["ban", 14]}></span></button>
            {#if c.color && !lookPal.some(([, p]) => p.toLowerCase() === c.color.toLowerCase())}
              <span class="sw" role="radio" aria-checked="true" style="background:{c.color}" aria-label="Its own colour {c.color}" title="Its own colour"></span>
            {/if}
            {#if moreCols}
              {#each SWATCHES as col (col)}
                <button class="sw" role="radio" aria-checked={c.color?.toLowerCase() === col} style="background:{col}" onclick={() => setCat(c, { color: col })} aria-label="Colour {col}"></button>
              {/each}
              <label class="anycol">Any colour…<input type="color" value={c.color || "#8a8f98"} oninput={(e) => setCat(c, { color: e.currentTarget.value })} aria-label="Any colour" /></label>
            {:else}
              <button class="anycol" onclick={() => (moreCols = true)}>More colours</button>
            {/if}
          </div>
          <label class="field"><span>What it is</span>
            <select onchange={(e) => void works.store?.setTagKind(c.id, e.currentTarget.value || null)} aria-label="What “{c.name}” is">
              <option value="" selected={!kind}>Just a tag (sorts and colours)</option>
              {#each Object.entries(KIND_LABEL) as [id, label] (id)}<option value={id} selected={kind === id}>A genre tag: {label}</option>{/each}
            </select>
          </label>
          <details class="tmore">
            <summary>More</summary>
          {#if c.color}
            <div class="row opts">
              <label><input type="checkbox" checked={c.bar !== false} onchange={(e) => setCat(c, { bar: e.currentTarget.checked ? undefined : false })} /> Bar</label>
              <label><input type="checkbox" checked={c.colorText !== false} onchange={(e) => setCat(c, { colorText: e.currentTarget.checked ? undefined : false })} /> Coloured name</label>
              <label>Background <input type="range" min="0" max="60" value={c.bgOpacity ?? 0} oninput={(e) => setCat(c, { bgOpacity: Number(e.currentTarget.value) || undefined })} aria-label="Background of {c.name}" /></label>
            </div>
          {/if}
          <label class="field"><span>A folder with it colours</span>
            <select onchange={(e) => setCat(c, { extend: (e.currentTarget.value || undefined) as "all" | "direct" | "none" | undefined })}>
              <option value="" selected={!c.extend}>as all tags do ({PASS[settings.fo.tagsPass]})</option>
              <option value="all" selected={c.extend === "all"}>to everything inside</option>
              <option value="direct" selected={c.extend === "direct"}>to what is directly inside</option>
              <option value="none" selected={c.extend === "none"}>to nothing</option>
            </select>
          </label>
          </details>
          <div class="row tools">
            <button class="mini" onclick={() => up(c, -1)} aria-label="Up" title="Up"><span use:icon={"arrow-up"}></span></button>
            <button class="mini" onclick={() => up(c, 1)} aria-label="Down" title="Down"><span use:icon={"arrow-down"}></span></button>
            <button class="mini" onclick={() => indent(c)} aria-label="Inside the tag above" title="Inside the tag above"><span use:icon={"indent-increase"}></span></button>
            <button class="mini" onclick={() => outdent(c)} disabled={!c.parent} aria-label="One level out" title="One level out"><span use:icon={"indent-decrease"}></span></button>
            <span class="grow"></span>
            {#if confirmDelete === c.id}
              <button class="small danger" onclick={() => ((confirmDelete = null), (editing = null), store!.deleteTag(c.id))}>Delete “{c.name}”</button>
            {:else}
              <button class="mini" onclick={() => (confirmDelete = c.id)} aria-label="Delete {c.name}" title="Delete (items lose it, the tags inside move up)"><span use:icon={"trash-2"}></span></button>
            {/if}
          </div>
        </div>
      {/if}
    {:else}
      <p class="muted">No tags yet.</p>
    {/each}
  </div>
  <div class="row add">
    <input type="text" class="grow" bind:value={newTag} placeholder="New tag" onkeydown={(e) => e.key === "Enter" && addTag()} aria-label="New tag" />
    <button onclick={addTag} disabled={!newTag.trim()}>Add</button>
  </div>
  <p class="muted small">A genre tag makes works: short stories or poems from each note right inside a tagged folder, a novel or a collection from the tagged folder. Other tags only sort and colour.</p>
{:else}
  <p class="muted">The tabs of the file list, in this order. Recent, Trash and Archive always follow.</p>
  <div class="views">
    {#each tabs as t, i (t.id)}
      <div class="vrow row" class:hid={store.isTabHidden(t.id)}>
        <span class="vi" use:icon={t.icon}></span>
        <span class="grow">{t.name}</span>
        <button class="mini" disabled={i === 0} onclick={() => store!.moveTab(t.id, -1, Object.keys(OTHERS))} aria-label="Move {t.name} left" title="Earlier"><span use:icon={"arrow-up"}></span></button>
        <button class="mini" disabled={i === tabs.length - 1} onclick={() => store!.moveTab(t.id, 1, Object.keys(OTHERS))} aria-label="Move {t.name} right" title="Later"><span use:icon={"arrow-down"}></span></button>
        {#if t.view}
          <button class="mini" onclick={() => (openView = openView === t.id ? null : t.id)} aria-label="Edit {t.name}" title="Edit"><span use:icon={"pencil"}></span></button>
        {:else if t.id !== "main"}
          <button class="small" onclick={() => store!.setTabHidden(t.id, !store!.isTabHidden(t.id))}>{store.isTabHidden(t.id) ? "Show" : "Hide"}</button>
        {/if}
      </div>
      {#if t.view && openView === t.id}
        {@const v = t.view}
        <div class="vedit">
          <label>Name <input type="text" value={v.name} onchange={(e) => setView(v, { name: e.currentTarget.value.trim() || v.name })} /></label>
          <div class="icons">
            {#each ICONS as ic (ic)}<button class="mini" class:on={v.icon === ic} onclick={() => setView(v, { icon: ic })} aria-label={ic}><span use:icon={ic}></span></button>{/each}
          </div>
          <p class="muted">The folders it shows:</p>
          <div class="roots">
            {#each allFolders as f (f)}
              <label class="check"><input type="checkbox" checked={v.roots.includes(f)} onchange={(e) => setView(v, { roots: e.currentTarget.checked ? [...v.roots, f] : v.roots.filter((r) => r !== f) })} /> {f}</label>
            {/each}
          </div>
          <div class="row"><button class="danger" onclick={() => deleteView(v.id)}>Delete this view</button></div>
        </div>
      {/if}
    {/each}
  </div>
  <div class="row"><button onclick={newView}>+ New view</button></div>
{/if}

<style>
  .tagrow {
    height: auto;
    min-height: 44px;
    width: auto;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 6px 10px 6px 0;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    text-align: left;
    position: relative;
    font-weight: 600;
  }
  .tbar {
    width: 3px;
    align-self: stretch;
    border-radius: 2px;
    flex: none;
  }
  .tdot {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    flex: none;
  }
  .tdot.none {
    border: 1px dashed var(--muted);
  }
  .tname {
    flex: 1;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .tkind {
    font-size: 12px;
    font-weight: 500;
    color: var(--accent-2-ink, var(--muted));
    border: 1px solid var(--accent-2-soft, var(--line));
    border-radius: 999px;
    padding: 2px 8px;
    flex: none;
  }
  .tchev {
    display: flex;
    color: var(--muted);
  }
  .tagedit {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 10px 4px 14px 13px;
    border-bottom: 1px solid var(--line);
  }
  .tagedit input[type="text"] {
    width: 100%;
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
  }
  .swl {
    width: 64px;
    font-size: 12px;
    color: var(--muted);
  }
  .tmore > summary {
    cursor: pointer;
    min-height: 36px;
    display: flex;
    align-items: center;
    color: var(--accent-ink);
    font-size: 13px;
    font-weight: 600;
    list-style: none;
  }
  .tmore > summary::-webkit-details-marker {
    display: none;
  }
  .tmore > summary::after {
    content: "›";
    margin-left: 6px;
  }
  .tmore[open] > summary::after {
    transform: rotate(90deg);
  }
  .palrow {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin: 4px 0 12px;
  }
  .pal {
    width: 26px;
    height: 26px;
    border-radius: 50%;
  }
  .lookpal .sw {
    width: 34px;
    height: 34px;
  }
  .sw {
    width: 30px;
    height: 30px;
    min-width: 0;
    padding: 0;
    border-radius: 50%;
    border: 2px solid transparent;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .sw[aria-checked="true"] {
    box-shadow: 0 0 0 2px var(--bg), 0 0 0 4px var(--text);
  }
  .sw.none {
    border: 1px dashed var(--muted);
    background: transparent;
    color: var(--muted);
  }
  .anycol {
    position: relative;
    display: inline-flex;
    align-items: center;
    height: 30px;
    padding: 0 12px;
    border-radius: 999px;
    border: 1px dashed var(--line);
    background: transparent;
    color: var(--muted);
    font-size: 13px;
    cursor: pointer;
  }
  .anycol input {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
  }
  .sw {
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 25%, transparent);
  }
  .sw.custom {
    position: relative;
    overflow: hidden;
    background: conic-gradient(red, yellow, lime, cyan, blue, magenta, red);
  }
  .sw.custom input {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
    height: 100%;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 13px;
    color: var(--muted);
  }
  .field select {
    height: 38px;
    font: inherit;
    font-size: 14px;
    color: var(--text);
    background: var(--paper);
    border: 1px solid var(--line);
    border-radius: 8px;
    padding: 0 8px;
  }
  .opts {
    gap: 14px;
    flex-wrap: wrap;
    font-size: 13px;
  }
  .opts label {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .opts input[type="range"] {
    width: 90px;
  }
  .tools {
    gap: 2px;
  }
  details.more {
    margin-top: 14px;
  }
  details.more > summary {
    cursor: pointer;
    font-weight: 600;
    padding: 6px 0;
  }
  .label-small {
    margin: 16px 0 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
  }
  .num {
    font-variant-numeric: tabular-nums;
    color: var(--muted);
    font-size: 13px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .tags,
  .views {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .vrow {
    gap: 4px;
    flex-wrap: nowrap;
    min-height: 38px;
  }
  input[type="color"] {
    width: 32px;
    height: 28px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: transparent;
    flex: none;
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
  .mini:hover:not(:disabled),
  .mini.on {
    color: var(--text);
    background: var(--bg-2);
  }
  .mini:disabled {
    opacity: 0.3;
  }
  .danger {
    color: var(--bad);
  }
  .small {
    height: 28px;
    font-size: 12.5px;
  }
  .add {
    gap: 6px;
    margin-top: 6px;
    flex-wrap: nowrap;
  }
  .vi {
    display: flex;
    color: var(--muted);
    width: 22px;
  }
  .vrow.hid {
    opacity: 0.5;
  }
  .vedit {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px 10px 30px;
    background: var(--bg-2);
    border-radius: 10px;
    margin: 2px 0 6px;
  }
  .vedit label {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .icons {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
  }
  .roots {
    max-height: 220px;
    overflow-y: auto;
  }
  .intro {
    margin: 4px 0 8px;
    font-size: 13px;
  }
  .lab {
    margin: 16px 0 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
  }
  .owned {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .ofind {
    width: 100%;
    margin: 0 0 6px;
  }
  .orow {
    display: flex;
    align-items: center;
  }
  .ochev {
    flex: none;
    width: 28px;
    min-width: 0;
    height: 34px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .oico {
    display: flex;
    flex: none;
  }
  .oname.ofolder {
    font-weight: 650;
  }
  .ownrow {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 42px;
    padding: 0 10px 0 0;
    border: 0;
    border-radius: 8px;
    color: var(--text);
    font: inherit;
    text-align: left;
  }
  .obar {
    align-self: stretch;
    width: 4px;
    border-radius: 2px;
  }
  .oname {
    font-size: 15px;
    font-weight: 400;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .opath {
    flex: 1;
    min-width: 0;
    font-size: 12px;
    color: var(--muted);
    text-align: right;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .linkbtn {
    margin: 6px 0 0;
    padding: 4px 0;
    border: 0;
    background: transparent;
    color: var(--accent-ink, var(--accent));
    font: inherit;
    font-size: 13px;
  }
</style>
