<script lang="ts">
  // Compile… (Phase 6): a work's chapters, in the binder's order, as one book: PDF (typeset by Typst, a book's page),
  // EPUB (for e-readers and Send to Kindle), Word or Markdown. He picks which notes go in; a folder can give a part
  // title. The file goes into the vault's Exports folder, like Export as….
  import Dialog from "../kit/Dialog.svelte";
  import { works as W } from "@wb/core";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { works, type Work } from "../state/works.svelte";
  import { settings, saveSettings } from "../state/settings.svelte";
  import { writing } from "../state/writing.svelte";
  import { links } from "../state/links.svelte";
  import { host } from "../host";
  import { publish } from "../state/publish.svelte";

  import { untrack } from "svelte";
  let { work, onclose }: { work: Work; onclose: () => void } = $props();
  // the work as it was when the dialog opened
  const w0 = untrack(() => work);
  type Fmt = "pdf" | "epub" | "docx" | "md";
  const FORMATS: [Fmt, string, string][] = [
    ["pdf", "PDF", "A printed book's pages: title page, contents, each chapter on a new page."],
    ["epub", "EPUB", "An e-book for phones, e-readers and Send to Kindle."],
    ["docx", "Word", "To send or to edit further; each chapter on a new page."],
    ["md", "Markdown", "One plain text file."],
  ];
  const EXT: Record<Fmt, string> = { pdf: "pdf", epub: "epub", docx: "docx", md: "md" };
  const SIZES: [W.BookSize, string][] = [["a5", "A5"], ["pocket", "5 × 8 in"], ["us-trade", "6 × 9 in"], ["a4", "A4"], ["letter", "Letter"]];

  const bible = W.bibleFolder(w0);
  const items = works.notesOf(w0).filter((n) => !bible || (n.path !== bible && !n.path.startsWith(bible + "/")));
  // A Scrivener project: only its draft goes in at first (its Research and notes stay out).
  const draft = items.find((n) => n.folder && /^(draft|bozza|manuscript|manoscritto|entwurf)$/i.test(titleOf(n.path)))?.path ?? null;
  let chosen = $state(new Set(items.filter((n) => !n.folder && (!draft || n.path.startsWith(draft + "/"))).map((n) => n.path)));
  let parts = $state(new Set<string>());

  // Publish's settings for this work (Book settings) start the dialog, so both make the same book
  const bk = publish.settingsOf(w0);
  let title = $state(publish.titleOf(w0));
  let author = $state(publish.authorOf(w0));
  let format: Fmt = $state(bk.format);
  let size: W.BookSize = $state(bk.size);
  let titlePage = $state(bk.titlePage);
  let toc = $state(bk.toc);
  let headings = $state(bk.headings);
  let numbers = $state(bk.stripNumbers);
  let busy = $state(false);
  let error = $state("");

  const folder = $derived(settings.exportFolder.trim().replace(/^\/+|\/+$/g, "") || "Exports");
  const out = $derived(`${folder}/${title.replace(/[\\/:*?"<>|]/g, " ").trim() || "Book"}.${EXT[format]}`);
  const count = $derived(items.filter((n) => !n.folder && chosen.has(n.path)).length);

  const name = (path: string) => (numbers ? titleOf(path).replace(/^\d+[\s.\-_)]+(?=\S)/, "") : titleOf(path));
  function toggle(set: Set<string>, path: string) {
    const next = new Set(set);
    if (next.has(path)) next.delete(path);
    else next.add(path);
    return next;
  }
  function all(on: boolean) {
    chosen = new Set(on ? items.filter((n) => !n.folder).map((n) => n.path) : []);
  }

  async function run() {
    const p = ws.platform;
    if (!p || busy || !count) return;
    busy = true;
    error = "";
    settings.compileFormat = format;
    settings.compileSize = size;
    saveSettings();
    try {
      await ws.flushAll();
      const chapters: { title: string; text: string; part?: boolean }[] = [];
      let first = "";
      for (const n of items) {
        if (n.folder) {
          if (parts.has(n.path)) chapters.push({ title: name(n.path), text: "", part: true });
          continue;
        }
        if (!chosen.has(n.path)) continue;
        const text = (await p.read(n.path)) ?? "";
        if (!first && text.trim()) first = text;
        chapters.push({ title: name(n.path), text });
      }
      const lang = writing.langsFor(first)[0] ?? settings.languages[0] ?? "en";
      const c = await import("@wb/core/src/export/compile");
      // pictures are found from the chapter they are in: the work's folder is the nearest place to look
      const load = async (src: string) => {
        const target = links.resolve(decodeURIComponent(src), `${work.path}/x.md`);
        return target ? p.readBytes(target) : null;
      };
      const made = await c.compileBook(format, chapters, { title: title.trim() || work.title, author: author.trim(), lang, titlePage, toc, headings, size, subtitle: typeof w0.data?.subtitle === "string" ? w0.data.subtitle : "", style: bk.style, numbering: bk.numbering, sceneBreak: bk.sceneBreak, matter: bk }, load, work.path);
      if (!ws.entries.some((e) => e.path === folder)) await p.mkdir(folder).catch(() => {});
      if (made.typst) await host.exportPdf(out, made.typst.source, made.typst.files);
      else if (made.text !== undefined) await p.write(out, made.text);
      else if (made.bytes) await p.writeBytes(out, made.bytes);
      await ws.refresh();
      const where = out;
      ws.say(`“${title}” compiled to ${where}: ${count} ${count === 1 ? "chapter" : "chapters"}.`, { label: "Open", run: () => void host.openFile(where).catch((e) => ws.say(`It could not be opened here (${e instanceof Error ? e.message : e}). It is in ${where}.`)) }, 9000);
      onclose();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title="Compile “{work.title}”" {onclose}>
  <div class="cmp">
    <div class="fmts" role="radiogroup" aria-label="Format">
      {#each FORMATS as [id, label, what] (id)}
        <button class="fmt" role="radio" aria-checked={format === id} onclick={() => (format = id)} title={what}>
          <strong>{label}</strong>
          <span class="muted small">{what}</span>
        </button>
      {/each}
    </div>
    <div class="two">
      <label>
        <span class="muted small">Title</span>
        <input type="text" bind:value={title} aria-label="Title" />
      </label>
      <label>
        <span class="muted small">Author</span>
        <input type="text" bind:value={author} placeholder="Your name" aria-label="Author" />
      </label>
    </div>
    {#if format === "pdf"}
      <div class="row gap">
        <span class="muted small">Page</span>
        {#each SIZES as [id, label] (id)}
          <button class="pill" aria-pressed={size === id} onclick={() => (size = id)}>{label}</button>
        {/each}
      </div>
    {/if}
    <div class="checks">
      <label><input type="checkbox" bind:checked={titlePage} /> Title page</label>
      {#if format !== "md"}<label><input type="checkbox" bind:checked={toc} disabled={format === "epub"} /> Contents{format === "epub" ? " (always, in the reader)" : ""}</label>{/if}
      <label><input type="checkbox" bind:checked={headings} /> Each chapter's name as its heading</label>
      <label><input type="checkbox" bind:checked={numbers} /> Leave out numbers at the start of names (“01 Il faro” → “Il faro”)</label>
    </div>

    <div class="listhead row">
      <span class="grow muted small">{count} of {items.filter((n) => !n.folder).length} notes, in the binder's order</span>
      <button class="ghost small" onclick={() => all(true)}>All</button>
      <button class="ghost small" onclick={() => all(false)}>None</button>
    </div>
    <div class="list">
      {#each items as n (n.path)}
        {#if n.folder}
          <label class="item folder" style="padding-left:{6 + n.depth * 16}px">
            <input type="checkbox" checked={parts.has(n.path)} onchange={() => (parts = toggle(parts, n.path))} />
            <span class="grow">{titleOf(n.path)}</span>
            <span class="muted small">as a part title</span>
          </label>
        {:else}
          <label class="item" style="padding-left:{6 + n.depth * 16}px">
            <input type="checkbox" checked={chosen.has(n.path)} onchange={() => (chosen = toggle(chosen, n.path))} />
            <span class="grow">{name(n.path)}</span>
          </label>
        {/if}
      {/each}
    </div>
    <p class="muted small">Saved as <span class="mono">{out}</span>. Properties, hidden text and comments are left out.</p>
    {#if error}<p class="bad small">{error}</p>{/if}
  </div>
  {#snippet actions()}
    <button onclick={onclose}>Cancel</button>
    <button class="primary" onclick={() => void run()} disabled={busy || !count}>{busy ? "Compiling…" : "Compile"}</button>
  {/snippet}
</Dialog>

<style>
  .cmp {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: min(480px, 86vw);
  }
  .fmts {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 6px;
  }
  .fmt {
    height: auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 8px 10px;
    text-align: left;
    border-radius: 10px;
  }
  .fmt[aria-checked="true"] {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .two {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
  }
  .two label {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .gap {
    gap: 6px;
  }
  .checks {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .checks label,
  .item {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .list {
    max-height: 240px;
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
  .listhead {
    gap: 4px;
  }
  .ghost {
    border: 0;
    background: transparent;
  }
  .small {
    font-size: 12px;
  }
  .bad {
    color: var(--bad, #c8463f);
  }
  p {
    margin: 0;
  }
  @media (max-width: 500px) {
    .two {
      grid-template-columns: 1fr;
    }
  }
</style>
