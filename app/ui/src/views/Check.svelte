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

  // ── 0.28.0 (his ask: "too crowded … showing them all together only as an option"): one finding at a time ─────
  type Entry = { key: string; kind: Kind; word: string; list: Issue[]; msg?: string };
  const entries = $derived<Entry[]>([
    ...spellingGroups.map(([w, list]) => ({ key: "s:" + w, kind: "spelling" as Kind, word: w, list })),
    ...others.map((x, i) => ({ key: `o:${i}:${x.kind}`, kind: x.kind, word: x.text.trim() ? x.text : "␣", list: [x], msg: x.msg })),
  ]);
  let at = $state(0);
  let moreFixes = $state(false);
  let fold = $state(false);
  const cur = $derived(entries.length ? entries[Math.min(at, entries.length - 1)] : null);
  const choices = $derived.by((): { label: string; run: () => void }[] => {
    if (!cur) return [];
    if (cur.kind === "spelling") return (suggestions[cur.word] ?? []).map((s) => ({ label: s, run: () => replaceWord(cur.word, s) }));
    const x = cur.list[0];
    return x.fix === undefined ? [] : [{ label: x.fix.trim() ? x.fix : "Remove", run: () => fix([x], "input.grammar") }];
  });
  /** The words around a finding, from the checked text. */
  function around(x: Issue) {
    const o = offsetOf(checkedText, x);
    const before = checkedText.slice(Math.max(0, o.from - 40), o.from).replace(/\s+/g, " ");
    const after = checkedText.slice(o.to, o.to + 40).replace(/\s+/g, " ");
    return { before: (o.from > 40 ? "…" : "") + before.replace(/^\S*\s/, (m) => (o.from > 40 ? "" : m)), hit: checkedText.slice(o.from, o.to) || "␣", after: after.replace(/\s\S*$/, "") + (o.to + 40 < checkedText.length ? "…" : "") };
  }
  function go(i: number) {
    if (!entries.length) return;
    at = (i + entries.length) % entries.length;
    moreFixes = false;
    const e = entries[at];
    if (e) show(e.list[0]);
  }
  function jumpKind(k: Kind) {
    const i = entries.findIndex((e) => e.kind === k);
    if (i >= 0) go(i);
  }
  const counts = $derived.by(() => {
    const by = new Map<Kind, number>();
    for (const e of entries) by.set(e.kind, (by.get(e.kind) ?? 0) + 1);
    return [...by.entries()];
  });
  function setAll(on: boolean) {
    settings.checkAll = on;
    saveSettings();
  }
  function key(e: KeyboardEvent) {
    if (settings.checkAll || !cur || e.ctrlKey || e.metaKey || e.altKey) return;
    if ((e.target as HTMLElement).closest("input, textarea")) return;
    const k = e.key;
    if (k === "ArrowRight" || k === "ArrowDown" || k === "n" || k === "s") go(at + 1);
    else if (k === "ArrowLeft" || k === "ArrowUp" || k === "p") go(at - 1);
    else if (/^[1-9]$/.test(k) && choices[+k - 1]) choices[+k - 1].run();
    else if (k === "Enter" && choices[0]) choices[0].run();
    else if (k === "d" && cur.kind === "spelling") void add(cur.word);
    else return;
    e.preventDefault();
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div class="check" tabindex="-1" onkeydown={key} role="region" aria-label="Check">
  <div class="head row">
    <strong class="grow">Check {ws.active ? `“${titleOf(ws.active)}”` : ""}</strong>
    <button class="primary" onclick={run} disabled={running || !ws.active}>{running ? "Checking…" : checkedPath ? "Check again" : "Check my note"}</button>
  </div>
  {#if running}<div class="prog"><div style="width: {Math.round(progress * 100)}%"></div></div>{/if}
  {#if note}<p class="note">{note}</p>{/if}
  {#if !ws.active}
    <p class="muted pad">No note open.</p>
  {:else if checkedPath && !running}
    {#if !issues.length}
      <p class="muted pad">Nothing found.</p>
    {:else if !settings.checkAll && cur}
      <div class="step row">
        <button class="ghost nav" onclick={() => go(at - 1)} aria-label="Previous" title="Previous (←)">‹</button>
        <span class="count">{Math.min(at, entries.length - 1) + 1} of {entries.length}</span>
        <button class="ghost nav" onclick={() => go(at + 1)} aria-label="Next" title="Next (→)">›</button>
        <span class="grow"></span>
        <button class="ghost small" onclick={() => setAll(true)}>Show all</button>
      </div>
      {#key cur.key}
        {@const c = around(cur.list[0])}
        <div class="card">
          <div class="kind">{LABEL[cur.kind]}{#if cur.list.length > 1}<span class="muted"> · {cur.list.length} times</span>{/if}</div>
          <button class="ctx" onclick={() => show(cur.list[0])} title="Show it in the note">{c.before}<mark>{c.hit}</mark>{c.after}</button>
          {#if cur.msg}<p class="msg">{cur.msg}</p>{/if}
          {#if choices.length}
            <div class="row fixes">
              {#each moreFixes ? choices : choices.slice(0, 3) as ch, i (ch.label)}
                <button class="pill fix" onclick={ch.run} title={i < 9 ? `Key ${i + 1}` : ""}>{ch.label}</button>
              {/each}
              {#if !moreFixes && choices.length > 3}<button class="pill ghost" onclick={() => (moreFixes = true)}>+{choices.length - 3}</button>{/if}
            </div>
          {:else if cur.kind === "spelling"}
            <p class="muted small">No suggestion.</p>
          {/if}
          <div class="row acts">
            {#if cur.kind === "spelling"}<button class="ghost small" onclick={() => add(cur.word)} title="Key D">Add to dictionary</button>{/if}
            <span class="grow"></span>
            <button class="ghost small" onclick={() => go(at + 1)}>Skip</button>
          </div>
        </div>
      {/key}
      <div class="sum">
        {#each counts as [k, n] (k)}<button class="ghost small" class:on={cur.kind === k} onclick={() => jumpKind(k)}>{LABEL[k]} {n}</button>{/each}
      </div>
      <p class="keys muted">← → move · 1–3 choose · D dictionary</p>
    {:else}
      <div class="step row">
        <span class="count">{entries.length} found</span>
        <span class="grow"></span>
        <button class="ghost small" onclick={() => setAll(false)}>One at a time</button>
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
    <p class="muted pad">Finds spelling, repeated words, wrong forms, tense and spacing in the open note. Nothing changes until you choose.</p>
  {/if}
  <div class="foot">
    <button class="ghost small fold" onclick={() => (fold = !fold)} aria-expanded={fold}>{fold ? "‹ Less" : "More ›"}</button>
    {#if fold}
      <div class="fpart">
        <div class="flabel">What to check</div>
        <div class="kinds row">
          {#each KINDS as k}
            <button class="pill" aria-pressed={settings.checks.includes(k.id)} onclick={() => toggleKind(k.id)}>{k.label}</button>
          {/each}
        </div>
        {#if checkedPath && issues.length}
          <div class="flabel">Fix many at once</div>
          <div class="all row">
            {#if spellingGroups.length}<button onclick={correctSpelling}>Correct my spelling</button>{/if}
            {#if fixable}<button onclick={correctGrammar}>Correct my grammar ({fixable})</button>{/if}
          </div>
        {/if}
      </div>
    {/if}
  </div>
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
  .step {
    gap: 2px;
    padding: 2px 8px 4px;
    align-items: center;
  }
  .step .nav {
    width: 32px;
    height: 32px;
    padding: 0;
    font-size: 20px;
  }
  .count {
    font-size: 13px;
    color: var(--muted);
    min-width: 56px;
    text-align: center;
  }
  .card {
    margin: 4px 12px 8px;
    padding: 12px;
    border-radius: 10px;
    background: var(--bg-2);
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .kind {
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
  }
  .ctx {
    display: block;
    border: 0;
    background: transparent;
    padding: 0;
    height: auto;
    text-align: left;
    white-space: normal;
    line-height: 1.5;
    font-size: 15px;
    color: var(--text);
  }
  .ctx mark {
    background: color-mix(in srgb, var(--accent) 22%, transparent);
    color: inherit;
    border-radius: 3px;
    padding: 0 2px;
    font-weight: 600;
  }
  .card .msg {
    margin: 0;
    font-size: 13px;
    color: var(--muted);
  }
  .fix {
    font-weight: 600;
  }
  .acts {
    gap: 4px;
  }
  .sum {
    display: flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 0 8px;
  }
  .sum button {
    color: var(--muted);
    font-size: 12px;
  }
  .sum button.on {
    color: var(--accent);
    font-weight: 600;
  }
  .keys {
    margin: 4px 12px;
    font-size: 11px;
  }
  :global(body.is-mobile) .keys {
    display: none;
  }
  .foot {
    margin-top: auto;
    padding: 4px 8px 10px;
  }
  .fold {
    color: var(--muted);
  }
  .fpart {
    padding: 4px 4px 0;
  }
  .flabel {
    font-size: 11px;
    font-weight: 600;
    color: var(--muted);
    padding: 8px 4px 4px;
  }
  .small {
    font-size: 12px;
  }
  .kinds {
    gap: 4px;
    padding: 0 4px;
    flex-wrap: wrap;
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
    padding: 0 4px;
    flex-wrap: wrap;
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
    padding: 4px 12px 10px;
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
