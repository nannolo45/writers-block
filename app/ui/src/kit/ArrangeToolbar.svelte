<script lang="ts">
  // 0.48.0 (his pick B, "one list, two shelves"): every Folders toolbar button in ONE list under three headings: On
  // the toolbar, In the View menu, Hidden. Drag a row by its grip across a heading to move it (Alt+↑/↓ with the
  // keyboard); the toolbar is drawn on top and follows every move. A button on the toolbar leaves the View menu.
  import { org } from "@wb/core";
  import Dialog from "./Dialog.svelte";
  import { icon } from "./icon";

  let { items, onchange, onclose }: { items: org.ToolbarItem[]; onchange: (items: org.ToolbarItem[]) => void; onclose: () => void } = $props();

  type Zone = "bar" | "view" | "hidden";
  type Row = { h: Zone } | { id: string };
  const HEAD: Record<Zone, string> = { bar: "On the toolbar", view: "In the View menu", hidden: "Hidden" };
  const info = (id: string) => org.BUTTONS.find((b) => b.id === id)!;
  const zoneOf = (it: org.ToolbarItem): Zone => (it.on ? "bar" : org.IN_VIEW.includes(it.id) && !it.hide ? "view" : "hidden");

  const rows = $derived.by((): Row[] => {
    const out: Row[] = [];
    for (const z of ["bar", "view", "hidden"] as Zone[]) {
      out.push({ h: z });
      for (const it of items) if (zoneOf(it) === z) out.push({ id: it.id });
    }
    return out;
  });

  /** The list after `id` is put at flat slot `to` (counted without the row itself), back into toolbar items. */
  function place(id: string, to: number) {
    const flat = rows.filter((r) => !("id" in r) || r.id !== id);
    to = Math.max(1, Math.min(to, flat.length)); // never above the first heading
    flat.splice(to, 0, { id });
    let zone: Zone = "bar";
    const z: Record<string, Zone> = {};
    for (const r of flat) {
      if ("h" in r) zone = r.h;
      else z[r.id] = zone === "view" && !org.IN_VIEW.includes(r.id) ? "hidden" : zone;
    }
    if (z.view !== "bar") return; // View stays on the toolbar: it is the way into everything else
    const byId = new Map(items.map((i) => [i.id, i]));
    const order = flat.filter((r): r is { id: string } => "id" in r).map((r) => r.id);
    const next: org.ToolbarItem[] = [];
    for (const zz of ["bar", "view", "hidden"] as Zone[])
      for (const k of order)
        if (z[k] === zz) {
          const it = { ...byId.get(k)! };
          it.on = zz === "bar";
          if (zz === "hidden" && org.IN_VIEW.includes(k)) it.hide = true;
          else delete it.hide;
          if (!it.on) delete it.nl;
          next.push(it);
        }
    onchange(next);
  }

  let box: HTMLDivElement | undefined = $state();
  let dragging: string | null = $state(null);
  let over = $state(-1);
  function slotAt(y: number): number {
    const els = [...(box?.querySelectorAll<HTMLElement>(":scope > .arow:not(.lifted)") ?? [])];
    for (let i = 0; i < els.length; i++) {
      const r = els[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return els.length;
  }
  function grab(e: PointerEvent, id: string) {
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    const row = handle.closest(".arow") as HTMLElement;
    const sy = e.clientY;
    let moved = false;
    try {
      handle.setPointerCapture(e.pointerId);
    } catch {
      /* moves still arrive while over it */
    }
    const mv = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientY - sy) < 4) return;
      moved = true;
      dragging = id;
      row.style.transform = `translateY(${ev.clientY - sy}px)`;
      over = slotAt(ev.clientY);
    };
    const up = () => {
      handle.removeEventListener("pointermove", mv);
      handle.removeEventListener("pointerup", up);
      handle.removeEventListener("pointercancel", up);
      row.style.transform = "";
      if (moved && over >= 0) place(id, over);
      dragging = null;
      over = -1;
    };
    handle.addEventListener("pointermove", mv);
    handle.addEventListener("pointerup", up);
    handle.addEventListener("pointercancel", up);
  }
  function key(e: KeyboardEvent, id: string) {
    if (!e.altKey || (e.key !== "ArrowUp" && e.key !== "ArrowDown")) return;
    e.preventDefault();
    const at = rows.findIndex((r) => "id" in r && r.id === id);
    place(id, e.key === "ArrowUp" ? at - 1 : at + 1);
    requestAnimationFrame(() => (box?.querySelector(`[data-aid="${id}"] .apick`) as HTMLElement | null)?.focus());
  }
  /** A tap moves a row along: the toolbar → the View menu (or Hidden for buttons the menu has no place for) →
   *  Hidden → the end of the toolbar. */
  function tap(id: string) {
    const z = zoneOf(items.find((i) => i.id === id)!);
    const flat = rows.filter((r) => !("id" in r) || r.id !== id);
    const head = (h: Zone) => flat.findIndex((r) => "h" in r && r.h === h);
    if (z === "bar") place(id, (org.IN_VIEW.includes(id) ? head("view") : head("hidden")) + 1);
    else if (z === "view") place(id, head("hidden") + 1);
    else place(id, head("view"));
  }
  /** Where the drop line goes: `over` counts the rows without the lifted one. */
  const slotBefore = (i: number) => {
    if (!dragging || over < 0) return false;
    const at = rows.findIndex((r) => "id" in r && r.id === dragging);
    return i !== at && (i < at ? i : i - 1) === over;
  };
  const where = (id: string) => {
    const z = zoneOf(items.find((i) => i.id === id)!);
    return z === "bar" ? (org.IN_VIEW.includes(id) ? "Tap: to the View menu" : "Tap: hide it") : z === "view" ? "Tap: hide it" : "Tap: to the toolbar";
  };
</script>

<Dialog title="Toolbar and View" sub="Drag a row across a heading to move it" {onclose}>
  <div class="aprev" aria-label="The toolbar as it will look">
    {#each org.rowsOf(items) as line, li (li)}
      <div class="pline">
        {#each line as b (b.id)}
          <span class="pbtn"><span use:icon={[info(b.id).icon, 20]}></span>{#if b.id === "view"}<span>View</span>{/if}</span>
        {/each}
      </div>
    {/each}
  </div>
  <div class="alist" bind:this={box} role="list" aria-label="Toolbar and View" data-no-swipe>
    {#each rows as r, i ("h" in r ? "#" + r.h : r.id)}
      {#if slotBefore(i)}<div class="slot"></div>{/if}
      {#if "h" in r}
        <div class="arow ahead" role="listitem"><span>{HEAD[r.h]}</span><span class="rule"></span></div>
      {:else}
        <div class="arow" class:lifted={dragging === r.id} data-aid={r.id} role="listitem">
          <button class="apick" onclick={() => tap(r.id)} onkeydown={(e) => key(e, r.id)} title="{where(r.id)} · Alt+↑/↓ moves it" disabled={r.id === "view"}>
            <span use:icon={[info(r.id).icon, 20]}></span><span class="aname">{info(r.id).label}</span>{#if r.id === "view"}<span class="anote">always here</span>{/if}
          </button>
          {#if r.id !== "view"}<span class="grip" onpointerdown={(e) => grab(e, r.id)} aria-hidden="true" title="Drag to move"><span use:icon={["grip-vertical", 18]}></span></span>{/if}
        </div>
      {/if}
    {/each}
    {#if dragging && over === rows.length - 1}<div class="slot"></div>{/if}
  </div>
  {#snippet actions()}<button class="primary" onclick={onclose}>Done</button>{/snippet}
</Dialog>

<style>
  .aprev {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px;
    margin-bottom: 6px;
    border-radius: var(--radius, 10px);
    background: var(--bg-2);
  }
  .pline {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
  }
  .pbtn {
    flex: 1 0 32px;
    height: 40px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    color: var(--muted);
    font-size: var(--fs-ui);
  }
  .alist {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .ahead {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 4px 4px;
    font-size: var(--fs-small, 0.85em);
    font-weight: 600;
    color: var(--accent-ink);
    letter-spacing: 0.05em;
    text-transform: uppercase;
  }
  .rule {
    flex: 1;
    height: 1px;
    background: var(--line, rgb(128 128 128 / 0.25));
  }
  .arow:not(.ahead) {
    display: flex;
    align-items: center;
    min-height: 46px;
    border-radius: 10px;
  }
  .arow.lifted {
    position: relative;
    z-index: 2;
    background: var(--accent-soft);
    box-shadow: 0 6px 18px rgb(0 0 0 / 0.22);
  }
  .apick {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 46px;
    padding: 0 8px;
    border: 0;
    background: transparent;
    color: var(--text);
    font: inherit;
    font-size: var(--fs-ui);
    text-align: left;
  }
  .apick:disabled {
    opacity: 1;
    cursor: default;
  }
  .aname {
    flex: 1;
  }
  .anote {
    color: var(--muted);
    font-size: var(--fs-small, 0.85em);
  }
  .grip {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 44px;
    height: 44px;
    color: var(--muted);
    touch-action: none;
    cursor: grab;
  }
  .slot {
    height: 4px;
    border-radius: 2px;
    background: var(--accent-ink);
    margin: 2px 8px;
  }
</style>
