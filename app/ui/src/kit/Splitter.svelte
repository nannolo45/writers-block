<script lang="ts">
  // 0.27.1: the line between two columns on the laptop. Drag it, or focus it (Tab) and use ←/→ (Shift: bigger
  // steps), Home for the usual width; double-click or Enter fits the column to what it shows (0.27.2). "side" says which side its column is on, so dragging toward it narrows it.
  let { width, min = 180, max = 640, usual, side = "left", label, onchange, onfit }: { width: number; min?: number; max?: number; usual: number; side?: "left" | "right"; label: string; onchange: (w: number) => void; onfit?: () => void } = $props();
  let dragging = $state(false);
  const clamp = (w: number) => Math.round(Math.max(min, Math.min(max, w)));

  function down(e: PointerEvent) {
    e.preventDefault();
    const el = e.currentTarget as HTMLElement;
    const sx = e.clientX;
    const w0 = width;
    el.setPointerCapture(e.pointerId);
    dragging = true;
    const mv = (ev: PointerEvent) => onchange(clamp(w0 + (side === "left" ? 1 : -1) * (ev.clientX - sx)));
    const up = () => {
      dragging = false;
      el.removeEventListener("pointermove", mv);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
    };
    el.addEventListener("pointermove", mv);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
  }
  function key(e: KeyboardEvent) {
    const step = e.shiftKey ? 64 : 16;
    const grow = side === "left" ? "ArrowRight" : "ArrowLeft";
    const shrink = side === "left" ? "ArrowLeft" : "ArrowRight";
    if (e.key === grow) onchange(clamp(width + step));
    else if (e.key === shrink) onchange(clamp(width - step));
    else if (e.key === "Home") onchange(usual);
    else if (e.key === "Enter" && onfit) onfit();
    else return;
    e.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="split" class:dragging role="separator" aria-orientation="vertical" aria-label={label} aria-valuenow={width} aria-valuemin={min} aria-valuemax={max} tabindex="0"
  title="{label}: drag, or ←/→. Double-click or Enter: wide enough for every name (Ctrl+Alt+W). Home: the usual width" onpointerdown={down} onkeydown={key} ondblclick={() => (onfit ? onfit() : onchange(usual))}></div>

<style>
  .split {
    flex: none;
    position: relative;
    width: 7px;
    margin: 0 -3px;
    z-index: 5;
    cursor: col-resize;
    touch-action: none;
    outline: none;
  }
  .split::after {
    content: "";
    position: absolute;
    top: 0;
    bottom: 0;
    left: 3px;
    width: 1px;
    background: transparent;
    transition: background 0.12s;
  }
  .split:hover::after,
  .split.dragging::after,
  .split:focus-visible::after {
    left: 2px;
    width: 3px;
    background: var(--accent);
  }
</style>
