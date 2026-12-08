<script lang="ts">
  // Submissions, carried over from the plugin 1.2.0 (its view.ts and modals.ts rebuilt in the app's look): every
  // piece sent to a magazine with its status, the same by piece, and what each magazine is like. Same tabs, same
  // words, same files (`_submissions/`). New in the app: a magazine's word limit, and a piece's words against it.
  import { subs, isHidden, type Version } from "@wb/core";
  import Dialog from "../kit/Dialog.svelte";
  import { submissions as S } from "../state/submissions.svelte";
  import { ws, titleOf, isNote } from "../state/workspace.svelte";

  let { onopen }: { onopen: () => void } = $props();

  type Tab = "submissions" | "pieces" | "magazines";
  type Filter = "all" | subs.Status;
  type AnswerKind = "accepted" | "declined" | "personal";
  let tab: Tab = $state("submissions");
  let filter: Filter = $state("all");

  // ── what the screen shows ─────────────────────────────────────────────────────────────────────────────────
  const all = $derived(S.list);
  const banners = $derived(subs.acceptedElsewhere(all));
  const counts = $derived.by(() => {
    const c: Record<Filter, number> = { all: all.length, waiting: 0, accepted: 0, declined: 0, withdrawn: 0 };
    for (const s of all) c[s.status]++;
    return c;
  });
  const shown = $derived(subs.sortNewest(all).filter((s) => filter === "all" || s.status === filter));
  const groups = $derived(subs.pieceGroups(all));
  const mags = $derived(subs.magazineRows(all, S.mags));
  const FILTERS: Filter[] = ["all", "waiting", "accepted", "declined", "withdrawn"];

  /** The note's name now, or the name it had when last seen if it is gone. */
  function titleNow(s: subs.Submission): string {
    return ws.entries.some((e) => e.path === s.piece) ? titleOf(s.piece) : s.title;
  }
  const plural = (n: number, one: string) => `${n} ${n === 1 ? one : one + "s"}`;

  // A row opens in place; a piece's chip opens its submission.
  function toggle(id: string) {
    S.focusId = S.focusId === id ? null : id;
  }
  function showOne(id: string) {
    tab = "submissions";
    filter = "all";
    S.focusId = id;
    requestAnimationFrame(() => document.querySelector(`.subs [data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest" }));
  }

  // The words of the open submission's piece, against the magazine's limit.
  let openWords: { id: string; text: string; over: boolean } | null = $state(null);
  $effect(() => {
    const s = all.find((x) => x.id === S.focusId);
    if (!s) return void (openWords = null);
    const limit = S.mags[s.magazine]?.words;
    void S.words(s.piece).then((w) => {
      if (S.focusId !== s.id) return;
      openWords = w ? { id: s.id, ...subs.wordsAgainst(w.words, limit, w.goal) } : null;
    });
  });

  // ── dialogs ───────────────────────────────────────────────────────────────────────────────────────────────
  type Dlg =
    | { kind: "new"; piece: string; magazine: string; sent: string; notes: string; keep: boolean; picking: boolean; query: string }
    | { kind: "answer"; sub: subs.Submission; answer: AnswerKind; date: string; said: string }
    | { kind: "edit"; s: subs.Submission; answer: subs.Status | "personal"; picking: boolean; query: string }
    | { kind: "magazine"; name: string; usual: string | number; simultaneous: boolean | undefined; words: string | number | null }
    | { kind: "delete"; sub: subs.Submission }
    | { kind: "sent"; sub: subs.Submission; version: Version | null };
  let dlg: Dlg | null = $state(null);
  let keepVersion = $state(true);

  // "Submit to a magazine…" from the note's menu or the file list.
  $effect(() => {
    const p = S.pending;
    if (p === null) return;
    S.pending = null;
    tab = "submissions";
    newSubmission(p);
  });

  function newSubmission(piece: string) {
    dlg = { kind: "new", piece, magazine: "", sent: subs.today(), notes: "", keep: keepVersion, picking: !piece, query: "" };
  }

  // The words of the piece being submitted, against the magazine chosen.
  let newWords: { text: string; over: boolean } | null = $state(null);
  $effect(() => {
    if (dlg?.kind !== "new" || !dlg.piece) return void (newWords = null);
    const limit = S.mags[dlg.magazine.trim()]?.words;
    const piece = dlg.piece;
    void S.words(piece).then((w) => {
      if (dlg?.kind === "new" && dlg.piece === piece) newWords = w ? subs.wordsAgainst(w.words, limit, w.goal) : null;
    });
  });

  /** Notes to choose from: the vault's notes (no hidden data), best matches first, at most 60. */
  function notesMatching(q: string): string[] {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const notes = ws.entries.filter((e) => e.kind === "file" && isNote(e.path) && !isHidden(e.path)).map((e) => e.path);
    const hit = notes.filter((p) => words.every((w) => p.toLowerCase().includes(w)));
    const byName = (p: string) => (words.length && titleOf(p).toLowerCase().startsWith(words[0]) ? 0 : 1);
    return hit.sort((a, b) => byName(a) - byName(b) || titleOf(a).localeCompare(titleOf(b))).slice(0, 60);
  }

  async function addSubmission() {
    if (dlg?.kind !== "new" || !S.store) return;
    const d = dlg;
    const magazine = d.magazine.trim();
    if (!d.piece || !magazine || !subs.isDate(d.sent)) return;
    keepVersion = d.keep;
    dlg = null;
    const s: subs.Submission = { id: subs.newId(), piece: d.piece, title: titleOf(d.piece), magazine, sent: d.sent, status: "waiting", notes: d.notes.trim() || undefined, modified: "" };
    if (d.keep) {
      // The text exactly as it is now: what is typed in the open note is saved first.
      await ws.sessionNow(d.piece)?.flush();
      const text = await ws.platform?.read(d.piece);
      if (text != null) s.version = await S.keepText(d.piece, magazine, d.sent, text);
    }
    await S.store.save(s);
    if (d.keep && !s.version) ws.say("The submission is saved, but the text could not be kept as a version.");
    showOne(s.id);
  }

  function recordAnswer(s: subs.Submission) {
    dlg = { kind: "answer", sub: s, answer: "declined", date: subs.today(), said: "" };
  }
  async function saveAnswer() {
    if (dlg?.kind !== "answer" || !S.store || !subs.isDate(dlg.date)) return;
    const d = dlg;
    dlg = null;
    const cur = S.store.get(d.sub.id) ?? d.sub;
    await S.store.save({ ...cur, status: d.answer === "accepted" ? "accepted" : "declined", personal: d.answer === "personal" || undefined, answered: d.date, said: d.said.trim() || undefined });
  }

  async function withdraw(s: subs.Submission, note?: string) {
    if (!S.store) return;
    const cur = S.store.get(s.id) ?? s;
    const notes = note ? [cur.notes, note].filter(Boolean).join("\n") : cur.notes;
    await S.store.save({ ...cur, status: "withdrawn", answered: subs.today(), notes, dismissed: undefined });
  }

  function edit(s: subs.Submission) {
    const cur = S.store?.get(s.id) ?? s;
    dlg = { kind: "edit", s: { ...cur }, answer: cur.status === "declined" && cur.personal ? "personal" : cur.status, picking: false, query: "" };
  }
  function setStatus(v: subs.Status | "personal") {
    if (dlg?.kind !== "edit") return;
    dlg.answer = v;
    dlg.s.personal = v === "personal" || undefined;
    dlg.s.status = v === "personal" ? "declined" : v;
    if (dlg.s.status === "waiting") dlg.s.answered = undefined;
    else if (!subs.isDate(dlg.s.answered)) dlg.s.answered = subs.today();
  }
  async function saveEdit() {
    if (dlg?.kind !== "edit" || !S.store) return;
    const s = { ...dlg.s };
    if (!s.magazine.trim() || !subs.isDate(s.sent)) return;
    s.magazine = s.magazine.trim();
    s.notes = s.notes?.trim() || undefined;
    s.said = s.status === "waiting" ? undefined : s.status === "withdrawn" ? s.said : s.said?.trim() || undefined;
    dlg = null;
    await S.store.save(s);
  }

  function editMagazine(name: string) {
    const info = S.mags[name] ?? {};
    dlg = { kind: "magazine", name, usual: String(subs.usualOf(S.mags, name)), simultaneous: info.simultaneous, words: info.words ? String(info.words) : "" };
  }
  async function saveMagazine() {
    if (dlg?.kind !== "magazine" || !S.store) return;
    // Number fields give numbers (or null when empty), not text.
    const usual = Math.round(Number(dlg.usual));
    const raw = String(dlg.words ?? "").trim();
    const words = raw ? Math.round(Number(raw)) : undefined;
    if (!(usual > 0) || (words !== undefined && !(words > 0))) return;
    const d = dlg;
    dlg = null;
    await S.store.saveMagazine(d.name, { usual, simultaneous: d.simultaneous, words });
  }

  async function showSent(s: subs.Submission) {
    const version = await S.sentText(s);
    dlg = { kind: "sent", sub: s, version };
  }

  async function openNote(s: subs.Submission) {
    if (!(await S.exists(s.piece))) return ws.say(`“${s.title}” is not in the vault any more.`);
    ws.openNote(s.piece);
    onopen();
  }

  const datalistId = "sb-mags";
</script>

<div class="subs">
  <div class="head row">
    <button class="primary" onclick={() => newSubmission(ws.active && isNote(ws.active) ? ws.active : "")}>＋ New submission</button>
  </div>
  <div class="tabs row" role="tablist" aria-label="Submissions">
    {#each [["submissions", "Submissions"], ["pieces", "Pieces"], ["magazines", "Magazines"]] as [t, name] (t)}
      <button class="pill" role="tab" aria-selected={tab === t} onclick={() => (tab = t as Tab)}>{name}</button>
    {/each}
  </div>

  <div class="scroll">
    {#each banners as { waiting, accepted } (waiting.id)}
      <div class="banner">
        <span>“{titleNow(waiting)}” was accepted by {accepted.magazine} and is still waiting at {waiting.magazine}.</span>
        <div class="row">
          <button onclick={() => withdraw(waiting, `Withdrawn after ${accepted.magazine} accepted it.`)}>Withdraw it there</button>
          <button class="quiet" onclick={() => S.store?.save({ ...waiting, dismissed: true })}>Not now</button>
        </div>
      </div>
    {/each}

    {#if tab === "submissions"}
      <div class="filters row">
        {#each FILTERS as f (f)}
          <button class="pill" aria-pressed={filter === f} onclick={() => (filter = f)}>
            {f === "all" ? "All" : subs.STATUS_LABEL[f]}<span class="n">{counts[f]}</span>
          </button>
        {/each}
      </div>
      {#if !shown.length}
        <p class="muted empty">{all.length ? "Nothing here." : "Nothing sent yet. Use “New submission”, or “Submit to a magazine…” in a note's menu."}</p>
      {/if}
      {#each shown as s (s.id)}
        {@const open = S.focusId === s.id}
        {@const note = subs.rowNote(s, S.mags, S.day)}
        <div class="item" class:open data-id={s.id}>
          <button class="srow" aria-expanded={open} onclick={() => toggle(s.id)}>
            <span class="chev">›</span>
            <span class="main"><span class="piece">{titleNow(s)}</span><span class="sub muted">{s.magazine} · Sent {subs.fmtDate(s.sent)}</span></span>
            <span class="side"><span class="status is-{s.status}">{subs.STATUS_LABEL[s.status]}</span><span class="when" class:late={note.late}>{note.text}</span></span>
          </button>
          {#if open}
            {@const d = subs.waitedDays(s, S.day)}
            <div class="detail">
              <div class="grid">
                <div><div class="label">Sent</div><div>{subs.fmtDate(s.sent)}</div></div>
                <div><div class="label">Answer</div><div>{subs.answerText(s)}</div></div>
                <div><div class="label">Waited</div><div>{plural(d, "day")}{s.status === "waiting" ? " so far" : ""}</div></div>
                <div><div class="label">Usual wait</div><div>{subs.usualOf(S.mags, s.magazine)} days</div></div>
                <div class="wide"><div class="label">Text sent</div><div class:version={!!s.version}>{s.version?.name ?? "Not saved"}</div></div>
                {#if openWords?.id === s.id}
                  <div class="wide"><div class="label">Words</div><div class:over={openWords.over}>{openWords.text}</div></div>
                {/if}
              </div>
              {#if s.said}<div class="block"><div class="label">What they said</div><div class="said">{s.said}</div></div>{/if}
              {#if s.notes}<div class="block"><div class="label">Notes</div><div class="said">{s.notes}</div></div>{/if}
              <div class="acts row">
                {#if s.status === "waiting"}
                  <button class="primary" onclick={() => recordAnswer(s)}>Record answer</button>
                  <button onclick={() => withdraw(s)}>Withdraw</button>
                {/if}
                <button onclick={() => openNote(s)}>Open note</button>
                {#if s.version}<button onclick={() => showSent(s)}>Open the version sent</button>{/if}
                <button onclick={() => edit(s)}>Edit…</button>
                <button class="quiet" onclick={() => (dlg = { kind: "delete", sub: s })}>Delete</button>
              </div>
            </div>
          {/if}
        </div>
      {/each}
    {:else if tab === "pieces"}
      {#if !groups.length}<p class="muted empty">Nothing sent yet.</p>{/if}
      {#each groups as g (g.piece)}
        <div class="card">
          <div class="cardhead">
            <span class="piece">{titleNow(g.subs[0])}</span>
            <span class="sum" class:accepted={!!g.accepted} class:waiting={!g.accepted && g.waiting > 0}>
              {g.accepted ? `Accepted by ${g.accepted.magazine}` : g.waiting ? `${g.waiting} waiting` : "Nothing waiting"}
            </span>
          </div>
          <div class="chips row">
            {#each g.subs as s (s.id)}
              <button class="pill chip is-{s.status}" onclick={() => showOne(s.id)}>{s.magazine} · {subs.STATUS_LABEL[s.status]}</button>
            {/each}
          </div>
        </div>
      {/each}
    {:else}
      {#if !mags.length}<p class="muted empty">Magazines you send to appear here.</p>{/if}
      {#each mags as r (r.name)}
        <button class="card magcard" aria-label="{r.name}: change the usual wait and the word limit" onclick={() => editMagazine(r.name)}>
          <div class="cardhead"><span class="piece">{r.name}</span><span class="sum">Sent {r.sent} · Waiting {r.waiting} · Accepted {r.accepted}</span></div>
          <div class="grid three">
            <div><div class="label">Usual wait</div><div>{r.usual} days</div></div>
            <div><div class="label">Your average</div><div>{subs.avgText(r)}</div></div>
            <div><div class="label">Simultaneous</div><div>{r.simultaneous === true ? "Accepted" : r.simultaneous === false ? "Not accepted" : "Don't know"}</div></div>
            <div><div class="label">Word limit</div><div>{subs.limitText(r.words)}</div></div>
          </div>
        </button>
      {/each}
    {/if}
  </div>
</div>

<datalist id={datalistId}>
  {#each S.magazineNames() as m (m)}<option value={m}></option>{/each}
</datalist>

{#if dlg?.kind === "new"}
  {@const d = dlg}
  <Dialog title="New submission" onclose={() => (dlg = null)}>
    <label class="field">
      <span class="label">Piece</span>
      <button class="pick" class:empty={!d.piece} onclick={() => (d.picking = !d.picking)}>{d.piece ? titleOf(d.piece) : "Choose a note…"}</button>
    </label>
    {#if d.picking}
      <div class="picker">
        <!-- svelte-ignore a11y_autofocus -->
        <input type="text" placeholder="Type to find a note" bind:value={d.query} autofocus aria-label="Find a note" />
        <div class="plist">
          {#each notesMatching(d.query) as p (p)}
            <button class="pitem" onclick={() => { d.piece = p; d.picking = false; }}><span>{titleOf(p)}</span><span class="muted">{p.slice(0, -titleOf(p).length - 3).replace(/\/$/, "")}</span></button>
          {/each}
        </div>
      </div>
    {/if}
    <label class="field"><span class="label">Magazine</span><input type="text" list={datalistId} placeholder="Type or pick a magazine" autocomplete="off" bind:value={d.magazine} /></label>
    <label class="field"><span class="label">Date sent</span><input type="date" bind:value={d.sent} /></label>
    {#if newWords}<p class="words" class:over={newWords.over}>{newWords.text}</p>{/if}
    <label class="field"><span class="label">Notes</span><textarea rows="2" placeholder="Optional" bind:value={d.notes}></textarea></label>
    <label class="check">
      <input type="checkbox" bind:checked={d.keep} />
      <span><span>Save the text as a version</span><span class="muted desc">Keeps exactly what you sent, as “{subs.versionName(d.magazine.trim() || "…", d.sent)}”.</span></span>
    </label>
    {#snippet actions()}
      <button onclick={() => (dlg = null)}>Cancel</button>
      <button class="primary" disabled={!d.piece || !d.magazine.trim() || !subs.isDate(d.sent)} onclick={addSubmission}>Add submission</button>
    {/snippet}
  </Dialog>
{:else if dlg?.kind === "answer"}
  {@const d = dlg}
  <Dialog title="Record answer" sub="“{d.sub.title}” · {d.sub.magazine}" onclose={() => (dlg = null)}>
    <div class="field">
      <span class="label">Answer</span>
      <div class="row pills">
        {#each [["accepted", "Accepted"], ["declined", "Declined"], ["personal", "Declined with a note"]] as [v, t] (v)}
          <button class="pill" aria-pressed={d.answer === v} onclick={() => (d.answer = v as AnswerKind)}>{t}</button>
        {/each}
      </div>
    </div>
    <label class="field"><span class="label">Date received</span><input type="date" bind:value={d.date} /></label>
    <label class="field"><span class="label">What they said</span><textarea rows="6" placeholder="Paste their message here" bind:value={d.said}></textarea></label>
    {#snippet actions()}
      <button onclick={() => (dlg = null)}>Cancel</button>
      <button class="primary" disabled={!subs.isDate(d.date)} onclick={saveAnswer}>Save answer</button>
    {/snippet}
  </Dialog>
{:else if dlg?.kind === "edit"}
  {@const d = dlg}
  <Dialog title="Edit submission" onclose={() => (dlg = null)}>
    <label class="field"><span class="label">Piece</span><button class="pick" onclick={() => (d.picking = !d.picking)}>{d.s.title}</button></label>
    {#if d.picking}
      <div class="picker">
        <!-- svelte-ignore a11y_autofocus -->
        <input type="text" placeholder="Type to find a note" bind:value={d.query} autofocus aria-label="Find a note" />
        <div class="plist">
          {#each notesMatching(d.query) as p (p)}
            <button class="pitem" onclick={() => { d.s.piece = p; d.s.title = titleOf(p); d.picking = false; }}><span>{titleOf(p)}</span><span class="muted">{p.slice(0, -titleOf(p).length - 3).replace(/\/$/, "")}</span></button>
          {/each}
        </div>
      </div>
    {/if}
    <label class="field"><span class="label">Magazine</span><input type="text" list={datalistId} autocomplete="off" bind:value={d.s.magazine} /></label>
    <label class="field"><span class="label">Date sent</span><input type="date" bind:value={d.s.sent} /></label>
    <div class="field">
      <span class="label">Status</span>
      <div class="row pills">
        {#each [["waiting", "Waiting"], ["accepted", "Accepted"], ["declined", "Declined"], ["personal", "Declined with a note"], ["withdrawn", "Withdrawn"]] as [v, t] (v)}
          <button class="pill" aria-pressed={d.answer === v} onclick={() => setStatus(v as subs.Status | "personal")}>{t}</button>
        {/each}
      </div>
    </div>
    {#if d.s.status !== "waiting"}
      <label class="field"><span class="label">{d.s.status === "withdrawn" ? "Date withdrawn" : "Date received"}</span><input type="date" bind:value={d.s.answered} /></label>
      {#if d.s.status !== "withdrawn"}
        <label class="field"><span class="label">What they said</span><textarea rows="5" placeholder="Paste their message here" bind:value={d.s.said}></textarea></label>
      {/if}
    {/if}
    <label class="field"><span class="label">Notes</span><textarea rows="2" placeholder="Optional" bind:value={d.s.notes}></textarea></label>
    {#snippet actions()}
      <button onclick={() => (dlg = null)}>Cancel</button>
      <button class="primary" disabled={!d.s.magazine.trim() || !subs.isDate(d.s.sent)} onclick={saveEdit}>Save</button>
    {/snippet}
  </Dialog>
{:else if dlg?.kind === "magazine"}
  {@const d = dlg}
  <Dialog title={d.name} onclose={() => (dlg = null)}>
    <label class="field">
      <span class="label">Usual wait, in days</span>
      <input type="number" min="1" step="1" inputmode="numeric" bind:value={d.usual} />
      <span class="muted hint">A submission waiting longer than this is marked in amber.</span>
    </label>
    <div class="field">
      <span class="label">Simultaneous submissions</span>
      <div class="row pills">
        {#each [[true, "Accepted"], [false, "Not accepted"], [undefined, "Don't know"]] as [v, t] (t)}
          <button class="pill" aria-pressed={d.simultaneous === v} onclick={() => (d.simultaneous = v as boolean | undefined)}>{t}</button>
        {/each}
      </div>
    </div>
    <label class="field">
      <span class="label">Word limit</span>
      <input type="number" min="1" step="100" inputmode="numeric" placeholder="No limit set" bind:value={d.words} />
      <span class="muted hint">The most words they take. A piece longer than this is marked when you submit it.</span>
    </label>
    {#snippet actions()}
      <button onclick={() => (dlg = null)}>Cancel</button>
      <button class="primary" onclick={saveMagazine}>Save</button>
    {/snippet}
  </Dialog>
{:else if dlg?.kind === "delete"}
  {@const d = dlg}
  <Dialog title="Delete this submission?" sub="“{d.sub.title}” to {d.sub.magazine}, sent {subs.fmtDate(d.sub.sent)}. Its file goes to the trash; the version of the text stays." onclose={() => (dlg = null)}>
    <span></span>
    {#snippet actions()}
      <button onclick={() => (dlg = null)}>Cancel</button>
      <button class="danger" onclick={() => { const id = d.sub.id; dlg = null; void S.store?.remove(id); }}>Delete</button>
    {/snippet}
  </Dialog>
{:else if dlg?.kind === "sent"}
  {@const d = dlg}
  <Dialog title={d.sub.version?.name ?? "Text sent"} sub={titleNow(d.sub)} onclose={() => (dlg = null)}>
    {#if d.version}
      <pre class="sent">{d.version.content}</pre>
    {:else}
      <p class="muted">This version is not in the vault any more.</p>
    {/if}
    {#snippet actions()}
      <button onclick={() => (dlg = null)}>Close</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .subs {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-height: 0;
  }
  .head {
    padding: 10px 12px 6px;
  }
  .tabs {
    gap: 6px;
    padding: 0 12px 8px;
    border-bottom: 1px solid var(--line);
  }
  .tabs .pill[aria-selected="true"] {
    background: var(--accent-soft);
    border-color: var(--accent);
    font-weight: 600;
  }
  .scroll {
    flex: 1;
    overflow-y: auto;
    padding: 8px 12px 24px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .empty {
    padding: 8px 2px;
  }
  .filters {
    gap: 4px;
  }
  .filters .pill {
    height: 26px;
    font-size: 12px;
    padding: 0 10px;
  }
  .n {
    color: var(--muted);
    font-size: 11px;
  }
  .label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .banner {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 10px 12px;
    border: 1px solid var(--warn);
    border-radius: var(--radius);
    background: color-mix(in srgb, var(--warn) 10%, var(--bg));
  }
  .quiet {
    border-color: transparent;
    background: transparent;
    color: var(--muted);
  }
  .danger {
    background: var(--bad);
    border-color: var(--bad);
    color: #fff;
  }
  .item {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper);
  }
  .item.open {
    border-color: var(--accent);
  }
  .srow {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    height: auto;
    min-height: calc(var(--btn) + 16px);
    padding: 8px 10px;
    border: 0;
    background: transparent;
    text-align: left;
  }
  .chev {
    color: var(--muted);
    transition: transform 0.12s;
    width: 10px;
  }
  .open .chev {
    transform: rotate(90deg);
  }
  .main,
  .side {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .main {
    flex: 1;
  }
  .side {
    align-items: flex-end;
    flex: none;
  }
  .piece {
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .sub,
  .when {
    font-size: 12px;
  }
  .when {
    color: var(--muted);
  }
  .when.late {
    color: var(--warn);
    font-weight: 600;
  }
  .status {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .is-waiting {
    color: var(--warn);
  }
  .is-accepted {
    color: var(--ok);
  }
  .is-declined {
    color: var(--bad);
  }
  .is-withdrawn {
    color: var(--muted);
  }
  .detail {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 4px 12px 12px 28px;
    border-top: 1px solid var(--line);
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px 12px;
    padding-top: 8px;
  }
  .grid .wide {
    grid-column: 1 / -1;
  }
  .version {
    color: var(--accent-ink);
  }
  .over {
    color: var(--bad);
    font-weight: 600;
  }
  .said {
    white-space: pre-wrap;
  }
  .acts {
    gap: 6px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    width: 100%;
    height: auto;
    padding: 10px 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper);
    text-align: left;
  }
  .cardhead {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .sum {
    font-size: 12px;
    color: var(--muted);
  }
  .sum.accepted {
    color: var(--ok);
  }
  .sum.waiting {
    color: var(--warn);
  }
  .chips {
    gap: 4px;
  }
  .chip {
    font-size: 12px;
  }
  .grid.three {
    grid-template-columns: 1fr 1fr;
    padding-top: 0;
  }
  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .field input,
  .field textarea {
    width: 100%;
    font: inherit;
  }
  input[type="date"],
  input[type="number"],
  textarea {
    min-height: var(--btn);
    padding: 4px 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper);
    color: var(--text);
    font: inherit;
  }
  .pick {
    text-align: left;
    font-weight: 600;
  }
  .pick.empty {
    color: var(--muted);
    font-weight: 400;
  }
  .picker {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .picker input {
    width: 100%;
  }
  .plist {
    max-height: 220px;
    overflow-y: auto;
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .pitem {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    width: 100%;
    height: auto;
    min-height: var(--btn);
    padding: 6px 10px;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    text-align: left;
  }
  .pitem .muted {
    font-size: 11px;
  }
  .pills {
    gap: 4px;
  }
  .words {
    margin: 0;
    font-size: 13px;
    color: var(--muted);
  }
  .words.over {
    color: var(--bad);
    font-weight: 600;
  }
  .check {
    display: flex;
    gap: 10px;
    align-items: flex-start;
  }
  .check input {
    margin-top: 3px;
  }
  .check > span {
    display: flex;
    flex-direction: column;
  }
  .desc,
  .hint {
    font-size: 12px;
  }
  .sent {
    margin: 0;
    white-space: pre-wrap;
    font: 15px/1.6 var(--serif);
  }
  :global(body.is-mobile) .filters .pill {
    height: 32px;
  }
</style>
