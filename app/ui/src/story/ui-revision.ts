// Revision: the author's steps, one at a time, each with its questions and a tool. Finishing a step, or leaving it
// after changes, saves a named version of the whole story (see view.ts).
import { frameworkById, nearestBeat } from "@wb/core/src/story/index";
import { type Block, type Plan, blocksByBeat, liveBlocks, numberOf, outOfShape, storyBlocks } from "@wb/core/src/story/index";
import { GENERIC_CHECKS, QUESTIONNAIRE, STEPS, doneName, flowFor, stepIds } from "@wb/core/src/story/index";
import { btn, el, mark, paper, seg, svg, follow } from "./ui";
import { povOptions } from "./ui-edit";
import { defaultPos } from "./controller.svelte";
import type { Data, PlannerView } from "./controller.svelte";

export function drawRevision(v: PlannerView, wrap: HTMLElement, d: Data) {
  const p = d.plan;
  const box = wrap.createDiv({ cls: "sp-rev", attr: { "data-keep": "rev" } });
  const flow = flowFor(p.kind);
  const ids = stepIds(p.kind);
  const cur = v.currentStep(p);
  const step = STEPS[cur];
  const no = ids.indexOf(cur) + 1;
  const done = (s: string) => p.revision.done.includes(`${p.kind}:${s}`);
  // the steps, as numbered dots in their groups
  const bar = box.createDiv({ cls: "sp-stepper" });
  let n = 0;
  for (const [g, list] of flow) {
    const grp = bar.createDiv({ cls: "sp-stepgroup" });
    grp.createDiv({ cls: "sp-steplab", text: g });
    const row = grp.createDiv({ cls: "sp-steprow" });
    for (const s of list) {
      n += 1;
      const b = btn(row, "sp-stepdot" + (s === cur ? " is-on" : done(s) ? " is-done" : ""), done(s) ? "✓" : String(n), () => void v.goStep(s));
      b.title = `${n} · ${STEPS[s].name}`;
      b.setAttribute("aria-current", String(s === cur));
    }
  }
  bar.createSpan({ cls: "sp-muted sp-stepcount", text: `${ids.filter(done).length} of ${ids.length} done` });
  const page = box.createDiv({ cls: "sp-steppage" });
  const head = page.createDiv({ cls: "sp-stephead2" });
  const t = head.createDiv({ cls: "sp-grow" });
  t.createDiv({ cls: "sp-label", text: `Step ${no} of ${ids.length} · ${flow.find((f) => f[1].includes(cur))![0]}` });
  t.createEl("h2", { cls: "sp-h", text: step.name });
  if (step.pass) btn(head, "sp-btn", "Check it on the board →", () => v.setUi({ editPane: "board", pass: step.pass! }));
  if (!d.readOnly) {
    const isDone = done(cur);
    const next = ids[no];
    btn(head, "sp-btn" + (isDone ? " sp-done" : " mod-cta"), isDone ? "✓ Done · undo" : next ? "Done · next step →" : "Done", () => void v.finishStep());
    page.createDiv({ cls: "sp-muted sp-right", text: isDone ? "A version was saved when you finished it." : `Saves “${v.versionFileFor(doneName(no, step))}”${next ? ` and opens step ${no + 1}` : ""}.` });
  }
  const qs = page.createDiv({ cls: "sp-questions" });
  for (const q of step.questions) qs.createDiv({ cls: "sp-qcard", text: q });
  const tool = page.createDiv({ cls: "sp-tool" });
  switch (step.tool) {
    case "structure":
      return structure(v, tool, d);
    case "plot":
      return plot(v, tool, d);
    case "quest":
      return quest(v, tool, d);
    case "theme":
      return theme(v, tool, d);
    case "pov":
      return pov(v, tool, d);
    case "time":
      return timeline(v, tool, d, box);
    default:
      return generic(v, tool, d, cur);
  }
}

const rev = (v: PlannerView, patch: Partial<Plan["revision"]>) => v.change((q) => ({ ...q, revision: { ...q.revision, ...patch } }));

function chip(parent: HTMLElement, d: Data, b: Block, onClick: () => void) {
  const c = el(parent, "button", "sp-chipflat");
  paper(c, d.plan, b, d.written(b.id));
  mark(c, d.plan, b);
  c.createSpan({ text: b.title });
  c.addEventListener("click", onClick);
  return c;
}

function structure(v: PlannerView, t: HTMLElement, d: Data) {
  const p = d.plan;
  const fw = frameworkById(p.framework);
  const h = t.createDiv({ cls: "sp-row" });
  h.createSpan({ cls: "sp-label", text: `Beats of ${fw.name}` });
  h.createSpan({ cls: "sp-muted", text: "The same beats as in Plan. Tap a block to move it to the next beat." });
  const cols = t.createDiv({ cls: "sp-beatcols" });
  blocksByBeat(p, fw).forEach((list, i) => {
    const c = cols.createDiv({ cls: "sp-beatcol" + (list.length ? "" : " is-empty") });
    c.createDiv({ cls: "sp-beatcoltitle", text: fw.beats[i].name });
    for (const b of list) chip(c, d, b, () => !d.readOnly && void v.change((q) => ({ ...q, blocks: q.blocks.map((x) => (x.id === b.id ? { ...x, at: fw.beats[(i + 1) % fw.beats.length].at } : x)) })));
    if (!list.length) c.createDiv({ cls: "sp-warn", text: "Nothing here. Missing, or skipped on purpose?" });
  });
  const off = outOfShape(p, fw);
  if (off.length) t.createDiv({ cls: "sp-warn", text: off.map((b) => `${numberOf(p, b.id)} · ${b.title} sits in “${fw.beats[nearestBeat(fw, b.at)].name}” but comes after a later beat.`).join(" ") });
}

function plot(v: PlannerView, t: HTMLElement, d: Data) {
  const p = d.plan;
  const pro = p.characters[0];
  const h = t.createDiv({ cls: "sp-row" });
  h.createSpan({ cls: "sp-label", text: `Protagonist${pro?.name ? ": " + pro.name : ""}` });
  h.createSpan({ cls: "sp-muted", text: "The same card as in Plan." });
  const g = t.createDiv({ cls: "sp-grid2" });
  const fields: [keyof NonNullable<typeof pro>, string, string][] = [["wants", "Wants", "What they are after"], ["because", "Because", "Why it matters to them"], ["but", "But", "What stands in the way"], ["change", "Change", "How they are different at the end"]];
  for (const [k, label, ph] of fields) {
    const f = g.createDiv({ cls: "sp-field" });
    f.createDiv({ cls: "sp-label", text: label });
    const i = el(f, "input", "sp-input");
    i.value = pro ? String(pro[k] ?? "") : "";
    i.placeholder = ph;
    i.readOnly = d.readOnly;
    i.addEventListener("change", () =>
      void v.change((q) => {
        const c = q.characters[0] ?? { id: "c" + Date.now().toString(36), name: "", wants: "", because: "", but: "", change: "" };
        const nc = { ...c, [k]: i.value.trim() };
        return { ...q, characters: q.characters.length ? [nc, ...q.characters.slice(1)] : [nc] };
      }),
    );
  }
  t.createDiv({ cls: "sp-label", text: "The plot, block by block" });
  for (const b of storyBlocks(p)) {
    const r = t.createDiv({ cls: "sp-plotrow" + (b.crossed ? " is-crossed" : "") });
    mark(r, p, b);
    r.createSpan({ cls: "sp-plottitle", text: b.title });
    const tx = d.textOf(b.id).replace(/%%[\s\S]*?%%/g, "").trim();
    r.createSpan({ cls: "sp-muted sp-ellipsis", text: tx ? tx.slice(0, 160) : `Idea: ${b.idea || "—"}` });
    r.addEventListener("click", () => v.setUi({ selItem: b.id, editPane: "board" }));
  }
}

function quest(v: PlannerView, t: HTMLElement, d: Data) {
  const p = d.plan;
  if (!p.characters.length) return void t.createDiv({ cls: "sp-muted", text: "No characters yet. Add them in Plan (the protagonist, then + Character)." });
  const who = p.characters.find((c) => c.id === v.ui.char) ?? p.characters[0];
  const row = t.createDiv({ cls: "sp-chips" });
  for (const c of p.characters) btn(row, "sp-pill" + (c.id === who.id ? " is-on" : ""), c.name || "Unnamed", () => v.setUi({ char: c.id }));
  const answered = QUESTIONNAIRE.filter((_, i) => (p.revision.answers[`${who.id}|${i}`] ?? "").trim()).length;
  row.createSpan({ cls: "sp-muted", text: `${answered} of ${QUESTIONNAIRE.length} answered` });
  QUESTIONNAIRE.forEach((q, i) => {
    const f = t.createDiv({ cls: "sp-field" });
    f.createDiv({ cls: "sp-qtext", text: q });
    const inp = el(f, "input", "sp-input");
    inp.value = p.revision.answers[`${who.id}|${i}`] ?? "";
    inp.placeholder = "Your answer";
    inp.readOnly = d.readOnly;
    inp.addEventListener("change", () => void v.change((x) => ({ ...x, revision: { ...x.revision, answers: { ...x.revision.answers, [`${who.id}|${i}`]: inp.value } } })));
  });
}

function theme(v: PlannerView, t: HTMLElement, d: Data) {
  const p = d.plan;
  const f = t.createDiv({ cls: "sp-field" });
  f.createDiv({ cls: "sp-label", text: "The story is about…" });
  const inp = el(f, "input", "sp-input");
  inp.value = p.revision.theme || p.themes[0]?.text || "";
  inp.placeholder = "One sentence";
  inp.readOnly = d.readOnly;
  inp.addEventListener("change", () => void rev(v, { theme: inp.value }));
  const h = t.createDiv({ cls: "sp-row" });
  h.createSpan({ cls: "sp-label", text: "Motifs: where they appear" });
  h.createSpan({ cls: "sp-muted", text: "Found in the text by themselves." });
  const live = liveBlocks(p);
  const tb = t.createDiv({ cls: "sp-motifs" });
  const hr = tb.createDiv({ cls: "sp-motifrow sp-motifhead" });
  hr.createSpan({ cls: "sp-motifword" });
  live.forEach((b, i) => (hr.createSpan({ cls: "sp-motifcell", text: String(i + 1) }).title = b.title));
  for (const m of p.revision.motifs) {
    const r = tb.createDiv({ cls: "sp-motifrow" });
    const w = r.createSpan({ cls: "sp-motifword", text: m });
    if (!d.readOnly) btn(w, "sp-iconbtn", "", () => void rev(v, { motifs: p.revision.motifs.filter((x) => x !== m) }), "x").setAttribute("aria-label", "Remove");
    let hits = 0;
    for (const b of live) {
      const on = (d.textOf(b.id) + " " + b.idea).toLowerCase().includes(m.toLowerCase());
      hits += on ? 1 : 0;
      r.createSpan({ cls: "sp-motifcell" }).createSpan({ cls: "sp-motifdot" + (on ? " is-on" : "") });
    }
    r.createSpan({ cls: "sp-muted", text: `in ${hits} of ${live.length}` });
  }
  if (!d.readOnly) {
    const add = t.createDiv({ cls: "sp-row" });
    const i = el(add, "input", "sp-input");
    i.placeholder = "Add a word or an image";
    const go = () => i.value.trim() && !p.revision.motifs.includes(i.value.trim()) && void rev(v, { motifs: [...p.revision.motifs, i.value.trim()] });
    i.addEventListener("keydown", (e) => e.key === "Enter" && go());
    btn(add, "sp-btn", "Add", go);
  }
}

function pov(v: PlannerView, t: HTMLElement, d: Data) {
  const p = d.plan;
  const opts = povOptions(p);
  t.createDiv({ cls: "sp-muted", text: "Tap to change. The names are your characters, from Plan." });
  const used = new Set<number>();
  for (const b of liveBlocks(p)) {
    const k = (p.revision.pov[b.id] ?? 0) % opts.length;
    used.add(k);
    const r = t.createDiv({ cls: "sp-plotrow" });
    mark(r, p, b);
    r.createSpan({ cls: "sp-plottitle", text: b.title });
    const c = btn(r, "sp-pill sp-pov sp-pov" + (k % 3), opts[k], () => !d.readOnly && void rev(v, { pov: { ...p.revision.pov, [b.id]: (k + 1) % opts.length } }));
    c.setAttribute("aria-label", `Point of view: ${opts[k]}`);
  }
  t.createDiv({ cls: used.size > 1 ? "sp-warn" : "sp-ok", text: used.size > 1 ? `${used.size} points of view. Check that every switch is deliberate and clear from its first line.` : "One point of view throughout." });
}

function generic(v: PlannerView, t: HTMLElement, d: Data, cur: string) {
  const p = d.plan;
  const step = STEPS[cur];
  t.createDiv({ cls: "sp-label", text: "Checklist for this step" });
  (step.checks ?? GENERIC_CHECKS).forEach((c, i) => {
    const key = `${p.kind}:${cur}:${i}`;
    const on = p.revision.checks.includes(key);
    const b = btn(t, "sp-check" + (on ? " is-on" : ""), c, () => !d.readOnly && void rev(v, { checks: on ? p.revision.checks.filter((k) => k !== key) : [...p.revision.checks, key] }));
    b.prepend(createSpanBox(on));
    b.setAttribute("aria-pressed", String(on));
  });
  t.createDiv({ cls: "sp-muted", text: step.pass ? "This step also has a pass on the board: each block gets a badge for it, and you tick blocks off as you go." : "Comments you leave on the blocks stay with them, through every version." });
}
const createSpanBox = (on: boolean) => {
  const s = document.createElement("span");
  s.className = "sp-checkbox";
  s.textContent = on ? "✓" : "";
  return s;
};

// ---------- the time line, three ways ----------

function timeline(v: PlannerView, t: HTMLElement, d: Data, scroller: HTMLElement) {
  const p = d.plan;
  const h = t.createDiv({ cls: "sp-row sp-wrap" });
  h.createSpan({ cls: "sp-label", text: "Time line" });
  seg(h, [["line", "Line of time"], ["tracks", "Tracks"], ["chart", "Told vs happened"]], v.ui.tl, (x) => v.setUi({ tl: x }), "sp-segsmall");
  h.createSpan({ cls: "sp-muted", text: v.ui.tl === "chart" ? "Drag a point up or down to change when it happens." : "Drag a block left or right to change when it happens. Set “When” in a block’s panel." });
  const holder = t.createDiv({ cls: "sp-tlholder" });
  const W = Math.max(320, Math.min(1400, (holder.clientWidth || scroller.clientWidth || 800) - 2));
  const draw = (over: { id: string; pos: number } | null) => {
    holder.empty();
    drawTimeline(v, holder, d, W, over);
  };
  draw(null);
  const unplaced = liveBlocks(p).filter((b) => !b.when);
  if (unplaced.length) {
    const r = t.createDiv({ cls: "sp-chips" });
    r.createSpan({ cls: "sp-muted", text: "Not placed in time yet:" });
    for (const b of unplaced) btn(r, "sp-pill sp-pilladd", `${b.title} · place`, () => !d.readOnly && void v.change((q) => ({ ...q, blocks: q.blocks.map((x) => (x.id === b.id ? { ...x, when: { pos: defaultPos(q, b.id), label: "" } } : x)) })));
  }
  const told = liveBlocks(p).filter((b) => b.when);
  const jumps = told.filter((b, k) => k && b.when!.pos < told[k - 1].when!.pos);
  t.createDiv({ cls: jumps.length ? "sp-tlsum" : "sp-ok", text: jumps.length ? `The story jumps back in time ${jumps.length === 1 ? "once" : jumps.length + " times"}: ${jumps.map((b) => `${numberOf(p, b.id)} · ${b.title}${b.when!.label ? ` (${b.when!.label})` : ""}`).join(", ")}. Each jump should be clear from its first sentence.` : "Told in the order it happened." });
  (holder as any).__redraw = draw;
}

function drawTimeline(v: PlannerView, holder: HTMLElement, d: Data, W: number, over: { id: string; pos: number } | null) {
  const p = d.plan;
  const posOf = (b: Block) => (over && over.id === b.id ? over.pos : b.when!.pos);
  const placed = storyBlocks(p).filter((b) => b.when && (v.ui.showCrossed || !b.crossed));
  const told = placed.filter((b) => !b.crossed);
  const vx = (pos: number) => 40 + (pos / 100) * (W - 80);
  const label = (b: Block) => `${numberOf(p, b.id) || "×"} · ${b.title}`;
  const fit = (s: string, w: number) => (s.length > Math.floor((w - 14) / 6.4) ? s.slice(0, Math.floor((w - 14) / 6.4) - 1) + "…" : s);
  let H = 300;
  const kind = v.ui.tl;
  const lanes = [...p.lanes.map((l) => ({ id: l.id as string | null, name: l.name, color: l.color })), { id: null, name: p.lanes.length ? "No plotline" : "The story", color: "#9a9a9a" }].filter((l) => placed.some((b) => (p.lanes.some((x) => x.id === b.lane) ? b.lane : null) === l.id));
  if (kind === "tracks") H = 50 + lanes.length * 92 + 40;
  const s = svg(holder, "svg", { width: W, height: H, class: "sp-tl" });
  const T = (x: number, y: number, txt: string, cls: string, anchor = "middle") => {
    const e = svg(s, "text", { x, y, class: cls, "text-anchor": anchor });
    e.textContent = txt;
    return e;
  };
  const ruler = (y: number) => {
    svg(s, "path", { d: `M ${vx(0)} ${y} L ${vx(100)} ${y}`, class: "sp-tlaxis" });
    svg(s, "path", { d: `M ${vx(100) - 8} ${y - 5} L ${vx(100)} ${y} L ${vx(100) - 8} ${y + 5}`, class: "sp-tlaxis" });
    T(vx(0), y + 18, "Earlier", "sp-tltext", "start");
    T(vx(100), y + 18, "Later", "sp-tltext", "end");
    for (let k = 1; k < 10; k++) svg(s, "path", { d: `M ${vx(k * 10)} ${y - 3} L ${vx(k * 10)} ${y + 3}`, class: "sp-tlaxis" });
  };
  const color = (b: Block) => p.lanes.find((l) => l.id === b.lane)?.color ?? "#9a9a9a";
  const grab = (b: Block, g: SVGElement, axis: "x" | "y", toPos: (cx: number, cy: number) => number) => {
    if (d.readOnly) return;
    g.addEventListener("pointerdown", (e: Event) => {
      const pe = e as PointerEvent;
      pe.stopPropagation();
      const r = (s as unknown as Element).getBoundingClientRect();
      let pos = b.when!.pos;
      follow(pe, holder, {
        move: (_dx, _dy, ev) => {
          pos = Math.round(Math.max(0, Math.min(100, toPos(ev.clientX - r.left, ev.clientY - r.top))));
          const redraw = (holder as any).__redraw as ((o: { id: string; pos: number }) => void) | undefined;
          redraw?.({ id: b.id, pos });
        },
        up: (moved) => moved && void v.change((q) => ({ ...q, blocks: q.blocks.map((x) => (x.id === b.id ? { ...x, when: { pos, label: x.when?.label ?? "" } } : x)) })),
      });
    });
    g.setAttribute("style", `cursor:${axis === "x" ? "ew-resize" : "ns-resize"}`);
  };
  if (kind === "line") {
    const AY = 200;
    ruler(AY);
    const rows = [-1e9, -1e9, -1e9];
    for (const b of [...placed].sort((a, z) => posOf(a) - posOf(z))) {
      const x = vx(posOf(b)),
        w = Math.max(96, Math.min(128, (W - 24) / 3.4)),
        left = Math.max(4, Math.min(W - w - 4, x - w / 2));
      let r = rows.findIndex((e) => e < left - 6);
      if (r < 0) r = rows.indexOf(Math.min(...rows));
      rows[r] = left + w;
      const y = 22 + r * 50;
      svg(s, "path", { d: `M ${x} ${y + 38} L ${x} ${AY}`, class: "sp-tlstem", stroke: color(b) });
      svg(s, "circle", { cx: x, cy: AY, r: 5, fill: color(b), class: "sp-tldot" });
      const g = svg(s, "g", { class: "sp-tlpin" + (b.crossed ? " is-crossed" : "") });
      svg(g, "rect", { x: left, y, width: w, height: 38, rx: 7, fill: p.lanes.length ? "var(--sp-paperbg)" : "var(--sp-paperbg)", stroke: color(b), "stroke-width": 2 });
      const t1 = svg(g, "text", { x: left + 8, y: y + 16, class: "sp-tlpintext" });
      t1.textContent = fit(label(b), w);
      const t2 = svg(g, "text", { x: left + 8, y: y + 31, class: "sp-tlpinsub" });
      t2.textContent = fit(b.when!.label || "—", w);
      grab(b, g, "x", (cx) => ((cx - 40) / (W - 80)) * 100);
    }
    told.forEach((b, k) => {
      if (!k) return;
      const a = vx(posOf(told[k - 1])),
        z = vx(posOf(b));
      const back = z < a;
      const depth = 14 + Math.min(30, Math.abs(z - a) * 0.12);
      svg(s, "path", { d: `M ${a} 228 Q ${(a + z) / 2} ${228 + depth * 2} ${z} 228`, class: "sp-tlarc" + (back ? " is-back" : "") });
      T((a + z) / 2, 228 + depth + 12, `${k}→${k + 1}`, "sp-tlnum" + (back ? " is-back" : ""));
    });
    T(40, 292, "Below the line: the order you tell it in. Red arcs jump back in time.", "sp-tltext", "start");
  } else if (kind === "tracks") {
    const ly = (b: Block) => 50 + Math.max(0, lanes.findIndex((l) => l.id === (p.lanes.some((x) => x.id === b.lane) ? b.lane : null))) * 92;
    lanes.forEach((l, k) => {
      const y = 50 + k * 92;
      svg(s, "rect", { x: 30, y: y - 30, width: W - 50, height: 60, rx: 10, fill: l.color, "fill-opacity": 0.08 });
      svg(s, "path", { d: `M ${vx(0)} ${y} L ${vx(100)} ${y}`, stroke: l.color, class: "sp-tltrack" });
      T(36, y - 16, l.name.toUpperCase(), "sp-tltracklab", "start").setAttribute("fill", l.color);
    });
    ruler(H - 30);
    told.forEach((b, k) => {
      if (!k) return;
      const pa = told[k - 1];
      const a = [vx(posOf(pa)), ly(pa)],
        z = [vx(posOf(b)), ly(b)];
      const back = z[0] < a[0];
      svg(s, "path", { d: `M ${a[0]} ${a[1]} C ${(a[0] + z[0]) / 2} ${a[1]}, ${(a[0] + z[0]) / 2} ${z[1]}, ${z[0]} ${z[1]}`, class: "sp-tlroute" + (back ? " is-back" : "") });
    });
    placed.forEach((b, k) => {
      const x = vx(posOf(b)),
        y = ly(b);
      const g = svg(s, "g", { class: "sp-tlpin" + (b.crossed ? " is-crossed" : "") });
      svg(g, "circle", { cx: x, cy: y, r: 9, fill: "#fff", stroke: color(b), "stroke-width": 4 });
      const tx = svg(g, "text", { x, y: k % 2 ? y + 26 : y - 15, class: "sp-tlstation", "text-anchor": "middle" });
      tx.textContent = fit(label(b), 150);
      grab(b, g, "x", (cx) => ((cx - 40) / (W - 80)) * 100);
    });
  } else {
    const n = told.length;
    const cx = (i: number) => 100 + i * ((W - 150) / Math.max(1, n - 1));
    const vy = (pos: number) => 250 - (pos / 100) * 210;
    for (const [pos, txt] of [[0, "Earlier"], [50, ""], [100, "Later"]] as [number, string][]) {
      svg(s, "path", { d: `M 90 ${vy(pos)} L ${W - 30} ${vy(pos)}`, class: "sp-tlgrid" });
      if (txt) T(84, vy(pos) + 4, txt, "sp-tltext", "end");
    }
    T(14, 18, "When it happened", "sp-tltext", "start");
    told.forEach((b, k) => {
      T(cx(k), 274, String(numberOf(p, b.id)), "sp-tlnum");
      if (!k) return;
      const pa = told[k - 1];
      svg(s, "path", { d: `M ${cx(k - 1)} ${vy(posOf(pa))} L ${cx(k)} ${vy(posOf(b))}`, class: "sp-tlchart" + (posOf(b) < posOf(pa) ? " is-back" : "") });
    });
    T(W / 2, 294, "The order you tell it in →   (a drop is a jump back in time)", "sp-tltext");
    told.forEach((b, k) => {
      const y = vy(posOf(b));
      const g = svg(s, "g", { class: "sp-tlpin" });
      svg(g, "circle", { cx: cx(k), cy: y, r: 8, fill: color(b), stroke: "var(--background-primary)", "stroke-width": 3 });
      const tx = svg(g, "text", { x: cx(k), y: y - 14, class: "sp-tlstation", "text-anchor": "middle" });
      tx.textContent = fit(label(b), Math.max(60, (W - 150) / Math.max(1, n - 1)));
      grab(b, g, "y", (_x, cy) => ((250 - cy) / 210) * 100);
    });
  }
}
export type { Plan };
