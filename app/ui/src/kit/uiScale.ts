// 0.30.0 (his note: "the UI feels a bit tiny… could use a bit of enlargement proportional to screen size"): the whole
// interface, buttons and all, bigger or smaller. Settings › Look › Text › Interface size: Auto (fitted to the screen)
// or a percentage. The laptop app zooms its window (as Ctrl+= does in a browser); the phone app scales the page
// through its viewport tag, which the app's WebView follows (scripts/android-activity.mjs). The page keeps its own
// sizes in both cases, so menus, drags and columns work the same at any size.
import { host } from "../host";

/** The sizes A− and A+ step through, in percent. */
export const UI_STEPS = [80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130, 140, 150, 160];

let zoomNow = 1;
let metaFirst: string | null = null;

/** Auto: a laptop window wider than 1280 points grows the interface, up to 130% at 2560 and beyond; a phone stays at
 *  100%, a tablet gets 110%. */
export function autoScale(phone: boolean): number {
  if (phone) return Math.min(screen.width, screen.height) >= 600 ? 1.1 : 1;
  const w = window.innerWidth * zoomNow; // the window's width at 100%
  const s = 1 + Math.max(0, Math.min(0.3, ((w - 1280) / 1280) * 0.5));
  return Math.round(s * 20) / 20;
}

/** The size in use now (1 = 100%). */
export function scaleOf(pct: number, phone: boolean): number {
  return pct > 0 ? pct / 100 : autoScale(phone);
}

/** Applies a size. Only in the app: a page in a browser keeps the browser's own zoom. */
export function applyScale(scale: number, phone: boolean) {
  if (!host.inApp) return;
  if (phone) {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    if (!meta) return;
    metaFirst ??= meta.content;
    if (Math.abs(scale - 1) < 0.01) {
      if (meta.content !== metaFirst) meta.content = metaFirst;
      return;
    }
    const w = Math.round(screen.width / scale);
    const s = scale.toFixed(3);
    const next = `width=${w}, initial-scale=${s}, minimum-scale=${s}, maximum-scale=${s}, viewport-fit=cover, interactive-widget=resizes-content`;
    if (meta.content !== next) meta.content = next;
    return;
  }
  if (Math.abs(scale - zoomNow) < 0.001) return;
  zoomNow = scale;
  void host.uiZoom(scale).catch(() => {});
}

/** The next size up or down from the one in use (for A− / A+ and Ctrl+= / Ctrl+−). */
export function stepScale(now: number, d: 1 | -1): number {
  const pct = Math.round(now * 100);
  if (d > 0) return UI_STEPS.find((x) => x > pct) ?? UI_STEPS[UI_STEPS.length - 1];
  return [...UI_STEPS].reverse().find((x) => x < pct) ?? UI_STEPS[0];
}
