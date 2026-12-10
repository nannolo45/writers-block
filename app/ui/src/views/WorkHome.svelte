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
  import { settings, saveSettings } from "../state/settings.svelte";
  import { canvases } from "../state/canvas.svelte";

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
  /** The work's canvases (APP_DESIGN 5.5: inside a work, the binder's Boards). */
  const boards = $derived((void ws.entries, work.folder ? canvases.list(work.path) : []));
  let boardsOpen = $state(true);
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
  let meta: Record<string, { status: string; synopsis: string; words: number }> = $state({});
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
    const mt: Record<string, { status: string; synopsis: string; words: number }> = {};
    for (const path of paths) {
      const t = (await p.read(path).catch(() => null)) ?? "";
      const wc = wordCount(t);
      if (chapters.some((c) => c.path === path)) n += wc; // the work's words: the manuscript only
      const one = { status: W.statusOf(t), synopsis: W.synopsisOf(t), words: wc };
      mt[path] = one;
      if (one.status) {
        const name = W.statusInfo(one.status).name;
        st[name] = (st[name] ?? 0) + 1;
      }
    }
    words = n;
    works.setCounted(work.path, n);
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
        ...roleItems(path),
      ],
    };
  }
  /** For a top item: what it is (chapter, notes, research, left out) and moving it up or down. */
  function roleItems(path: string): MenuItem[] {
    const n = notes.find((x) => x.path === path);
    if (!n || n.depth !== 0) return [];
    return [
      ...(["chapter", "notes", "research", "out"] as W.Role[]).map((r, i) => ({ label: ROLE_ITEM[r], on: n.role === r, sep: i === 0, run: () => void works.setRole(work, path, r) })),
      { label: "Move up", icon: "arrow-up", sep: true, run: () => moveBy(path, -1) },
      { label: "Move down", icon: "arrow-down", run: () => moveBy(path, 1) },
    ];
  }
  function folderMenu(e: MouseEvent, path: string) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { title: titleOf(path), x: r.left, y: r.bottom + 4, items: roleItems(path) };
  }
  async function saveSynopsis() {
    const d = synopsisDraft;
    synopsisDraft = null;
    if (d) await works.setMeta(d.path, "synopsis", d.text.trim() || null);
  }
  // ── the binder's table (APP_DESIGN 5.5: the outliner's job): number, chapter, status, words, synopsis ──
  const isPhone = document.body.classList.contains("is-mobile");
  /** On the phone the binder shows the table instead of the list, by his switch; on the laptop it is a section of the home. */
  const phoneTable = $derived(part === "all" && settings.binderTable);
  // 0.28.0: chapters are the top items of the manuscript (a folder "Capitolo 1" is one chapter, its notes its scenes)
  const chapters = $derived(notes.filter((n) => n.role === "chapter"));
  const chapterNo = $derived.by(() => {
    const m: Record<string, number> = {};
    let i = 0;
    for (const n of chapters) if (n.depth === 0) m[n.path] = ++i;
    return m;
  });
  const ROLE_NAMES: Record<W.Role, string> = { chapter: "Manuscript", notes: "Notes", research: "Research", out: "Left out" };
  const ROLE_ITEM: Record<W.Role, string> = { chapter: "A chapter", notes: "Notes", research: "Research", out: "Leave it out" };
  const groups = $derived((["chapter", "notes", "research", "out"] as W.Role[]).map((r) => ({ role: r, list: notes.filter((n) => n.role === r) })).filter((g) => g.role === "chapter" || g.list.length));
  let shutGroups = $state(new Set<string>(["out"]));
  const sortBy = $derived(((work.data as { sortBy?: string } | undefined)?.sortBy ?? "") as string);
  function sortMenu(e: MouseEvent) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const now = sortBy || (notes.some((n) => n.depth === 0 && W.chapterNumber(titleOf(n.path)) !== null) ? "number" : "own");
    menu = {
      title: "Sort",
      x: r.left,
      y: r.bottom + 4,
      items: [
        { label: "By chapter number", icon: "list-ordered", on: now === "number", run: () => void works.setSortBy(work, "number") },
        { label: "By name", icon: "arrow-up-down", on: now === "name", run: () => void works.setSortBy(work, "name") },
        { label: "Your own order (drag ⠿)", icon: "grip-vertical", on: now === "own", run: () => void works.setSortBy(work, "own") },
      ],
    };
  }
  /** Drag by the grip: top items move within their group; the new order is the folder's Custom order in Files. */
  let lift: { path: string; role: W.Role; dy: number; y0: number; to: string | null } | null = $state(null);
  function liftStart(e: PointerEvent, n: { path: string; role: W.Role }) {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    lift = { path: n.path, role: n.role, dy: 0, y0: e.clientY, to: null };
  }
  function liftMove(e: PointerEvent) {
    if (!lift) return;
    lift.dy = e.clientY - lift.y0;
    const rows = [...document.querySelectorAll<HTMLElement>(`.binder [data-top="${lift.role}"]`)].filter((r) => r.dataset.path !== lift!.path);
    const after = rows.find((r) => { const b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
    lift.to = after?.dataset.path ?? "";
  }
  function liftEnd() {
    const l = lift;
    lift = null;
    if (!l || l.to === null || Math.abs(l.dy) < 4) return;
    const top = notes.filter((n) => n.depth === 0).map((n) => n.path).filter((p) => p !== l.path);
    const i = l.to ? top.indexOf(l.to) : top.length - notes.filter((n) => n.depth === 0 && n.role !== l.role && ["chapter", "notes", "research", "out"].indexOf(n.role) > ["chapter", "notes", "research", "out"].indexOf(l.role)).length;
    top.splice(i < 0 ? top.length : i, 0, l.path);
    void works.reorder(work, work.path, top);
  }
  function moveBy(path: string, d: number) {
    const n = notes.find((x) => x.path === path);
    if (!n) return;
    const same = notes.filter((x) => x.depth === 0 && x.role === n.role).map((x) => x.path);
    const i = same.indexOf(path);
    const j = i + d;
    if (j < 0 || j >= same.length) return;
    const top = notes.filter((x) => x.depth === 0).map((x) => x.path);
    const a = top.indexOf(path);
    const b = top.indexOf(same[j]);
    [top[a], top[b]] = [top[b], top[a]];
    void works.reorder(work, work.path, top);
  }
  function setTable(on: boolean) {
    settings.binderTable = on;
    saveSettings();
  }
  /** The binder's Table button on the laptop: the home, scrolled to the table. */
  async function showTable() {
    await works.enter(work.path);
    setTimeout(() => document.querySelector(".chtable")?.scrollIntoView({ block: "start", behavior: "smooth" }), 120);
  }
  const ICON: Record<string, string> = { novel: "book", short: "file-text", poem: "feather", collection: "library", notes: "notebook" };
</script>

{#snippet table()}
  {@const total = chapters.reduce((n, x) => n + (meta[x.path]?.words ?? 0), 0)}
  <div class="chtable" class:compact={isPhone} role="table" aria-label="Chapters">
    <div class="tr th" role="row">
      <span class="no" role="columnheader">#</span>
      <span class="nmc" role="columnheader">{work.kind === "novel" ? "Chapter" : "Note"}</span>
      <span class="stc" role="columnheader">Status</span>
      <span class="wc" role="columnheader">Words</span>
      {#if !isPhone}<span class="syc" role="columnheader">Synopsis</span>{/if}
    </div>
    {#each chapters as n (n.path)}
      {@const m = meta[n.path]}
      {@const st = m?.status ? W.statusInfo(m.status) : null}
      {#if n.folder}
        <div class="tr part" role="row"><span class="no muted" role="cell">{chapterNo[n.path] ?? ""}</span><span class="nmc" role="cell" style="padding-left:{n.depth * 14}px"><span class="fname"><span use:icon={["folder", 15]}></span> {titleOf(n.path)}</span></span><span class="stc"></span><span class="wc muted" role="cell">{chapters.filter((c) => c.path.startsWith(n.path + "/")).reduce((a, c) => a + (meta[c.path]?.words ?? 0), 0).toLocaleString()}</span>{#if !isPhone}<span class="syc"></span>{/if}</div>
      {:else}
        <div class="tr" class:on={ws.active === n.path} role="row">
          <span class="no muted" role="cell">{chapterNo[n.path] ?? ""}</span>
          <span class="nmc" role="cell" style="padding-left:{n.depth * 14}px">
            <button class="link" onclick={() => onopen(n.path)}>{titleOf(n.path)}</button>
            {#if isPhone}
              <button class="syn muted" onclick={() => (synopsisDraft = { path: n.path, text: m?.synopsis ?? "" })}>{m?.synopsis || "Write a synopsis…"}</button>
            {/if}
          </span>
          <span class="stc" role="cell"><button class="stpill" class:none={!st} style={st ? `--c:${st.color}` : ""} onclick={(e) => statusMenu(e, n.path)} aria-label="Status of {titleOf(n.path)}: {st?.name ?? 'none'}">{st?.name ?? "·"}</button></span>
          <span class="wc" role="cell">{m ? m.words.toLocaleString() : "…"}</span>
          {#if !isPhone}
            <span class="syc" role="cell"><button class="syn" class:muted={!m?.synopsis} onclick={() => (synopsisDraft = { path: n.path, text: m?.synopsis ?? "" })} aria-label="Synopsis of {titleOf(n.path)}">{m?.synopsis || "Write a synopsis…"}</button></span>
          {/if}
        </div>
      {/if}
    {/each}
    <div class="tr tf" role="row"><span class="no"></span><span class="nmc" role="cell">{Object.keys(chapterNo).length} {work.kind === "novel" ? "chapters" : "notes"}{notes.length > chapters.length ? ` · notes and research in the binder` : ""}</span><span class="stc"></span><span class="wc" role="cell">{total.toLocaleString()}</span>{#if !isPhone}<span class="syc"></span>{/if}</div>
  </div>
{/snippet}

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

    {#if part === "home" && work.folder && chapters.some((n) => !n.folder)}
      <section>
        <h2>{work.kind === "novel" ? "Chapters" : work.kind === "collection" ? "Pieces" : "Notes"}</h2>
        {@render table()}
      </section>
    {/if}

    <section>
      <h2>This week</h2>
      <Week days={works.days(work.path)} sprint />
    </section>
  {/if}

  {#if part !== "home" && work.folder}
    <section class="binder" aria-label="Binder">
      <div class="bhead">
        <h2 class="grow">{work.kind === "novel" ? "Manuscript" : work.kind === "collection" ? "Pieces" : "Notes"}</h2>
        {#if part === "all"}
          <span class="seg" role="group" aria-label="Show the binder as">
            <button class:on={!settings.binderTable} aria-pressed={!settings.binderTable} onclick={() => setTable(false)}>List</button>
            <button class:on={settings.binderTable} aria-pressed={settings.binderTable} onclick={() => setTable(true)}>Table</button>
          </span>
        {:else if part === "binder"}
          <button class="ghost small tbl" onclick={() => void showTable()} title="Status, words and synopsis of each chapter, on the work's home" aria-label="Show as a table"><span use:icon={"table"}></span></button>
        {/if}
        <button class="ghost small icon" onclick={sortMenu} aria-label="Sort" title="Sort: by chapter number, by name, or your own order"><span use:icon={"arrow-up-down"}></span></button>
        <button class="small" onclick={() => void newChapter()}>{work.kind === "novel" ? "New chapter" : "New note"}</button>
      </div>
      {#if phoneTable}
        {@render table()}
      {:else}
      {#each groups as g (g.role)}
        {#if g.role !== "chapter"}
          <button class="ghost ghead" aria-expanded={!shutGroups.has(g.role)} onclick={() => { const x = new Set(shutGroups); if (x.has(g.role)) x.delete(g.role); else x.add(g.role); shutGroups = x; }}>
            <span use:icon={[shutGroups.has(g.role) ? "chevron-right" : "chevron-down", 14]}></span>{ROLE_NAMES[g.role]} <span class="muted small">{g.list.filter((n) => n.depth === 0).length}</span>
          </button>
        {/if}
        {#if g.role === "chapter" || !shutGroups.has(g.role)}
          {#each g.list as n (n.path)}
            {@const m = meta[n.path]}
            {@const st = m?.status ? W.statusInfo(m.status) : null}
            <div class="bitem" class:on={ws.active === n.path} class:lifted={lift?.path === n.path} data-path={n.path} data-top={n.depth === 0 ? n.role : undefined} style={lift?.path === n.path ? `transform:translateY(${lift.dy}px)` : ""}>
              {#if n.depth === 0}
                <span class="grip" role="button" tabindex="-1" aria-label="Drag {titleOf(n.path)}" title="Drag to move" onpointerdown={(e) => liftStart(e, n)} onpointermove={liftMove} onpointerup={liftEnd} onpointercancel={() => (lift = null)}>⠿</span>
              {/if}
              <button class="brow" class:folder={n.folder} class:on={ws.active === n.path} style="padding-left:{n.depth === 0 ? 2 : 18 + n.depth * 14}px" onclick={(e) => (n.folder ? folderMenu(e, n.path) : onopen(n.path))}>
                {#if n.role === "chapter" && chapterNo[n.path]}<span class="num">{chapterNo[n.path]}</span>{/if}
                <span use:icon={n.folder ? "folder" : "file-text"}></span>
                <span class="grow tt">
                  <span class="nm">{titleOf(n.path)}</span>
                  {#if m?.synopsis}<span class="syn muted">{m.synopsis.split("\n")[0]}</span>{/if}
                </span>
              </button>
              {#if !n.folder}
                <button class="stpill" class:none={!st} style={st ? `--c:${st.color}` : ""} onclick={(e) => statusMenu(e, n.path)} aria-label="Status of {titleOf(n.path)}: {st?.name ?? 'none'}" title="Status, synopsis, what it is">{st?.name ?? "·"}</button>
              {:else if n.depth === 0}
                <button class="stpill none" onclick={(e) => folderMenu(e, n.path)} aria-label="What “{titleOf(n.path)}” is" title="What it is, move">⋯</button>
              {/if}
            </div>
          {:else}
            {#if g.role === "chapter"}<p class="muted small">No chapters yet. Mark a note as a chapter from its menu, or make one with New chapter.</p>{/if}
          {/each}
        {/if}
      {/each}
      {/if}
    </section>
    <section class="binder" aria-label="Boards">
      <div class="bhead">
        <button class="ghost tw" aria-expanded={boardsOpen} aria-label="Fold" onclick={() => (boardsOpen = !boardsOpen)}><span use:icon={[boardsOpen ? "chevron-down" : "chevron-right", 14]}></span></button>
        <h2 class="grow">Boards <span class="muted small">{boards.length}</span></h2>
        <button class="small" onclick={() => void canvases.create(work.path)}>New canvas</button>
      </div>
      {#if boardsOpen}
        {#each boards as p (p)}
          <button class="brow" class:on={canvases.path === p} style="padding-left:10px" onclick={() => onopen(p)}>
            <span use:icon={"layout-dashboard"}></span><span class="grow">{p.slice(work.path.length + 1).replace(/\.canvas$/i, "")}</span>
          </button>
        {:else}
          <p class="muted small">A canvas holds cards, notes, pictures and arrows, free on a board. Obsidian opens the same files.</p>
        {/each}
      {/if}
    </section>
    {#if bibleOn}
      <section class="binder" aria-label="Bible">
        <div class="bhead">
          <button class="ghost tw" aria-expanded={bibleOpen} aria-label="Fold" onclick={() => (bibleOpen = !bibleOpen)}><span use:icon={[bibleOpen ? "chevron-down" : "chevron-right", 14]}></span></button>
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
    overflow-x: hidden;
  }
  .home {
    overflow-x: hidden;
  }
  .ghead {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    justify-content: flex-start;
    margin-top: 10px;
    padding: 4px 6px;
    font-weight: 600;
    color: var(--muted);
  }
  .grip {
    flex: none;
    width: 18px;
    text-align: center;
    color: var(--muted);
    cursor: grab;
    touch-action: none;
    opacity: 0.5;
    user-select: none;
  }
  .bitem:hover .grip {
    opacity: 1;
  }
  .bitem.lifted {
    position: relative;
    z-index: 2;
    background: var(--paper);
    box-shadow: var(--shadow, 0 4px 14px rgb(0 0 0 / 0.18));
  }
  .num {
    flex: none;
    min-width: 18px;
    font-size: 12px;
    color: var(--muted);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }
  .fname {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-weight: 600;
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
    color: var(--accent-ink);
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
    color: var(--accent-ink);
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .bhead {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .bhead h2 {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .brow {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: auto;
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
  .seg {
    display: inline-flex;
    border: 1px solid var(--line);
    border-radius: var(--pill, 999px);
    overflow: hidden;
  }
  .seg button {
    border: 0;
    border-radius: 0;
    min-height: 28px;
    height: 28px;
    padding: 0 10px;
    background: transparent;
    color: var(--muted);
    font-size: 12.5px;
  }
  .seg button.on {
    background: var(--accent-soft);
    color: var(--text);
  }
  .tbl {
    display: inline-flex;
    align-items: center;
    padding: 4px;
  }
  .chtable {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--line);
    border-radius: 12px;
    overflow: hidden;
    background: var(--raised);
  }
  .tr {
    display: grid;
    grid-template-columns: 30px minmax(130px, 1.3fr) 104px 64px minmax(150px, 2fr);
    align-items: center;
    gap: 8px;
    padding: 4px 10px;
    border-top: 1px solid var(--line);
    min-height: 34px;
  }
  .chtable.compact .tr {
    grid-template-columns: 22px minmax(0, 1fr) 92px 50px;
    gap: 6px;
    padding: 6px 8px;
  }
  .tr.th {
    border-top: 0;
    min-height: 28px;
    font-size: 11.5px;
    letter-spacing: 0.03em;
    text-transform: uppercase;
    color: var(--muted);
    background: var(--bg-2, transparent);
  }
  .tr.on {
    background: var(--accent-soft);
  }
  .tr.part {
    font-weight: 600;
  }
  .tr.part .nmc {
    flex-direction: row;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .tr.tf {
    font-size: 12.5px;
    color: var(--muted);
  }
  .tr .stc {
    display: flex;
  }
  .chtable.compact .tr .stc {
    justify-content: flex-end;
  }
  .tr .wc {
    text-align: right;
    font-variant-numeric: tabular-nums;
  }
  .tr .nmc {
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
  }
  .tr.part .nmc {
    flex-direction: row;
    align-items: center;
  }
  .link,
  .syn {
    border: 0;
    background: transparent;
    padding: 0;
    height: auto;
    min-height: 0;
    color: var(--text);
    text-align: left;
    white-space: normal;
    font: inherit;
    max-width: 100%;
  }
  .link {
    font-weight: 500;
  }
  .link:hover {
    color: var(--accent-ink);
  }
  .syc .syn {
    font-size: 13px;
    line-height: 1.35;
    display: -webkit-box;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }
  .nmc .syn {
    font-size: 12px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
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
