<script lang="ts">
  // The Library (APP_DESIGN, section 5.7): the vault's front page. Pick up where you left off; New work; shelves by
  // kind (his genre tags count, decision 13); out in the world (Submissions' summary); this week (words a day, the
  // streak, the heatmap); the Inbox (quick notes and what other apps share, Phase 8); everything else (Files).
  import { works as W, subs } from "@wb/core";
  import { works, type Work } from "../state/works.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { writing } from "../state/writing.svelte";
  import { settings } from "../state/settings.svelte";
  import { submissions } from "../state/submissions.svelte";
  import { icon } from "../kit/icon";
  import { hueOf } from "../kit/looks";
  import NewWork from "./NewWork.svelte";
  import Week from "./Week.svelte";
  import { picture } from "../kit/picture";
  import NoteBoard from "./NoteBoard.svelte";
  import { inbox } from "../state/inbox.svelte";
  import { commands } from "../state/commands.svelte";

  let { onopen = () => {}, onfiles = () => {}, onsubs = () => {} }: { onopen?: (path: string) => void; onfiles?: () => void; onsubs?: () => void } = $props();
  let making = $state(false);
  const inboxNotes = $derived((void ws.entries, inbox.notes));

  const recent = $derived.by(() => {
    void organizer.rev;
    const log = organizer.recent;
    if (!log) return [];
    const there = new Set(ws.entries.map((e) => e.path));
    return log.list(4, [{ kind: "open", join: "or" }, { kind: "edit", join: "or" }], (p) => there.has(p));
  });
  const ICON: Record<string, string> = { novel: "book", short: "file-text", poem: "feather", collection: "library", notes: "notebook" };
  const shelves = $derived.by(() => {
    const all = works.list;
    const out: { id: string; name: string; list: Work[] }[] = [];
    const live = all.filter((w) => !w.data?.archived);
    for (const k of W.KINDS) {
      const list = live.filter((w) => w.kind === k.id);
      if (list.length) out.push({ id: k.id, name: k.plural, list });
    }
    const other = live.filter((w) => !w.known);
    if (other.length) out.push({ id: "other", name: "Other kinds", list: other });
    return out;
  });
  // Archived works: one folded shelf at the end (APP_DESIGN, section 5.7).
  const archived = $derived(works.list.filter((w) => w.data?.archived));
  let showArchived = $state(false);
  const waiting = $derived(submissions.list.filter((s) => s.status === "waiting").length);
  const accepted = $derived(submissions.list.filter((s) => s.status === "accepted").length);
  const elsewhere = $derived(subs.acceptedElsewhere(submissions.list).filter((x) => !x.waiting.dismissed));
  const where = (w: Work) => (w.from === "tag" || w.from === "folder-tag" ? `genre ${organizer.store?.category(w.tag)?.name ?? ""}` : w.from === "plan" ? "planned" : "");
  const ago = (t: number) => {
    const m = Math.round((Date.now() - t) / 60000);
    return m < 2 ? "just now" : m < 60 ? `${m} min ago` : m < 60 * 24 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
  };
</script>

{#snippet workCard(w: Work)}
  <button class="card work" class:withcover={!!w.data?.cover} data-hue={hueOf(w.path)} onclick={() => void works.enter(w.path)}>
    {#if w.data?.cover}
      <img class="wcover" use:picture={w.data.cover} alt="" />
    {:else}
      <span class="wico" use:icon={[ICON[w.kind] ?? "file-question", 22]}></span>
    {/if}
    <strong>{w.title}</strong>
    <span class="muted small">{W.kindName(w.kind)}{where(w) ? ` · ${where(w)}` : ""}</span>
  </button>
{/snippet}

<div class="library" data-no-swipe-x>
  <div class="lhead">
    <h1>Library</h1>
    <button class="primary" onclick={() => (making = true)}><span use:icon={"plus"}></span> New work…</button>
  </div>

  <section>
    <h2>Pick up where you left off</h2>
    {#if recent.length}
      <div class="picks">
        {#each recent as r (r.path)}
          {@const w = works.workOf(r.path)}
          <button class="card pick" onclick={() => onopen(r.path)}>
            <strong>{titleOf(r.path)}</strong>
            <span class="muted small">{w ? `${w.title} · ` : ""}{ago(r.at)}</span>
          </button>
        {/each}
      </div>
    {:else}
      <p class="muted">The notes you open and write show here, from every device.</p>
    {/if}
    <p class="muted small today">{writing.today.toLocaleString()} words today{settings.dailyGoal ? ` of ${settings.dailyGoal.toLocaleString()}` : ""}</p>
  </section>

  <section class="inbox" aria-labelledby="inbox-h">
    <div class="ihead">
      <h2 id="inbox-h">Inbox <span class="muted small">{inboxNotes.length}</span></h2>
      <button onclick={() => commands.run("note.quick")}><span use:icon={"plus"}></span> Quick note</button>
    </div>
    {#if inboxNotes.length}
      <div class="picks">
        {#each inboxNotes.slice(0, 6) as e (e.path)}
          <button class="card pick" onclick={() => onopen(e.path)}>
            <strong>{titleOf(e.path)}</strong>
            <span class="muted small">{ago(e.mtime)}</span>
          </button>
        {/each}
      </div>
      {#if inboxNotes.length > 6}<p class="muted small">{inboxNotes.length - 6} more in the folder {inbox.folder}, in Files.</p>{/if}
    {:else}
      <p class="muted">Quick notes land here, and what you share from other apps (Share › Writer’s Block). File them later.</p>
    {/if}
  </section>

  {#each shelves as s (s.id)}
    <section class="shelf" data-shelf={s.id}>
      <h2>{s.name} <span class="muted small">{s.list.length}</span></h2>
      <div class="cards">
        {#each s.list as w (w.path)}
          {@render workCard(w)}
        {/each}
      </div>
    </section>
  {:else}
    <section>
      <h2>Your works</h2>
      <p class="muted">No works yet. Make one with <strong>New work…</strong>, mark a folder or a note from its menu in Files (“This is a novel…”), or say in Settings › Works which of your tags mean a kind.</p>
    </section>
  {/each}

  {#if archived.length}
    <section class="shelf" data-shelf="archived">
      <button class="fold" aria-expanded={showArchived} onclick={() => (showArchived = !showArchived)}>
        <span>{showArchived ? "⌄" : "›"}</span><h2>Archived <span class="muted small">{archived.length}</span></h2>
      </button>
      {#if showArchived}
        <div class="cards">
          {#each archived as w (w.path)}{@render workCard(w)}{/each}
        </div>
      {/if}
    </section>
  {/if}

  <NoteBoard {onopen} />

  <section>
    <h2>Out in the world</h2>
    {#if submissions.list.length}
      {#if elsewhere.length}
        <button class="banner" onclick={onsubs}>“{elsewhere[0].waiting.title}” was accepted by {elsewhere[0].accepted.magazine} and still waits at {elsewhere[0].waiting.magazine}.</button>
      {/if}
      <button class="card wide" onclick={onsubs}>
        <span><strong>{waiting}</strong> waiting</span>
        <span><strong>{accepted}</strong> accepted</span>
        <span class="muted">Submissions ›</span>
      </button>
    {:else}
      <button class="card wide" onclick={onsubs}><span class="muted">Nothing sent yet. Submissions ›</span></button>
    {/if}
  </section>

  <section>
    <h2>This week</h2>
    <Week days={works.days()} goal={settings.dailyGoal} />
  </section>

  <section>
    <button class="card wide" onclick={onfiles}><span use:icon={"folder"}></span><span class="grow">Everything else</span><span class="muted">Files ›</span></button>
  </section>
</div>

{#if making}
  <NewWork onclose={() => (making = false)} />
{/if}

<style>
  .library {
    flex: 1;
    /* Never sideways: a Library a few pixels too wide (a long title) would scroll sideways and so stop the swipe to
       the other screens (0.22.0). */
    overflow-x: hidden;
    overflow-y: auto;
    padding: 18px clamp(14px, 4vw, 40px) 40px;
    display: flex;
    flex-direction: column;
    gap: 22px;
    max-width: 1100px;
    width: 100%;
    margin: 0 auto;
    box-sizing: border-box;
  }
  .lhead {
    display: flex;
    align-items: center;
    gap: 12px;
  }
  h1 {
    flex: 1;
    margin: 0;
    font-family: var(--title-font);
    font-size: 28px;
    font-weight: 600;
  }
  h2 {
    margin: 0 0 10px;
    font-family: var(--title-font);
    font-size: 17px;
    font-weight: 600;
  }
  .lhead .primary {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .picks,
  .cards {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
    gap: 10px;
  }
  .ihead {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
  }
  .ihead h2 {
    margin: 0;
  }
  .ihead {
    margin-bottom: 10px;
  }
  .ihead button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 36px;
  }
  .card {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    min-height: 64px;
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius-card, 14px);
    background: var(--raised);
    box-shadow: var(--shadow);
    color: var(--text);
    text-align: left;
    white-space: normal;
    height: auto;
  }
  .card:hover {
    border-color: var(--accent);
  }
  .card.wide {
    flex-direction: row;
    align-items: center;
    gap: 16px;
    width: 100%;
  }
  .wico {
    color: var(--accent-ink);
    display: flex;
  }
  .wcover {
    width: 100%;
    aspect-ratio: 3 / 2;
    object-fit: cover;
    border-radius: 8px;
    margin-bottom: 4px;
  }
  .fold {
    display: flex;
    align-items: baseline;
    gap: 8px;
    height: auto;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--text);
  }
  .fold h2 {
    margin: 0;
  }
  .small {
    font-size: 12px;
  }
  .today {
    margin: 8px 0 0;
  }
  .grow {
    flex: 1;
  }
  .banner {
    display: block;
    width: 100%;
    margin-bottom: 8px;
    padding: 10px 14px;
    border: 0;
    border-radius: 12px;
    background: var(--accent-soft);
    color: var(--text);
    text-align: left;
    white-space: normal;
    height: auto;
  }
  :global(body.is-mobile) .picks,
  :global(body.is-mobile) .cards {
    grid-template-columns: 1fr 1fr;
  }
</style>
