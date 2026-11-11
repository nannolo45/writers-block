// Edit: the manuscript beside the board (the story bar and the table of set-aside blocks), or beside the revision.
// Blocks are cut from the manuscript: select text, then Make block (Ctrl/Cmd+Shift+B).
import { notice } from "./ask";
import { type Block, type Plan, asideBlocks, blockById, branchBlocks, branchesOf, moveInOrder, numberOf, sectionsIn, storyBlocks } from "@wb/core/src/story/index";
import { dialogueShare, columnsOf, groupings, moveToColumn, type GroupBy } from "@wb/core/src/story/index";
import { type Rect, arrowPath, btn, el, follow, localPoint, mark, paper, sectionsBadge, seg, svg } from "./ui";
import { inks, pen } from "./ui-map";
import { drawRevision } from "./ui-revision";
import type { Data, PlannerView, Ui } from "./controller.svelte";

export function povOptions(p: Plan): string[] {
  const names = p.characters.map((c) => c.name).filter(Boolean);
  return names.length ? [...names, "Omniscient"] : ["Close third", "First person", "Omniscient"];
}

/**
 * Edit, without the manuscript: in the app the manuscript is the real editor (beside this on the laptop, its own
 * screen on the phone), so Make block works on the editor's selection. `which` is the laptop's whole Edit view, or
 * the phone's Board or Revision screen.
 */
export function drawEdit(v: PlannerView, body: HTMLElement, d: Data, which: "edit" | "board" | "revision" | "pane") {
  const ui = v.ui;
  const p = d.plan;
  // "pane": the phone's Edit row, where the board and the revision share one screen (the manuscript has its own).
  const pane = which === "edit" || which === "pane" ? ui.editPane : which;
  const sub = body.createDiv({ cls: "sp-sub" });
  if (which === "pane") seg(sub, [["board", "Board"], ["revision", "Revision"]], ui.editPane, (m) => v.setUi({ editPane: m }));
  if (which === "edit") {
    const ms = btn(sub, "sp-btn sp-small sp-toggle" + (ui.showMs ? " is-on" : ""), "Manuscript", () => v.setUi({ showMs: !ui.showMs }), "book-open");
    ms.setAttribute("aria-pressed", String(ui.showMs));
    if (ui.showMs && !d.readOnly) {
      const mk = btn(sub, "sp-btn sp-small sp-make is-ready", "Make block", () => void v.makeBlock(), "scissors");
      mk.createSpan({ cls: "sp-kbd", text: "Ctrl+Shift+B" });
      mk.title = "Select text in the manuscript, then Make block";
    }
    seg(sub, [["board", "Board"], ["revision", "Revision"]], ui.editPane, (m) => v.setUi({ editPane: m }));
  }
  if (!d.readOnly && p.manuscript && !p.blocks.length && d.lead.trim()) btn(sub, "sp-btn sp-small", "Make each paragraph a block", () => void v.story?.blocksFromParagraphs());
  if (pane === "board") {
    sub.createSpan({
      cls: "sp-hint",
      text: ui.layout === "columns"
        ? ui.groupBy === "chapter"
          ? "Each chapter's sections, in order. Drag a section to reorder it in its chapter."
          : `Drag a card to another column to change its ${ui.groupBy}; its place in the column is its place in the story.`
        : ui.pass
        ? "Pass: tap a badge to tick that block off."
        : ui.tool === "link"
          ? "Drag from one block to another to link them."
          : ui.tool === "note"
            ? "Tap a block to comment on it, or the table for a sticky note."
            : ui.tool === "pen"
              ? "Draw anywhere."
              : ui.showMs && which === "edit"
                ? "Select text in the manuscript, then Make block. Drag blocks to reorder or set aside."
                : "Drag blocks to reorder them, or down to the table to set them aside.",
    });
    seg(sub, [["line", "Line"], ["columns", "Columns"]], ui.layout, (l) => v.setUi({ layout: l }), "sp-segsmall sp-layout").title = "The story bar, or the blocks in columns";
    if (ui.layout === "columns") {
      const by = groupings(p);
      const gs = el(sub, "select", "dropdown sp-groupby");
      gs.setAttribute("aria-label", "Columns by");
      for (const g of by) gs.createEl("option", { text: GROUP_NAMES[g], attr: { value: g } });
      gs.value = by.includes(ui.groupBy) ? ui.groupBy : "beat";
      gs.addEventListener("change", () => v.setUi({ groupBy: gs.value as GroupBy }));
    } else {
      if (!v.narrow) seg(sub, [["top", "Top"], ["side", "Side"]], ui.lane, (l) => v.setUi({ lane: l }), "sp-segsmall").title = "Where the story bar sits";
      seg(sub, [["move", "Move", "move"], ["link", "Link", "link"], ["note", "Note", "sticky-note"], ["pen", "Pen", "pencil"]], ui.tool, (t) => v.setUi({ tool: t }), "sp-tools");
      if (ui.tool === "pen" || ui.tool === "link") inks(v, sub);
    }
    if (ui.layout !== "columns") {
      const ps = el(sub, "select", "dropdown sp-pass" + (ui.pass ? " is-on" : ""));
      for (const [val, t] of [["", "No pass"], ["pov", "Pass: POV"], ["time", "Pass: Time line"], ["scene", "Pass: Scenes and summary"], ["dial", "Pass: Dialogue"]]) ps.createEl("option", { text: t, attr: { value: val } });
      ps.value = ui.pass;
      ps.addEventListener("change", () => v.setUi({ pass: ps.value as Ui["pass"] }));
    }
  } else sub.createSpan({ cls: "sp-hint", text: "One step at a time. Finishing a step, or moving to another one after changes, saves a version." });
  const wrap = body.createDiv({ cls: "sp-editbody" });
  if (pane === "revision") drawRevision(v, wrap, d);
  else if (ui.layout === "columns") columns(v, wrap, d);
  else board(v, wrap, d);
}

// ---------- the board in columns (Phase 6B) ----------

const GROUP_NAMES: Record<GroupBy, string> = { beat: "By beat", act: "By act", plotline: "By plotline", chapter: "By chapter" };

/**
 * The Board's Columns layout: the story's blocks in columns by beat, act, plotline or chapter (core/story/columns).
 * Dragging a card to another column changes its beat, act or plotline; its place in the column is its place in the
 * story. By chapter, a novel's sections move inside their chapter only. A tap shows the block in the manuscript.
 */
function columns(v: PlannerView, wrap: HTMLElement, d: Data) {
  const p = d.plan;
  const ui = v.ui;
  const by: GroupBy = groupings(p).includes(ui.groupBy) ? ui.groupBy : "beat";
  const cols = columnsOf(p, by);
  const area = wrap.createDiv({ cls: "sp-cols", attr: { "data-keep": "cols" } });
  for (const col of cols) {
    const c = area.createDiv({ cls: "sp-col", attr: { "data-col": col.key } });
    const h = c.createDiv({ cls: "sp-colhead" });
    if (col.color) h.createSpan({ cls: "sp-dot" }).style.background = col.color;
    h.createSpan({ cls: "sp-coltitle", text: col.title });
    h.createSpan({ cls: "sp-colcount", text: String(col.blocks.length) });
    const list = c.createDiv({ cls: "sp-colcards" });
    if (!col.blocks.length) list.createDiv({ cls: "sp-colempty", text: by === "chapter" ? "Not cut into sections" : "—" });
    for (const b of col.blocks) {
      const card = list.createDiv({ cls: "sp-card sp-colcard" + (ui.selItem === b.id ? " is-sel" : "") + (b.parent ? " is-section" : ""), attr: { "data-block": b.id } });
      paper(card, p, b, d.written(b.id));
      const hd = card.createDiv({ cls: "sp-nodehead" });
      mark(hd, p, b);
      hd.createSpan({ cls: "sp-nodetitle", text: b.title });
      const text = d.textOf(b.id);
      card.createDiv({ cls: "sp-excerpt" + (text.trim() ? "" : " is-idea"), text: text.trim() ? text.replace(/%%[\s\S]*?%%/g, "").trim() : `Not written yet. ${b.idea}` });
      card.addEventListener("pointerdown", (e) => down(e, card, b, col.key));
    }
  }
  const slot = area.createDiv({ cls: "sp-colslot" });

  /** Where a card let go at (x, y) lands: the column, and the card it goes before (null: the end). */
  function landing(x: number, y: number, self: string): { key: string; before: string | null; el: HTMLElement; at: number } | null {
    const colEl = [...area.querySelectorAll<HTMLElement>(".sp-col")].find((k) => {
      const r = k.getBoundingClientRect();
      return x >= r.left && x <= r.right;
    });
    if (!colEl) return null;
    const cards = [...colEl.querySelectorAll<HTMLElement>(".sp-colcard")].filter((k) => k.dataset.block !== self);
    const next = cards.find((k) => {
      const r = k.getBoundingClientRect();
      return y < r.top + r.height / 2;
    });
    const list = colEl.querySelector<HTMLElement>(".sp-colcards")!;
    const lr = list.getBoundingClientRect();
    const ar = area.getBoundingClientRect();
    const at = next ? next.getBoundingClientRect().top : cards.length ? cards[cards.length - 1].getBoundingClientRect().bottom + 6 : lr.top + 4;
    slot.style.cssText = `display:block;left:${lr.left - ar.left + area.scrollLeft + 6}px;top:${at - ar.top + area.scrollTop - 5}px;width:${lr.width - 12}px`;
    return { key: colEl.dataset.col!, before: next?.dataset.block ?? null, el: colEl, at };
  }

  function down(e: PointerEvent, card: HTMLElement, b: Block, from: string) {
    e.stopPropagation();
    if (d.readOnly) {
      v.reveal(b.id);
      return v.setUi({ selItem: b.id });
    }
    follow(e, card, {
      move: (dx, dy, ev) => {
        card.addClass("is-dragging");
        card.style.transform = `translate(${dx}px, ${dy}px) rotate(-1.5deg)`;
        landing(ev.clientX, ev.clientY, b.id);
      },
      up: (moved, ev) => {
        slot.style.display = "none";
        card.style.transform = "";
        card.removeClass("is-dragging");
        if (!moved) {
          v.reveal(b.id);
          return v.setUi({ selItem: ui.selItem === b.id ? null : b.id });
        }
        const to = landing(ev.clientX, ev.clientY, b.id);
        slot.style.display = "none";
        if (!to) return;
        if (by === "chapter") {
          if (to.key !== from) return void notice("A section moves inside its chapter. To take it out, cross it out, or cut it from the chapter's note.");
          // its place among all the chapter's sections, crossed-out ones too (the note's order)
          const secs = p.blocks.filter((x) => x.parent === from && x.id !== b.id);
          const k = to.before ? secs.findIndex((x) => x.id === to.before) : secs.length;
          return void v.story?.moveSection(from, b.id, k < 0 ? secs.length : k);
        }
        const key = to.key;
        if (moveToColumn(p, b.id, by, key, to.before) !== p) void v.change((q) => moveToColumn(q, b.id, by, key, to.before));
      },
    });
  }
}

// ---------- the board ----------

const CW = 132,
  CH = 92,
  G = 10,
  SW = 160,
  SH = 54;

function passBadge(v: PlannerView, d: Data, b: Block): string {
  const p = d.plan;
  switch (v.ui.pass) {
    case "pov":
      return povOptions(p)[p.revision.pov[b.id] ?? 0] ?? "";
    case "time":
      return b.when?.label || (b.when ? "Placed" : "Not placed");
    case "scene":
      return !d.written(b.id) ? "—" : b.mode === "summary" ? "Summary" : "Scene";
    case "dial":
      return d.written(b.id) ? `${dialogueShare(d.textOf(b.id))}% dialogue` : "—";
  }
  return "";
}

function board(v: PlannerView, wrap: HTMLElement, d: Data) {
  const p = d.plan;
  const ui = v.ui;
  const area = wrap.createDiv({ cls: "sp-board", attr: { "data-keep": "board" } });
  const BW = area.clientWidth || 800;
  const side = ui.lane === "side" && !v.narrow;
  // The story's bar: the blocks in order, and the sections of each chapter that is open, after it.
  const story: Block[] = [];
  for (const b of storyBlocks(p)) {
    story.push(b);
    if (ui.openCh.includes(b.id)) story.push(...sectionsIn(p, b.id));
  }
  const perRow = Math.max(1, Math.floor((BW - 32 + G) / (CW + G)));
  const laneH = side ? 0 : 34 + Math.ceil((story.length + 1) / perRow) * (CH + G) + 4;
  const laneW = side ? SW + 32 : BW;
  const TO = side ? { x: laneW + 1, y: 0 } : { x: 0, y: laneH + 1 };
  const aside = asideBlocks(p);
  const maxY = Math.max(0, ...aside.map((b) => b.aside!.y + CH), ...p.stickies.map((s) => s.y + 120));
  const H = Math.max(area.clientHeight || 500, TO.y + maxY + 60, side ? 34 + story.length * (SH + 8) + 40 : laneH + 300);
  const inner = area.createDiv({ cls: "sp-boardinner" + (ui.tool === "pen" ? " is-pen" : "") });
  inner.style.height = `${H}px`;
  const lane = inner.createDiv({ cls: "sp-lane" + (side ? " is-side" : "") });
  lane.style.cssText = side ? `left:0;top:0;width:${laneW}px;height:${H}px` : `left:0;top:0;right:0;height:${laneH}px`;
  // A folder of poems is a collection: its board orders the poems (PLAN, Phase 7, step 7).
  lane.createDiv({ cls: "sp-label sp-lanelab", text: p.kind === "poem" && !p.manuscript ? "The collection, in order" : "The story, in order" });
  const table = inner.createDiv({ cls: "sp-table" });
  table.style.cssText = `left:${TO.x}px;top:${TO.y}px;right:0;bottom:0`;
  table.createDiv({ cls: "sp-label sp-lanelab", text: "Set aside" });
  const lanePos = (i: number): Rect => (side ? { x: 16, y: 34 + i * (SH + 8), w: SW, h: SH } : { x: 16 + (i % perRow) * (CW + G), y: 34 + Math.floor(i / perRow) * (CH + G), w: CW, h: CH });
  const rects = new Map<string, Rect & { lane?: boolean }>();
  story.forEach((b, i) => rects.set(b.id, { ...lanePos(i), lane: true }));
  for (const b of aside) rects.set(b.id, { x: TO.x + b.aside!.x, y: TO.y + b.aside!.y, w: CW, h: CH });
  const inLane = (x: number, y: number) => (side ? x < laneW : y < laneH);
  const insertAt = (x: number, y: number, n: number) => {
    let i: number;
    if (side) i = Math.floor((y - 34 + (SH + 8) / 2) / (SH + 8));
    else i = Math.max(0, Math.floor((y - 34) / (CH + G))) * perRow + Math.max(0, Math.min(perRow, Math.floor((x - 16 + (CW + G) / 2) / (CW + G))));
    return Math.max(0, Math.min(n, i));
  };
  const slot = inner.createDiv({ cls: "sp-slot" });
  // stickies
  for (const s of p.stickies) {
    const n = inner.createDiv({ cls: "sp-sticky" });
    n.style.left = `${TO.x + s.x}px`;
    n.style.top = `${TO.y + s.y}px`;
    const grip = n.createDiv({ cls: "sp-stickygrip" });
    const ta = el(n, "textarea", "sp-stickytext");
    ta.rows = 3;
    ta.value = s.text;
    ta.placeholder = "A note…";
    ta.readOnly = d.readOnly;
    ta.addEventListener("change", () => void v.change((q) => ({ ...q, stickies: q.stickies.map((k) => (k.id === s.id ? { ...k, text: ta.value } : k)) })));
    if (!d.readOnly) {
      const x = btn(grip, "sp-stickyx", "×", () => void v.change((q) => ({ ...q, stickies: q.stickies.filter((k) => k.id !== s.id) })));
      x.setAttribute("aria-label", "Remove the note");
      grip.addEventListener("pointerdown", (e) => {
        if ((e.target as HTMLElement).closest(".sp-stickyx")) return;
        e.stopPropagation();
        follow(e, grip, {
          move: (dx, dy) => {
            n.style.left = `${TO.x + s.x + dx}px`;
            n.style.top = `${TO.y + s.y + dy}px`;
          },
          up: (moved, ev) => moved && void v.change((q) => ({ ...q, stickies: q.stickies.map((k) => (k.id === s.id ? { ...k, x: Math.max(4, s.x + ev.clientX - e.clientX), y: Math.max(26, s.y + ev.clientY - e.clientY) } : k)) })),
        });
      });
    }
  }
  // the blocks
  for (const [id, r] of rects) {
    const b = blockById(p, id)!;
    const c = inner.createDiv({ cls: "sp-card" + (ui.selItem === id ? " is-sel" : "") + (side && r.lane ? " is-compact" : "") + (b.parent ? " is-section" : "") });
    paper(c, p, b, d.written(id));
    c.style.cssText += `;left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
    const h = c.createDiv({ cls: "sp-nodehead" });
    mark(h, p, b);
    h.createSpan({ cls: "sp-nodetitle", text: b.title });
    h.createSpan({ cls: "sp-dot" }).style.background = "var(--lane)";
    if (!(side && r.lane)) {
      const text = d.textOf(id);
      c.createDiv({ cls: "sp-excerpt" + (text.trim() ? "" : " is-idea"), text: text.trim() ? text.replace(/%%[\s\S]*?%%/g, "").trim() : `Not written yet. ${b.idea}` });
    }
    const badges = c.createDiv({ cls: "sp-badges" });
    if (b.comments.length) badges.createSpan({ cls: "sp-badge sp-badge-c", text: `💬 ${b.comments.length}` });
    sectionsBadge(badges, p, b, ui.openCh.includes(id), () => v.setUi({ openCh: ui.openCh.includes(id) ? ui.openCh.filter((x) => x !== id) : [...ui.openCh, id] }));
    const br = branchesOf(p, id).length;
    if (br) {
      const bb = btn(badges, "sp-badge sp-badge-br", `⑂ ${br}`, () => undefined);
      bb.title = "Branches: open in Map";
      bb.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        v.setUi({ view: "map", selItem: id });
      });
    }
    if (ui.pass && !b.crossed && !b.branchOf) {
      const key = `${ui.pass}:${id}`;
      const done = p.revision.passDone.includes(key);
      const pb = btn(badges, "sp-badge sp-badge-pass" + (done ? " is-done" : ""), (done ? "✓ " : "") + passBadge(v, d, b), () => undefined);
      pb.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        if (!d.readOnly) void v.change((q) => ({ ...q, revision: { ...q.revision, passDone: done ? q.revision.passDone.filter((k) => k !== key) : [...q.revision.passDone, key] } }));
      });
    }
    c.addEventListener("pointerdown", (e) => cardDown(e, c, b, r));
  }
  // links and strokes on top
  const over = svg(inner, "svg", { width: BW, height: H, class: "sp-svg sp-over" });
  for (const l of p.links) {
    const a = rects.get(l.a),
      z = rects.get(l.b);
    if (!a || !z) continue;
    const ar = arrowPath(a, z);
    const hit = svg(over, "path", { d: ar.d, class: "sp-linkhit" + (ui.tool === "link" && !d.readOnly ? " is-live" : "") });
    hit.addEventListener("click", () => ui.tool === "link" && void v.change((q) => ({ ...q, links: q.links.filter((k) => !(k.a === l.a && k.b === l.b)) })));
    svg(over, "path", { d: ar.d, class: "sp-linkline", stroke: l.color });
    svg(over, "path", { d: ar.head, fill: l.color, class: "sp-linkhead" });
  }
  for (const s of p.boardStrokes) svg(over, "path", { d: s.d, stroke: s.color, class: "sp-stroke" });

  inner.addEventListener("pointerdown", (e) => {
    if ((e.target as HTMLElement).closest?.(".sp-card, .sp-sticky")) return;
    const q = localPoint(area, e);
    if (ui.tool === "pen" && !d.readOnly) return pen(v, e, inner, over, area, "board");
    if (ui.tool === "note" && !d.readOnly && !inLane(q.x, q.y)) {
      const id = "n" + Date.now().toString(36);
      return void v.change((pl) => ({ ...pl, stickies: [...pl.stickies, { id, text: "", x: Math.max(4, q.x - TO.x - 75), y: Math.max(26, q.y - TO.y - 10) }] }));
    }
    if (ui.selItem) v.setUi({ selItem: null });
  });

  function scrollMs(id: string) {
    v.reveal(id);
  }
  function cardDown(e: PointerEvent, c: HTMLElement, b: Block, r: Rect & { lane?: boolean }) {
    if (ui.tool === "pen") return;
    e.stopPropagation();
    if (ui.tool === "note" || d.readOnly) {
      scrollMs(b.id);
      return v.setUi({ selItem: b.id });
    }
    if (ui.tool === "link") {
      const from = [r.x + r.w / 2, r.y + r.h / 2];
      const line = svg(over, "path", { d: "", class: "sp-preview", stroke: ui.ink });
      return follow(e, c, {
        move: (_x, _y, ev) => {
          const q = localPoint(area, ev);
          line.setAttribute("d", `M ${from[0]} ${from[1]} L ${q.x} ${q.y}`);
        },
        up: (moved, ev) => {
          line.remove();
          const hit = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest?.("[data-block]") as HTMLElement | null;
          const target = hit && inner.contains(hit) ? hit.dataset.block! : null;
          if (!moved || !target || target === b.id) return void (moved || notice("Drag to another block to link them."));
          if (!p.links.some((l) => l.a === b.id && l.b === target)) void v.change((q) => ({ ...q, links: [...q.links, { a: b.id, b: target, color: ui.ink }] }));
        },
      });
    }
    // A chapter moves with its sections; a section moves only inside its chapter.
    const others = story.filter((x) => x.id !== b.id && (b.parent || x.parent !== b.id));
    follow(e, c, {
      move: (dx, dy, ev) => {
        c.addClass("is-dragging");
        c.style.transform = `translate(${dx}px, ${dy}px) rotate(-1.5deg)`;
        const q = localPoint(area, ev);
        lane.toggleClass("is-target", inLane(q.x, q.y));
        if (inLane(q.x, q.y)) {
          const k = insertAt(q.x, q.y, others.length);
          const pos = lanePos(k);
          slot.style.display = "block";
          slot.style.cssText = side ? `display:block;left:16px;top:${pos.y - 6}px;width:${SW}px;height:4px` : `display:block;left:${pos.x - 7}px;top:${pos.y}px;width:4px;height:${CH}px`;
        } else slot.style.display = "none";
      },
      up: (moved, ev) => {
        slot.style.display = "none";
        lane.removeClass("is-target");
        if (!moved) {
          scrollMs(b.id);
          return v.setUi({ selItem: ui.selItem === b.id ? null : b.id });
        }
        const q = localPoint(area, ev);
        const dx = ev.clientX - e.clientX,
          dy = ev.clientY - e.clientY;
        if (b.parent) {
          const ci = others.findIndex((x) => x.id === b.parent);
          const n = others.filter((x) => x.parent === b.parent).length;
          const k = inLane(q.x, q.y) ? insertAt(q.x, q.y, others.length) : -1;
          if (k <= ci || k > ci + n + 1) return void notice("A section moves inside its chapter. To take it out, cross it out, or cut it from the chapter's note.");
          return void v.story?.moveSection(b.parent, b.id, Math.min(n, k - ci - 1));
        }
        if (inLane(q.x, q.y)) {
          const k = insertAt(q.x, q.y, others.length);
          const before = others.slice(k).find((x) => !x.parent)?.id;
          void v.change((pl) => {
            let x = pl.order.includes(b.id) ? pl : { ...pl, order: [...pl.order, b.id], blocks: pl.blocks.map((y) => (y.id === b.id ? { ...y, aside: null, branchOf: null } : y)) };
            const rest = x.order.filter((o) => o !== b.id);
            const at = before ? rest.indexOf(before) : rest.length;
            return { ...x, order: [...rest.slice(0, at), b.id, ...rest.slice(at)] };
          });
        } else {
          const ax = Math.max(8, Math.round(r.x + dx - TO.x)),
            ay = Math.max(28, Math.round(r.y + dy - TO.y));
          void v.change((pl) => ({ ...pl, order: pl.order.filter((o) => o !== b.id), blocks: pl.blocks.map((y) => (y.id === b.id ? { ...y, aside: { x: ax, y: ay }, branchOf: null, crossed: false } : y)) }));
        }
      },
    });
  }
}
export { moveInOrder, numberOf };
