<script lang="ts">
  // Publish mode's Book settings (Phase 6): what the book is made as and how it looks, kept in the work's own file so
  // every device makes the same book. Each change is saved at once and the book page follows a moment later.
  import { BREAKS, NUMBERINGS, SIZES, STYLES, type BookFormat, type BookSettings } from "@wb/core/src/export/book";
  import { publish, FORMAT_NAMES } from "../state/publish.svelte";
  import { titleOf } from "../state/workspace.svelte";
  import type { Work } from "../state/works.svelte";

  let { work }: { work: Work } = $props();

  const b = $derived(publish.settingsOf(work));
  const items = $derived(publish.items(work));
  const notes = $derived(items.filter((n) => !n.folder));
  const inCount = $derived(notes.filter((n) => publish.includes(work, b, n.path)).length);
  const manuscript = $derived(b.style === "manuscript");
  const hasCover = $derived(typeof work.data?.cover === "string" && !!work.data.cover);
  const FORMATS: [BookFormat, string][] = [
    ["pdf", "A printed book's pages"],
    ["epub", "For e-readers and Send to Kindle"],
    ["docx", "To send or edit further"],
    ["md", "One plain text file"],
  ];

  type TextKey = "copyright" | "dedication" | "epigraph" | "acknowledgements" | "about";
  const set = (patch: Partial<BookSettings>) => void publish.save(work, patch);
  /** Text fields are kept when he stops typing in them (or leaves them). */
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  function typed(key: TextKey, value: string) {
    clearTimeout(timers.get(key));
    timers.set(key, setTimeout(() => set({ [key]: value }), 700));
  }
  function left(key: TextKey, value: string) {
    clearTimeout(timers.get(key));
    if (value !== b[key]) set({ [key]: value });
  }
  function info(key: "title" | "subtitle" | "author", value: string) {
    const now = key === "title" ? publish.titleOf(work) : key === "author" ? publish.authorOf(work) : String(work.data?.subtitle ?? "");
    if (value.trim() !== now) void publish.setInfo(work, { [key]: value });
  }
</script>

{#snippet text(key: TextKey, label: string, hint: string, rows = 3)}
  <label class="field">
    <span>{label}</span>
    <textarea {rows} value={String(b[key] ?? "")} placeholder={hint} aria-label={label} oninput={(e) => typed(key, e.currentTarget.value)} onblur={(e) => left(key, e.currentTarget.value)}></textarea>
  </label>
{/snippet}

<div class="bs">
  <section>
    <h3>Publish as</h3>
    <div class="fmts" role="radiogroup" aria-label="Format">
      {#each FORMATS as [id, what] (id)}
        <button class="fmt" role="radio" aria-checked={b.format === id} onclick={() => set({ format: id })} title={what}><strong>{FORMAT_NAMES[id]}</strong><span class="muted small">{what}</span></button>
      {/each}
    </div>
    <p class="muted small">Into {publish.outOf(work, b).path}. <button class="linkish" onclick={() => void publish.publish(work)} disabled={publish.publishing}>{publish.publishing ? "Publishing…" : "Publish now"}</button></p>
  </section>

  <section>
    <h3>The book</h3>
    <label class="field"><span>Title</span><input type="text" value={publish.titleOf(work)} aria-label="Title" onchange={(e) => info("title", e.currentTarget.value)} /></label>
    <label class="field"><span>Subtitle</span><input type="text" value={String(work.data?.subtitle ?? "")} placeholder="Romanzo, A novel…" aria-label="Subtitle" onchange={(e) => info("subtitle", e.currentTarget.value)} /></label>
    <label class="field"><span>Author</span><input type="text" value={publish.authorOf(work)} placeholder="Your name" aria-label="Author" onchange={(e) => info("author", e.currentTarget.value)} /></label>
  </section>

  <section>
    <h3>Style</h3>
    <div class="choices" role="radiogroup" aria-label="Style">
      {#each STYLES as s (s.id)}
        <button class="choice" role="radio" aria-checked={b.style === s.id} onclick={() => set({ style: s.id })}><strong>{s.name}</strong><span class="muted small">{s.what}</span></button>
      {/each}
    </div>
    {#if b.format === "pdf" || b.format === "docx"}
      <div class="pills" role="radiogroup" aria-label="Page size">
        <span class="muted small">Page</span>
        {#each SIZES as s (s.id)}
          <button class="pill" role="radio" aria-checked={b.size === s.id} aria-pressed={b.size === s.id} title={s.what} onclick={() => set({ size: s.id })} disabled={b.format !== "pdf" || (manuscript && s.id !== "a4" && s.id !== "letter")}>{s.name}</button>
        {/each}
      </div>
      {#if manuscript}<p class="muted small">A manuscript is A4 or Letter, with no cover or front matter: what agents and publishers ask for.</p>{/if}
    {/if}
  </section>

  <section>
    <h3>Chapters</h3>
    <div class="pills" role="radiogroup" aria-label="Chapter numbers">
      <span class="muted small">Number</span>
      {#each NUMBERINGS as n (n.id)}
        <button class="pill" role="radio" aria-checked={b.numbering === n.id} aria-pressed={b.numbering === n.id} onclick={() => set({ numbering: n.id })}>{n.name}</button>
      {/each}
    </div>
    <div class="pills" role="radiogroup" aria-label="Scene break">
      <span class="muted small">Scene break</span>
      {#each BREAKS as s (s.id)}
        <button class="pill" role="radio" aria-checked={b.sceneBreak === s.id} aria-pressed={b.sceneBreak === s.id} title={s.name} aria-label={s.name} onclick={() => set({ sceneBreak: s.id })} disabled={manuscript}>{s.shows || "blank"}</button>
      {/each}
    </div>
    <p class="muted small">A scene break is a line of three dashes (---) in the note.</p>
    <label class="check"><input type="checkbox" checked={b.headings} onchange={(e) => set({ headings: e.currentTarget.checked })} /> Each chapter's name as its title</label>
    <label class="check"><input type="checkbox" checked={b.stripNumbers} onchange={(e) => set({ stripNumbers: e.currentTarget.checked })} /> Leave out numbers at the start of names (“01 Il faro” → “Il faro”)</label>
  </section>

  <section class:off={manuscript}>
    <h3>Front matter</h3>
    <label class="check"><input type="checkbox" checked={b.cover && hasCover} disabled={!hasCover || manuscript} onchange={(e) => set({ cover: e.currentTarget.checked })} /> The cover {hasCover ? "" : "(choose one on the work's home first)"}</label>
    <label class="check"><input type="checkbox" checked={b.titlePage} onchange={(e) => set({ titlePage: e.currentTarget.checked })} /> Title page</label>
    {@render text("copyright", "Copyright page", "© 2026 Your Name. All rights reserved.")}
    {@render text("dedication", "Dedication", "For…", 2)}
    {@render text("epigraph", "Epigraph", "A few lines of someone else's", 3)}
    <label class="field"><span>Epigraph by</span><input type="text" value={b.epigraphBy} placeholder="Who wrote it" aria-label="Epigraph by" onchange={(e) => set({ epigraphBy: e.currentTarget.value })} /></label>
    <label class="check"><input type="checkbox" checked={b.toc} disabled={b.format === "epub"} onchange={(e) => set({ toc: e.currentTarget.checked })} /> Contents{b.format === "epub" ? " (always, in the reader)" : ""}</label>
  </section>

  <section>
    <h3>Back matter</h3>
    {@render text("acknowledgements", "Acknowledgements", "Thanks to…")}
    {@render text("about", "About the author", "A few lines about you")}
  </section>

  <section>
    <h3>What goes in</h3>
    <p class="muted small">{inCount} of {notes.length} notes, in the binder's order{work.kind === "novel" ? " (the plan's, where there is one)" : ""}. The Bible never goes in.</p>
    <div class="list">
      {#each items as n (n.path)}
        {#if n.folder}
          <label class="item folder" style="padding-left:{6 + n.depth * 16}px">
            <input type="checkbox" checked={b.parts.includes(n.path)} onchange={() => void publish.togglePart(work, n.path)} />
            <span class="grow">{titleOf(n.path)}</span>
            <span class="muted small">as a part title</span>
          </label>
        {:else}
          <label class="item" style="padding-left:{6 + n.depth * 16}px">
            <input type="checkbox" checked={publish.includes(work, b, n.path)} onchange={() => void publish.toggle(work, n.path)} />
            <span class="grow">{publish.name(b, n.path)}</span>
          </label>
        {/if}
      {/each}
    </div>
  </section>
</div>

<style>
  .bs {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 10px 12px 24px;
    overflow: auto;
    min-height: 0;
    height: 100%;
    box-sizing: border-box;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  section.off {
    opacity: 0.55;
  }
  h3 {
    margin: 0;
    font-size: 13px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--muted);
  }
  .fmts,
  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
    gap: 6px;
  }
  .fmt,
  .choice {
    height: auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 7px 9px;
    text-align: left;
    border-radius: 10px;
  }
  .fmt[aria-checked="true"],
  .choice[aria-checked="true"] {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .pills {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .field span {
    font-size: 12px;
    color: var(--muted);
  }
  textarea {
    resize: vertical;
    font: inherit;
  }
  .check,
  .item {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .list {
    max-height: 280px;
    overflow: auto;
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 4px;
  }
  .item {
    min-height: 30px;
    font-size: 14px;
  }
  .item.folder {
    color: var(--muted);
  }
  .small {
    font-size: 12px;
  }
  p {
    margin: 0;
  }
  .linkish {
    border: 0;
    background: none;
    color: var(--accent-ink);
    padding: 0;
    height: auto;
    text-decoration: underline;
    cursor: pointer;
  }
</style>
