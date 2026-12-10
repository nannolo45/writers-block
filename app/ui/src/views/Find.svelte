<script lang="ts">
  import { icon } from "../kit/icon";
  // Search every note of the vault (Phase 5): words in any order, each found where it starts a word, accents and case
  // aside ("perche" finds "Perché"), names and aliases first; the index answers (crates/index). Match case, Whole
  // word and Replace switch to the exact Find, which "Replace all" needs: it changes the notes listed, each one's old
  // text kept in its History first, and says how many it changed. A hit opens its note with the words selected. Find
  // and replace in the open note alone is Ctrl/Cmd+F. Data folders are left out of both.
  import { host, hitsIn } from "../host";
  import { links } from "../state/links.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";

  let { onopen = () => {} }: { onopen?: () => void } = $props();

  let text = $state("");
  let replace = $state("");
  let matchCase = $state(false);
  let wholeWord = $state(false);
  let showReplace = $state(false);
  interface Shown {
    files: { path: string; title?: boolean; hits: { line: number; from: number; to: number }[]; lines: [number, string, number][] }[];
    total: number;
    more: boolean;
  }
  let found: Shown | null = $state(null);
  /** The index answers unless an exact search is asked for. */
  const exact = $derived(matchCase || wholeWord || showReplace);
  let busy = $state(false);
  let msg = $state("");
  let input: HTMLInputElement | undefined = $state();
  let timer: ReturnType<typeof setTimeout> | null = null;

  export function focusInput() {
    input?.focus();
    input?.select();
  }

  const query = () => ({ text, match_case: matchCase, whole_word: wholeWord });

  async function search(keepMsg = false) {
    if (!keepMsg) msg = "";
    if (!text.trim()) {
      found = null;
      return;
    }
    busy = true;
    try {
      await ws.saveAll();
      found = exact ? await host.vaultFind(query()) : await host.index.search({ text, limit: 200 });
    } catch (e) {
      msg = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }

  function soon() {
    if (timer) clearTimeout(timer);
    timer = setTimeout(search, 250);
  }

  async function open(path: string, line: number, from: number, to: number) {
    ws.openNote(path);
    onopen();
    // The editor shows the note a moment later; then the words are selected.
    for (let i = 0; i < 20; i++) {
      await new Promise((r) => setTimeout(r, 50));
      const t = ws.active === path ? ws.hooks.text() : null;
      if (t === null) continue;
      let at = 0;
      for (let n = 0; n < line; n++) at = t.indexOf("\n", at) + 1;
      ws.hooks.select(at + from, at + to);
      return;
    }
  }

  async function replaceAll() {
    if (!found || !found.files.length) return;
    busy = true;
    msg = "";
    const q = query();
    let notes = 0;
    let n = 0;
    try {
      await ws.saveAll();
      for (const f of found.files) {
        const old = await ws.platform!.read(f.path);
        if (old === null) continue;
        let changed = 0;
        const next = old
          .split("\n")
          .map((line) => {
            const hits = hitsIn(line, q);
            if (!hits.length) return line;
            changed += hits.length;
            let out = "";
            let at = 0;
            for (const [a, b] of hits) {
              out += line.slice(at, a) + replace;
              at = b;
            }
            return out + line.slice(at);
          })
          .join("\n");
        if (changed && next !== old) {
          await host.writeBecause(f.path, next, `before replacing “${q.text}”`);
          await ws.reloadIfOpen(f.path);
          notes++;
          n += changed;
        }
      }
      msg = `Replaced ${n.toLocaleString()} in ${notes.toLocaleString()} ${notes === 1 ? "note" : "notes"}. Each note's text from before is in its History.`;
      await search(true);
    } catch (e) {
      msg = e instanceof Error ? e.message : String(e);
    } finally {
      busy = false;
    }
  }

  function parts(snip: string, start: number, hits: { from: number; to: number }[]): [string, boolean][] {
    const out: [string, boolean][] = [];
    let at = 0;
    for (const h of hits) {
      const a = h.from - start;
      const b = h.to - start;
      if (a < at || b > snip.length) continue;
      out.push([snip.slice(at, a), false], [snip.slice(a, b), true]);
      at = b;
    }
    out.push([snip.slice(at), false]);
    return out;
  }
</script>

<div class="find">
  <div class="fields">
    <!-- svelte-ignore a11y_autofocus -->
    <label class="wbfind"><span use:icon={["search", 18]}></span><input bind:this={input} type="search" bind:value={text} oninput={soon} onkeydown={(e) => e.key === "Enter" && search()} placeholder={exact ? "Find in all notes" : "Search all notes"} aria-label="Search all notes" autocapitalize="off" spellcheck="false" />{#if text}<button class="wbclear" onclick={() => { text = ""; input?.focus(); }} aria-label="Clear"><span use:icon={["x", 16]}></span></button>{/if}</label>
    {#if showReplace}
      <input type="text" bind:value={replace} placeholder="Replace with" aria-label="Replace with" autocapitalize="off" spellcheck="false" />
    {/if}
    <div class="row opts">
      <button class="pill" aria-pressed={matchCase} onclick={() => ((matchCase = !matchCase), search())}>Match case</button>
      <button class="pill" aria-pressed={wholeWord} onclick={() => ((wholeWord = !wholeWord), search())}>Whole word</button>
      <span class="grow"></span>
      <button class="pill" aria-pressed={showReplace} onclick={() => ((showReplace = !showReplace), search())}>Replace</button>
    </div>
    {#if showReplace && found?.total}
      <button class="primary" onclick={replaceAll} disabled={busy}>Replace all {found.total.toLocaleString()} in {found.files.length.toLocaleString()} {found.files.length === 1 ? "note" : "notes"}</button>
    {/if}
  </div>
  {#if msg}<p class="msg">{msg}</p>{/if}
  <div class="list">
    {#if busy && !found}<p class="muted pad">Looking…</p>{/if}
    {#if found}
      <p class="muted pad count">{found.files.length ? (exact ? `${found.total.toLocaleString()} in ${found.files.length.toLocaleString()} ${found.files.length === 1 ? "note" : "notes"}` : `${found.files.length.toLocaleString()} ${found.files.length === 1 ? "note" : "notes"}`) + (found.more ? " (the first ones)" : "") : exact ? "Not found in any note." : links.ready ? "No note has these words." : "Reading the vault… try again in a moment."}</p>
      {#each found.files as f (f.path)}
        <div class="file">
          <button class="name" title={f.path} onclick={() => { ws.openNote(f.path); onopen(); }}>{#if f.title}<mark>{titleOf(f.path)}</mark>{:else}{titleOf(f.path)}{/if} <span class="muted">{f.path.includes("/") ? f.path.slice(0, f.path.lastIndexOf("/")) : ""}</span></button>
          {#each f.lines as [line, snip, start] (line)}
            {@const hits = f.hits.filter((h) => h.line === line)}
            <button class="hit" onclick={() => open(f.path, line, hits[0].from, hits[0].to)}>
              {#each parts(snip, start, hits) as [t, on]}{#if on}<mark>{t}</mark>{:else}{t}{/if}{/each}
            </button>
          {/each}
        </div>
      {/each}
    {/if}
  </div>
</div>

<style>
  .find {
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: 1;
  }
  .fields {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 10px 12px;
    border-bottom: 1px solid var(--line);
  }
  .fields input {
    width: 100%;
  }
  .opts {
    gap: 4px;
  }
  .opts .pill {
    font-size: 12px;
    height: 26px;
  }
  .grow {
    flex: 1;
  }
  .msg {
    margin: 8px 12px 0;
    font-size: 13px;
  }
  .pad {
    padding: 8px 12px;
  }
  .count {
    font-size: 12px;
  }
  .list {
    flex: 1;
    overflow-y: auto;
    padding-bottom: 24px;
  }
  .file {
    padding: 6px 0;
    border-bottom: 1px solid var(--line);
  }
  .name {
    display: block;
    width: 100%;
    text-align: left;
    border: 0;
    border-radius: 0;
    background: transparent;
    height: auto;
    min-height: 0;
    color: var(--text);
    padding: 2px 12px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .name .muted {
    font-weight: 400;
    font-size: 12px;
  }
  .hit {
    display: block;
    width: 100%;
    text-align: left;
    border: 0;
    border-radius: 0;
    background: transparent;
    padding: 4px 12px;
    height: auto;
    min-height: 0;
    font-size: 13px;
    line-height: 1.45;
    color: var(--muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .hit:hover {
    background: var(--bg-2);
  }
  mark {
    background: color-mix(in srgb, var(--accent) 30%, transparent);
    color: var(--text);
    border-radius: 2px;
  }
</style>
