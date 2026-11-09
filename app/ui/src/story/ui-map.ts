// Map: the free view shared by Plan and Edit. Blocks anywhere, the story's order as a dashed line, branches
// (directions the story could take), links, crossed-out blocks kept as traces, a pen; the story bar underneath.
import { notice } from "./ask";
import { INKS, blockById, branchBlocks, moveInOrder, orderIndexFor, storyBlocks } from "@wb/core/src/story/index";
import { type Rect, arrowPath, btn, el, follow, localPoint, mark, paper, sectionsBadge, seg, svg } from "./ui";
import type { Data, PlannerView } from "./controller.svelte";

const NW = 170,
  NH = 64;

export function drawMap(v: PlannerView, body: HTMLElement, d: Data) {
  const p = d.plan;
  const ui = v.ui;
  const sub = body.createDiv({ cls: "sp-sub" });
  sub.createSpan({ cls: "sp-label sp-accent", text: "Map" });
  if (!v.narrow) sub.createSpan({ cls: "sp-muted", text: "Shared by Plan and Edit" });
  sub.createSpan({
    cls: "sp-hint",
    text: ui.mtool === "branch" ? "Drag from a block to empty space: a direction the story could take." : ui.mtool === "link" ? "Drag from one block to another to link them. Tap an arrow to remove it." : ui.mtool === "pen" ? "Draw anywhere." : "Place blocks freely. The order is the bar below, the same as in Edit.",
  });
  if (!d.readOnly)
    btn(sub, "sp-btn mod-cta sp-small", "+ Idea", async () => {
      const st = v.story!;
      const sc = body.querySelector<HTMLElement>(".sp-mapscroll");
      const id = await st.addBlock("New idea", { at: 0.5, mx: (sc?.scrollLeft ?? 0) + 60, my: (sc?.scrollTop ?? 0) + 40 }, orderIndexFor(st.plan(), 0.5));
      v.setUi({ selItem: id });
    });
  const tog = (label: string, on: boolean, f: () => void) => {
    const b = btn(sub, "sp-btn sp-small sp-toggle" + (on ? " is-on" : ""), label, f);
    b.setAttribute("aria-pressed", String(on));
  };
  tog("Order line", ui.showOrder, () => v.setUi({ showOrder: !ui.showOrder }));
  tog("Crossed out", ui.showCrossed, () => v.setUi({ showCrossed: !ui.showCrossed }));
  seg(sub, [["move", "Move", "move"], ["link", "Link", "link"], ["branch", "Branch", "git-branch"], ["pen", "Pen", "pencil"]], ui.mtool, (t) => v.setUi({ mtool: t }), "sp-tools");
  if (ui.mtool === "pen" || ui.mtool === "link") inks(v, sub);

  const scroll = body.createDiv({ cls: "sp-mapscroll", attr: { "data-keep": "map" } });
  // Sections show when their chapter is open (§ on the chapter), joined to it by a thin line.
  const ids = p.blocks
    .filter((b) => (b.parent ? ui.openCh.includes(b.parent) : p.order.includes(b.id) || b.aside || b.branchOf) && (ui.showCrossed || !b.crossed))
    .map((b) => b.id);
  const maxX = Math.max(0, ...ids.map((id) => blockById(p, id)!.mx));
  const maxY = Math.max(0, ...ids.map((id) => blockById(p, id)!.my));
  const W = Math.max(scroll.clientWidth || 900, maxX + NW + 200, 1200);
  const H = Math.max(scroll.clientHeight || 600, maxY + NH + 160, 700);
  const world = scroll.createDiv({ cls: "sp-world" + (ui.mtool === "pen" ? " is-pen" : "") });
  world.style.width = `${W}px`;
  world.style.height = `${H}px`;
  const rect = (id: string): Rect => {
    const b = blockById(p, id)!;
    return { x: b.mx, y: b.my, w: NW, h: NH };
  };
  const ctr = (r: Rect) => [r.x + r.w / 2, r.y + r.h / 2];
  const under = svg(world, "svg", { width: W, height: H, class: "sp-svg" });
  if (ui.showOrder) {
    const ordered = storyBlocks(p).filter((b) => ids.includes(b.id));
    const dd = ordered.map((b, k) => `${k ? "L" : "M"} ${ctr(rect(b.id)).join(" ")}`).join(" ");
    if (dd) svg(under, "path", { d: dd, class: "sp-orderline" });
  }
  for (const id of ids) {
    const b = blockById(p, id)!;
    if (!b.parent || !ids.includes(b.parent)) continue;
    const a = ctr(rect(b.parent)),
      c = ctr(rect(id));
    svg(under, "path", { d: `M ${a[0]} ${a[1]} L ${c[0]} ${c[1]}`, class: "sp-secline" });
  }
  for (const b of branchBlocks(p)) {
    if (!ids.includes(b.id) || !b.branchOf || !ids.includes(b.branchOf)) continue;
    const a = ctr(rect(b.branchOf)),
      c = ctr(rect(b.id));
    const my = (a[1] + c[1]) / 2;
    svg(under, "path", { d: `M ${a[0]} ${a[1] + NH / 2} C ${a[0]} ${my + 20}, ${c[0]} ${my - 20}, ${c[0]} ${c[1] - NH / 2}`, class: "sp-branchline" });
    const t = svg(under, "text", { x: (a[0] + c[0]) / 2 + 30, y: my, class: "sp-branchlabel" });
    t.textContent = "⑂ what if";
  }
  for (const id of ids) {
    const b = blockById(p, id)!;
    const n = world.createDiv({ cls: "sp-node" + (ui.selItem === id ? " is-sel" : "") });
    paper(n, p, b, d.written(id));
    n.style.left = `${b.mx}px`;
    n.style.top = `${b.my}px`;
    const h = n.createDiv({ cls: "sp-nodehead" });
    mark(h, p, b);
    h.createSpan({ cls: "sp-nodetitle", text: b.title });
    h.createSpan({ cls: "sp-dot" }).style.background = "var(--lane)";
    const st = n.createDiv({ cls: "sp-nodestatus", text: statusLine(d, b.id) });
    sectionsBadge(st, p, b, ui.openCh.includes(id), () => v.setUi({ openCh: ui.openCh.includes(id) ? ui.openCh.filter((x) => x !== id) : [...ui.openCh, id] }));
    if (b.parent) n.addClass("is-section");
    n.addEventListener("pointerdown", (e) => nodeDown(v, d, e, n, id, world, scroll, rect));
  }
  const over = svg(world, "svg", { width: W, height: H, class: "sp-svg sp-over" });
  for (const l of p.links) {
    if (!ids.includes(l.a) || !ids.includes(l.b)) continue;
    const ar = arrowPath(rect(l.a), rect(l.b));
    const hit = svg(over, "path", { d: ar.d, class: "sp-linkhit" + (ui.mtool === "link" && !d.readOnly ? " is-live" : "") });
    hit.addEventListener("click", () => ui.mtool === "link" && void v.change((q) => ({ ...q, links: q.links.filter((k) => !(k.a === l.a && k.b === l.b)) })));
    svg(over, "path", { d: ar.d, class: "sp-linkline", stroke: l.color });
    svg(over, "path", { d: ar.head, fill: l.color, class: "sp-linkhead" });
  }
  for (const s of p.mapStrokes) svg(over, "path", { d: s.d, stroke: s.color, class: "sp-stroke" });
  world.addEventListener("pointerdown", (e) => {
    if (e.target !== world && !(e.target as Element).closest?.(".sp-svg")) return;
    if (ui.mtool === "pen" && !d.readOnly) return pen(v, e, world, over, scroll, "map");
    if (ui.selItem) v.setUi({ selItem: null });
  });
  storyBar(v, body, d);
}

export function inks(v: PlannerView, parent: HTMLElement) {
  const row = parent.createDiv({ cls: "sp-inks" });
  for (const c of INKS) {
    const b = el(row, "button", "sp-ink" + (v.ui.ink === c ? " is-on" : ""));
    b.style.background = c;
    b.setAttribute("aria-label", c === INKS[0] ? "Red" : c === INKS[1] ? "Amber" : "Blue");
    b.addEventListener("click", () => v.setUi({ ink: c }));
  }
}

export function statusLine(d: Data, id: string): string {
  const p = d.plan;
  const b = blockById(p, id)!;
  if (b.crossed) return "Crossed out · kept";
  if (b.parent) return `Section of ${blockById(p, b.parent)?.title ?? "?"}`;
  if (b.branchOf) {
    const par = blockById(p, b.branchOf);
    return `Branch of ${par?.title ?? "?"}`;
  }
  if (b.aside) return "Set aside";
  if (!d.written(id)) return "Not written yet";
  const n = (d.textOf(id).replace(/%%[\s\S]*?%%/g, "").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  return `Written · ${n} words`;
}

/** Drawing with the pen on the map or the board. */
export function pen(v: PlannerView, e: PointerEvent, area: HTMLElement, layer: SVGElement, scroll: HTMLElement, where: "map" | "board") {
  const pt = (ev: PointerEvent) => (where === "map" ? localPoint(area, ev) : localPoint(scroll, ev));
  const s = pt(e);
  let dd = `M ${s.x.toFixed(1)} ${s.y.toFixed(1)}`;
  const path = svg(layer, "path", { d: dd, stroke: v.ui.ink, class: "sp-stroke" });
  follow(e, area, {
    move: (_x, _y, ev) => {
      const q = pt(ev);
      dd += ` L ${q.x.toFixed(1)} ${q.y.toFixed(1)}`;
      path.setAttribute("d", dd);
    },
    up: (moved) => {
      if (!moved) return;
      const st = { d: dd, color: v.ui.ink };
      void v.change((q) => (where === "map" ? { ...q, mapStrokes: [...q.mapStrokes, st] } : { ...q, boardStrokes: [...q.boardStrokes, st] }));
    },
  }, 1);
}

function nodeDown(v: PlannerView, d: Data, e: PointerEvent, n: HTMLElement, id: string, world: HTMLElement, scroll: HTMLElement, rect: (id: string) => Rect) {
  const ui = v.ui;
  if (ui.mtool === "pen") return;
  e.stopPropagation();
  if (d.readOnly || ui.mtool === "move") {
    const b = blockById(d.plan, id)!;
    follow(e, n, {
      move: (dx, dy) => {
        if (d.readOnly) return;
        n.addClass("is-dragging");
        n.style.left = `${Math.max(0, b.mx + dx)}px`;
        n.style.top = `${Math.max(0, b.my + dy)}px`;
      },
      up: (moved, ev) => {
        if (!moved || d.readOnly) return v.setUi({ selItem: ui.selItem === id ? null : id });
        const x = Math.round(Math.max(0, b.mx + ev.clientX - e.clientX)),
          y = Math.round(Math.max(0, b.my + ev.clientY - e.clientY));
        void v.change((q) => ({ ...q, blocks: q.blocks.map((k) => (k.id === id ? { ...k, mx: x, my: y } : k)) }));
      },
    });
    return;
  }
  // link or branch: a dashed line follows the pointer
  const layer = world.querySelector<SVGElement>(".sp-over")!;
  const c = rect(id);
  const from = [c.x + c.w / 2, c.y + c.h / 2];
  const line = svg(layer, "path", { d: "", class: "sp-preview", stroke: ui.mtool === "branch" ? "var(--text-accent)" : ui.ink });
  n.addClass("is-source");
  follow(e, n, {
    move: (_x, _y, ev) => {
      const q = localPoint(world, ev);
      line.setAttribute("d", `M ${from[0]} ${from[1]} L ${q.x} ${q.y}`);
    },
    up: (moved, ev) => {
      line.remove();
      n.removeClass("is-source");
      const hit = (document.elementFromPoint(ev.clientX, ev.clientY) as HTMLElement | null)?.closest?.("[data-block]") as HTMLElement | null;
      const target = hit && world.contains(hit) ? hit.dataset.block! : null;
      if (ui.mtool === "link") {
        if (!moved || !target || target === id) return void (moved || notice("Drag to another block to link them."));
        if (d.plan.links.some((l) => l.a === id && l.b === target)) return;
        return void v.change((q) => ({ ...q, links: [...q.links, { a: id, b: target, color: ui.ink }] }));
      }
      const q = localPoint(world, ev);
      void v.addBranch(id, moved && !target ? { x: Math.max(4, q.x - NW / 2), y: Math.max(4, q.y - NH / 2) } : undefined);
    },
  });
}

/** The story bar under the map: the story in order, dragged to reorder (the same order as in Edit). */
function storyBar(v: PlannerView, body: HTMLElement, d: Data) {
  const p = d.plan;
  const bar = body.createDiv({ cls: "sp-storybar", attr: { "data-keep": "storybar" } });
  bar.createDiv({ cls: "sp-label sp-storybarlab", text: `${p.kind === "poem" && !p.manuscript ? "The collection" : "The story"}, in order · the same bar as in Edit` });
  const row = bar.createDiv({ cls: "sp-storyrow" });
  const blocks = storyBlocks(p).filter((b) => v.ui.showCrossed || !b.crossed);
  const STEP = 126;
  const slot = row.createDiv({ cls: "sp-slot" });
  blocks.forEach((b, i) => {
    const c = row.createDiv({ cls: "sp-barchip" + (v.ui.selItem === b.id ? " is-sel" : "") });
    paper(c, p, b, d.written(b.id));
    mark(c, p, b);
    c.createSpan({ cls: "sp-chiptext", text: b.title });
    c.style.left = `${8 + i * STEP}px`;
    c.addEventListener("pointerdown", (e) => {
      e.stopPropagation();
      const target = (dx: number) => Math.max(0, Math.min(blocks.length - 1, Math.round((i * STEP + dx) / STEP)));
      follow(e, c, {
        move: (dx) => {
          if (d.readOnly) return;
          c.addClass("is-dragging");
          c.style.transform = `translateX(${dx}px)`;
          const t = target(dx);
          slot.style.display = "block";
          slot.style.left = `${8 + (t > i ? t + 1 : t) * STEP - 6}px`;
        },
        up: (moved, ev) => {
          slot.style.display = "none";
          if (!moved || d.readOnly) return v.setUi({ selItem: v.ui.selItem === b.id ? null : b.id });
          const t = target(ev.clientX - e.clientX);
          const to = blocks[t]?.id;
          void v.change((q) => moveInOrder(q, b.id, q.order.indexOf(to ?? b.id)));
        },
      });
    });
  });
  row.style.width = `${16 + blocks.length * STEP}px`;
}
