<script lang="ts">
  // 0.35.0, the Story panel (his pick from round 7, "H, the timeline": "it has a vertical flow so it's distinct from
  // the horizontal navigation of panels and also fits how versions, comments and so behave"). The story's stages,
  // top to bottom, as its flow has them (Settings › Flow): Plan · Write · Edit · Submit and the others. The stage it
  // is at opens by itself; one open at a time, so the panel stays short. What belongs to a stage hangs under it:
  // the part's card and the parts in Write, the revision step, comments and versions in Edit.
  // Laptop keys: Ctrl+Shift+S in and out, Ctrl+Shift+1–4 a stage, ↑↓ move, → opens, ← goes up, Enter writes the
  // part, Esc back to the text. The status line says where the keyboard is.
  import { works as W, story as S, listVersions, addVersion, type Version } from "@wb/core";
  import { settings } from "../state/settings.svelte";
  import { works, type Work, type Mode } from "../state/works.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { comments } from "../state/comments.svelte";
  import { versionsState } from "../state/versions.svelte";
  import { planner } from "../story/controller.svelte";
  import { commands, pretty } from "../state/commands.svelte";
  import { ui } from "../state/ui.svelte";
  import { icon } from "../kit/icon";
  import Pick from "../kit/Pick.svelte";

  let {
    work,
    phone = false,
    onopen,
    onpanel,
    onflows,
  }: {
    work: Work;
    phone?: boolean;
    onopen: (path: string) => void;
    onpanel: (tab: "comments" | "versions") => void;
    onflows: () => void;
  } = $props();

  const CAP = 8;
  let box: HTMLDivElement | undefined = $state();
  const stages = $derived((void works.rev, works.modesOf(work)));
  const at = $derived((void works.rev, works.stageOf(work)));
  const atIdx = $derived(at ? stages.indexOf(at) : -1);
  const flow = $derived((void works.rev, works.flowOf(work)));
  const days = $derived((work.data?.stageDays as Record<string, string> | undefined) ?? {});
  let open: Mode | null = $state(null);
  let allParts = $state(false);
  let seenWork = "";
  $effect(() => {
    const p = work.path;
    if (p !== seenWork) {
      seenWork = p;
      open = at;
      allParts = false;
    }
  });
  $effect(() => {
    if (open && !stages.includes(open)) open = at;
  });

  const note = $derived(ws.active && (ws.active === work.path || ws.active.startsWith(work.path + "/")) ? ws.active : null);
  const plan = $derived((void planner.plansTick, planner.store?.get(work.path) ?? null));
  const parts = $derived.by(() => {
    if (!work.folder) return [];
    void ws.entries;
    return works.notesOf(work).filter((n) => !n.folder && n.chapter);
  });
  const partNo = $derived(note ? parts.findIndex((p) => p.path === note) + 1 : 0);
  const blockOf = (path: string) => plan?.blocks.find((b) => b.note === path) ?? null;
  const block = $derived(note ? blockOf(note) : null);
  const planKind = $derived((plan?.kind ?? (work.kind === "poem" ? "poem" : work.kind === "novel" ? "novel" : "short")) as S.Kind);
  const steps = $derived(S.stepIds(planKind));
  const stepId = $derived(plan?.revision.step || steps[0]);
  const step = $derived(S.STEPS[stepId] ?? null);
  const stepNo = $derived(steps.indexOf(stepId) + 1);

  // the note's comments and versions, for Edit
  const threads = $derived(note && comments.placedFor === note ? comments.placed.filter((p) => !comments.store?.isHidden(p.thread.status)) : []);
  let vers: Version[] = $state([]);
  $effect(() => {
    void versionsState.tick;
    const p = note;
    if (open !== "edit" || !p || !ws.platform) return;
    void listVersions(ws.platform, p).then((all) => {
      if (p === note) vers = all.sort((a, b) => b.order - a.order || b.created.localeCompare(a.created));
    });
  });

  // 0.36.0: revision passes inside Edit; everything made is tagged with its stage or pass
  const passes = $derived((void works.rev, works.passesOf(work)));
  const lastPass = $derived(passes[passes.length - 1] ?? null);
  const tagOf = (iso: string) => works.tagOf(work, iso)?.label ?? "";
  let naming: number | null = $state(null);
  const short = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  function passWhen(i: number): string {
    const p = passes[i];
    const next = passes[i + 1];
    const a = p.from ? short(p.from) : "";
    if (!next) return a ? `since ${a}` : "now";
    const b = short(next.from);
    return a ? (a === b ? a : `${a} – ${b}`) : `until ${b}`;
  }
  function passCount(n: number): string {
    const label = `Pass ${n}`;
    const c = threads.filter((t) => tagOf(t.thread.created) === label).length;
    const v = vers.filter((x) => tagOf(x.created) === label).length;
    return [c ? `${c} ${c === 1 ? "comment" : "comments"}` : "", v ? `${v} ${v === 1 ? "version" : "versions"}` : ""].filter(Boolean).join(", ");
  }
  /** "Start pass 3": this part keeps a version, "End of pass 2", then the next pass begins. */
  async function newPass() {
    const cur = lastPass;
    const text = note ? ws.hooks.text() : null;
    if (cur && note && text !== null && ws.platform) {
      await ws.flushAll();
      await addVersion(ws.platform, note, `End of pass ${cur.n}${cur.name ? ` (${cur.name})` : ""}`, "Kept by itself when the next revision pass began.", text, settings.author);
      versionsState.tick++;
    }
    await works.startPass(work);
    naming = works.passesOf(works.find(work.path) ?? work).at(-1)?.n ?? null;
    requestAnimationFrame(() => box?.querySelector<HTMLInputElement>("input.pname")?.focus());
  }
  async function savePassName(n: number, v: string) {
    naming = null;
    await works.namePass(work, n, v);
    requestAnimationFrame(() => box?.querySelector<HTMLElement>(`[data-pass="${n}"]`)?.focus());
  }

  const day = (iso: string) => new Date(iso + "T12:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const when = (iso: string) => {
    const d = new Date(iso);
    const h = (Date.now() - d.getTime()) / 3_600_000;
    return h < 1 ? "just now" : h < 24 ? `${Math.round(h)} h ago` : d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  };

  /** The line under a stage's name. */
  function sub(m: Mode, i: number): string {
    const done = i < atIdx;
    const lead = done ? (days[m] ? `done ${day(days[m])}` : "done") : i === atIdx ? "now" : "later";
    let what = "";
    if (m === "plan") what = plan?.blocks.length ? `${S.frameworkById(plan.framework).name}, ${plan.blocks.length} ${plan.blocks.length === 1 ? "part" : "parts"}` : "nothing planned yet";
    else if (m === "order") what = `${parts.length} ${parts.length === 1 ? "part" : "parts"}`;
    else if (m === "write") what = work.folder ? (partNo ? `part ${partNo} of ${parts.length}` : `${parts.length} ${parts.length === 1 ? "part" : "parts"}`) : `${ws.stats.words.toLocaleString()} words`;
    else if (m === "edit") what = `${lastPass ? `pass ${lastPass.n}${lastPass.name ? `, ${lastPass.name}` : ""} · ` : ""}step ${stepNo} of ${steps.length}${note && comments.openCount(note) ? ` · ${comments.openCount(note)} ${comments.openCount(note) === 1 ? "comment" : "comments"}` : ""}`;
    else if (m === "submit") what = "magazines and contests";
    else if (m === "publish") what = "the book, compiled";
    return `${lead} · ${what}`;
  }

  function toggle(m: Mode) {
    open = open === m ? null : m;
  }
  function go(m: Mode) {
    void works.enter(work.path, m);
  }
  async function moveTo(m: Mode) {
    await works.setStage(work, m);
    open = m;
    requestAnimationFrame(() => box?.querySelector<HTMLElement>(`[data-head="${m}"]`)?.focus());
  }
  function writePart(path: string) {
    onopen(path);
  }

  // ── the keyboard ────────────────────────────────────────────────────────────────────────────────────────────
  const rows = () => [...(box?.querySelectorAll<HTMLElement>("[data-tl]") ?? [])];
  function focusRow(el: HTMLElement | undefined) {
    if (!el) return;
    el.focus();
    el.scrollIntoView({ block: "nearest" });
  }
  function key(e: KeyboardEvent) {
    if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).tagName === "INPUT") return;
    const all = rows();
    const cur = (e.target as HTMLElement).closest<HTMLElement>("[data-tl]");
    const i = cur ? all.indexOf(cur) : -1;
    const head = cur?.dataset.head as Mode | undefined;
    if (e.key === "ArrowDown") focusRow(all[Math.min(all.length - 1, i + 1)]);
    else if (e.key === "ArrowUp") focusRow(all[Math.max(0, i - 1)]);
    else if (e.key === "Home") focusRow(all[0]);
    else if (e.key === "End") focusRow(all[all.length - 1]);
    else if (e.key === "ArrowRight" && head) {
      if (open !== head) open = head;
      else focusRow(all[i + 1]);
    } else if (e.key === "ArrowLeft") {
      if (head) {
        if (open === head) open = null;
      } else if (cur?.dataset.stage) focusRow(box?.querySelector<HTMLElement>(`[data-head="${cur.dataset.stage}"]`) ?? undefined);
    } else if (e.key === "Escape") {
      document.querySelector<HTMLElement>(".cm-content")?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  }
  /** Ctrl+Shift+1–4 (and Ctrl+Shift+S): a stage opens and the keyboard goes to it. */
  // asked just before the panel opened (it was not there to hear it): done now
  let seenAsk = Date.now() - ui.storyAsk.at < 1500 ? -1 : ui.storyAsk.n;
  $effect(() => {
    const a = ui.storyAsk;
    if (a.n === seenAsk) return;
    seenAsk = a.n;
    const m = (a.stage || open || at) as Mode | null;
    if (a.stage && m) open = m;
    requestAnimationFrame(() => requestAnimationFrame(() => focusRow(box?.querySelector<HTMLElement>(m ? `[data-head="${m}"]` : "[data-tl]") ?? undefined)));
  });
  function where(e: FocusEvent) {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-tl]");
    if (!el) return;
    const stage = (el.dataset.head ?? el.dataset.stage) as Mode | undefined;
    ui.storyWhere = ["Story", stage ? W.MODE_NAMES[stage] : "", el.dataset.head ? "" : (el.dataset.what ?? "")].filter(Boolean).join(" › ");
  }
  function left(e: FocusEvent) {
    if (!box?.contains(e.relatedTarget as Node | null)) ui.storyWhere = "";
  }

  const flowOptions = $derived([
    ["", `Every story's (${works.flowById(works.defaultFlow)?.name ?? "As its kind"})`, "Flows", "rotate-ccw"],
    ...works.flows.map((f) => [f.id, f.name, "Flows", "route"]),
  ] as [string, string, string?, string?][]);
  const stageKeys = (i: number) => (phone || i > 3 ? "" : pretty(commands.keysOf(`story.stage${i + 1}`)));
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="story" bind:this={box} onkeydown={key} onfocusin={where} onfocusout={left}>
  <div class="shead">
    <div class="st">
      <span class="kick">{W.kindName(work.kind)}{flow ? ` · ${flow.name}` : ""}</span>
      <strong class="stitle">{work.title}</strong>
    </div>
  </div>
  {#if !stages.length}
    <p class="muted empty">This work has no stages. Pick a flow for it below, or one for every story in Settings › Flow.</p>
  {/if}
  {#each stages as m, i (m)}
    {@const done = i < atIdx}
    <button class="tl" class:open={open === m} data-tl data-head={m} tabindex={open === m || (!open && i === 0) ? 0 : -1} aria-expanded={open === m} onclick={() => toggle(m)}>
      <span class="c" class:done class:now={i === atIdx}>{#if done}<span use:icon={["check", 13]}></span>{:else}{i + 1}{/if}</span>
      <span class="rt"><span class="nm">{W.MODE_NAMES[m]}</span><span class="mt">{sub(m, i)}</span></span>
      {#if stageKeys(i)}<kbd>{stageKeys(i)}</kbd>{/if}
      <span class="chv" use:icon={["chevron-right", 14]}></span>
    </button>
    {#if open === m}
      <div class="tlb" role="group" aria-label={W.MODE_NAMES[m]}>
        {#if flow?.notes?.[m]}<p class="tlp">{flow.notes[m]}</p>{/if}
        {#if m === "plan"}
          {#if plan?.premise}<p class="tlp prem">{plan.premise}</p>{/if}
          <button class="line" data-tl data-stage={m} data-what="Open the plan" tabindex="-1" onclick={() => go("plan")}>
            <span class="rt"><span class="nm">{plan?.blocks.length ? "Open the plan" : "Start the plan"}</span><span class="mt">{plan?.blocks.length ? `Shape: ${S.frameworkById(plan.framework).name}` : "The premise, the shape, the parts"}</span></span><span class="go" use:icon={["chevron-right", 14]}></span>
          </button>
        {:else if m === "order"}
          <button class="line" data-tl data-stage={m} data-what="Put in order" tabindex="-1" onclick={() => go("order")}>
            <span class="rt"><span class="nm">Put the parts in order</span><span class="mt">{parts.length} {parts.length === 1 ? "part" : "parts"}</span></span><span class="go" use:icon={["chevron-right", 14]}></span>
          </button>
        {:else if m === "write"}
          {#if note}
            <button class="card" data-tl data-stage={m} data-what="This part" tabindex="-1" onclick={() => writePart(note)}>
              <span class="kick">{partNo ? `This part · ${partNo} of ${parts.length}` : work.folder ? "This note" : "The story"}{block?.title && block.title !== titleOf(note) ? ` · ${block.title}` : ""}</span>
              {#if block?.idea}<span class="idea">{block.idea}</span>{:else}<span class="idea muted">{titleOf(note)}</span>{/if}
              <span class="gl"><span>{ws.stats.words.toLocaleString()}{ws.stats.goal ? ` of ${ws.stats.goal.toLocaleString()}` : ""} words</span>{#if ws.stats.goal}<span class="g"><i style="width:{Math.min(100, (ws.stats.words / ws.stats.goal) * 100)}%"></i></span>{/if}</span>
            </button>
          {:else if !work.folder}
            <button class="line" data-tl data-stage={m} data-what="Write it" tabindex="-1" onclick={() => writePart(work.path)}>
              <span class="rt"><span class="nm">Write it</span><span class="mt">Opens the story's text</span></span><span class="go" use:icon={["chevron-right", 14]}></span>
            </button>
          {/if}
          {#each allParts ? parts : parts.slice(0, CAP) as p, j (p.path)}
            {@const b = blockOf(p.path)}
            <button class="part" class:on={p.path === note} data-tl data-stage={m} data-what="Part {j + 1}" tabindex="-1" onclick={() => writePart(p.path)}>
              <span class="pn">{j + 1}</span>
              <span class="rt"><span class="nm">{titleOf(p.path)}</span>{#if b?.idea}<span class="mt">{b.idea}</span>{/if}</span>
            </button>
          {/each}
          {#if parts.length > CAP}
            <button class="line more" data-tl data-stage={m} data-what="All parts" tabindex="-1" onclick={() => (allParts = !allParts)}>
              <span class="rt"><span class="nm">{allParts ? "Fewer" : `All ${parts.length} parts`}</span></span>
            </button>
          {/if}
        {:else if m === "edit"}
          <button class="card" data-tl data-stage={m} data-what="Step {stepNo}" tabindex="-1" onclick={() => go("edit")}>
            <span class="kick">Step {stepNo} of {steps.length}</span>
            <b>{step?.name ?? "The revision"}</b>
            {#if step?.questions[0]}<span class="mt">{step.questions[0]}</span>{/if}
            <span class="sb">Open the revision <span use:icon={["chevron-right", 13]}></span></span>
          </button>
          {#if passes.length}
            <p class="tlsub">Passes</p>
            {#each passes as p, pi (p.n)}
              {#if naming === p.n}
                <!-- svelte-ignore a11y_autofocus -->
                <input class="pname" value={p.name ?? ""} placeholder="Name it: Structure, Lines, Read aloud…" aria-label="Name of pass {p.n}" autofocus
                  onkeydown={(e) => { if (e.key === "Enter") { e.preventDefault(); void savePassName(p.n, e.currentTarget.value); } else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); naming = null; } }}
                  onblur={(e) => { if (naming === p.n) void savePassName(p.n, e.currentTarget.value); }} />
              {:else}
                <button class="pass" class:on={p === lastPass && i === atIdx} data-tl data-stage={m} data-pass={p.n} data-what="Pass {p.n}" tabindex="-1" title="Tap to name it" onclick={() => (naming = p.n)}>
                  <span class="ptag">Pass {p.n}</span>
                  <span class="rt"><span class="nm">{p.name ?? (p === lastPass ? "This pass" : `Pass ${p.n}`)}</span><span class="mt">{passWhen(pi)}{note && passCount(p.n) ? ` · ${passCount(p.n)}` : ""}</span></span>
                </button>
              {/if}
            {/each}
            <button class="line more" data-tl data-stage={m} data-what="Start a pass" tabindex="-1" onclick={() => void newPass()}>
              <span class="rt"><span class="nm">+ Start pass {(lastPass?.n ?? 0) + 1}</span><span class="mt">{note ? `Keeps this part as “End of pass ${lastPass?.n ?? 1}”; new comments and versions say Pass ${(lastPass?.n ?? 0) + 1}` : `New comments and versions say Pass ${(lastPass?.n ?? 0) + 1}`}</span></span>
            </button>
          {/if}
          {#if note}
            <p class="tlsub">Comments · {threads.length}</p>
            {#each threads.slice(0, 3) as t (t.thread.id)}
              <button class="cm" data-tl data-stage={m} data-what="Comment" tabindex="-1" onclick={() => { comments.focusId = t.thread.id; onpanel("comments"); }}>
                <span class="who">{t.thread.author || "You"} · {when(t.thread.created)}{#if tagOf(t.thread.created)}<span class="ptag sm">{tagOf(t.thread.created)}</span>{/if}</span>
                {#if t.thread.anchor.quote}<q>“{t.thread.anchor.quote.slice(0, 80)}”</q>{/if}
                <span class="ct">{t.thread.text}</span>
              </button>
            {:else}
              <button class="line" data-tl data-stage={m} data-what="Comment" tabindex="-1" onclick={() => void commands.run("note.comment")}>
                <span class="rt"><span class="nm">No comments on this part</span><span class="mt">{phone ? "Select words, then Comment in the keyboard toolbar" : `Select words, then ${pretty(commands.keysOf("note.comment"))}`}</span></span>
              </button>
            {/each}
            {#if threads.length > 3}<button class="line more" data-tl data-stage={m} data-what="All comments" tabindex="-1" onclick={() => onpanel("comments")}><span class="rt"><span class="nm">All {threads.length} comments</span></span><span class="go" use:icon={["chevron-right", 14]}></span></button>{/if}
            <p class="tlsub">Versions · {vers.length}</p>
            {#each vers.slice(0, 3) as v (v.id)}
              <button class="ver" data-tl data-stage={m} data-what="Version" tabindex="-1" onclick={() => onpanel("versions")}>
                <span class="rt"><span class="nm">{v.name}</span><span class="mt">{when(v.created)}</span></span>{#if tagOf(v.created)}<span class="ptag sm">{tagOf(v.created)}</span>{/if}
              </button>
            {/each}
            <button class="line more" data-tl data-stage={m} data-what="All versions" tabindex="-1" onclick={() => onpanel("versions")}>
              <span class="rt"><span class="nm">{vers.length ? "Every version" : "Keep a version"}</span></span><span class="go" use:icon={["chevron-right", 14]}></span>
            </button>
          {/if}
        {:else if m === "submit"}
          <button class="line" data-tl data-stage={m} data-what="Submissions" tabindex="-1" onclick={() => void commands.run("tools.submissions")}>
            <span class="rt"><span class="nm">Submissions</span><span class="mt">Where it has gone, and where it could go</span></span><span class="go" use:icon={["chevron-right", 14]}></span>
          </button>
          {#if note}
            <button class="line" data-tl data-stage={m} data-what="Submit" tabindex="-1" onclick={() => void commands.run("note.submit")}>
              <span class="rt"><span class="nm">Submit to a magazine…</span></span>
            </button>
            <button class="line" data-tl data-stage={m} data-what="Export" tabindex="-1" onclick={() => void commands.run("note.export")}>
              <span class="rt"><span class="nm">Export</span><span class="mt">Word, PDF or EPUB</span></span>
            </button>
          {/if}
        {:else if m === "publish"}
          <button class="line" data-tl data-stage={m} data-what="The book" tabindex="-1" onclick={() => go("publish")}>
            <span class="rt"><span class="nm">The book</span><span class="mt">Its parts, front and back matter</span></span><span class="go" use:icon={["chevron-right", 14]}></span>
          </button>
          {#if work.folder}
            <button class="line" data-tl data-stage={m} data-what="Compile" tabindex="-1" onclick={() => void commands.run("work.compile")}>
              <span class="rt"><span class="nm">Compile…</span><span class="mt">Word, PDF or EPUB, every part in order</span></span>
            </button>
          {/if}
        {/if}
        {#if i === atIdx && stages[i + 1]}
          <button class="line next" data-tl data-stage={m} data-what="Move on" tabindex="-1" onclick={() => void moveTo(stages[i + 1])}>
            <span class="rt"><span class="nm">Done with {W.MODE_NAMES[m]}: on to {W.MODE_NAMES[stages[i + 1]]}</span></span><span class="go" use:icon={["arrow-down", 14]}></span>
          </button>
        {:else if i !== atIdx}
          <button class="line next" data-tl data-stage={m} data-what="Move here" tabindex="-1" onclick={() => void moveTo(m)}>
            <span class="rt"><span class="nm">{i < atIdx ? `Back to ${W.MODE_NAMES[m]}` : `The story is at ${W.MODE_NAMES[m]} now`}</span></span>
          </button>
        {/if}
      </div>
    {/if}
  {/each}
  <div class="sflow">
    <span class="lab">Flow</span>
    <Pick label="This story's flow" value={works.ownFlow(work)} options={flowOptions} onpick={(v) => void works.setFlow(work, v || null)} />
    <button class="ghost small" onclick={onflows}>Your flows…</button>
  </div>
</div>

<style>
  .story {
    padding: 4px 14px 18px;
    display: flex;
    flex-direction: column;
  }
  .shead {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    padding: 8px 0 6px;
  }
  .st {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .kick {
    font: 600 10.5px/1.25 var(--font);
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .stitle {
    font: italic 700 19px/1.2 var(--title-font);
    color: var(--text);
    overflow-wrap: anywhere;
  }
  button {
    font: inherit;
    color: inherit;
    background: none;
    border: 0;
    padding: 0;
    margin: 0;
    cursor: pointer;
    text-align: left;
    width: 100%;
    height: auto;
    min-width: 0;
    box-shadow: none;
    justify-content: flex-start;
  }
  [data-tl] {
    border-radius: var(--radius, 4px);
  }
  [data-tl]:focus-visible {
    outline: 2px solid var(--accent-2, var(--accent));
    outline-offset: -2px;
  }
  .tl {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 4px 8px;
    min-height: 48px;
  }
  .c {
    width: 24px;
    height: 24px;
    border-radius: 50%;
    display: grid;
    place-items: center;
    flex: none;
    font: 700 11px/1 var(--font);
    box-shadow: inset 0 0 0 1.5px var(--muted);
    color: var(--muted);
  }
  .c.done {
    background: var(--accent);
    color: var(--paper);
    box-shadow: none;
  }
  .c.now {
    box-shadow: inset 0 0 0 2px var(--accent-2, var(--accent));
    color: var(--accent-2, var(--accent));
  }
  .rt {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .nm {
    font: 500 14.5px/1.25 var(--font);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tl .nm {
    font-weight: 600;
    font-size: 15px;
  }
  .mt {
    font: 400 12px/1.3 var(--font);
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  kbd {
    font: 500 10.5px/1 var(--font);
    color: var(--muted);
    border: 1px solid var(--line);
    border-radius: 3px;
    padding: 3px 5px;
    white-space: nowrap;
  }
  .chv {
    color: var(--muted);
    display: inline-flex;
    transition: transform 0.15s;
  }
  .tl.open .chv {
    transform: rotate(90deg);
  }
  .tlb {
    padding: 0 0 8px 36px;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .tlp {
    font: italic 400 14px/1.45 var(--serif, var(--font));
    color: var(--muted);
    margin: 0 0 6px;
    padding: 0 6px;
  }
  .tlp.prem {
    color: var(--text);
  }
  .line,
  .part,
  .ver {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 6px;
    min-height: 44px;
  }
  .go {
    color: var(--muted);
    display: inline-flex;
  }
  .line.more .nm,
  .line.next .nm {
    color: var(--accent-ink, var(--accent));
    font-weight: 600;
    font-size: 13px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    background: var(--accent-soft);
    margin: 2px 0 6px;
  }
  .card .kick {
    color: var(--accent-ink, var(--accent));
  }
  .card b {
    font: italic 700 17px/1.25 var(--title-font);
  }
  .idea {
    font: italic 400 14px/1.45 var(--serif, var(--font));
  }
  .gl {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 4px;
    font: 400 12px var(--font);
    color: var(--muted);
  }
  .g {
    flex: 1;
    height: 3px;
    background: color-mix(in srgb, var(--text) 15%, transparent);
    border-radius: 2px;
    overflow: hidden;
  }
  .g i {
    display: block;
    height: 100%;
    background: var(--accent-2, var(--accent));
  }
  .sb {
    margin-top: 6px;
    font: 600 12.5px var(--font);
    color: var(--accent-ink, var(--accent));
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .part.on {
    background: var(--accent-soft);
  }
  .pn {
    font: italic 700 17px/1 var(--title-font);
    color: var(--accent-ink, var(--accent));
    width: 20px;
    text-align: right;
    flex: none;
  }
  .tlsub {
    font: 600 10px/1.2 var(--font);
    letter-spacing: 0.15em;
    text-transform: uppercase;
    color: var(--muted);
    margin: 12px 0 2px 6px;
  }
  .cm {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 8px 6px;
  }
  .who {
    font: 600 11.5px var(--font);
    color: var(--muted);
  }
  .cm q {
    font: italic 400 13.5px/1.4 var(--serif, var(--font));
    color: var(--muted);
    quotes: none;
  }
  .ct {
    font: 400 14px/1.4 var(--font);
  }
  .pass {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    min-height: 44px;
  }
  .pass.on {
    background: var(--accent-soft);
  }
  .ptag {
    flex: none;
    font: 600 10px/22px var(--font);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 0 7px;
    border-radius: 4px;
    color: var(--muted);
    box-shadow: inset 0 0 0 1px var(--line);
    white-space: nowrap;
  }
  .pass.on .ptag {
    color: var(--accent-ink, var(--accent));
    box-shadow: inset 0 0 0 1px var(--accent-ink, var(--accent));
  }
  .ptag.sm {
    margin-left: 8px;
    font-size: 9.5px;
    line-height: 18px;
    padding: 0 5px;
  }
  .pname {
    margin: 4px 0;
    width: 100%;
    box-sizing: border-box;
  }
  .sflow {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-top: 18px;
    padding-top: 8px;
  }
  .sflow .lab {
    font: 600 10.5px/1.2 var(--font);
    letter-spacing: 0.13em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .sflow button.small {
    width: auto;
    color: var(--accent-ink, var(--accent));
  }
  .empty {
    padding: 8px 4px;
  }
</style>
