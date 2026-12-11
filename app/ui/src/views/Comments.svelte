<script lang="ts">
  // The right panel's Comments (APP_DESIGN, section 8, "Comments in the margin"; Note Comments 1.2.0's side panel):
  // the open note's comments in the order of the text, each with the words it is about, who wrote it and when, its
  // replies, and Reply · Edit · Resolve · Delete. Tapping the words selects them in the note; tapping a commented word
  // in the note opens its comment here. A new comment covers the selection, or sits at the cursor.
  import { tick, untrack } from "svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { comments, plain, type Placed } from "../state/comments.svelte";
  import { settings, saveSettings } from "../state/settings.svelte";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import StageTag from "../kit/StageTag.svelte";
  import TagFilter from "../kit/TagFilter.svelte";
  import { works } from "../state/works.svelte";
  import { ui } from "../state/ui.svelte";

  let { path }: { path: string } = $props();
  const phone = document.body.classList.contains("is-mobile");

  let text = $state("");
  let category = $state("general");
  let replying: string | null = $state(null);
  let replyText = $state("");
  let editing: { thread: string; reply?: string } | null = $state(null);
  let editText = $state("");
  let deleting: string | null = $state(null);
  let menu: { items: MenuItem[]; x: number; y: number; title: string } | null = $state(null);

  const store = $derived((void comments.tick, comments.store));
  // 0.36.0: each comment tagged with the stage or pass it was made in; a tag tapped shows only those
  const storyOf = $derived((void works.rev, works.workOf(path)));
  const tagOf = (iso: string) => (storyOf ? works.tagOf(storyOf, iso) : null);
  const shownAll: Placed[] = $derived.by(() => {
    void comments.tick;
    if (comments.placedFor !== path) return [];
    return comments.placed.filter((p) => !store?.isHidden(p.thread.status) && (settings.commentFilter === "all" || !store?.isClosed(p.thread.status)));
  });
  const tags = $derived([...new Set(shownAll.map((p) => tagOf(p.thread.created)?.label).filter((x): x is string => !!x))]);
  const list: Placed[] = $derived(ui.tagOnly ? shownAll.filter((p) => tagOf(p.thread.created)?.label === ui.tagOnly) : shownAll);
  const closedCount = $derived((void comments.tick, comments.placedFor === path ? comments.placed.filter((p) => store?.isClosed(p.thread.status)).length : 0));
  const draft = $derived(comments.draft?.path === path ? comments.draft : null);

  const when = (iso: string) => {
    const d = new Date(iso);
    return isNaN(+d) ? iso : d.toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };

  // A comment asked for from the note (a tap on its words) opens and scrolls into sight.
  $effect(() => {
    const id = comments.focusId;
    if (!id) return;
    untrack(() => {
      if (settings.commentFilter === "open" && comments.placed.some((p) => p.thread.id === id && store?.isClosed(p.thread.status))) {
        settings.commentFilter = "all";
        saveSettings();
      }
    });
    void tick().then(() => document.querySelector(`.comments [data-thread="${CSS.escape(id)}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  });
  $effect(() => {
    if (draft) {
      text = "";
      category = store?.categories[0]?.id ?? "general";
      void tick().then(() => document.querySelector<HTMLTextAreaElement>(".comments .draft textarea")?.focus());
    }
  });

  function newComment() {
    const doc = ws.hooks.text();
    const sel = ws.hooks.selection();
    if (doc === null || !sel) return;
    comments.start(path, doc, sel);
  }
  async function save() {
    const doc = ws.hooks.text();
    if (doc === null || !text.trim()) return;
    await comments.add(text, category, doc);
    text = "";
  }
  /** Enter saves on the laptop; Shift+Enter is a new line. On the phone Enter is always a new line (as the plugin). */
  function enterSaves(e: KeyboardEvent, run: () => void) {
    if (e.key === "Enter" && !e.shiftKey && !phone) {
      e.preventDefault();
      run();
    } else if (e.key === "Escape") {
      e.preventDefault();
      comments.draft = null;
      replying = null;
      editing = null;
    }
  }

  function goTo(p: Placed) {
    comments.focusId = p.thread.id;
    if (p.at) ws.hooks.select(p.at.from, p.at.to);
  }
  function categoryMenu(e: MouseEvent, id: string, current: string) {
    if (!store) return;
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    menu = { title: "Category", x: r.left, y: r.bottom + 4, items: store.categories.map((c) => ({ label: c.name, on: c.id === current, run: () => void store!.updateThread(path, id, { category: c.id }) })) };
  }
  async function toggleResolved(id: string, status: string) {
    if (!store) return;
    const closed = store.isClosed(status);
    await store.updateThread(path, id, { status: closed ? store.openStatusId() : (store.closedStatusId() ?? status) });
  }
  async function sendReply(id: string) {
    if (!store || !replyText.trim()) return;
    await store.addReply(path, id, settings.author, replyText.trim());
    replying = null;
    replyText = "";
  }
  async function saveEdit() {
    if (!store || !editing) return;
    const t = editText.trim();
    if (t) {
      if (editing.reply) await store.editReply(path, editing.thread, editing.reply, t);
      else await store.updateThread(path, editing.thread, { text: t });
    }
    editing = null;
  }
  function setFilter(f: "open" | "all") {
    settings.commentFilter = f;
    saveSettings();
  }
</script>

<div class="comments">
  <div class="chead row">
    <span class="grow muted small">Comments on “{titleOf(path)}”</span>
    <div class="seg" role="group" aria-label="Which comments">
      <button class="pill" aria-pressed={settings.commentFilter === "open"} onclick={() => setFilter("open")}>Open</button>
      <button class="pill" aria-pressed={settings.commentFilter === "all"} onclick={() => setFilter("all")}>All</button>
    </div>
    <button onclick={newComment} title="On the selected words, or at the cursor">+ Comment</button>
  </div>

  {#if draft}
    <div class="card draft">
      <span class="quote">{draft.quote ? `“${draft.quote}”` : "At the cursor"}</span>
      <!-- svelte-ignore a11y_autofocus -->
      <textarea rows="3" bind:value={text} placeholder="Your comment" onkeydown={(e) => enterSaves(e, () => void save())} aria-label="Your comment"></textarea>
      <div class="cats row">
        {#each store?.categories ?? [] as c (c.id)}
          <button class="pill cat" aria-pressed={category === c.id} style="--c: {c.color}" onclick={() => (category = c.id)}>{c.name}</button>
        {/each}
      </div>
      <div class="row gap">
        <button class="primary" onclick={() => void save()} disabled={!text.trim()}>Comment</button>
        <button class="ghost" onclick={() => (comments.draft = null)}>Cancel</button>
        {#if !settings.author}<span class="muted small">Your name for comments: Settings › Writing</span>{/if}
      </div>
    </div>
  {/if}

  <TagFilter {tags} />
  <div class="list">
    {#each list as p (p.thread.id)}
      {@const t = p.thread}
      {@const cat = comments.label(t.category)}
      {@const closed = store?.isClosed(t.status) ?? false}
      <div class="card" class:closed class:focus={comments.focusId === t.id} data-thread={t.id} style="--c: {cat.color}">
        <button class="quote" onclick={() => goTo(p)} title={p.at ? "Show in the note" : ""} disabled={!p.at}>
          {#if !p.at}<span class="bad small">Its words can no longer be found.</span>{/if}
          {t.anchor.length ? `“${plain(t.anchor.quote).slice(0, 140)}${t.anchor.quote.length > 140 ? "…" : ""}”` : "At a point in the text"}
        </button>
        <div class="who row">
          <button class="pill cat on" style="--c: {cat.color}" onclick={(e) => categoryMenu(e, t.id, t.category)} aria-label="Category: {cat.name}">{cat.name}</button>
          <span class="muted small grow">{t.author || "—"} · {when(t.created)}{t.edited ? " · edited" : ""}{closed ? " · resolved" : ""}</span>
          <StageTag tag={tagOf(t.created)} />
        </div>
        {#if editing?.thread === t.id && !editing.reply}
          <!-- svelte-ignore a11y_autofocus -->
          <textarea rows="3" bind:value={editText} autofocus onkeydown={(e) => enterSaves(e, () => void saveEdit())}></textarea>
          <div class="row gap"><button class="primary" onclick={() => void saveEdit()}>Save</button><button class="ghost" onclick={() => (editing = null)}>Cancel</button></div>
        {:else}
          <p class="body">{t.text}</p>
        {/if}
        {#each t.replies as r (r.id)}
          <div class="reply">
            <span class="muted small">{r.author || "—"} · {when(r.created)}{r.edited ? " · edited" : ""}</span>
            {#if editing?.thread === t.id && editing.reply === r.id}
              <!-- svelte-ignore a11y_autofocus -->
              <textarea rows="2" bind:value={editText} autofocus onkeydown={(e) => enterSaves(e, () => void saveEdit())}></textarea>
              <div class="row gap"><button class="primary" onclick={() => void saveEdit()}>Save</button><button class="ghost" onclick={() => (editing = null)}>Cancel</button></div>
            {:else}
              <p class="body">{r.text}</p>
              <div class="acts row">
                <button class="ghost small" onclick={() => { editing = { thread: t.id, reply: r.id }; editText = r.text; }}>Edit</button>
                <button class="ghost small" onclick={() => void store?.deleteReply(path, t.id, r.id)}>Delete</button>
              </div>
            {/if}
          </div>
        {/each}
        {#if replying === t.id}
          <!-- svelte-ignore a11y_autofocus -->
          <textarea rows="2" bind:value={replyText} placeholder="Your reply" autofocus onkeydown={(e) => enterSaves(e, () => void sendReply(t.id))}></textarea>
          <div class="row gap"><button class="primary" onclick={() => void sendReply(t.id)} disabled={!replyText.trim()}>Reply</button><button class="ghost" onclick={() => (replying = null)}>Cancel</button></div>
        {:else if deleting === t.id}
          <div class="row gap"><span class="small">Delete this comment and its replies?</span><button class="danger" onclick={() => { deleting = null; void store?.deleteThread(path, t.id); }}>Delete</button><button class="ghost" onclick={() => (deleting = null)}>Keep</button></div>
        {:else}
          <div class="acts row">
            <button class="ghost small" onclick={() => { replying = t.id; replyText = ""; }}>Reply</button>
            <button class="ghost small" onclick={() => { editing = { thread: t.id }; editText = t.text; }}>Edit</button>
            <button class="ghost small" onclick={() => void toggleResolved(t.id, t.status)}>{closed ? "Reopen" : "Resolve"}</button>
            <button class="ghost small" onclick={() => (deleting = t.id)}>Delete</button>
          </div>
        {/if}
      </div>
    {:else}
      {#if !draft}
        <p class="muted small empty">
          {closedCount && settings.commentFilter === "open"
            ? `No open comments. ${closedCount} resolved: choose All to see them.`
            : "No comments yet. Select some words and choose + Comment (or Ctrl+Alt+M). Comments are kept beside the note, never in its text, and Obsidian's Note Comments shows them too."}
        </p>
      {/if}
    {/each}
  </div>
</div>

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}

<style>
  .comments {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
  }
  .chead {
    gap: 6px;
    padding: 8px 10px;
    flex-wrap: wrap;
  }
  .seg {
    display: inline-flex;
    gap: 2px;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .small {
    font-size: 12px;
  }
  .gap {
    gap: 6px;
  }
  .ghost {
    border: 0;
    background: transparent;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 10px 12px;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 10px 6px 12px;
    border-radius: 10px;
    border: 1px solid var(--line);
    border-left: 4px solid var(--c, var(--line));
    background: var(--bg);
  }
  .card.closed {
    opacity: 0.62;
  }
  .card.focus {
    box-shadow: 0 0 0 2px color-mix(in srgb, var(--accent) 45%, transparent);
  }
  .draft {
    margin: 0 10px 8px;
  }
  .quote {
    height: auto;
    padding: 0;
    border: 0;
    background: transparent;
    text-align: left;
    font: italic 13px/1.4 var(--editor-font);
    color: var(--muted);
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .quote:not(:disabled):hover {
    color: var(--text);
  }
  .who {
    gap: 6px;
    flex-wrap: nowrap;
  }
  .cat {
    height: 24px;
    padding: 0 9px;
    font-size: 12px;
    border-color: color-mix(in srgb, var(--c) 55%, var(--line));
  }
  .cat[aria-pressed="true"],
  .cat.on {
    background: color-mix(in srgb, var(--c) 22%, transparent);
  }
  .cats {
    flex-wrap: wrap;
    gap: 4px;
  }
  .body {
    margin: 0;
    white-space: pre-wrap;
    font-size: 14px;
    line-height: 1.45;
  }
  .reply {
    display: flex;
    flex-direction: column;
    gap: 2px;
    margin-left: 6px;
    padding-left: 8px;
    border-left: 2px solid var(--line);
  }
  .acts {
    gap: 0;
    margin-left: -8px;
  }
  .acts .ghost {
    height: 28px;
    padding: 0 8px;
    color: var(--muted);
  }
  .acts .ghost:hover {
    color: var(--text);
  }
  textarea {
    width: 100%;
    box-sizing: border-box;
    font: inherit;
    font-size: 14px;
    padding: 8px;
    border-radius: 8px;
    border: 1px solid var(--line);
    background: var(--paper);
    color: var(--text);
    resize: vertical;
  }
  .empty {
    padding: 4px 2px;
  }
  .bad {
    color: var(--bad, #c8463f);
    font-style: normal;
  }
</style>
