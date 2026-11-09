// Plan: the plot planner. The shape of the story (a framework's beats on its tension curve, with a guide for each
// beat) and its plotlines. Every block here is the same block as in Map and Edit.
import { type Framework, frameworkById, frameworksFor, nearestBeat, tension } from "@wb/core/src/story/index";
import { type Character, type Plan, blocksByBeat, newId, orderIndexFor, storyBlocks, titleFrom } from "@wb/core/src/story/index";
import { characterModal, pickNote, textModal } from "./ask";
import { btn, el, mark, paper, seg, svg } from "./ui";
import type { Data, PlannerView } from "./controller.svelte";

export function drawPlan(v: PlannerView, body: HTMLElement, d: Data) {
  const p = d.plan;
  const fw = frameworkById(p.framework);
  const sub = body.createDiv({ cls: "sp-sub" });
  seg(sub, [["curve", "Curve"], ["lines", "Plotlines"]], v.ui.planMode, (m) => v.setUi({ planMode: m }));
  if (v.narrow) {
    const wrap = sub.createEl("label", { cls: "sp-fwselect" });
    wrap.createSpan({ cls: "sp-label", text: "Framework" });
    const sel = el(wrap, "select", "dropdown");
    for (const f of frameworksFor(p.kind)) sel.createEl("option", { text: f.name, attr: { value: f.id } });
    sel.value = p.framework;
    sel.addEventListener("change", () => void v.change((q) => ({ ...q, framework: sel.value })));
  } else {
    sub.createSpan({ cls: "sp-label", text: "Framework" });
    const pills = sub.createDiv({ cls: "sp-chips" });
    for (const f of frameworksFor(p.kind)) btn(pills, "sp-pill" + (f.id === p.framework ? " is-on" : ""), f.name, () => void v.change((q) => ({ ...q, framework: f.id })));
    sub.createSpan({ cls: "sp-hint", text: "Scenes and ideas here are the same blocks as in Map and Edit." });
  }
  v.ui.beatSel = Math.min(v.ui.beatSel, fw.beats.length - 1);
  if (v.ui.planMode === "lines") return drawLines(v, body, d);
  if (v.narrow) return drawBeatList(v, body, d, fw);
  const wrap = body.createDiv({ cls: "sp-curvewrap" });
  const area = wrap.createDiv({ cls: "sp-curvearea" });
  const guide = wrap.createDiv({ cls: "sp-guide", attr: { "data-keep": "guide" } });
  premise(v, area, d);
  const W = area.clientWidth || 900,
    H = area.clientHeight || 600;
  const X0 = 60,
    X1 = W - 60,
    BASE = H - 70,
    TOP = Math.min(250, H * 0.42);
  const pt = (at: number) => ({ x: X0 + at * (X1 - X0), y: BASE - tension(fw, at) * (BASE - TOP) });
  const s = svg(area, "svg", { width: W, height: H, class: "sp-svg" });
  let path = "";
  for (let i = 0; i <= 80; i++) {
    const q = pt(i / 80);
    path += `${i ? " L" : "M"} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
  }
  svg(s, "path", { d: path, class: "sp-curve" });
  svg(s, "line", { x1: 30, x2: W - 30, y1: H - 34, y2: H - 34, class: "sp-axis" });
  area.createSpan({ cls: "sp-axislabel", text: "Beginning" }).style.cssText = `left:30px;top:${H - 28}px`;
  area.createSpan({ cls: "sp-axislabel", text: "End" }).style.cssText = `right:30px;top:${H - 28}px`;
  const by = blocksByBeat(p, fw);
  fw.beats.forEach((bt, i) => {
    const q = pt(bt.at);
    const on = i === v.ui.beatSel;
    const dot = el(area, "button", "sp-beat" + (on ? " is-sel" : "") + (by[i].length ? " is-full" : " is-empty"));
    dot.style.cssText = `left:${q.x - 9}px;top:${q.y - 9}px`;
    dot.setAttribute("aria-label", bt.name);
    dot.addEventListener("click", () => v.setUi({ beatSel: i }));
    const lb = btn(area, "sp-beatlabel" + (on ? " is-sel" : "") + (by[i].length ? "" : " is-empty"), bt.name, () => v.setUi({ beatSel: i }));
    lb.style.cssText = `left:${q.x}px;top:${q.y + 13}px`;
    const x = Math.max(6, Math.min(W - 132, q.x - 62));
    by[i].slice(0, 3).forEach((b, k) => {
      const c = el(area, "button", "sp-chip" + (v.ui.selItem === b.id ? " is-sel" : ""));
      paper(c, p, b, d.written(b.id));
      mark(c, p, b);
      c.createSpan({ cls: "sp-chiptext", text: b.title });
      c.style.cssText += `;left:${x}px;top:${q.y - 22 - (k + 1) * 31}px`;
      c.addEventListener("click", () => v.setUi({ selItem: b.id, beatSel: i }));
    });
    if (by[i].length > 3) {
      const more = btn(area, "sp-chip sp-more", `+${by[i].length - 3} more`, () => v.setUi({ beatSel: i }));
      more.style.cssText = `left:${x}px;top:${q.y - 22 - 4 * 31}px`;
    }
  });
  guideFor(v, guide, d, fw, v.ui.beatSel, true);
}

function premise(v: PlannerView, parent: HTMLElement, d: Data) {
  const box = parent.createDiv({ cls: "sp-premisebox" });
  box.createDiv({ cls: "sp-label", text: "The story in one sentence" });
  const inp = el(box, "input", "sp-input sp-premise");
  inp.value = d.plan.premise;
  inp.placeholder = "Who wants what, and what stands in the way?";
  inp.readOnly = d.readOnly;
  inp.addEventListener("change", () => void v.change((q) => ({ ...q, premise: inp.value })));
}

/** The guide for one beat: what it is, questions, its blocks, a new scene, loose ideas; and the protagonist. */
function guideFor(v: PlannerView, g: HTMLElement, d: Data, fw: Framework, i: number, full: boolean) {
  const p = d.plan;
  const bt = fw.beats[i];
  const by = blocksByBeat(p, fw);
  g.createDiv({ cls: "sp-label sp-accent", text: `Beat ${i + 1} of ${fw.beats.length} · around ${Math.round(bt.at * 100)}%` });
  if (full) g.createEl("h2", { cls: "sp-h", text: bt.name });
  g.createEl("p", { cls: "sp-guidetext", text: bt.guide });
  g.createDiv({ cls: "sp-label", text: "Ask yourself" });
  for (const q of bt.questions) g.createDiv({ cls: "sp-question", text: q });
  g.createDiv({ cls: "sp-label", text: "In this beat" });
  if (!by[i].length) g.createDiv({ cls: "sp-warn", text: "Nothing here yet." });
  for (const b of by[i]) {
    const r = el(g, "button", "sp-guiderow" + (v.ui.selItem === b.id ? " is-sel" : ""));
    paper(r.createSpan({ cls: "sp-swatch" }), p, b, d.written(b.id));
    r.createSpan({ cls: "sp-guidetitle" + (b.crossed ? " is-crossed" : ""), text: b.title });
    r.createSpan({ cls: "sp-muted", text: b.crossed ? "crossed out" : d.written(b.id) ? "" : "not written yet" });
    r.addEventListener("click", () => v.setUi({ selItem: b.id }));
  }
  if (!d.readOnly) {
    const acts = g.createDiv({ cls: "sp-row sp-wrap" });
    btn(acts, "sp-btn mod-cta", "+ New scene here", () => void newHere(v, bt.at, "New scene", ""));
    if (!p.manuscript)
      btn(acts, "sp-btn", "Link a note…", () =>
        pickNote(p.folder, new Set(p.blocks.map((b) => b.note ?? "")), (path) => void v.story!.linkNote(path, orderIndexFor(v.story!.plan(), bt.at))),
      );
    g.createDiv({ cls: "sp-muted", text: "A new scene shows in Map and Edit as “not written yet”, in its place in the story." });
  }
  const ih = g.createDiv({ cls: "sp-row" });
  ih.createSpan({ cls: "sp-label sp-grow", text: "Loose ideas" });
  if (!d.readOnly)
    btn(ih, "sp-link-btn", "+ Idea", () =>
      textModal({ title: "New idea", label: "Idea", placeholder: "Something that might go somewhere", ok: "Add", onDone: (t) => void v.change((q) => ({ ...q, ideas: [...q.ideas, { id: newId(), text: t }] })) }),
    );
  if (!p.ideas.length) g.createDiv({ cls: "sp-muted", text: "Ideas that have no place yet. Put one in this beat when you know where it goes." });
  for (const idea of p.ideas) {
    const r = g.createDiv({ cls: "sp-idea" });
    r.createSpan({ cls: "sp-grow", text: idea.text });
    if (!d.readOnly) {
      btn(r, "sp-link-btn", "Put here", () => void newHere(v, bt.at, titleFrom(idea.text), idea.text).then(() => v.change((q) => ({ ...q, ideas: q.ideas.filter((x) => x.id !== idea.id) }))));
      btn(r, "sp-iconbtn", "", () => void v.change((q) => ({ ...q, ideas: q.ideas.filter((x) => x.id !== idea.id) })), "x").setAttribute("aria-label", "Remove the idea");
    }
  }
  characters(v, g, d);
  places(v, g, d);
}

async function newHere(v: PlannerView, at: number, title: string, idea: string) {
  const st = v.story;
  if (!st || v.viewing) return;
  const p = st.plan();
  const k = orderIndexFor(p, at);
  const prev = storyBlocks(p)[k - 1];
  const id = await st.addBlock(title, { at, idea, lane: prev?.lane ?? null, mx: (prev?.mx ?? 40) + 30, my: (prev?.my ?? 40) + 100 }, k);
  v.setUi({ selItem: id });
}

/** The protagonist (the first character) with what they want, and the others as chips. */
function characters(v: PlannerView, g: HTMLElement, d: Data) {
  const p = d.plan;
  g.createDiv({ cls: "sp-label", text: "Protagonist" });
  const pro: Character = p.characters[0] ?? { id: newId(), name: "", wants: "", because: "", but: "", change: "" };
  const field = (label: string, key: keyof Character, ph: string) => {
    const r = g.createDiv({ cls: "sp-insrow" });
    r.createSpan({ cls: "sp-inslab", text: label });
    const i = el(r, "input", "sp-input");
    i.value = pro[key];
    i.placeholder = ph;
    i.readOnly = d.readOnly;
    i.addEventListener("change", () =>
      void v.change((q) => {
        const cur = q.characters[0] ?? pro;
        const n = { ...cur, [key]: i.value.trim() };
        return { ...q, characters: q.characters.length ? [n, ...q.characters.slice(1)] : [n] };
      }),
    );
  };
  field("Name", "name", "Il guardiano");
  field("Wants", "wants", "What they are after");
  field("Because", "because", "Why it matters to them");
  field("But", "but", "What stands in the way");
  const others = p.characters.slice(1);
  const row = g.createDiv({ cls: "sp-chips" });
  for (const c of others) btn(row, "sp-pill", c.name || "Unnamed", () => !d.readOnly && editCharacter(v, c));
  if (!d.readOnly)
    btn(row, "sp-pill sp-pilladd", "+ Character", () =>
      characterModal({ id: newId(), name: "", wants: "", because: "", but: "", change: "" }, true, (c) => void v.change((q) => ({ ...q, characters: [...(q.characters.length ? q.characters : [pro]), c] }))),
    );
}
/** Places: where it happens (kept from the 1.x mind map). */
function places(v: PlannerView, g: HTMLElement, d: Data) {
  const p = d.plan;
  g.createDiv({ cls: "sp-label", text: "Places" });
  const row = g.createDiv({ cls: "sp-chips" });
  for (const x of p.places)
    btn(row, "sp-pill", x.text, () =>
      !d.readOnly &&
      textModal({
        title: "Place",
        label: "Place",
        value: x.text,
        onDone: (t) => void v.change((q) => ({ ...q, places: q.places.map((y) => (y.id === x.id ? { ...y, text: t } : y)) })),
        remove: () => void v.change((q) => ({ ...q, places: q.places.filter((y) => y.id !== x.id) })),
      }),
    );
  if (!d.readOnly)
    btn(row, "sp-pill sp-pilladd", "+ Place", () =>
      textModal({ title: "New place", label: "Place", placeholder: "Il faro", ok: "Add", onDone: (t) => void v.change((q) => ({ ...q, places: [...q.places, { id: newId(), text: t }] })) }),
    );
}
function editCharacter(v: PlannerView, c: Character) {
  characterModal(c, false, (n) => void v.change((q) => ({ ...q, characters: q.characters.map((x) => (x.id === n.id ? n : x)) })), () => void v.change((q) => ({ ...q, characters: q.characters.filter((x) => x.id !== c.id) })));
}

/** On a phone: the beats as a list, the chosen one open with its guide. */
function drawBeatList(v: PlannerView, body: HTMLElement, d: Data, fw: Framework) {
  const p = d.plan;
  const sc = body.createDiv({ cls: "sp-beatlist", attr: { "data-keep": "beatlist" } });
  premise(v, sc, d);
  const by = blocksByBeat(p, fw);
  fw.beats.forEach((bt, i) => {
    const on = i === v.ui.beatSel;
    const item = sc.createDiv({ cls: "sp-beatitem" + (on ? " is-sel" : "") });
    const head = el(item, "button", "sp-beathead");
    head.setAttribute("aria-expanded", String(on));
    head.createSpan({ cls: "sp-dot " + (by[i].length ? "is-full" : "is-empty") });
    const t = head.createSpan({ cls: "sp-grow" });
    t.createSpan({ cls: "sp-beatname" + (by[i].length ? "" : " is-empty"), text: bt.name });
    t.createSpan({ cls: "sp-muted", text: ` · ~${Math.round(bt.at * 100)}%` });
    head.addEventListener("click", () => v.setUi({ beatSel: i }));
    const chips = item.createDiv({ cls: "sp-chips" });
    for (const b of by[i]) {
      const c = el(chips, "button", "sp-chipflat" + (v.ui.selItem === b.id ? " is-sel" : ""));
      paper(c, p, b, d.written(b.id));
      mark(c, p, b);
      c.createSpan({ text: b.title });
      c.addEventListener("click", () => v.setUi({ selItem: b.id, beatSel: i }));
    }
    if (on) guideFor(v, item.createDiv({ cls: "sp-guidein" }), d, fw, i, false);
  });
}

/** Plotlines: one row each, the blocks in story order along it. */
function drawLines(v: PlannerView, body: HTMLElement, d: Data) {
  const p = d.plan;
  const sc = body.createDiv({ cls: "sp-lines", attr: { "data-keep": "lines" } });
  const top = sc.createDiv({ cls: "sp-row sp-wrap" });
  top.createSpan({ cls: "sp-muted sp-grow", text: "A plotline is a thread of the story: in Edit it gives each block its colour." });
  if (!d.readOnly) btn(top, "sp-btn", "+ Plotline", () => v.newLane());
  const blocks = storyBlocks(p);
  const rows: { id: string | null; name: string; color: string }[] = [...p.lanes.map((l) => ({ id: l.id as string | null, name: l.name, color: l.color }))];
  if (!p.lanes.length || blocks.some((b) => !p.lanes.some((l) => l.id === b.lane))) rows.push({ id: null, name: p.lanes.length ? "No plotline" : "The story", color: "var(--text-faint)" });
  const fw = frameworkById(p.framework);
  const grid = sc.createDiv({ cls: "sp-lanegrid" });
  if (!v.narrow) grid.style.gridTemplateColumns = `170px repeat(${Math.max(1, blocks.length)}, 132px)`;
  if (!v.narrow) {
    grid.createDiv();
    blocks.forEach((b) => grid.createDiv({ cls: "sp-lanecol", text: b.crossed ? "×" : `${blocks.filter((x) => !x.crossed).indexOf(b) + 1} · ${fw.beats[nearestBeat(fw, b.at)].name}` }));
  }
  for (const r of rows) {
    const head = el(grid, "button", "sp-lanehead");
    head.createSpan({ cls: "sp-dot" }).style.background = r.color;
    head.createSpan({ text: r.name });
    head.createSpan({ cls: "sp-muted", text: String(blocks.filter((b) => (b.lane && p.lanes.some((l) => l.id === b.lane) ? b.lane : null) === r.id).length) });
    if (r.id && !d.readOnly) {
      const l = p.lanes.find((x) => x.id === r.id)!;
      head.addEventListener("click", () =>
        textModal({
          title: "Plotline",
          label: "Name",
          value: l.name,
          onDone: (t) => void v.change((q) => ({ ...q, lanes: q.lanes.map((x) => (x.id === l.id ? { ...x, name: t } : x)) })),
          remove: () => void v.change((q) => ({ ...q, lanes: q.lanes.filter((x) => x.id !== l.id), blocks: q.blocks.map((b) => (b.lane === l.id ? { ...b, lane: null } : b)) })),
        }),
      );
    }
    const mine = (b: (typeof blocks)[number]) => (b.lane && p.lanes.some((l) => l.id === b.lane) ? b.lane : null) === r.id;
    if (v.narrow) {
      const chips = grid.createDiv({ cls: "sp-chips sp-lanechips" });
      for (const b of blocks.filter(mine)) laneChip(v, chips, d, b);
      if (!blocks.some(mine)) chips.createSpan({ cls: "sp-muted", text: "No blocks yet." });
    } else
      for (const b of blocks) {
        const cell = grid.createDiv({ cls: "sp-lanecell" });
        if (mine(b)) laneChip(v, cell, d, b);
      }
  }
}
function laneChip(v: PlannerView, parent: HTMLElement, d: Data, b: ReturnType<typeof storyBlocks>[number]) {
  const c = el(parent, "button", "sp-chipflat" + (v.ui.selItem === b.id ? " is-sel" : ""));
  paper(c, d.plan, b, d.written(b.id));
  mark(c, d.plan, b);
  c.createSpan({ text: b.title });
  c.addEventListener("click", () => v.setUi({ selItem: b.id }));
}
