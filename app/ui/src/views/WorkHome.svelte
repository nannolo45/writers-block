<script lang="ts">
  // A work's home and its binder (APP_DESIGN, sections 5.1 and 5.6). The home: the title, one line of the premise,
  // Continue writing, progress (words against the work's goal, chapters by status), this week with a sprint, the
  // revision step, and its submissions. The binder: the work's notes, chapters in the plan's order (the Work tab on
  // the laptop; on the phone the home and the binder are one screen).
  import { works as W, wordCount, story as SP } from "@wb/core";
  import { works, type Work } from "../state/works.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { planner } from "../story/controller.svelte";
  import { submissions } from "../state/submissions.svelte";
  import { icon } from "../kit/icon";
  import Dialog from "../kit/Dialog.svelte";
  import Week from "./Week.svelte";

  let { work, part = "all", onopen = () => {} }: { work: Work; part?: "all" | "binder" | "home"; onopen?: (path: string) => void } = $props();

  const plan = $derived((void planner.plansTick, planner.all().find((p) => p.folder === work.path) ?? null));
  const notes = $derived((void ws.entries, works.notesOf(work)));
  const premise = $derived(plan?.premise.trim().split("\n")[0] ?? "");
  const goal = $derived(work.data?.goal ?? null);
  const step = $derived(plan?.revision.step ? (SP.STEPS[plan.revision.step]?.name ?? "") : "");
  const sent = $derived(submissions.list.filter((s) => s.piece === work.path || s.piece.startsWith(work.path + "/")));
  const next = $derived(works.mainNote(work));

  // Words and statuses: read once when the home opens and when its notes change.
  let words = $state<number | null>(null);
  let status: Record<string, number> = $state({});
  $effect(() => {
    const paths = work.folder ? notes.filter((n) => !n.folder).map((n) => n.path) : [work.path];
    void count(paths.slice(0, 400));
  });
  async function count(paths: string[]) {
    const p = ws.platform;
    if (!p) return;
    let n = 0;
    const st: Record<string, number> = {};
    for (const path of paths) {
      const t = (await p.read(path).catch(() => null)) ?? "";
      n += wordCount(t);
      const m = t.startsWith("---") ? /^status\s*:\s*"?([^"\n]+)"?\s*$/im.exec(t.slice(0, t.indexOf("\n---", 3) + 1)) : null;
      if (m) st[m[1].trim()] = (st[m[1].trim()] ?? 0) + 1;
    }
    words = n;
    status = st;
  }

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
  const ICON: Record<string, string> = { novel: "book", short: "file-text", poem: "feather", collection: "library", notes: "notebook" };
</script>

<div class="home" class:binderonly={part === "binder"}>
  {#if part !== "binder"}
    <header class="whead">
      <span class="wico" use:icon={[ICON[work.kind] ?? "file-question", 28]}></span>
      <div class="grow">
        <h1>{work.title}</h1>
        <span class="muted">{W.kindName(work.kind)}</span>
      </div>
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
        <button class="brow" class:folder={n.folder} class:on={ws.active === n.path} style="padding-left:{10 + n.depth * 16}px" disabled={n.folder} onclick={() => onopen(n.path)}>
          <span use:icon={n.folder ? "folder" : "file-text"}></span><span class="grow">{titleOf(n.path)}</span>
        </button>
      {:else}
        <p class="muted small">No notes in it yet.</p>
      {/each}
    </section>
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
