<script lang="ts">
  // 0.35.0, Settings › Views and works › Flow (his ask: "let me customize my flow to my style… a couple pre-made
  // ones… but also let me define and save mine and use it as default"). The flows, ready-made then his; tap one to
  // see its stages as the Story panel will show them; his own can be named, given stages in his order (drag), a line
  // per stage, or deleted. One of them is used for every story without its own; a story picks its own in its
  // Story panel. Kept in the vault (`_works/_flows.md`), so the phone and the laptop share them.
  import { works as W } from "@wb/core";
  import { works } from "../state/works.svelte";
  import Pick from "../kit/Pick.svelte";
  import SortList from "../kit/SortList.svelte";
  import Toggle from "../kit/Toggle.svelte";
  import { icon } from "../kit/icon";

  const flows = $derived(works.flows);
  const mine = $derived(works.mine);
  const def = $derived(works.defaultFlow);
  let open: string | null = $state(null);
  let stageRow: string | null = $state(null);

  const isMine = (id: string) => mine.some((f) => f.id === id);
  const save = (next: W.Flow[], d = def) => void works.saveFlows(next, d);
  const update = (id: string, patch: Partial<W.Flow>) => save(mine.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  /** How many stories follow a flow of their own. */
  const usedBy = (id: string) => works.list.filter((w) => w.data?.flow === id).length;

  function newFlow(from?: W.Flow) {
    const id = `mine-${Date.now().toString(36)}`;
    const base = from && from.stages.length ? from : { stages: ["write", "edit", "submit"] as W.Mode[], notes: undefined };
    let name = from ? `My ${from.name.toLowerCase()}` : "My flow";
    for (let n = 2; mine.some((f) => f.name === name); n++) name = `${from ? `My ${from.name.toLowerCase()}` : "My flow"} ${n}`;
    save([...mine, { id, name, stages: [...base.stages], ...(base.notes ? { notes: { ...base.notes } } : {}) }]);
    open = id;
  }
  function remove(id: string) {
    save(mine.filter((f) => f.id !== id), def === id ? W.KIND_FLOW : def);
    open = null;
  }
  /** His flow's stages as a SortList: the ones in it first, in its order, then the others, greyed. */
  const stageIds = (f: W.Flow) => [...f.stages, ...W.FLOW_STAGES.filter((m) => !f.stages.includes(m))];
  function toggleStage(f: W.Flow, m: W.Mode, on: boolean) {
    const stages = on ? [...f.stages, m] : f.stages.filter((x) => x !== m);
    if (!stages.length) return;
    update(f.id, { stages });
  }
  function moveStage(f: W.Flow, m: W.Mode, to: number) {
    const all = stageIds(f).filter((x) => x !== m);
    all.splice(to, 0, m);
    const inFlow = new Set(f.stages);
    update(f.id, { stages: all.filter((x) => inFlow.has(x)) as W.Mode[] });
  }
  const shownStages = (f: W.Flow): W.Mode[] => (f.id === W.KIND_FLOW ? ["plan", "write", "edit", "submit"] : f.stages);
</script>

<p class="muted small">The stages a story goes through, top to bottom in its Story panel. Its mode tabs follow them, and Ctrl+Shift+1–4 open the first four.</p>

<p class="lab">For every story</p>
<Pick label="The flow for every story" value={def} options={flows.map((f) => [f.id, f.name, undefined, "route"] as [string, string, string?, string?])} onpick={(v) => save(mine, v)} />
<p class="muted small">Novels, short stories and poems that have no flow of their own. A story picks its own at the bottom of its Story panel.</p>

<p class="lab">Flows</p>
<div class="flows">
  {#each flows as f (f.id)}
    <div class="flow" class:open={open === f.id}>
      <button class="fhead" onclick={() => (open = open === f.id ? null : f.id)} aria-expanded={open === f.id}>
        <span class="ft">
          <span class="fn">{f.name}{#if f.id === def}<span class="tag">Every story</span>{/if}{#if isMine(f.id)}<span class="tag mine">Yours</span>{/if}</span>
          <span class="fm">{f.id === W.KIND_FLOW ? "Each kind its own stages" : W.stagesLine(f.stages)}</span>
        </span>
        <span class="chv" use:icon={["chevron-right", 15]}></span>
      </button>
      {#if open === f.id}
        <div class="fbody">
          {#if f.about}<p class="about">{f.about}</p>{/if}
          <!-- what the Story panel will show: the stages, top to bottom, with the flow's line for each -->
          <div class="pic" aria-label="How its Story panel looks">
            {#each shownStages(f) as m, i (m)}
              <div class="pst"><span class="pc">{i + 1}</span><span class="pt"><b>{W.MODE_NAMES[m]}</b><span>{f.notes?.[m] ?? W.STAGE_ABOUT[m]}</span></span></div>
            {/each}
          </div>
          {#if isMine(f.id)}
            <p class="lab">Name</p>
            <input type="text" value={f.name} aria-label="The flow's name" onchange={(e) => { const v = e.currentTarget.value.trim(); if (v) update(f.id, { name: v }); }} />
            <p class="lab">Stages <span class="muted">drag to reorder; tap one to take it out or give it a line</span></p>
            <SortList label="Stages of {f.name}" ids={stageIds(f)} name={(id) => W.MODE_NAMES[id as W.Mode]} dim={(id) => !f.stages.includes(id as W.Mode)}
              note={(id) => (f.stages.includes(id as W.Mode) ? "" : "Not in it")} bind:open={stageRow} onmove={(id, to) => moveStage(f, id as W.Mode, to)}>
              {#snippet edit(id)}
                <Toggle label="In this flow" hint={W.STAGE_ABOUT[id as W.Mode]} checked={f.stages.includes(id as W.Mode)} onchange={(v) => toggleStage(f, id as W.Mode, v)} />
                <input type="text" class="gap" placeholder="A line for this stage (optional)" aria-label="A line for {W.MODE_NAMES[id as W.Mode]}" value={f.notes?.[id as W.Mode] ?? ""}
                  onchange={(e) => { const v = e.currentTarget.value.trim(); const notes = { ...(f.notes ?? {}) }; if (v) notes[id as W.Mode] = v; else delete notes[id as W.Mode]; update(f.id, { notes }); }} />
              {/snippet}
            </SortList>
          {/if}
          <div class="acts">
            {#if f.id !== def}<button class="primary" onclick={() => save(mine, f.id)}>Use for every story</button>{/if}
            {#if f.id !== W.KIND_FLOW}<button class="ghost" onclick={() => newFlow(f)}>{isMine(f.id) ? "Copy" : "Make my own from it"}</button>{/if}
            {#if isMine(f.id)}<button class="ghost bad" onclick={() => remove(f.id)}>Delete</button>{/if}
          </div>
          {#if isMine(f.id) && usedBy(f.id)}<p class="muted small">{usedBy(f.id)} {usedBy(f.id) === 1 ? "story follows" : "stories follow"} it; deleted, {usedBy(f.id) === 1 ? "it goes" : "they go"} back to the flow for every story.</p>{/if}
        </div>
      {/if}
    </div>
  {/each}
</div>
<button class="ghost addf" onclick={() => newFlow()}><span use:icon={["plus", 16]}></span> New flow</button>

<style>
  .flows {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .flow.open {
    background: var(--bg-2);
    border-radius: var(--radius, 6px);
  }
  .fhead {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 52px;
    padding: 6px 8px;
    background: none;
    border: 0;
    text-align: left;
    color: var(--text);
    cursor: pointer;
    border-radius: var(--radius, 6px);
    height: auto;
    justify-content: flex-start;
  }
  .ft {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .fn {
    font: 600 14.5px/1.25 var(--font);
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }
  .fm {
    font: 400 12px/1.3 var(--font);
    color: var(--muted);
  }
  .tag {
    font: 600 10px/1 var(--font);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--accent-ink, var(--accent));
    background: var(--accent-soft);
    padding: 4px 6px;
    border-radius: 3px;
  }
  .tag.mine {
    color: var(--muted);
    background: none;
    box-shadow: inset 0 0 0 1px var(--line);
  }
  .chv {
    color: var(--muted);
    display: inline-flex;
    transition: transform 0.15s;
  }
  .flow.open .chv {
    transform: rotate(90deg);
  }
  .fbody {
    padding: 0 10px 12px;
  }
  .about {
    margin: 0 0 8px;
    font: italic 400 14px/1.45 var(--serif, var(--font));
    color: var(--text);
  }
  .pic {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    background: var(--paper);
    border-radius: var(--radius, 6px);
  }
  .pst {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }
  .pc {
    width: 20px;
    height: 20px;
    border-radius: 50%;
    flex: none;
    display: grid;
    place-items: center;
    font: 700 10px/1 var(--font);
    box-shadow: inset 0 0 0 1.5px var(--muted);
    color: var(--muted);
  }
  .pst:first-child .pc {
    box-shadow: inset 0 0 0 2px var(--accent-2, var(--accent));
    color: var(--accent-2, var(--accent));
  }
  .pt {
    display: flex;
    flex-direction: column;
    gap: 1px;
    font: 400 12px/1.3 var(--font);
    color: var(--muted);
  }
  .pt b {
    font: 600 13.5px/1.25 var(--font);
    color: var(--text);
  }
  .acts {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }
  .bad {
    color: var(--bad);
  }
  .addf {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    margin-top: 10px;
    color: var(--accent-ink, var(--accent));
    font-weight: 600;
  }
  .lab {
    margin: 14px 0 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
  }
  .lab .muted {
    font-weight: 400;
  }
  input[type="text"] {
    width: 100%;
  }
  .gap {
    margin-top: 8px;
  }
</style>
