<script lang="ts">
  // Check my note (carried over from Spelling and Dictionary): spelling, repeated words, wrong word forms, tense and
  // spacing, in the open note. Each finding jumps to its place; spelling is grouped by word with suggestions;
  // "Correct my spelling" makes only the corrections with one clear answer, "Correct my grammar" every grammar
  // finding that has a fix. Every change is one undo step in the note.
  import { KINDS, checkText, confident, fixesOf, offsetOf, type Issue, type Kind } from "@wb/core";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { settings, saveSettings } from "../state/settings.svelte";
  import { writing } from "../state/writing.svelte";

  let issues: Issue[] = $state([]);
  let checkedText = "";
  let checkedPath: string | null = $state(null);
  let running = $state(false);
  let progress = $state(0);
  let suggestions: Record<string, string[]> = $state({});
  let note = $state("");
  const LABEL = Object.fromEntries(KINDS.map((k) => [k.id, k.label])) as Record<Kind, string>;

  async function run() {
    const text = ws.hooks.text();
    if (text === null || !ws.active) return;
    running = true;
    progress = 0;
    note = "";
    const langs = writing.langsFor(text);
    try {
      const found = await checkText(text, {
        kinds: settings.checks,
        langs: langs.length ? langs : settings.languages,
        rules: { minLength: settings.minLength, skipCaps: settings.skipCaps, skipMixed: settings.skipMixed },
        speller: writing.speller,
        progress: (f) => (progress = f),
      });
      checkedText = text;
      checkedPath = ws.active;
      issues = found;
      const words = [...new Set(found.filter((x) => x.kind === "spelling").map((x) => x.word!))].slice(0, 60);
      const s: Record<string, string[]> = {};
      await Promise.all(words.map(async (w) => (s[w] = await writing.suggest(w, langs.length ? langs : settings.languages))));
      suggestions = s;
    } finally {
      running = false;
    }
  }

  /** Still the note that was checked, unchanged? Otherwise positions may have moved: check again first. */
  function fresh(): boolean {
    if (checkedPath === ws.active && ws.hooks.text() === checkedText) return true;
    note = "The note changed since the check. Check it again.";
    return false;
  }

  const spellingGroups = $derived.by(() => {
    const by = new Map<string, Issue[]>();
    for (const x of issues) if (x.kind === "spelling") by.set(x.word!, [...(by.get(x.word!) ?? []), x]);
    return [...by.entries()];
  });
  const others = $derived(issues.filter((x) => x.kind !== "spelling"));
  const otherGroups = $derived.by(() => {
    const by = new Map<Kind, Issue[]>();
    for (const x of others) by.set(x.kind, [...(by.get(x.kind) ?? []), x]);
    return [...by.entries()];
  });

  function show(x: Issue) {
    if (!fresh()) return;
    const o = offsetOf(checkedText, x);
    ws.hooks.select(o.from, o.to);
  }

  function fix(list: Issue[], label: string) {
    if (!fresh() || !list.length) return;
    const changes = fixesOf(checkedText, list);
    ws.hooks.apply(changes, label);
    const done = new Set(list);
    issues = issues.filter((x) => !done.has(x));
    // Positions after the change are not the checked ones any more: check again.
    void run();
  }

  function replaceWord(word: string, by: string) {
    fix(issues.filter((x) => x.kind === "spelling" && x.word === word).map((x) => ({ ...x, fix: by })), "input.spell");
  }

  function correctSpelling() {
    const list: Issue[] = [];
    for (const x of issues) {
      if (x.kind !== "spelling") continue;
      const c = confident(x.word!, suggestions[x.word!] ?? [], !!x.start);
      if (c) list.push({ ...x, fix: c });
    }
    if (!list.length) note = "No word has one clear correction: choose them one by one.";
    fix(list, "input.spell");
  }

  function correctGrammar() {
    fix(
      others.filter((x) => x.fix !== undefined),
      "input.grammar",
    );
  }

  async function add(word: string) {
    await writing.addWord(word);
    issues = issues.filter((x) => !(x.kind === "spelling" && x.word === word));
  }

  function toggleKind(k: Kind) {
    settings.checks = settings.checks.includes(k) ? settings.checks.filter((x) => x !== k) : [...settings.checks, k];
    saveSettings();
  }

  const fixable = $derived(others.filter((x) => x.fix !== undefined).length);
</script>

<div class="check">
  <div class="head row">
    <strong class="grow">Check {ws.active ? `“${titleOf(ws.active)}”` : ""}</strong>
    <button class="primary" onclick={run} disabled={running || !ws.active}>{running ? "Checking…" : checkedPath ? "Check again" : "Check my note"}</button>
  </div>
  <div class="kinds row">
    {#each KINDS as k}
      <button class="pill" aria-pressed={settings.checks.includes(k.id)} onclick={() => toggleKind(k.id)}>{k.label}</button>
    {/each}
  </div>
  {#if running}<div class="prog"><div style="width: {Math.round(progress * 100)}%"></div></div>{/if}
  {#if note}<p class="note">{note}</p>{/if}
  {#if !ws.active}
    <p class="muted pad">No note open.</p>
  {:else if checkedPath && !running}
    {#if !issues.length}
      <p class="muted pad">Nothing found.</p>
    {:else}
      <div class="all row">
        {#if spellingGroups.length}<button onclick={correctSpelling}>Correct my spelling</button>{/if}
        {#if fixable}<button onclick={correctGrammar}>Correct my grammar ({fixable})</button>{/if}
      </div>
      <div class="list">
        {#if spellingGroups.length}
          <div class="group">Spelling · {spellingGroups.length}</div>
          {#each spellingGroups as [word, list] (word)}
            <div class="item">
              <button class="what" onclick={() => show(list[0])}>
                <span class="word">{word}</span>{#if list.length > 1}<span class="muted"> ×{list.length}</span>{/if}
              </button>
              <div class="row fixes">
                {#each suggestions[word] ?? [] as s}<button class="pill" onclick={() => replaceWord(word, s)}>{s}</button>{/each}
                <button class="pill ghost" onclick={() => add(word)}>+ Dictionary</button>
              </div>
            </div>
          {/each}
        {/if}
        {#each otherGroups as [kind, list] (kind)}
          <div class="group">{LABEL[kind]} · {list.length}</div>
          {#each list as x}
            <div class="item">
              <button class="what" onclick={() => show(x)}>
                <span class="word">{x.text.trim() ? x.text : "␣"}</span>
                <span class="muted msg">{x.msg}</span>
              </button>
              {#if x.fix !== undefined}
                <div class="row fixes"><button class="pill" onclick={() => fix([x], "input.grammar")}>{x.fix.trim() ? x.fix : "Remove"}</button></div>
              {/if}
            </div>
          {/each}
        {/each}
      </div>
    {/if}
  {:else if !running}
    <p class="muted pad">Looks for the kinds ticked above in the open note. Nothing changes until you choose a correction.</p>
  {/if}
</div>

<style>
  .check {
    display: flex;
    flex-direction: column;
    min-height: 0;
    flex: 1;
  }
  .head {
    gap: 8px;
    padding: 10px 12px 6px;
  }
  .kinds {
    gap: 4px;
    padding: 0 12px 8px;
    border-bottom: 1px solid var(--line);
  }
  .kinds .pill {
    font-size: 12px;
    height: 26px;
  }
  .grow {
    flex: 1;
  }
  .prog {
    height: 3px;
    background: var(--bg-2);
  }
  .prog div {
    height: 100%;
    background: var(--accent);
    transition: width 0.15s;
  }
  .note {
    margin: 8px 12px 0;
    color: var(--warn);
    font-size: 13px;
  }
  .pad {
    padding: 12px;
  }
  .all {
    gap: 6px;
    padding: 8px 12px;
  }
  .list {
    flex: 1;
    overflow-y: auto;
    padding-bottom: 24px;
  }
  .group {
    padding: 12px 12px 4px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .item {
    padding: 4px 12px 8px;
    border-bottom: 1px solid var(--line);
  }
  .what {
    display: block;
    width: 100%;
    text-align: left;
    border: 0;
    background: transparent;
    padding: 4px 0;
    height: auto;
    min-height: 0;
  }
  .word {
    font-weight: 600;
  }
  .msg {
    display: block;
    font-size: 12px;
  }
  .fixes {
    gap: 4px;
    flex-wrap: wrap;
  }
  .fixes .pill {
    height: 28px;
    font-size: 13px;
  }
</style>
