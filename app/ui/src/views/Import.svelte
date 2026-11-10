<script lang="ts">
  // Import… (Phase 6): a Word file or a Scrivener project becomes notes in the vault, and a work in the Library.
  // Word: one note, or a note per chapter (each Heading 1), its comments kept as comments. Scrivener: Scrivener
  // Importer 1.0.0 carried over (the binder's folders and documents, properties and synopses, document notes, copies
  // made in Scrivener and snapshots as versions). The file comes from the device (a .docx, a .zip of the .scriv
  // folder, or on the laptop the .scriv folder itself) or from the vault, where the phone's Files app can put it.
  import Dialog from "../kit/Dialog.svelte";
  import { importer, works as W } from "@wb/core";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { works } from "../state/works.svelte";
  import { comments } from "../state/comments.svelte";
  import { settings } from "../state/settings.svelte";

  let { onclose }: { onclose: () => void } = $props();
  const phone = document.body.classList.contains("is-mobile");
  type What = "word" | "scrivener";
  let what: What = $state("word");
  let busy = $state(false);
  let error = $state("");
  let progress = $state("");

  // What was chosen, read.
  let docx = $state.raw<{ doc: importer.DocxDocument; split: importer.DocxDocument; name: string } | null>(null);
  let scriv = $state.raw<{ files: Map<string, importer.MemFile>; root: string; scan: ReturnType<typeof importer.scrivener.scan>; name: string } | null>(null);
  let perChapter = $state(true);
  let kind: W.KnownKind | "" = $state("novel");
  let where = $state("");
  let snapshots: "versions" | "notes" | "skip" = $state("versions");
  let research = $state(true);

  const inVault = $derived(
    ws.entries
      .filter((e) => (what === "word" ? e.kind === "file" && /\.docx$/i.test(e.path) : (e.kind === "folder" && /\.scriv$/i.test(e.path)) || (e.kind === "file" && /\.zip$/i.test(e.path))))
      .filter((e) => !e.path.startsWith("_") && !e.path.includes("/_"))
      .slice(0, 30),
  );
  $effect(() => {
    void what;
    docx = null;
    scriv = null;
    error = "";
  });

  async function readWord(bytes: Uint8Array, name: string) {
    const base = name.replace(/\.docx$/i, "");
    const [doc, split] = await Promise.all([importer.readDocx(bytes, { split: false, name: base }), importer.readDocx(bytes, { split: true, name: base })]);
    docx = { doc, split, name: base };
    perChapter = split.parts.length > 1;
  }
  async function readScriv(files: Map<string, importer.MemFile>, name: string) {
    const io = importer.memoryIO(files);
    const x = [...files.keys()].find((k) => /\.scrivx$/i.test(k));
    if (!x) throw new Error("No Scrivener project in it: choose the folder that ends in .scriv, or a .zip of it.");
    const root = io.dirname(x);
    const project = importer.scrivener.readProject(io, root || x);
    scriv = { files, root: root || x, scan: importer.scrivener.scan(io, project, options()), name: project.name || name };
  }
  function options() {
    return { ...importer.scrivener.DEFAULT_OPTIONS, targetFolder: where, includeResearch: research, snapshots, author: settings.author || "Scrivener import" };
  }

  async function fromDevice(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const list = [...(input.files ?? [])];
    input.value = "";
    if (!list.length) return;
    await run(async () => {
      if (what === "word") return readWord(new Uint8Array(await list[0].arrayBuffer()), list[0].name);
      if (list.length === 1 && /\.zip$/i.test(list[0].name)) return readScriv(await importer.readZip(await list[0].arrayBuffer()), list[0].name);
      // a folder: every file with its path inside it
      const files = new Map<string, importer.MemFile>();
      for (const f of list) files.set((f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, { data: new Uint8Array(await f.arrayBuffer()), mtime: f.lastModified });
      return readScriv(files, list[0].name);
    });
  }
  async function fromVault(path: string) {
    const p = ws.platform;
    if (!p) return;
    await run(async () => {
      if (what === "word") {
        const b = await p.readBytes(path);
        if (!b) throw new Error("The file could not be read.");
        if (!where) where = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
        return readWord(b, titleOf(path));
      }
      if (/\.zip$/i.test(path)) {
        const b = await p.readBytes(path);
        if (!b) throw new Error("The file could not be read.");
        return readScriv(await importer.readZip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) as ArrayBuffer), titleOf(path));
      }
      return readScriv(await importer.filesOf(p, path), titleOf(path));
    });
  }
  async function run(fn: () => Promise<unknown>) {
    busy = true;
    error = "";
    try {
      await fn();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
      progress = "";
    }
  }

  async function doImport() {
    const p = ws.platform;
    if (!p) return;
    const folder = where.trim().replace(/^\/+|\/+$/g, "");
    await run(async () => {
      let made = "";
      let said = "";
      if (docx) {
        const d = perChapter ? docx.split : docx.doc;
        const w = await importer.writeDocx(p, d, folder, comments.store, settings.author);
        made = w.path;
        said = `${w.notes.length === 1 ? "One note" : `${w.notes.length} chapters`}${w.comments ? `, ${w.comments} ${w.comments === 1 ? "comment" : "comments"}` : ""}`;
        if (d.left.length) said += `. Not carried over: ${d.left.join(", ")}`;
      } else if (scriv) {
        const io = importer.memoryIO(scriv.files);
        const project = importer.scrivener.readProject(io, scriv.root);
        const sink = await importer.vaultSink(p);
        const o = options();
        const r = await importer.scrivener.importProject(io, sink, project, o, (done, total) => (progress = `${done} of ${total}`));
        made = o.intoFolder ? folder : `${folder}/${importer.scrivener.cleanName(project.name)}`.replace(/^\//, "");
        said = `${r.notes} notes${r.snapshots ? `, ${r.snapshots} snapshots` : ""}${r.merged ? `, ${r.merged} copies as versions` : ""}${r.skipped ? `, ${r.skipped} already there and left alone` : ""}`;
        if (r.warnings.length) said += `. ${r.warnings[0]}`;
      }
      await ws.refresh();
      if (made && kind) await works.mark(made, kind);
      ws.say(`Imported “${titleOf(made)}”: ${said}.`, undefined, 9000);
      onclose();
      if (made && kind) await works.enter(made);
      else if (made.endsWith(".md")) ws.openNote(made);
    });
  }
  /** What it can be in the Library: a folder (chapters, a Scrivener project) or a single note. */
  const folderMade = $derived(!!scriv || (!!docx && perChapter && docx.split.parts.length > 1));
  const KINDS: [W.KnownKind | "", string][] = $derived(
    folderMade
      ? [["novel", "A novel"], ["collection", "A collection"], ["notes", "Notes"], ["", "Not a work"]]
      : [["short", "A short story"], ["poem", "A poem"], ["", "Not a work"]],
  );
  $effect(() => {
    if (!KINDS.some(([k]) => k === kind)) kind = KINDS[0][0];
  });
</script>

<Dialog title="Import" {onclose}>
  <div class="imp">
    <div class="seg" role="radiogroup" aria-label="What to import">
      <button class="pill" role="radio" aria-checked={what === "word"} onclick={() => (what = "word")}>Word file</button>
      <button class="pill" role="radio" aria-checked={what === "scrivener"} onclick={() => (what = "scrivener")}>Scrivener project</button>
    </div>

    {#if !docx && !scriv}
      <p class="muted small">
        {what === "word"
          ? "A .docx file. Its headings, bold and italic, lists, links and tables come across, and its comments become comments here; tracked changes come in accepted."
          : "Choose the project's .scriv folder, or a .zip of it (on the phone, zip it first). Nothing in the project is changed."}
      </p>
      <div class="row gap">
        <label class="btn">
          {what === "word" ? "Choose a Word file…" : "Choose a .zip…"}
          <input type="file" accept={what === "word" ? ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" : ".zip,application/zip"} onchange={fromDevice} hidden />
        </label>
        {#if what === "scrivener" && !phone}
          <label class="btn">
            Choose a .scriv folder…
            <input type="file" webkitdirectory onchange={fromDevice} hidden />
          </label>
        {/if}
      </div>
      {#if inVault.length}
        <p class="muted small">Or one already in your vault:</p>
        <div class="vlist">
          {#each inVault as e (e.path)}
            <button class="vrow" onclick={() => void fromVault(e.path)}><span class="grow">{e.path}</span></button>
          {/each}
        </div>
      {:else}
        <p class="muted small">{phone ? "Or put the file in your vault's folder with the Files app; it will be listed here." : ""}</p>
      {/if}
    {:else if docx}
      <p><strong>{docx.doc.title}</strong> <span class="muted small">· {docx.split.parts.length > 1 ? `${docx.split.parts.length} chapters (Heading 1)` : "no Heading 1 in it"}{docx.doc.parts[0].comments.length ? ` · ${docx.doc.parts[0].comments.length} comments` : ""}</span></p>
      {#if docx.split.parts.length > 1}
        <div class="seg" role="radiogroup" aria-label="Notes">
          <button class="pill" role="radio" aria-checked={perChapter} onclick={() => (perChapter = true)}>A note per chapter</button>
          <button class="pill" role="radio" aria-checked={!perChapter} onclick={() => (perChapter = false)}>One note</button>
        </div>
      {/if}
      {#if docx.doc.left.length}<p class="muted small">Not carried over: {docx.doc.left.join(", ")}.</p>{/if}
    {:else if scriv}
      <p><strong>{scriv.name}</strong> <span class="muted small">· {scriv.scan.documents} {scriv.scan.documents === 1 ? "document" : "documents"} in {scriv.scan.folders} {scriv.scan.folders === 1 ? "folder" : "folders"}{scriv.scan.snapshots ? ` · ${scriv.scan.snapshots} snapshots` : ""}{scriv.scan.merged.length ? ` · ${scriv.scan.merged.length} copies made in Scrivener` : ""}</span></p>
      <div class="opt">
        <span class="muted small">Snapshots</span>
        <div class="seg" role="radiogroup" aria-label="Snapshots">
          {#each [["versions", "As versions"], ["notes", "As notes"], ["skip", "Leave out"]] as [v, label] (v)}
            <button class="pill" role="radio" aria-checked={snapshots === v} onclick={() => (snapshots = v as typeof snapshots)}>{label}</button>
          {/each}
        </div>
      </div>
      <label class="check"><input type="checkbox" bind:checked={research} /> Research too</label>
      {#if scriv.scan.warnings.length}<p class="muted small">{scriv.scan.warnings.slice(0, 3).join(" ")}</p>{/if}
    {/if}

    {#if docx || scriv}
      <label class="opt">
        <span class="muted small">Into this folder of the vault (empty: the top)</span>
        <input type="text" bind:value={where} placeholder="The top of the vault" aria-label="Into this folder" />
      </label>
      <div class="opt">
        <span class="muted small">In the Library it is</span>
        <div class="seg wrap" role="radiogroup" aria-label="Kind of work">
          {#each KINDS as [k, label] (k)}
            <button class="pill" role="radio" aria-checked={kind === k} onclick={() => (kind = k)}>{label}</button>
          {/each}
        </div>
      </div>
      <p class="muted small">Notes already there are left as they are.</p>
    {/if}
    {#if progress}<p class="muted small">{progress}</p>{/if}
    {#if error}<p class="bad small">{error}</p>{/if}
  </div>
  {#snippet actions()}
    {#if docx || scriv}<button class="ghost" onclick={() => { docx = null; scriv = null; }}>‹ Another file</button>{/if}
    <button onclick={onclose}>Cancel</button>
    <button class="primary" onclick={() => void doImport()} disabled={busy || (!docx && !scriv)}>{busy ? "Importing…" : "Import"}</button>
  {/snippet}
</Dialog>

<style>
  .imp {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: min(440px, 84vw);
  }
  .seg {
    display: inline-flex;
    gap: 4px;
  }
  .seg.wrap {
    flex-wrap: wrap;
  }
  .gap {
    gap: 8px;
  }
  .btn {
    display: inline-flex;
    align-items: center;
    height: var(--btn, 32px);
    padding: 0 14px;
    border: 1px solid var(--line);
    border-radius: var(--pill, 999px);
    background: var(--bg);
    cursor: pointer;
  }
  .vlist {
    display: flex;
    flex-direction: column;
    gap: 2px;
    max-height: 200px;
    overflow: auto;
  }
  .vrow {
    height: auto;
    min-height: 30px;
    text-align: left;
    border: 0;
    background: transparent;
    font-size: 13px;
  }
  .vrow:hover {
    background: var(--accent-soft);
  }
  .opt {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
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
</style>
