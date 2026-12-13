// 0.37.0 (his note: "in a note there's no way to zoom in/out to adjust the view"): the note's own zoom, apart from
// the interface's size (kit/uiScale.ts) and the writing's text size (Settings › Look › Text). It scales the note's
// text, title and line width together, as a browser's zoom would, and keeps the text size he chose as 100%.
// Ctrl/Cmd+scroll over a note (a laptop trackpad's pinch arrives the same way), two fingers on the phone, and the
// commands note.zoomIn / note.zoomOut / note.zoomReset (Ctrl+Alt+= / Ctrl+Alt+- / Ctrl+Alt+0, his to change in
// Settings › Shortcuts). Each device keeps its own zoom, like the text size.
import { settings, saveSettings } from "../state/settings.svelte";

/** The steps Ctrl+Alt+= / - and a mouse wheel's notches go through, in percent. */
export const ZOOM_STEPS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200, 250, 300];
export const ZOOM_MIN = 50;
export const ZOOM_MAX = 300;

const clamp = (z: number) => Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(z)));

/** The zoom in use now, in percent. */
export function zoomOf(): number {
  const z = settings.noteZoom;
  return typeof z === "number" && z > 0 ? clamp(z) : 100;
}

/** The next step up or down from a zoom that may sit between steps. */
export function nextStep(z: number, d: 1 | -1): number {
  if (d > 0) return ZOOM_STEPS.find((s) => s > z + 0.5) ?? ZOOM_MAX;
  return [...ZOOM_STEPS].reverse().find((s) => s < z - 0.5) ?? ZOOM_MIN;
}

/** Called after every change, so the screen can show the new zoom for a moment. */
let shown: ((z: number) => void) | null = null;
export function onZoomShown(f: (z: number) => void) {
  shown = f;
}

let saveTimer: ReturnType<typeof setTimeout> | undefined;
export function setZoom(z: number, save = true) {
  const v = clamp(z);
  if (v !== settings.noteZoom) settings.noteZoom = v;
  shown?.(v);
  clearTimeout(saveTimer);
  // a wheel or a pinch sends many changes: save once they stop
  if (save) saveTimer = setTimeout(saveSettings, 300);
}
export const zoomStep = (d: 1 | -1) => setZoom(nextStep(zoomOf(), d));
export const zoomReset = () => setZoom(100);

/** Over a note's text, its title or a note tiled beside it. */
const inNote = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.(".note, .cm-editor");

/** Ctrl/Cmd+scroll and two-finger pinch over a note. Returns a function that takes the listeners away. */
export function attachNoteZoom(root: HTMLElement | Window = window): () => void {
  let wheelAcc = 0;
  const wheel = (e: Event) => {
    const w = e as WheelEvent;
    if (!(w.ctrlKey || w.metaKey) || !inNote(w.target)) return;
    w.preventDefault();
    const dy = w.deltaMode === 1 ? w.deltaY * 33 : w.deltaMode === 2 ? w.deltaY * 400 : w.deltaY;
    if (Math.abs(dy) >= 50) {
      // a mouse wheel's notch: one step
      wheelAcc = 0;
      zoomStep(dy < 0 ? 1 : -1);
    } else {
      // a trackpad (or its pinch): smooth, settling on 100% when it passes close by
      wheelAcc += dy;
      const z = zoomOf() * Math.exp(-wheelAcc * 0.01);
      if (Math.abs(z - zoomOf()) >= 1) {
        wheelAcc = 0;
        setZoom(Math.abs(z - 100) < 3 ? 100 : z);
      }
    }
  };

  // Two fingers on the phone. The page itself never zooms (the WebView has no pinch of its own), so this is the only
  // pinch there is; a single finger still scrolls and selects as before.
  let start: { d: number; z: number } | null = null;
  const dist = (t: TouchList) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  const touchstart = (e: Event) => {
    const t = (e as TouchEvent).touches;
    if (t.length === 2 && inNote(e.target)) start = { d: dist(t) || 1, z: zoomOf() };
    else if (t.length !== 2) start = null;
  };
  const touchmove = (e: Event) => {
    const t = (e as TouchEvent).touches;
    if (!start || t.length !== 2) return;
    e.preventDefault();
    const z = start.z * (dist(t) / start.d);
    setZoom(Math.abs(z - 100) < 4 ? 100 : z, false);
  };
  const touchend = (e: Event) => {
    if (!start) return;
    if ((e as TouchEvent).touches.length < 2) {
      start = null;
      setZoom(zoomOf());
    }
  };
  const opts = { passive: false, capture: true } as AddEventListenerOptions;
  root.addEventListener("wheel", wheel, opts);
  root.addEventListener("touchstart", touchstart, opts);
  root.addEventListener("touchmove", touchmove, opts);
  root.addEventListener("touchend", touchend, opts);
  root.addEventListener("touchcancel", touchend, opts);
  return () => {
    root.removeEventListener("wheel", wheel, opts);
    root.removeEventListener("touchstart", touchstart, opts);
    root.removeEventListener("touchmove", touchmove, opts);
    root.removeEventListener("touchend", touchend, opts);
    root.removeEventListener("touchcancel", touchend, opts);
  };
}
