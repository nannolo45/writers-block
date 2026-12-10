// 0.29.2: long press, then drag sideways to rearrange the items of a bar (his ask, for the keyboard toolbar as for
// the panels' bar). The bar's items carry `data-hold-id`; on release `drop(id, beforeId)` gets the item moved and
// the item it now stands before (null: after the last one shown).
export class HoldDrag {
  lift: { id: string; x0: number; dx: number } | null = $state(null);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private start: { id: string; x: number; y: number; pid: number; el: HTMLElement } | null = null;
  private justDragged = false;

  constructor(private drop: (id: string, before: string | null) => void) {}

  down = (e: PointerEvent, id: string) => {
    this.start = { id, x: e.clientX, y: e.clientY, pid: e.pointerId, el: e.currentTarget as HTMLElement };
    this.timer = setTimeout(() => {
      const s = this.start;
      if (!s) return;
      this.lift = { id, x0: s.x, dx: 0 };
      try { s.el.setPointerCapture(s.pid); } catch { /* gone */ }
      navigator.vibrate?.(15);
    }, 450);
  };
  move = (e: PointerEvent) => {
    if (this.lift) this.lift.dx = e.clientX - this.lift.x0;
    else if (this.start && Math.hypot(e.clientX - this.start.x, e.clientY - this.start.y) > 8) this.cancel();
  };
  up = (e: PointerEvent) => {
    const l = this.lift;
    const bar = this.start?.el.parentElement;
    this.cancel();
    if (!l || !bar) return;
    this.justDragged = true;
    const items = [...bar.querySelectorAll<HTMLElement>("[data-hold-id]")].filter((x) => x.dataset.holdId !== l.id);
    const before = items.find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.bottom && (e.clientX < r.left + r.width / 2 || e.clientY < r.top); });
    this.drop(l.id, before?.dataset.holdId ?? null);
  };
  cancel = () => {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    this.start = null;
    this.lift = null;
  };
  /** The click that ends a drag is not a tap. */
  tap(run: () => void) {
    if (this.justDragged) { this.justDragged = false; return; }
    run();
  }
  style(id: string) {
    return this.lift?.id === id ? `transform:translateX(${this.lift.dx}px)` : "";
  }
}
