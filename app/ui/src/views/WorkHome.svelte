<script lang="ts">
  // A work's home and its binder (APP_DESIGN, sections 5.1 and 5.6). The home: the title, one line of the premise,
  // Continue writing, progress (words against the work's goal, chapters by status), this week with a sprint, the
  // revision step, and its submissions. The binder: the work's notes, chapters in the plan's order, and the Bible's
  // entries by group (the Work tab on the laptop; on the phone the home and the binder are one screen).
  import { works as W, wordCount, story as SP } from "@wb/core";
  import { works, type Work } from "../state/works.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { planner } from "../story/controller.svelte";
  import { submissions } from "../state/submissions.svelte";
  import { icon } from "../kit/icon";
  import Dialog from "../kit/Dialog.svelte";
  import Week from "./Week.svelte";
  import CoverPicker from "./CoverPicker.svelte";
  import { picture } from "../kit/picture";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import { commands } from "../state/commands.svelte";

  let { work, part = "all", onopen = () => {} }: { work: Work; part?: "all" | "binder" | "home"; onopen?: (path: string) => void } = $props();

  const plan = $derived((void planner.plansTick, planner.all().find((p) => p.folder === work.path) ?? null));
  // The Bible folder has its own section (APP_DESIGN, section 5.4): novels always, other works once it exists.
  const bibleDir = $derived(W.bibleFolder(work));
  const bibleOn = $derived(!!bibleDir && (work.kind === "novel" || ws.entries.some((e) => e.path === bibleDir)));
  const notes = $derived((void ws.entries, works.notesOf(work).filter((n) => !bibleOn || (n.path !== bibleDir && !n.path.startsWith(bibleDir + "/")))));
  const GROUPS: Record<string, string> = { People: "People", Places: "Places", Things: "Things" };
  const entries = $derived.by(() => {
    if (!bibleOn || !bibleDir) return [] as { group: string; list: string[] }[];
    const by = new Map<string, string[]>();
    for (const e of ws.entries) {
      if (e.kind !== "file" || !e.path.startsWith(bibleDir + "/") || !e.path.toLowerCase().endsWith(".md")) continue;
      const rest = e.path.slice(bibleDir.length + 1);
      const group = rest.includes("/") ? rest.slice(0, rest.indexOf("/")) : "";
      by.set(group, [...(by.get(group) ?? []), e.path]);
    }
    const order = (g: string) => (g === "People" ? 0 : g === "Places" ? 1 : g === "Things" ? 2 : g ? 3 : 4);
    return [...by]
      .sort(([a], [b]) => order(a) - order(b) || a.localeCompare(b))
      .map(([group, list]) => ({ group, list: list.sort((a, b) => titleOf(a).localeCompare(titleOf(b))) }));
  });
  let bibleOpen = $state(true);
  async function newEntry() {
    if (!bibleDir) return;
    for (const dir of [bibleDir, `${bibleDir}/People`]) if (!ws.entries.some((e) => e.path === dir)) await ws.platform!.mkdir(dir).catch(() => {});
    const path = await ws.platform!.create(`${bibleDir}/People/New entry.md`, W.entryTemplate("New entry"));
    await ws.refresh();
    onopen(path);
  }
  const premise = $derived(plan?.premise.trim().split("\n")[0] ?? "");
  const goal = $derived(work.data?.goal ?? null);
  const step = $derived(plan?.revision.step ? (SP.STEPS[plan.revision.step]?.name ?? "") : "");
  const sent = $derived(submissions.list.filter((s) => s.piece === work.path || s.piece.startsWith(work.path + "/")));
  const next = $derived(works.mainNote(work));

  // Words and statuses: read once when the home opens and when its notes change.
  let words = $state<number | null>(null);
  let status: Record<string, number> = $state({});
  /** Each chapter's status and synopsis (its properties), for the binder. */
  let meta: Record<string, { status: string; synopsis: string }> = $state({});
  let recount = $state(0);
  $effect(() => {
    void works.metaTick;
    void recount;
    const paths = work.folder ? notes.filter((n) => !n.folder).map((n) => n.path) : [work.path];
    void count(paths.slice(0, 400));
  });
  // A chapter changed elsewhere (Obsidian, a sync, its editor): read again a moment later.
  let recountTimer: ReturnType<typeof setTimeout> | null = null;
  $effect(() => ws.follow((c) => {
    if (c.type !== "modified" || !(c.path === work.path || c.path.startsWith(work.path + "/"))) return;
    if (recountTimer) clearTimeout(recountTimer);
    recountTimer = setTimeout(() => recount++, 1500);
  }));
  async function count(paths: string[]) {
    const p = ws.platform;
    if (!p) return;
    let n = 0;
    const st: Record<string, number> = {};
    const mt: Record<string, { status: string; synopsis: string }> = {};
    for (const path of paths) {
      const t = (await p.read(path).catch(() => null)) ?? "";
      n += wordCount(t);
      const one = { status: W.statusOf(t), synopsis: W.synopsisOf(t) };
      mt[path] = one;
      if (one.status) {
        const name = W.statusInfo(one.status).name;
        st[name] = (st[name] ?? 0) + 1;
      }
    }
    words = n;
    status = st;
    meta = mt;
  }

  let choosingCover = $state(false);
  let goalDraft: { words: string; date: string } | null = $state(null);
  async function saveGoal() {
    if (!goalDraft) return;
    const n = Math.round(Number(goalDraft.words));
    await works.setGoal(work, n > 0 ? n : null, goalDraft.date || null);
    goalDraft = null;
  }
  async function newChapter() {
    const p = ws.platform;
    if (!p || !work.folder) return;
    const path = await ws.newNote(work.path);
    onopen(path);
  }
  // ── a chapter's status and synopsis ──
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);
  let synopsisDraft: { path: string; text: string } | null = $state(null);
  function statusMenu(e: MouseEvent, path: string) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const now = W.statusInfo(meta[path]?.status ?? "").id;
    menu = {
      title: titleOf(path),
      x: r.left,
      y: r.bottom + 4,
      items: [
        ...W.STATUSES.map((s) => ({ label: s.name, on: s.id === now, run: () => void works.setMeta(path, "status", s.id) })),
        { label: "No status", on: !now, sep: true, run: () => void works.setMeta(path, "status", null) },
        { label: meta[path]?.synopsis ? "Change the synopsis…" : "Write a synopsis…", sep: true, run: () => (synopsisDraft = { path, text: meta[path]?.synopsis ?? "" }) },
      ],
    };
  }
  async function saveSynopsis() {
    const d = synopsisDraft;
    synopsisDraft = null;
    if (d) await works.setMeta(d.path, "synopsis", d.text.trim() || null);
  }
  const ICON: Record<string, string> = { novel: "book", short: "file-text", poem: "feather", collection: "library", notes: "notebook" };
</script>

<div class="home" class:binderonly={part === "binder"}>
  {#if part !== "binder"}
    <header class="whead">
      {#if work.data?.cover}
        <button class="cover" onclick={() => (choosingCover = true)} aria-label="Change the cover"><img use:picture={work.data.cover} alt="" /></button>
      {:else}
        <span class="wico" use:icon={[ICON[work.kind] ?? "file-question", 28]}></span>
      {/if}
      <div class="grow">
        <h1>{work.title}</h1>
        <span class="muted">{W.kindName(work.kind)}{work.data?.archived ? " · archived" : ""}</span>
      </div>
      {#if work.folder}<button class="ghost small" onclick={() => commands.run("work.compile")}>Compile…</button>{/if}
      <button class="ghost small" onclick={() => (choosingCover = true)}>{work.data?.cover ? "Cover…" : "Add a cover…"}</button>
      <button class="ghost small" onclick={() => void works.setArchived(work, !work.data?.archived)}>{work.data?.archived ? "Take out of the archive" : "Archive"}</button>
    </header>
    {#if !work.known}
      <p class="unknown">This version of the app doesn’t know the kind “{work.kind}”. It is kept as it is; the work opens with Write only.</p>
    {/if}
    {#if premise}<p class="premise">{premise}</p>{/if}

    <div class="grid">
      {#if next}
        <button class="card cont" onclick={() => onopen(next)}>
          <span class="muted small">Continue writing</span>
          <strong>{titleOf(next)}</strong>
        </button>
      {/if}
      <div class="card">
        <span class="muted small">Progress</span>
        <strong>{words === null ? "…" : words.toLocaleString()} words{goal ? ` of ${goal.words.toLocaleString()}` : ""}</strong>
        {#if goal && words !== null}<span class="gauge"><span style="width:{Math.min(100, (words / goal.words) * 100)}%"></span></span>{/if}
        {#if goal?.date}<span class="muted small">by {goal.date}</span>{/if}
        {#if Object.keys(status).length}<span class="muted small">{Object.entries(status).map(([k, n]) => `${n} ${k}`).join(" · ")}</span>{/if}
        <button class="ghost small" onclick={() => (goalDraft = { words: String(goal?.words ?? ""), date: goal?.date ?? "" })}>{goal ? "Change the goal…" : "Set a goal…"}</button>
      </div>
      {#if step || plan}
        <div class="card">
          <span class="muted small">Revision</span>
          <strong>{step || "Not started"}</strong>
        </div>
      {/if}
      {#if sent.length}
        <div class="card">
          <span class="muted small">Out in the world</span>
          {#each sent.slice(0, 3) as s (s.id)}<span>{s.magazine} · {s.status}</span>{/each}
        </div>
      {/if}
    </div>

    <section>
      <h2>This week</h2>
      <Week days={works.days(work.path)} sprint />
    </section>
  {/if}

  {#if part !== "home" && work.folder}
    <section class="binder" aria-label="Binder">
      <div class="bhead">
        <h2 class="grow">{work.kind === "novel" ? "Manuscript" : work.kind === "collection" ? "Pieces" : "Notes"}</h2>
        <button class="small" onclick={() => void newChapter()}>{work.kind === "novel" ? "New chapter" : "New note"}</button>
      </div>
      {#each notes as n (n.path)}
        {@const m = meta[n.path]}
        {@const st = m?.status ? W.statusInfo(m.status) : null}
        <div class="bitem" class:on={ws.active === n.path}>
          <button class="brow" class:folder={n.folder} class:on={ws.active === n.path} style="padding-left:{10 + n.depth * 16}px" disabled={n.folder} onclick={() => onopen(n.path)}>
            <span use:icon={n.folder ? "folder" : "file-text"}></span>
            <span class="grow tt">
              <span class="nm">{titleOf(n.path)}</span>
              {#if m?.synopsis}<span class="syn muted">{m.synopsis.split("\n")[0]}</span>{/if}
            </span>
          </button>
          {#if !n.folder}
            <button class="stpill" class:none={!st} style={st ? `--c:${st.color}` : ""} onclick={(e) => statusMenu(e, n.path)} aria-label="Status of {titleOf(n.path)}: {st?.name ?? 'none'}" title="Status and synopsis">{st?.name ?? "·"}</button>
          {/if}
        </div>
      {:else}
        <p class="muted small">No notes in it yet.</p>
      {/each}
    </section>
    {#if bibleOn}
      <section class="binder" aria-label="Bible">
        <div class="bhead">
          <button class="ghost tw" aria-expanded={bibleOpen} onclick={() => (bibleOpen = !bibleOpen)}>{bibleOpen ? "⌄" : "›"}</button>
          <h2 class="grow">Bible <span class="muted small">{entries.reduce((n, g) => n + g.list.length, 0)}</span></h2>
          <button class="small" onclick={() => void newEntry()}>New entry</button>
        </div>
        {#if bibleOpen}
          {#each entries as g (g.group)}
            {#if g.group}<p class="muted small grp">{GROUPS[g.group] ?? g.group}</p>{/if}
            {#each g.list as p (p)}
              <button class="brow" class:on={ws.active === p} style="padding-left:{g.group ? 26 : 10}px" onclick={() => onopen(p)}>
                <span use:icon={g.group === "Places" ? "map-pin" : g.group === "Things" ? "box" : "user"}></span><span class="grow">{titleOf(p)}</span>
              </button>
            {/each}
          {:else}
            <p class="muted small">No entries yet. Each person, place or thing is a note in “{bibleDir}”.</p>
          {/each}
        {/if}
      </section>
    {/if}
  {:else if part !== "home"}
    <section class="binder" aria-label="Binder">
      <h2>{work.title}</h2>
      <button class="brow" class:on={ws.active === work.path} onclick={() => onopen(work.path)}><span use:icon={"file-text"}></span><span class="grow">The text</span></button>
      {#if plan && plan.blocks.length}<h2 class="sec">Sections</h2>{:else}<p class="muted small">Make block in Edit cuts the text into sections; they show here.</p>{/if}
      {#each plan?.order.map((id) => plan.blocks.find((b) => b.id === id)).filter((b) => !!b && !b.crossed) ?? [] as b, i (b!.id)}
        <button class="brow" onclick={() => onopen(work.path)}><span class="num">{i + 1}</span><span class="grow">{b!.title}</span></button>
      {/each}
    </section>
  {/if}
</div>

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}
{#if synopsisDraft}
  <Dialog title="Synopsis of “{titleOf(synopsisDraft.path)}”" onclose={() => (synopsisDraft = null)}>
    <div class="form">
      <p class="muted small">A few lines on what happens. Kept in the note's properties as “synopsis”, so Obsidian shows it too.</p>
      <!-- svelte-ignore a11y_autofocus -->
      <textarea rows="5" bind:value={synopsisDraft.text} autofocus aria-label="Synopsis"></textarea>
    </div>
    {#snippet actions()}
      <button class="primary" onclick={() => void saveSynopsis()}>Save</button>
      <button class="ghost" onclick={() => (synopsisDraft = null)}>Cancel</button>
    {/snippet}
  </Dialog>
{/if}
{#if choosingCover}
  <CoverPicker {work} onclose={() => (choosingCover = false)} />
{/if}

{#if goalDraft}
  <Dialog title="The work's goal" onclose={() => (goalDraft = null)}>
    <div class="form">
      <!-- svelte-ignore a11y_autofocus -->
      <label>Words for the whole work <input type="number" min="0" step="1000" bind:value={goalDraft.words} autofocus /></label>
      <label>By (optional) <input type="date" bind:value={goalDraft.date} /></label>
    </div>
    {#snippet actions()}
      <button class="primary" onclick={() => void saveGoal()}>Save</button>
      <button class="ghost" onclick={() => (goalDraft = null)}>Cancel</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .home {
    flex: 1;
    overflow: auto;
    padding: 18px clamp(14px, 4vw, 40px) 40px;
    display: flex;
    flex-direction: column;
    gap: 18px;
    box-sizing: border-box;
    width: 100%;
    max-width: 1000px;
    margin: 0 auto;
  }
  .home.binderonly {
    padding: 8px 6px;
    gap: 6px;
  }
  .whead {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  .cover {
    flex: none;
    width: 64px;
    height: 96px;
    padding: 0;
    border: 1px solid var(--line);
    border-radius: 8px;
    overflow: hidden;
    background: var(--bg-2);
  }
  .cover img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .whead .ghost {
    flex: none;
  }
  .wico {
    color: var(--accent);
    display: flex;
  }
  h1 {
    margin: 0;
    font-family: var(--title-font);
    font-size: 26px;
    font-weight: 600;
  }
  h2 {
    margin: 0 0 8px;
    font-family: var(--title-font);
    font-size: 16px;
    font-weight: 600;
  }
  .premise {
    margin: 0;
    font-family: var(--serif);
    font-style: italic;
  }
  .unknown {
    margin: 0;
    padding: 10px 14px;
    border-radius: 12px;
    background: var(--accent-soft);
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: 10px;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-card, 14px);
    background: var(--raised);
    box-shadow: var(--shadow);
    color: var(--text);
    text-align: left;
    height: auto;
    white-space: normal;
  }
  .card.cont {
    border-color: var(--accent);
  }
  .gauge {
    width: 100%;
    height: 6px;
    border-radius: 3px;
    background: var(--line);
    overflow: hidden;
  }
  .gauge span {
    display: block;
    height: 100%;
    background: var(--accent);
  }
  .small {
    font-size: 12px;
  }
  .ghost {
    border: 0;
    background: transparent;
    padding: 0;
    color: var(--accent);
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .bhead {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .brow {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: var(--rh, 30px);
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: var(--text);
    text-align: left;
    padding-right: 8px;
  }
  .brow:hover:not(:disabled),
  .brow.on {
    background: var(--accent-soft);
  }
  .brow.folder {
    color: var(--muted);
    opacity: 1;
  }
  .bitem {
    display: flex;
    align-items: center;
    gap: 4px;
    border-radius: 8px;
  }
  .bitem .brow {
    flex: 1;
    min-width: 0;
  }
  .tt {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 3px 0;
  }
  .tt .nm,
  .tt .syn {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .syn {
    font-size: 12px;
  }
  .stpill {
    flex: none;
    height: 22px;
    min-height: 22px;
    padding: 0 9px;
    border-radius: var(--pill, 999px);
    border: 1px solid color-mix(in srgb, var(--c, var(--line)) 60%, var(--line));
    background: color-mix(in srgb, var(--c, transparent) 18%, transparent);
    color: var(--text);
    font-size: 11.5px;
    white-space: nowrap;
  }
  .stpill.none {
    color: var(--muted);
    border-style: dashed;
    padding: 0 8px;
  }
  .form textarea {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    padding: 8px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--paper);
    color: var(--text);
  }
  .tw {
    width: 22px;
    min-height: 22px;
    color: var(--muted);
  }
  .grp {
    margin: 6px 0 0 10px;
  }
  .sec {
    margin-top: 10px;
  }
  .num {
    color: var(--muted);
    min-width: 1.5em;
  }
  .form {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  label {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
</style>
