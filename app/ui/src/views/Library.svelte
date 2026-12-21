<script lang="ts">
  // The Library (APP_DESIGN, section 5.7): the vault's front page. Pick up where you left off; New work; shelves by
  // kind (his genre tags count, decision 13); out in the world (Submissions' summary); this week (words a day, the
  // streak, the heatmap); the Inbox (quick notes and what other apps share, Phase 8); everything else (Files).
  import { works as W, subs, dayOf } from "@wb/core";
  import { works, type Work } from "../state/works.svelte";
  import { ws, titleOf } from "../state/workspace.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { writing } from "../state/writing.svelte";
  import { settings, todayOrder, libraryOrder, moveLibrarySection, LIBRARY_SECTIONS } from "../state/settings.svelte";
  import { parentOf } from "@wb/core";
  import { submissions } from "../state/submissions.svelte";
  import { icon } from "../kit/icon";
  import { hueOf } from "../kit/looks";
  import NewWork from "./NewWork.svelte";
  import Week from "./Week.svelte";
  import { picture } from "../kit/picture";
  import NoteBoard from "./NoteBoard.svelte";
  import { inbox } from "../state/inbox.svelte";
  import { commands } from "../state/commands.svelte";

  // 0.26, the laptop: the Library is a hub in three columns. Files on the left (all the files, or a view's), `part`
  // "main" in the middle (pick up, the works, out in the world) and `part` "side" on the right (Today and next). A
  // view zooms it in: `scope` keeps only its notes. The phone shows it whole ("all"), as before.
  let {
    onopen = () => {},
    onfiles = () => {},
    onsubs = () => {},
    onall = () => {},
    onreveal = () => {},
    part = "all",
    scope = null,
    scopeName,
    scopeDesc,
  }: {
    onopen?: (path: string) => void;
    onfiles?: () => void;
    onsubs?: () => void;
    onall?: () => void;
    /** A folder to show open in Files (a shelf's "All in Files"). */
    onreveal?: (path: string) => void;
    part?: "all" | "main" | "side";
    scope?: ((path: string) => boolean) | null;
    scopeName?: string;
    scopeDesc?: string;
  } = $props();
  const inScope = (p: string) => !scope || scope(p);
  const today = $derived(writing.today);
  const goal = $derived(settings.dailyGoal);
  const waitingList = $derived(submissions.list.filter((s) => s.status === "waiting" && inScope(s.piece)));
  const longest = $derived([...waitingList].sort((a, b) => a.sent.localeCompare(b.sent))[0]);
  const daysSince = (d: string) => Math.max(0, Math.round((Date.now() - new Date(d + "T12:00:00").getTime()) / 86400000));
  let making = $state(false);
  const inboxNotes = $derived((void ws.entries, inbox.notes));

  const recent = $derived.by(() => {
    void organizer.rev;
    const log = organizer.recent;
    if (!log) return [];
    const there = new Set(ws.entries.map((e) => e.path));
    return log.list(part === "main" ? 6 : 4, [{ kind: "open", join: "or" }, { kind: "edit", join: "or" }], (p) => there.has(p) && inScope(p));
  });
  const ICON: Record<string, string> = { novel: "book", short: "file-text", poem: "feather", collection: "library", notes: "notebook" };
  const shelves = $derived.by(() => {
    const all = works.list.filter((w) => inScope(w.path));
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
  // 0.34.0 (his note: 92 short stories was far too many): a shelf shows its first few; the rest are in Files
  const CAP = $derived(part === "main" ? 8 : 4);
  let openShelves = $state(new Set<string>());
  function toggleShelf(id: string) {
    const n = new Set(openShelves);
    if (n.has(id)) n.delete(id);
    else n.add(id);
    openShelves = n;
  }
  /** The folder all of a shelf's works are in (the nearest shared one), or null. */
  function folderOf(list: Work[]): string | null {
    let common: string[] | null = null;
    for (const w of list) {
      const parts = (parentOf(w.path) ?? "").split("/").filter(Boolean);
      if (!common) common = parts;
      else {
        let i = 0;
        while (i < common.length && i < parts.length && common[i] === parts[i]) i++;
        common = common.slice(0, i);
      }
      if (!common.length) return null;
    }
    return common?.length ? common.join("/") : null;
  }

  // 0.34.0: the sections, in his order; a long press on a title lifts its section to drag it up or down
  const sections = $derived(
    libraryOrder().filter((id) => !settings.libraryHidden.includes(id) && (part === "all" || !LIBRARY_SECTIONS.find((x) => x.id === id)?.phone)),
  );
  let lift: { id: string; y0: number; dy: number } | null = $state(null);
  let dropBefore: string | null = $state(null);
  let holdTimer: ReturnType<typeof setTimeout> | null = null;
  let holdStart: { id: string; x: number; y: number; pid: number; el: HTMLElement } | null = null;
  let dragged = false;
  const noScroll = (e: TouchEvent) => { if (lift) e.preventDefault(); };
  function secAttrs(id: string) {
    return {
      "data-sec": id,
      "data-lifted": lift?.id === id ? "" : undefined,
      "data-dropbefore": dropBefore === id ? "" : undefined,
      style: lift?.id === id ? `transform:translateY(${lift.dy}px)` : undefined,
    };
  }
  function holdDown(e: PointerEvent) {
    const t = e.target as HTMLElement;
    if (!t.closest("h2, .ihead, .fold")) return;
    const sec = t.closest<HTMLElement>("[data-sec]");
    if (!sec || e.button > 0) return;
    holdStart = { id: sec.dataset.sec!, x: e.clientX, y: e.clientY, pid: e.pointerId, el: e.currentTarget as HTMLElement };
    holdTimer = setTimeout(() => {
      const h = holdStart;
      if (!h) return;
      lift = { id: h.id, y0: h.y, dy: 0 };
      try { h.el.setPointerCapture(h.pid); } catch { /* gone */ }
      document.addEventListener("touchmove", noScroll, { passive: false });
      navigator.vibrate?.(15);
    }, 450);
  }
  function holdMove(e: PointerEvent) {
    if (!lift) {
      if (holdStart && Math.hypot(e.clientX - holdStart.x, e.clientY - holdStart.y) > 8) holdCancel();
      return;
    }
    lift.dy = e.clientY - lift.y0;
    const others = [...(holdStart?.el.querySelectorAll<HTMLElement>(":scope > [data-sec]") ?? [])].filter((x) => x.dataset.sec !== lift!.id);
    const next = others.find((x) => { const r = x.getBoundingClientRect(); return e.clientY < r.top + r.height / 2; });
    dropBefore = next?.dataset.sec ?? null;
    // near the edges, the page scrolls on its own
    const box = holdStart?.el.getBoundingClientRect();
    if (box && holdStart) {
      if (e.clientY < box.top + 60) holdStart.el.scrollTop -= 12;
      else if (e.clientY > box.bottom - 60) holdStart.el.scrollTop += 12;
    }
  }
  function holdUp() {
    const l = lift;
    const before = dropBefore;
    holdCancel();
    if (!l) return;
    dragged = true;
    setTimeout(() => (dragged = false), 50);
    moveLibrarySection(l.id, before);
  }
  function holdCancel() {
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = null;
    holdStart = null;
    lift = null;
    dropBefore = null;
    document.removeEventListener("touchmove", noScroll);
  }

  // Archived works: one folded shelf at the end (APP_DESIGN, section 5.7).
  const archived = $derived(works.list.filter((w) => w.data?.archived && inScope(w.path)));
  let showArchived = $state(false);
  const waiting = $derived(waitingList.length);
  const accepted = $derived(submissions.list.filter((s) => s.status === "accepted" && inScope(s.piece)).length);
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
    {#if w.data?.goal?.words && works.counted[w.path] !== undefined}
      <span class="wprog" title="{works.counted[w.path].toLocaleString()} of {w.data.goal.words.toLocaleString()} words"><span style="width:{Math.min(100, (works.counted[w.path] / w.data.goal.words) * 100)}%"></span></span>
    {/if}
  </button>
{/snippet}

{#if part === "side"}
  <div class="hubside">
    <h2 class="sidetitle">{scope ? `In ${scopeName}` : "Today and next"}</h2>
    {#each todayOrder().filter((b) => !settings.todayHidden.includes(b)) as b (b)}
      {#if b === "words"}
    <div class="card stat">
      <span class="lab">Words today</span>
      <strong class="big">{today.toLocaleString()}</strong>
      {#if goal}
        <span class="muted small">of {goal.toLocaleString()}</span>
        <span class="bar"><span style="width:{Math.min(100, (today / goal) * 100)}%"></span></span>
      {/if}
    </div>
      {:else if b === "waiting"}
    <button class="card stat" onclick={onsubs}>
      <span class="lab">Waiting to hear</span>
      <strong class="big">{waiting}</strong>
      {#if waitingList.length}<span class="muted small">{[...new Set(waitingList.map((s) => s.magazine))].slice(0, 3).join(", ")}</span>{:else}<span class="muted small">Nothing out now</span>{/if}
    </button>
      {:else if b === "longest" && longest}
      <button class="card stat" onclick={onsubs}>
        <span class="lab">Longest wait</span>
        <strong class="big">{daysSince(longest.sent)} days</strong>
        <span class="muted small">{longest.title} · {longest.magazine}</span>
      </button>
      {:else if b === "inbox" && !scope}
      <section class="inbox sideinbox" aria-labelledby="inbox-side">
        <div class="ihead">
          <h2 id="inbox-side" class="lab">Inbox <span class="muted">{inboxNotes.length}</span></h2>
          <button class="small qn" onclick={() => commands.run("note.quick")}><span use:icon={"plus"}></span> Quick note</button>
        </div>
        {#each inboxNotes.slice(0, 4) as e (e.path)}
          <button class="card pick mini" onclick={() => onopen(e.path)}><strong>{titleOf(e.path)}</strong><span class="muted small">{ago(e.mtime)}</span></button>
        {:else}
          <p class="muted small">Quick notes land here, and what you share from other apps. File them later.</p>
        {/each}
        {#if inboxNotes.length > 4}<p class="muted small">{inboxNotes.length - 4} more in {inbox.folder}</p>{/if}
      </section>
      {:else if b === "week"}
    <div class="weekbox">
      <span class="lab">This week</span>
      <Week days={works.days()} goal={settings.dailyGoal} show={["bars"]} />
    </div>
      {:else if b === "streak"}
    <div class="weekbox"><Week days={works.days()} goal={settings.dailyGoal} show={["facts"]} /></div>
      {:else if b === "heat"}
    <div class="weekbox"><Week days={works.days()} goal={settings.dailyGoal} show={["heat"]} /></div>
      {/if}
    {/each}
  </div>
{:else}
<div class="library" class:arranging={!!lift} data-no-swipe-x onpointerdown={holdDown} onpointermove={holdMove} onpointerup={holdUp} onpointercancel={holdCancel} onclickcapture={(e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }} oncontextmenu={(e) => { if (holdStart || lift) e.preventDefault(); }}>
  {#if part === "main" && scope}<p class="crumbs"><button class="link" onclick={onall}>Library</button> › {scopeName}</p>{/if}
  <div class="lhead">
    <h1>{scope ? scopeName : "Library"}</h1>
    <!-- 0.45.0 (his "removing friction is the name of the game"): a new empty note one tap from the front page -->
    <!-- 0.46.1 (his note: the labels wrapped and "New work…" was cut): one line each; on the phone a row of two under the title -->
    <div class="lacts">
      <button class="primary" onclick={() => void ws.newNote().then(onopen)}><span use:icon={"file-plus"}></span><span>New note</span></button>
      <button onclick={() => (making = true)}><span use:icon={"book-plus"}></span><span>New work</span></button>
    </div>
  </div>
  {#if part === "main"}
    <!-- 0.32.0 (Edizione): today's goal under the masthead; shown by the looks that ask for it (kit/looks.css) -->
    <p class="ltoday"><span><b>{writing.today.toLocaleString()}</b>words today</span>{#if settings.dailyGoal}<span><b class="a2">{Math.round((writing.today / settings.dailyGoal) * 100)}%</b>of {settings.dailyGoal.toLocaleString()}</span>{/if}<span><b>{W.streak(works.days(), dayOf())}</b>days in a row</span></p>
  {/if}
  {#if part === "main"}<p class="muted lsub">{scope ? scopeDesc : "All your writing. Your views are the Library, zoomed in."}</p>{/if}

  <!-- 0.34.0 (his ask): the sections in his order (Settings › Views and works, or long-press a section's title here
       and drag it, like icons on a phone's home screen), the ones he took away left out -->
  {#each sections as sec (sec)}
    {#if sec === "recent"}
      <section class="recent" {...secAttrs(sec)}>
        <h2>Pick up where you left off</h2>
        {#if recent.length}
          <div class="picks">
            {#each recent as r (r.path)}
              {@const w = works.workOf(r.path)}
              <button class="card pick" onclick={() => onopen(r.path)}>
                <strong>{titleOf(r.path)}</strong>
                <span class="muted small">{w && w.title !== titleOf(r.path) ? `${w.title} · ` : ""}{ago(r.at)}</span>
              </button>
            {/each}
          </div>
        {:else}
          <p class="muted">The notes you open and write show here, from every device.</p>
        {/if}
        {#if part === "all"}<p class="muted small today">{writing.today.toLocaleString()} words today{settings.dailyGoal ? ` of ${settings.dailyGoal.toLocaleString()}` : ""}</p>{/if}
      </section>
    {:else if sec === "inbox"}
      <section class="inbox" aria-labelledby="inbox-h" {...secAttrs(sec)}>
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
    {:else if sec === "works"}
      {#each shelves as s, si (s.id)}
        {@const home = folderOf(s.list)}
        {@const all = openShelves.has(s.id)}
        <section class="shelf" data-shelf={s.id} {...(si === 0 ? secAttrs(sec) : {})}>
          <div class="ihead shead">
            <h2>{s.name} <span class="muted small">{s.list.length}</span></h2>
            {#if s.list.length > CAP}
              {#if home}
                <button class="link small" onclick={() => onreveal(home)}>All {s.list.length} in Files ›</button>
              {:else}
                <button class="link small" onclick={() => toggleShelf(s.id)}>{all ? "Fewer" : `All ${s.list.length}`}</button>
              {/if}
            {/if}
          </div>
          <div class="cards">
            {#each all ? s.list : s.list.slice(0, CAP) as w (w.path)}
              {@render workCard(w)}
            {/each}
          </div>
          {#if s.list.length > CAP && home}
            <button class="link small more" onclick={() => toggleShelf(s.id)}>{all ? "Show fewer" : `Show all ${s.list.length} here`}</button>
          {/if}
        </section>
      {:else}
        <section {...secAttrs(sec)}>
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
    {:else if sec === "board"}
      {#if !scope}<div class="secwrap" {...secAttrs(sec)}><NoteBoard {onopen} /></div>{/if}
    {:else if sec === "world"}
      <section {...secAttrs(sec)}>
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
    {:else if sec === "week"}
      <section {...secAttrs(sec)}>
        <h2>This week</h2>
        <Week days={works.days()} goal={settings.dailyGoal} />
      </section>
    {:else if sec === "files"}
      <section {...secAttrs(sec)}>
        <button class="card wide" onclick={onfiles}><span use:icon={"folder"}></span><span class="grow">Everything else</span><span class="muted">Files ›</span></button>
      </section>
    {/if}
  {/each}
  {#if lift}<p class="arrange-hint" aria-live="polite">Drop it where it should go</p>{/if}
</div>
{/if}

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
  .lhead {
    flex-wrap: wrap;
  }
  .lacts {
    display: flex;
    gap: 8px;
  }
  .lhead button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    white-space: nowrap;
    min-height: 40px;
    padding: 0 14px;
  }
  /* icons sat high (an svg on the text's baseline) */
  .library button > span {
    display: inline-flex;
    align-items: center;
  }
  :global(body.is-mobile) .lacts {
    flex: 1 0 100%;
  }
  :global(body.is-mobile) .lacts button {
    flex: 1;
    min-height: 44px;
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
  .ltoday {
    display: none;
    gap: 22px;
    margin: 4px 0 14px;
    font: 400 12.5px var(--font);
    color: var(--muted);
  }
  .ltoday b {
    display: block;
    font: 600 18px/1.1 var(--font);
    color: var(--text);
  }
  .ltoday b.a2 {
    color: var(--accent-2-ink, var(--accent-2));
  }
  /* 0.34.0: arranging the sections */
  .library.arranging {
    user-select: none;
  }
  .library :global([data-sec][data-lifted]) {
    position: relative;
    z-index: 5;
    background: var(--bg);
    box-shadow: 0 10px 30px rgb(0 0 0 / 0.22);
    outline: 2px solid var(--accent);
    outline-offset: 4px;
    border-radius: var(--radius, 8px);
  }
  .library :global([data-sec][data-dropbefore]) {
    box-shadow: 0 -3px 0 var(--accent);
  }
  .arrange-hint {
    position: sticky;
    bottom: 8px;
    align-self: center;
    margin: 0;
    padding: 6px 14px;
    border-radius: 999px;
    background: var(--accent);
    color: var(--paper, #fff);
    font-size: 13px;
  }
  .shead {
    margin-bottom: 10px;
  }
  .shead h2 {
    margin: 0;
  }
  .shelf .more {
    margin-top: 10px;
  }
  .secwrap {
    display: block;
  }
  /* 0.31.0: words against the work's goal, as its home last counted them, in the second accent */
  .wprog {
    display: block;
    align-self: stretch;
    height: 3px;
    margin-top: 4px;
    background: color-mix(in srgb, var(--accent-2, var(--accent)) 18%, transparent);
  }
  .wprog > span {
    display: block;
    height: 100%;
    background: var(--accent-2, var(--accent));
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
    background: var(--accent-2-soft, var(--accent-soft));
    color: var(--text);
    text-align: left;
    white-space: normal;
    height: auto;
  }
  :global(body.is-mobile) .picks,
  :global(body.is-mobile) .cards {
    grid-template-columns: 1fr 1fr;
  }

  .lsub {
    margin: -16px 0 0;
    font-size: 13px;
  }
  .crumbs {
    margin: 0 0 -14px;
    font-size: 12px;
    color: var(--muted);
  }
  .link {
    height: auto;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--accent-ink);
    font: inherit;
    text-decoration: underline;
  }
  .hubside {
    flex: 1;
    min-height: 0;
    overflow-x: hidden;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 14px 14px 30px;
    box-sizing: border-box;
  }
  .sidetitle {
    margin: 4px 2px 2px;
    font-style: italic;
  }
  .stat,
  .mini,
  .weekbox,
  .sidetitle {
    flex: none;
  }
  .stat {
    width: 100%;
    gap: 2px;
    min-height: 0;
    box-sizing: border-box;
  }
  .lab {
    font: 600 10.5px/1.2 var(--font);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--muted);
  }
  /* 0.26.2: the second accent for what informs (numbers, progress, counts); the first stays for what you press */
  .big {
    font: 600 24px/1.15 var(--title-font);
    color: var(--accent-2-ink, var(--text));
  }
  h2 > .small {
    color: var(--accent-2-ink, var(--muted));
  }
  .stat .small {
    overflow: hidden;
    text-overflow: ellipsis;
    max-width: 100%;
  }
  .bar {
    display: block;
    width: 100%;
    height: 4px;
    margin-top: 6px;
    border-radius: 2px;
    background: var(--bg-2);
    overflow: hidden;
  }
  .bar span {
    display: block;
    height: 100%;
    background: var(--accent-2, var(--accent));
  }
  .sideinbox {
    flex: none;
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 6px;
  }
  .sideinbox .ihead {
    margin: 0;
  }
  .sideinbox p {
    margin: 0;
  }
  .qn {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }
  .mini {
    min-height: 0;
    padding: 8px 12px;
  }
  .weekbox {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin-top: 6px;
    min-width: 0;
  }
</style>
