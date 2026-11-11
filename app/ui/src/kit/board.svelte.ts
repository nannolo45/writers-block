// kit/board: the drawing engine boards share (APP_DESIGN 5.5): a view onto an endless surface (pan and zoom), and the
// pointer gestures on it with mouse, pen and touch: one finger or the mouse drags what the board says (a card, a
// handle) or else pans; two fingers pinch to zoom; the wheel scrolls, Ctrl/Cmd+wheel zooms at the pointer; a tap,
// a double tap and a long press (the phone's right click) are told apart. The board draws its own things in world
// units inside one transformed layer (`style={vp.transform}`), so a drag or a zoom only changes one CSS transform.
// The Canvas uses it now; the Map and the Board's table can move onto it later (Phase 6B: only if their tests pass).

export interface Point {
  x: number;
  y: number;
}

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 3;

export class Viewport {
  /** Where world (0, 0) is on screen, in CSS pixels from the surface's top left. */
  x = $state(0);
  y = $state(0);
  zoom = $state(1);
  /** The surface's size on screen. */
  width = $state(800);
  height = $state(600);

  get transform() {
    return `transform: translate(${this.x}px, ${this.y}px) scale(${this.zoom})`;
  }
  toWorld(sx: number, sy: number): Point {
    return { x: (sx - this.x) / this.zoom, y: (sy - this.y) / this.zoom };
  }
  toScreen(wx: number, wy: number): Point {
    return { x: wx * this.zoom + this.x, y: wy * this.zoom + this.y };
  }
  /** Zooms by a factor, keeping the world point under (sx, sy) where it is. */
  zoomAt(factor: number, sx = this.width / 2, sy = this.height / 2) {
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, this.zoom * factor));
    const w = this.toWorld(sx, sy);
    this.zoom = z;
    this.x = sx - w.x * z;
    this.y = sy - w.y * z;
  }
  /** Shows a world rectangle whole, centred, at most at 100 %. */
  fit(r: { x: number; y: number; width: number; height: number } | null, pad = 40) {
    if (!r) {
      this.zoom = 1;
      this.x = this.width / 2;
      this.y = this.height / 2;
      return;
    }
    const z = Math.min(1, Math.max(ZOOM_MIN, Math.min((this.width - 2 * pad) / Math.max(1, r.width), (this.height - 2 * pad) / Math.max(1, r.height))));
    this.zoom = z;
    this.x = this.width / 2 - (r.x + r.width / 2) * z;
    this.y = this.height / 2 - (r.y + r.height / 2) * z;
  }
  /** The world rectangle on screen now (to draw only what shows). */
  visible() {
    const a = this.toWorld(0, 0);
    return { x: a.x, y: a.y, width: this.width / this.zoom, height: this.height / this.zoom };
  }
}

/** What a press on the board turned into: a drag the board follows to its end. */
export interface Drag {
  move(at: Point, e: PointerEvent): void;
  end(at: Point, e: PointerEvent): void;
  /** A second finger came: the drag stops where it is. */
  cancel?(): void;
}

/** A tap's event: the keys held, and what was under the pointer when it went down (the pointer is captured). */
export interface TapEvent {
  target: EventTarget | null;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  clientX: number;
  clientY: number;
}

export interface Handlers {
  /** A press: the board returns a drag (moving a card, drawing an arrow), or null to pan. */
  down(at: Point, e: PointerEvent): Drag | null;
  tap?(at: Point, e: TapEvent): void;
  double?(at: Point, e: TapEvent): void;
  /** A long press with a finger, or a right click: the board's menu. */
  menu?(at: Point, e: { clientX: number; clientY: number; target: EventTarget | null }): void;
}

const SLOP = 6;
const LONG = 500;

/**
 * Attaches the gestures to a surface (`use:boardGestures={{ vp, h }}`). Presses on inputs and on anything marked
 * `data-board-skip` are left alone (a card's text being edited, its buttons).
 */
export function boardGestures(el: HTMLElement, opts: { vp: Viewport; h: Handlers }) {
  let { vp, h } = opts;
  const pointers = new Map<number, Point>();
  let drag: Drag | null = null;
  let panning: { sx: number; sy: number; x: number; y: number } | null = null;
  let pinch: { d: number; z: number; mid: Point; x: number; y: number } | null = null;
  let start: { x: number; y: number; t: number; id: number; target: EventTarget | null } | null = null;
  let moved = false;
  let longTimer: ReturnType<typeof setTimeout> | null = null;
  let lastTap = { t: 0, x: 0, y: 0 };
  let longFired = false;

  const local = (e: { clientX: number; clientY: number }) => {
    const r = el.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const world = (e: { clientX: number; clientY: number }) => {
    const l = local(e);
    return vp.toWorld(l.x, l.y);
  };
  const skip = (t: EventTarget | null) => t instanceof Element && !!t.closest("input, textarea, select, [contenteditable=true], [data-board-skip]");
  const clearLong = () => {
    if (longTimer) clearTimeout(longTimer);
    longTimer = null;
  };

  function onDown(e: PointerEvent) {
    if (skip(e.target)) return;
    if (e.button === 2) return; // the context menu event handles it
    if (e.button === 1) {
      // the middle button always pans
      e.preventDefault();
    }
    pointers.set(e.pointerId, local(e));
    el.setPointerCapture?.(e.pointerId);
    if (pointers.size === 2) {
      // a second finger: pinch, and whatever the first one started stops
      clearLong();
      drag?.cancel?.();
      drag = null;
      panning = null;
      const [a, b] = [...pointers.values()];
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: vp.zoom, mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, x: vp.x, y: vp.y };
      start = null;
      return;
    }
    if (pointers.size > 2) return;
    moved = false;
    longFired = false;
    const l = local(e);
    start = { x: l.x, y: l.y, t: Date.now(), id: e.pointerId, target: e.target };
    drag = e.button === 1 ? null : h.down(world(e), e);
    if (!drag) panning = { sx: l.x, sy: l.y, x: vp.x, y: vp.y };
    if (e.pointerType === "touch" && h.menu) {
      const ev = { clientX: e.clientX, clientY: e.clientY, target: e.target };
      longTimer = setTimeout(() => {
        longTimer = null;
        if (moved || !start) return;
        longFired = true;
        drag?.cancel?.();
        drag = null;
        panning = null;
        h.menu!(world(ev), ev);
      }, LONG);
    }
  }

  function onMove(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    const l = local(e);
    pointers.set(e.pointerId, l);
    if (pinch && pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const z = Math.min(3, Math.max(0.1, (pinch.z * d) / pinch.d));
      // the world point under the first middle stays under the fingers' middle
      const wx = (pinch.mid.x - pinch.x) / pinch.z;
      const wy = (pinch.mid.y - pinch.y) / pinch.z;
      vp.zoom = z;
      vp.x = mid.x - wx * z;
      vp.y = mid.y - wy * z;
      return;
    }
    if (!start || start.id !== e.pointerId) return;
    if (!moved && Math.hypot(l.x - start.x, l.y - start.y) < SLOP) return;
    if (!moved) clearLong();
    moved = true;
    if (drag) drag.move(world(e), e);
    else if (panning) {
      vp.x = panning.x + (l.x - panning.sx);
      vp.y = panning.y + (l.y - panning.sy);
    }
  }

  function onUp(e: PointerEvent) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);
    clearLong();
    if (pinch) {
      if (pointers.size < 2) pinch = null;
      start = null;
      return;
    }
    if (!start || start.id !== e.pointerId) return;
    const at = world(e);
    if (longFired) {
      start = null;
      return;
    }
    if (moved) drag?.end(at, e);
    else {
      drag?.cancel?.();
      const now = Date.now();
      const l = local(e);
      const te: TapEvent = { target: start.target, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, metaKey: e.metaKey, clientX: e.clientX, clientY: e.clientY };
      if (h.double && now - lastTap.t < 350 && Math.hypot(l.x - lastTap.x, l.y - lastTap.y) < 20) {
        lastTap = { t: 0, x: 0, y: 0 };
        h.double(at, te);
      } else {
        lastTap = { t: now, x: l.x, y: l.y };
        h.tap?.(at, te);
      }
    }
    drag = null;
    panning = null;
    start = null;
  }

  function onCancel(e: PointerEvent) {
    pointers.delete(e.pointerId);
    clearLong();
    drag?.cancel?.();
    drag = null;
    panning = null;
    pinch = null;
    start = null;
  }

  function onWheel(e: WheelEvent) {
    if (!(e.ctrlKey || e.metaKey) && e.target instanceof Element) {
      // a selected card's own long text scrolls; a field being typed in too
      const s = e.target.closest('[data-board-scroll="on"], textarea');
      if (s && s.scrollHeight > s.clientHeight) return;
    }
    e.preventDefault();
    const l = local(e);
    if (e.ctrlKey || e.metaKey) vp.zoomAt(Math.exp(-e.deltaY * 0.01), l.x, l.y);
    else {
      vp.x -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
      vp.y -= e.shiftKey && !e.deltaX ? 0 : e.deltaY;
    }
  }

  function onMenu(e: MouseEvent) {
    if (skip(e.target)) return;
    e.preventDefault();
    // a long press already opened it on touch
    if (longFired) return;
    h.menu?.(world(e), e);
  }

  const size = new ResizeObserver(() => {
    vp.width = el.clientWidth;
    vp.height = el.clientHeight;
  });
  size.observe(el);
  vp.width = el.clientWidth;
  vp.height = el.clientHeight;
  el.style.touchAction = "none";
  el.addEventListener("pointerdown", onDown);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onCancel);
  el.addEventListener("wheel", onWheel, { passive: false });
  el.addEventListener("contextmenu", onMenu);
  return {
    update(o: { vp: Viewport; h: Handlers }) {
      vp = o.vp;
      h = o.h;
    },
    destroy() {
      size.disconnect();
      clearLong();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onCancel);
      el.removeEventListener("wheel", onWheel);
      el.removeEventListener("contextmenu", onMenu);
    },
  };
}
