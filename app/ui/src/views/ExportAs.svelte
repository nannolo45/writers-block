<script lang="ts">
  // Export as… (APP_DESIGN, section 8, note level; Note Export 1.1.0's dialog): the open note as Word, PDF or Markdown,
  // with its comments if he wants them. Word and Markdown are made in TypeScript as Note Export made them; PDF goes to
  // Rust's Typst with the app's own fonts. The file goes into the vault's Exports folder (on the phone that is the
  // only place the app can write; the Files app and Obsidian see it there), then Open hands it to the device's app.
  import Dialog from "../kit/Dialog.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { settings, saveSettings } from "../state/settings.svelte";
  import { comments } from "../state/comments.svelte";
  import { writing } from "../state/writing.svelte";
  import { links } from "../state/links.svelte";
  import { host } from "../host";

  let { path, onclose }: { path: string; onclose: () => void } = $props();
  const FORMATS = [
    ["docx", "Word", "Opens in Word, LibreOffice and Google Docs; comments become Word comments."],
    ["pdf", "PDF", "Typeset with the app's fonts, hyphenated in the note's language; comments numbered and listed at the end."],
    ["md", "Markdown", "Plain text readable anywhere; comments become footnotes."],
  ] as const;
  const EXT = { docx: "docx", pdf: "pdf", md: "md" };

  let busy = $state(false);
  let error = $state("");
  const count = $derived(comments.store?.cachedFor(path)?.threads.length ?? 0);
  const folder = $derived(settings.exportFolder.trim().replace(/^\/+|\/+$/g, "") || "Exports");
  const out = $derived(`${folder}/${titleOf(path).replace(/[\\/:*?"<>|]/g, " ").trim() || "Note"}.${EXT[settings.exportFormat]}`);

  function set<K extends "exportFormat" | "exportComments" | "exportResolved" | "exportFolder">(k: K, v: (typeof settings)[K]) {
    settings[k] = v;
    saveSettings();
  }

  async function run() {
    const p = ws.platform;
    if (!p || busy) return;
    busy = true;
    error = "";
    try {
      await ws.flushAll();
      const doc = await p.read(path);
      if (doc === null) throw new Error("The note could not be read.");
      const nc = comments.store ? await comments.store.load(path) : null;
      const ex = await import("@wb/core/src/export/export");
      const prepared = ex.prepare(
        { title: titleOf(path), doc, threads: nc?.threads ?? [], cats: comments.store?.categories ?? [], statuses: comments.store?.statuses ?? [] },
        settings.exportResolved,
      );
      const withComments = settings.exportComments;
      const load = async (src: string) => {
        const target = links.resolve(decodeURIComponent(src), path);
        return target ? p.readBytes(target) : null;
      };
      if (!ws.entries.some((e) => e.path === folder)) await p.mkdir(folder).catch(() => {});
      const fmt = settings.exportFormat;
      if (fmt === "pdf") {
        const lang = writing.langsFor(doc)[0] ?? settings.languages[0] ?? "en";
        const { source, files } = await ex.typst(prepared, withComments, lang, load);
        await host.exportPdf(out, source, files);
      } else {
        const made = await ex.render(fmt, prepared, withComments, load);
        if (typeof made === "string") await p.write(out, made);
        else await p.writeBytes(out, made);
      }
      await ws.refresh();
      const where = out;
      ws.say(`Exported to ${where}.`, { label: "Open", run: () => void host.openFile(where).catch((e) => ws.say(`It could not be opened here (${e instanceof Error ? e.message : e}). It is in ${where}.`)) }, 9000);
      onclose();
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }
</script>

<Dialog title="Export “{titleOf(path)}”" {onclose}>
  <div class="ex">
    <div class="fmts" role="radiogroup" aria-label="Format">
      {#each FORMATS as [id, name, what] (id)}
        <button class="fmt" role="radio" aria-checked={settings.exportFormat === id} onclick={() => set("exportFormat", id)}>
          <strong>{name}</strong>
          <span class="muted small">{what}</span>
        </button>
      {/each}
    </div>
    <label class="check">
      <input type="checkbox" checked={settings.exportComments} onchange={(e) => set("exportComments", (e.currentTarget as HTMLInputElement).checked)} />
      <span>With its comments{count ? ` (${count})` : ""}</span>
    </label>
    {#if settings.exportComments}
      <label class="check sub">
        <input type="checkbox" checked={settings.exportResolved} onchange={(e) => set("exportResolved", (e.currentTarget as HTMLInputElement).checked)} />
        <span>Resolved ones too</span>
      </label>
    {/if}
    <label class="folder">
      <span class="muted small">Into this folder of the vault</span>
      <input type="text" value={settings.exportFolder} onchange={(e) => set("exportFolder", (e.currentTarget as HTMLInputElement).value)} aria-label="Export folder" />
    </label>
    <p class="muted small">Saved as <span class="mono">{out}</span>{ws.entries.some((e) => e.path === out) ? ", in the place of the last export (its text before is kept in History)" : ""}.</p>
    {#if error}<p class="bad small">{error}</p>{/if}
  </div>
  {#snippet actions()}
    <button onclick={onclose}>Cancel</button>
    <button class="primary" onclick={() => void run()} disabled={busy}>{busy ? "Exporting…" : "Export"}</button>
  {/snippet}
</Dialog>

<style>
  .ex {
    display: flex;
    flex-direction: column;
    gap: 10px;
    min-width: min(420px, 84vw);
  }
  .fmts {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .fmt {
    height: auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 8px 12px;
    text-align: left;
    border-radius: 10px;
  }
  .fmt[aria-checked="true"] {
    border-color: var(--accent);
    box-shadow: 0 0 0 1px var(--accent);
  }
  .check {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .check.sub {
    margin-left: 26px;
  }
  .folder {
    display: flex;
    flex-direction: column;
    gap: 4px;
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
