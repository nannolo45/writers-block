<script lang="ts">
  // File Organizer's "Appearance…" (and "Tags…" for several items): tags, star, the name's colour, the bar, the
  // background, an icon, bold and italic. Changes show at once in the list and are saved in `_organizer/` a moment
  // later; Undo in the list's toolbar takes them back. With several items, what is shown is the first one's.
  import { org } from "@wb/core";
  import Dialog from "../kit/Dialog.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { lookPalette, nextPaletteColour } from "../kit/looks";
  import { settings } from "../state/settings.svelte";

  let { paths, onclose }: { paths: string[]; onclose: () => void } = $props();
  const store = organizer.store!;
  let newTag = $state("");
  const title = $derived(paths.length === 1 ? (paths[0].split("/").pop() ?? "").replace(/\.md$/i, "") : `${paths.length} items`);
  const look = $derived.by(() => {
    void organizer.rev;
    return store.look(paths[0]);
  });
  const tags = $derived.by(() => {
    void organizer.rev;
    return store.tagTree();
  });
  const has = (id: string) => {
    void organizer.rev;
    return paths.every((p) => store.tagsOf(p).includes(id));
  };

  function set(patch: Partial<Record<keyof org.Look, unknown>>) {
    for (const p of paths) store.setLook(p, patch as never);
  }
  function addTag() {
    const t = newTag.trim();
    if (!t) return;
    const c = store.createTag(t);
    // 0.26.1: a new tag takes the next colour of the look's palette
    if (c && !c.color) {
      c.color = nextPaletteColour(settings.look, store.categories.map((x) => x.color || ""));
      void store.saveCategories();
    }
    if (c) store.toggleTag(paths, c.id, true);
    newTag = "";
  }
  const colourChoices = (cur: string | undefined, key: "color" | "barColor" | "bg") => [
    { label: "From the tag", value: undefined as string | undefined, on: cur === undefined },
    { label: "None", value: "none", on: cur === "none" },
    // 0.26.1: the look's own colours first, then the rest
    ...lookPalette(settings.look).map(([n, c]) => ({ label: n, value: c, on: cur?.toLowerCase() === c })),
    // 0.26.3: the look's colours and his saved ones only (the generic palette is gone); a colour it already has stays shown
    ...(cur && cur !== "none" && !lookPalette(settings.look).some(([, p]) => p === cur.toLowerCase()) && !store.colors.includes(cur) ? [{ label: cur, value: cur, on: true }] : []),
    ...store.colors.filter((c) => !org.PALETTE.includes(c) && !lookPalette(settings.look).some(([, p]) => p === c)).map((c) => ({ label: c, value: c, on: cur?.toLowerCase() === c })),
  ].map((x) => ({ ...x, key }));
</script>

<Dialog title="Appearance" sub={title} {onclose}>
  <div class="ap">
    <section>
      <h4>Tags</h4>
      <div class="tags">
        {#each tags as t (t.cat.id)}
          <label class="tag" style="padding-left: {t.depth * 14}px">
            <input type="checkbox" checked={has(t.cat.id)} onchange={(e) => store.toggleTag(paths, t.cat.id, e.currentTarget.checked)} />
            <span class="dot" style="background:{t.cat.color || 'transparent'}" class:none={!t.cat.color}></span>
            {t.cat.name}
          </label>
        {:else}
          <p class="muted">No tags yet.</p>
        {/each}
      </div>
      <div class="row add">
        <input placeholder="New tag (Status/Draft makes one inside another)" bind:value={newTag} onkeydown={(e) => e.key === "Enter" && addTag()} />
        <button onclick={addTag} disabled={!newTag.trim()}>Add</button>
      </div>
    </section>

    <section class="row checks">
      <label><input type="checkbox" checked={!!look.star} onchange={(e) => set({ star: e.currentTarget.checked || undefined })} /> ★ Starred</label>
      <label><input type="checkbox" checked={!!look.bold} onchange={(e) => set({ bold: e.currentTarget.checked || undefined })} /> <b>Bold</b></label>
      <label><input type="checkbox" checked={!!look.italic} onchange={(e) => set({ italic: e.currentTarget.checked || undefined })} /> <i>Italic</i></label>
    </section>

    <section>
      <h4>Icon</h4>
      <input class="emoji" maxlength="4" placeholder="An emoji, or nothing" value={look.icon ?? ""} oninput={(e) => set({ icon: e.currentTarget.value.trim() || undefined })} />
    </section>

    {#each [["Name", "color", look.color], ["Bar on the left", "barColor", look.barColor], ["Background", "bg", look.bg]] as [label, key, cur] (key)}
      <section>
        <h4>{label}</h4>
        <div class="swatches">
          {#each colourChoices(cur as string | undefined, key as "color" | "barColor" | "bg") as c (c.label)}
            <button
              class="sw"
              class:on={c.on}
              class:word={!c.value || c.value === "none"}
              style={c.value && c.value !== "none" ? `background:${c.value}` : ""}
              title={c.label}
              aria-label={c.label}
              onclick={() => set({ [key as string]: c.value })}>{!c.value ? "Tag" : c.value === "none" ? "None" : ""}</button
            >
          {/each}
        </div>
      </section>
    {/each}
  </div>
  {#snippet actions()}
    <button onclick={() => paths.forEach((p) => store.clearAppearance(p))} title="No colours of its own, whatever its tags say; tags and star are kept">Plain</button>
    <button onclick={() => paths.forEach((p) => store.clearLook(p))} title="Back to how it looks by its tags; takes away its tags, star and icon too">Reset</button>
    <span class="grow"></span>
    <button class="primary" onclick={onclose}>Done</button>
  {/snippet}
</Dialog>

<style>
  .ap {
    display: flex;
    flex-direction: column;
    gap: 12px;
    min-width: min(420px, 86vw);
  }
  h4 {
    margin: 0 0 6px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .tags {
    display: flex;
    flex-direction: column;
    max-height: 32vh;
    overflow-y: auto;
  }
  .tag {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 28px;
  }
  .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    flex: none;
  }
  .dot.none {
    border: 1px solid var(--muted);
  }
  .add {
    gap: 6px;
    margin-top: 6px;
  }
  .add input {
    flex: 1;
  }
  .checks {
    gap: 16px;
  }
  .checks label {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .emoji {
    width: 9em;
  }
  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .sw {
    width: 26px;
    height: 26px;
    min-height: 0;
    padding: 0;
    border-radius: 50%;
    border: 2px solid transparent;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.12);
  }
  .sw.word {
    width: auto;
    border-radius: var(--pill);
    padding: 0 9px;
    font-size: 12px;
    background: var(--bg-2);
  }
  .sw.on {
    border-color: var(--text);
  }
  .grow {
    flex: 1;
  }
</style>
