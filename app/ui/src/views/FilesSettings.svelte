<script lang="ts">
  // Settings › Files and tags: File Organizer's settings pages, on the plugin's own data (`_organizer/`), so what he
  // changes here Obsidian shows too. What a row shows, the order folders follow, what counts as modified, the tags
  // (a tree: names, colours, one inside another) and the tabs above the list (his views, Search, Submissions).
  import { org } from "@wb/core";
  import { organizer } from "../state/organizer.svelte";
  import { settings, saveSettings, type RowInfo } from "../state/settings.svelte";
  import RuleBuilder, { type Rule } from "../kit/RuleBuilder.svelte";
  import { icon } from "../kit/icon";

  const store = $derived.by(() => {
    void organizer.rev;
    return organizer.store;
  });
  const rev = () => organizer.rev;

  const ROW: [keyof RowInfo, string][] = [
    ["tags", "Tag pills beside the name"],
    ["star", "The ★ of starred items"],
    ["note", "In Recent: when, and in which folder"],
    ["folder", "The folder, in filtered lists and under Starred"],
    ["modified", "When a note was last changed"],
    ["wrap", "Long names and pills wrap onto more lines (off: cut with …)"],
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
  const tree = $derived.by(() => {
    void rev();
    return store?.tagTree() ?? [];
  });
  let newTag = $state("");
  function addTag() {
    if (newTag.trim() && store?.createTag(newTag.trim())) newTag = "";
  }
  function setCat(c: org.Category, patch: Partial<org.Category>) {
    Object.assign(c, patch);
    for (const k of Object.keys(patch) as (keyof org.Category)[]) if (patch[k] === undefined) delete c[k];
    void store?.saveCategories();
  }
  function siblings(c: org.Category) {
    return store!.childrenOf(c.parent ?? null);
  }
  function up(c: org.Category, d: number) {
    const sib = siblings(c);
    const i = sib.indexOf(c);
    if (i + d < 0 || i + d >= sib.length) return;
    store!.moveTag(c.id, c.parent ?? null, d < 0 ? i - 1 : i + 1);
  }
  function indent(c: org.Category) {
    const sib = siblings(c);
    const prev = sib[sib.indexOf(c) - 1];
    if (prev) store!.moveTag(c.id, prev.id, store!.childrenOf(prev.id).length);
  }
  function outdent(c: org.Category) {
    const p = c.parent ? store!.category(c.parent) : null;
    if (!p) return;
    const sib = siblings(p);
    store!.moveTag(c.id, p.parent ?? null, sib.indexOf(p) + 1);
  }
  let confirmDelete: string | null = $state(null);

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
{:else}
  <p class="label-small">What a row shows</p>
  {#each ROW as [k, label] (k)}
    <label class="check"><input type="checkbox" checked={settings.fo.rowInfo[k]} onchange={(e) => setRow(k, e.currentTarget.checked)} /> {label}</label>
  {/each}
  <label class="check"><input type="checkbox" checked={settings.fo.sortLabels} onchange={(e) => setFo("sortLabels", e.currentTarget.checked)} /> A label beside folders that sort themselves (“Edited ↓”)</label>
  <label class="check"><input type="checkbox" checked={settings.fo.tabNames} onchange={(e) => setFo("tabNames", e.currentTarget.checked)} /> Names under the tabs above the list (when they fit whole)</label>
  <p class="muted">How far each folder level is indented.</p>
  <div class="row"><input type="range" min="8" max="32" step="1" value={settings.fo.indent} oninput={(e) => setFo("indent", Number(e.currentTarget.value))} aria-label="Indent" /> <span class="num">{settings.fo.indent} px</span></div>

  <p class="label-small">The order of folders</p>
  <p class="muted">Folders you have not sorted follow this. Your own order is kept either way, so switching back brings it back.</p>
  <div class="row">
    <button class="pill" aria-pressed={store.globalSort === "custom"} onclick={() => store!.setGlobalSort("custom")}>Your own order</button>
    <button class="pill" aria-pressed={store.globalSort === "obsidian"} onclick={() => store!.setGlobalSort("obsidian")}>A to Z, as Obsidian</button>
  </div>

  <p class="label-small">What counts as modified</p>
  <p class="muted">For sorting by “Modified” and the Edited ↓ label: what you do to a note that makes it count as changed, on any of your devices.</p>
  <RuleBuilder kinds={org.KINDS} rules={settings.fo.modifiedRules} onchange={setRules} empty="Nothing chosen: editing counts." />

  <p class="label-small">Tags</p>
  <p class="muted">Give tags to notes and folders from their menu (Appearance…). Here: names, colours, and which tag sits inside another. Changes show at once in the list, and in Obsidian.</p>
  <div class="tags">
    {#each tree as t (t.cat.id)}
      {@const c = t.cat}
      <div class="tag row" style="padding-left:{t.depth * 18}px">
        <input type="color" value={c.color || "#8a8f98"} oninput={(e) => setCat(c, { color: e.currentTarget.value })} aria-label="Colour of {c.name}" class:nocolor={!c.color} />
        <input type="text" class="grow" value={c.name} onchange={(e) => e.currentTarget.value.trim() && setCat(c, { name: e.currentTarget.value.trim() })} aria-label="Name of the tag" />
        <button class="mini" onclick={() => up(c, -1)} aria-label="Up" title="Up"><span use:icon={"arrow-up"}></span></button>
        <button class="mini" onclick={() => up(c, 1)} aria-label="Down" title="Down"><span use:icon={"arrow-down"}></span></button>
        <button class="mini" onclick={() => indent(c)} aria-label="Inside the tag above" title="Inside the tag above"><span use:icon={"indent-increase"}></span></button>
        <button class="mini" onclick={() => outdent(c)} disabled={!c.parent} aria-label="One level out" title="One level out"><span use:icon={"indent-decrease"}></span></button>
        <button class="mini" onclick={() => setCat(c, { color: "" })} disabled={!c.color} aria-label="No colour" title="No colour"><span use:icon={"droplet-off"}></span></button>
        {#if confirmDelete === c.id}
          <button class="mini danger" onclick={() => ((confirmDelete = null), store!.deleteTag(c.id))}>Delete</button>
        {:else}
          <button class="mini" onclick={() => (confirmDelete = c.id)} aria-label="Delete {c.name}" title="Delete (items lose it, the tags inside move up)"><span use:icon={"trash-2"}></span></button>
        {/if}
      </div>
      <div class="tagopts row" style="padding-left:{t.depth * 18 + 40}px">
        <label><input type="checkbox" checked={c.bar !== false} onchange={(e) => setCat(c, { bar: e.currentTarget.checked ? undefined : false })} /> Bar</label>
        <label><input type="checkbox" checked={c.colorText !== false} onchange={(e) => setCat(c, { colorText: e.currentTarget.checked ? undefined : false })} /> Coloured name</label>
        <label>Background <input type="range" min="0" max="60" value={c.bgOpacity ?? 0} oninput={(e) => setCat(c, { bgOpacity: Number(e.currentTarget.value) || undefined })} aria-label="Background of {c.name}" /></label>
        <label>Folders pass it
          <select value={c.extend ?? "none"} onchange={(e) => setCat(c, { extend: e.currentTarget.value === "none" ? undefined : (e.currentTarget.value as "direct") })}>
            <option value="none">to nothing</option>
            <option value="direct">to what is directly inside</option>
            <option value="all">to everything inside</option>
          </select>
        </label>
      </div>
    {:else}
      <p class="muted">No tags yet.</p>
    {/each}
  </div>
  <div class="row add">
    <input type="text" class="grow" bind:value={newTag} placeholder="New tag (Status/Draft makes one inside another)" onkeydown={(e) => e.key === "Enter" && addTag()} aria-label="New tag" />
    <button onclick={addTag} disabled={!newTag.trim()}>Add</button>
  </div>

  <p class="label-small">The tabs above the list</p>
  <p class="muted">Files, your views (lists of chosen folders, with their own filter), Search and Submissions, in this order. A view's tab opens its folders; Recent, Trash and Archive always follow.</p>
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
          <label>Colour <input type="color" value={v.color || "#8a8f98"} oninput={(e) => setView(v, { color: e.currentTarget.value })} /> <button class="small" onclick={() => setView(v, { color: undefined })}>None</button></label>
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
  .tag,
  .vrow {
    gap: 4px;
    flex-wrap: nowrap;
    min-height: 38px;
  }
  .tag input[type="text"] {
    height: 32px;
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
  input[type="color"].nocolor {
    opacity: 0.35;
  }
  .tagopts {
    gap: 12px;
    flex-wrap: wrap;
    font-size: 12.5px;
    color: var(--muted);
    padding-bottom: 6px;
  }
  .tagopts label {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .tagopts input[type="range"] {
    width: 80px;
  }
  .tagopts select {
    height: 28px;
    font: inherit;
    font-size: 12.5px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--paper);
    color: var(--text);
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
</style>
