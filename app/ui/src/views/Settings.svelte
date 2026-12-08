<script lang="ts">
  // Settings: collapsible sections, each control explained in one plain sentence. These settings belong to this
  // device (the laptop and the phone can each have their own).
  import { host, type AppInfo } from "../host";
  import { settings, saveSettings, type Theme, type LineWidth, type Mode } from "../state/settings.svelte";
  import { ws } from "../state/workspace.svelte";
  import FolderPicker from "../kit/FolderPicker.svelte";
  import { sync } from "../state/sync.svelte";
  import type { RepoInfo, SyncSettings } from "../host";
  import { writing } from "../state/writing.svelte";
  import { LANGUAGES } from "@wb/core";
  import FilesSettings from "./FilesSettings.svelte";
  import ButtonsSettings from "./ButtonsSettings.svelte";
  import Shortcuts from "./Shortcuts.svelte";
  import SyncMore from "./SyncMore.svelte";
  import { tick, untrack } from "svelte";
  import { icon } from "../kit/icon";
  import { works as W } from "@wb/core";
  import { works } from "../state/works.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { ui } from "../state/ui.svelte";
  import { links } from "../state/links.svelte";
  import { LOOKS, lookOf, prefsOf, fontFamily, TEXT_OPTIONS, TEXT_WHERE } from "../kit/looks";
  import { isPhone } from "../device";

  let { info, at = null }: { info: AppInfo | null; at?: string | null } = $props();

  // Settings (0.23): a list of sections, each a card in its own colour; a section opens as its own page, so nothing
  // needs a long scroll. "at" opens one (⋯ › Shortcuts…, the cog in Files). Back (the header's or the phone's) returns
  // to the list: App.svelte's popstate closes the page first.
  const SECTIONS: { id: string; name: string; icon: string; hint: string }[] = [
    { id: "general", name: "General", icon: "folder-open", hint: "The vault folder, the version" },
    { id: "look", name: "Look", icon: "palette", hint: "The design, colours, fonts and text size" },
    { id: "writing", name: "Writing", icon: "pen-line", hint: "Live preview, spelling, typography, focus, goals" },
    { id: "versions", name: "Versions and export", icon: "history", hint: "Automatic versions, the export folder" },
    { id: "works", name: "Works", icon: "book-open", hint: "Genre tags and what they make" },
    { id: "links", name: "Links and search", icon: "link", hint: "Links, the index, renaming" },
    { id: "files", name: "Files and tags", icon: "folder-tree", hint: "The file list, views, tag colours" },
    { id: "buttons", name: "Buttons", icon: "square-mouse-pointer", hint: "The toolbars, above the keyboard too" },
    { id: "shortcuts", name: "Shortcuts", icon: "keyboard", hint: "Keys for every command" },
    { id: "sync", name: "Sync and backup", icon: "refresh-cw", hint: "GitHub sync between devices" },
    { id: "history", name: "History", icon: "clock", hint: "Text kept before each save" },
  ];
  const page = $derived(ui.settingsPage);
  const pageDef = $derived(SECTIONS.find((x) => x.id === page));
  function openPage(id: string) {
    if (ui.settingsPage === id) return;
    if (!ui.settingsPage) history.pushState({ p: "settings-page" }, "");
    ui.settingsPage = id;
    void tick().then(() => document.querySelector(".settings")?.scrollIntoView({ block: "start" }));
  }
  $effect(() => {
    const id = at;
    if (id && SECTIONS.some((x) => x.id === id)) untrack(() => openPage(id)); // only when "at" changes, not when Back closes the page
  });
  let choosing = $state(false);

  function set<K extends keyof typeof settings>(k: K, v: (typeof settings)[K]) {
    settings[k] = v;
    saveSettings();
  }

  async function choose(path: string) {
    choosing = false;
    if (path !== ws.root) await ws.open(path);
  }

  // Looks: the one in use, and its own settings (kept per look, so switching back finds them as he left them).
  const look = $derived(lookOf(settings.look));
  const lookPrefs = $derived(prefsOf(look.id, settings.lookPrefs));
  const lookOptions = $derived(look.options.filter((o) => !o.only || (o.only === "phone") === isPhone));
  // Layout and colour settings first; the fonts all together under Text.
  const layoutOptions = $derived(lookOptions.filter((o) => !TEXT_OPTIONS.includes(o.id)));
  const textOptions = $derived(look.options.filter((o) => TEXT_OPTIONS.includes(o.id)));
  // Classic's typeface from before 0.22, until one is chosen here (as App.svelte reads it).
  const OLD_FONT: Record<string, string> = { serif: "literata", sans: "nunito", mono: "mono" };
  const writeFont = $derived(settings.lookPrefs?.[look.id]?.write ?? (look.id === "classic" ? OLD_FONT[settings.font] : undefined) ?? lookPrefs.write);
  const fontOf = (id: string) => (id === "write" ? writeFont : lookPrefs[id]);
  function setLookPref(k: string, v: string) {
    settings.lookPrefs = { ...settings.lookPrefs, [look.id]: { ...prefsOf(look.id, settings.lookPrefs), [k]: v } };
    saveSettings();
  }
  function resetLook() {
    const { [look.id]: _, ...rest } = settings.lookPrefs;
    settings.lookPrefs = rest;
    saveSettings();
  }
  const themes: [Theme, string][] = [["system", "Same as the device"], ["paper", "Paper"], ["evening", "Evening"], ["night", "Night"]];
  const widths: [LineWidth, string][] = [["narrow", "Narrow"], ["medium", "Medium"], ["wide", "Wide"], ["full", "Full"]];
  const modes: [Mode, string][] = [["live", "Live preview"], ["source", "Source"]];
  // Sync: edited here, saved with Save (the token is never shown again once saved).
  let draft = $state<SyncSettings | null>(null);
  let token = $state("");
  let checked = $state<RepoInfo | null>(null);
  let syncMsg = $state("");
  let syncBad = $state(false);
  let busy = $state(false);
  $effect(() => {
    if (sync.info && !draft) draft = { ...sync.info.settings };
  });
  const repoOk = $derived(/^[\w.-]+\/[\w.-]+$/.test(draft?.repo.trim() ?? ""));

  function tell(text: string, bad = false) {
    syncMsg = text;
    syncBad = bad;
  }
  const err = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/^Error: /, "");
  function clean(d: SyncSettings): SyncSettings {
    const repo = d.repo.trim().replace(/^https?:\/\/github\.com\//i, "").replace(/\.git$/i, "").replace(/^\/+|\/+$/g, "");
    return { ...d, repo, branch: d.branch.trim() || "main", device: d.device.trim() };
  }
  async function saveSync() {
    if (!draft) return;
    busy = true;
    try {
      draft = clean(draft);
      await sync.save(draft, token.trim() || undefined);
      token = "";
      tell(sync.configured ? "Saved." : "Saved. Add the repository and a token to start syncing.");
    } catch (e) {
      tell(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function checkSync() {
    if (!draft) return;
    busy = true;
    checked = null;
    try {
      checked = await host.syncCheck(clean(draft), token.trim() || undefined);
      tell(checked.can_push ? `Found ${checked.full_name}${checked.private ? " (private)" : ""}. This token may send to it.` : `Found ${checked.full_name}, but this token may only read it: it needs “Contents: read and write”.`, !checked.can_push);
    } catch (e) {
      tell(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function fromObsidian() {
    busy = true;
    try {
      await sync.fromObsidian();
      draft = sync.info ? { ...sync.info.settings } : draft;
      tell(`Taken from Obsidian: ${draft?.repo}${sync.info?.known ? `, and what ${sync.info.known.toLocaleString()} files were at the last sync there` : ""}. Turn Simple GitHub Sync off on this device: only one sync may run on a device.`);
    } catch (e) {
      tell(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function setPaused(paused: boolean) {
    if (!draft) return;
    draft.paused = paused;
    await sync.save(clean(draft));
  }

  function toggleLang(code: string) {
    const on = settings.languages.includes(code);
    if (on && settings.languages.length === 1) return; // at least one
    settings.languages = on ? settings.languages.filter((l) => l !== code) : [...settings.languages, code];
    saveSettings();
    writing.languagesChanged();
  }
  function setSpelling(on: boolean) {
    set("spelling", on);
    writing.languagesChanged();
  }
  const dims: ["off" | "paragraph" | "sentence", string][] = [["off", "Nothing"], ["paragraph", "The paragraph"], ["sentence", "The sentence"]];

  const keeps: [number, string][] = [[7, "7 days"], [30, "30 days"], [90, "90 days"], [365, "A year"]];
  // Settings › Works: his genre tags (decision 13, B). Only these change the interface; every other tag is a plain tag.
  // A tag whose name says a genre (Racconti, Poesie, Romanzo…) starts as one until he says otherwise.
  const allTags = $derived.by(() => {
    void organizer.rev;
    void works.rev;
    const store = organizer.store;
    if (!store) return [];
    return store.tagTree().map(({ cat }) => ({ id: cat.id, name: store.tagPath(cat.id), color: cat.color, kind: works.store ? works.store.kindOfTag(cat.id, cat.name) : W.guessKind(cat.name) }));
  });
  const genreTags = $derived(allTags.filter((t) => !!t.kind) as { id: string; name: string; color: string; kind: string }[]);
  const plainTags = $derived(allTags.filter((t) => !t.kind));

  // ── the index (Links and search) ────────────────────────────────────────────────────────────────────────────
  let rebuilding = $state(false);
  const indexText = $derived(
    links.status ? `It holds ${links.status.notes.toLocaleString()} notes and ${(links.status.files - links.status.notes).toLocaleString()} other files.` : links.ready ? "" : "It is being read.",
  );
  async function rebuild() {
    rebuilding = true;
    try {
      await host.indexRebuild();
    } finally {
      rebuilding = false;
    }
  }
</script>

<div class="settings" data-page={page ?? undefined}>
  {#if !pageDef}
    <nav class="sections" aria-label="Settings">
      {#each SECTIONS as x, i (x.id)}
        <button class="seccard" data-id={x.id} style="--h:var(--sc{i % 6})" onclick={() => openPage(x.id)}>
          <span class="sico" use:icon={[x.icon, 20]}></span>
          <span class="stext"><strong>{x.name}</strong><span class="muted">{x.hint}</span></span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
      {/each}
    </nav>
  {:else}
    <div class="pagehead">
      <button class="ghost" onclick={() => history.back()}>‹ All settings</button>
      <h2><span class="sico" style="--h:var(--sc{SECTIONS.indexOf(pageDef) % 6})" use:icon={[pageDef.icon, 20]}></span>{pageDef.name}</h2>
    </div>
  {/if}
  <details class="section" id="set-general" open={page === "general"}>
    <summary>General</summary>
    <div class="body">
      <p class="muted">The folder of notes this app opens. Obsidian can keep using the same folder.</p>
      <button class="folder" onclick={() => (choosing = true)} aria-label="Vault folder: tap to choose another">
        <span class="mono">{"‎" + ws.root + "‎"}</span><span class="muted">Change</span>
      </button>
      <p class="muted">The list of notes opens from what this device saw last time, then checks the vault for changes.</p>
      <button onclick={() => ws.refresh()} disabled={ws.checking}>{ws.checking ? "Checking…" : "Check for changes now"}</button>
    
      <p class="muted">Writer’s Block {info?.version ?? ""} · {info?.os ?? ""} {info?.arch ?? ""}</p>
    </div>
  </details>

  <details class="section" id="set-look" open={page === "look"}>
    <summary>Look</summary>
    <div class="body">
      <p class="muted">The whole app's design: try each one, with its own settings below. Everything works the same in every look.</p>
      <div class="looks" role="radiogroup" aria-label="Look">
        {#each LOOKS as l (l.id)}
          <button class="lookcard" role="radio" aria-checked={settings.look === l.id} onclick={() => set("look", l.id)}>
            <span class="lsw" style="background:{l.swatch[0]}"><span style="background:{l.swatch[1]}"></span><span style="background:{l.swatch[2]}"></span></span>
            <strong>{l.name}</strong>
            <span class="muted small">{l.pitch}</span>
          </button>
        {/each}
      </div>
      <h3 class="sub">Colours</h3>
      {#if look.id === "classic"}
        <p class="muted">Paper (light, warm), Evening (dark, warm), Night (dark, neutral). “Same as the device” is Paper or Evening, following its light or dark setting.</p>
        <div class="row">
          {#each themes as [v, label]}
            <button class="pill" aria-pressed={settings.theme === v} onclick={() => set("theme", v)}>{label}</button>
          {/each}
        </div>
      {:else}
        <p class="muted">Accent: the colour of what is live and what you can press.</p>
        <div class="row">
          {#each look.accents as c (c)}
            <button class="acc" style="background:{c}" aria-pressed={lookPrefs.accent.toLowerCase() === c} aria-label="Accent {c}" onclick={() => setLookPref("accent", c)}></button>
          {/each}
          <label class="acc custom" title="Any colour" class:on={!look.accents.includes(lookPrefs.accent.toLowerCase())}>
            <input type="color" value={lookPrefs.accent} oninput={(e) => setLookPref("accent", e.currentTarget.value)} aria-label="Any accent colour" />
          </label>
        </div>
      {/if}
      {#each layoutOptions as o (o.id)}
        <p class="muted">{o.label}</p>
        <div class="row">
          {#each o.choices as [v, label] (v)}
            <button class="pill" aria-pressed={lookPrefs[o.id] === v} onclick={() => setLookPref(o.id, v)}>{label}</button>
          {/each}
        </div>
      {/each}

      <h3 class="sub">Text</h3>
      <p class="muted">Three fonts, each for its own part of the app. Every name is written in its font; the sample below shows all three.</p>
      {#each textOptions as o (o.id)}
        <p class="fontlabel"><strong>{o.label}</strong> <span class="muted">{TEXT_WHERE[o.id]}</span></p>
        <div class="row fonts" role="radiogroup" aria-label={o.label}>
          {#each o.choices as [v, label] (v)}
            <button class="pill font" role="radio" aria-checked={fontOf(o.id) === v} aria-pressed={fontOf(o.id) === v} style="font-family:{fontFamily(v)}" onclick={() => setLookPref(o.id, v)}>{label}</button>
          {/each}
        </div>
      {/each}
      <p class="muted">Size of the text in notes.</p>
      <div class="row">
        <button onclick={() => set("textSize", Math.max(13, settings.textSize - 1))} aria-label="Smaller text">A−</button>
        <span class="size">{settings.textSize}</span>
        <button onclick={() => set("textSize", Math.min(28, settings.textSize + 1))} aria-label="Larger text">A+</button>
      </div>
      <p class="muted">How wide a line of text may grow on a large screen.</p>
      <div class="row">
        {#each widths as [v, label]}
          <button class="pill" aria-pressed={settings.lineWidth === v} onclick={() => set("lineWidth", v)}>{label}</button>
        {/each}
      </div>
      <div class="sample" aria-label="The three fonts">
        <span class="sample-ui" style="font-family:{fontFamily(fontOf('ui'))}"><span use:icon={"folder"}></span> Racconti › Il faro <span class="muted">· Menus and lists</span></span>
        <strong style="font-family:{fontFamily(fontOf('headline'))}">The river at night <span class="muted small">· Titles</span></strong>
        <p style="font-family:{fontFamily(fontOf('write'))};font-size:{settings.textSize}px">She kept the letters in a tin box, under the stairs, where the damp could not reach them — or so she thought.</p>
      </div>

      {#if look.id !== "classic" || settings.lookPrefs.classic}
        <div class="row gap"><button onclick={resetLook}>Back to {look.name}'s own settings</button></div>
      {/if}
    </div>
  </details>

  <details class="section" id="set-writing" open={page === "writing"}>
    <summary>Writing</summary>
    <div class="body">
      <p class="muted">Live preview hides Markdown marks and hidden text except where you are typing; Source shows every character.</p>
      <div class="row">
        {#each modes as [v, label]}
          <button class="pill" aria-pressed={settings.mode === v} onclick={() => set("mode", v)}>{label}</button>
        {/each}
      </div>
      <p class="muted">Notes save by themselves a second after you stop typing, and when you leave the app.</p>
    
      <p class="muted">Check spelling as you write: words not in the dictionary get a wavy line. Right-click one (on the phone, tap it) for suggestions or to add it to your dictionary, which is a note in the vault (_dictionary/personal.md) shared with Obsidian.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.spelling} onclick={() => setSpelling(true)}>On</button>
        <button class="pill" aria-pressed={!settings.spelling} onclick={() => setSpelling(false)}>Off</button>
      </div>
      <p class="muted">The languages checked. A word right in any of them is right. A note can choose its own with a property: language: it</p>
      <div class="row">
        {#each LANGUAGES as l}
          <button class="pill" aria-pressed={settings.languages.includes(l.code)} onclick={() => toggleLang(l.code)}>{l.name}</button>
        {/each}
      </div>
      <p class="muted">Typography while typing: the language's own quotes, apostrophes (l’albero), two hyphens make a dash —, three dots an ellipsis …, &lt;&lt; and &gt;&gt; make « ». Backspace straight after puts back what you typed.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.typography} onclick={() => set("typography", true)}>On</button>
        <button class="pill" aria-pressed={!settings.typography} onclick={() => set("typography", false)}>Off</button>
      </div>
      <p class="muted">Quotes in Italian.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.quotesIt === "guillemets"} onclick={() => set("quotesIt", "guillemets")}>« »</button>
        <button class="pill" aria-pressed={settings.quotesIt === "curly"} onclick={() => set("quotesIt", "curly")}>“ ”</button>
      </div>
      <p class="muted">In focus mode (Ctrl+Shift+Enter), what stays bright while everything else is dimmed.</p>
      <div class="row">
        {#each dims as [v, label]}
          <button class="pill" aria-pressed={settings.focusDim === v} onclick={() => set("focusDim", v)}>{label}</button>
        {/each}
      </div>
      <p class="muted">Typewriter mode: the line you write stays in the middle of the screen.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.typewriter} onclick={() => set("typewriter", true)}>On</button>
        <button class="pill" aria-pressed={!settings.typewriter} onclick={() => set("typewriter", false)}>Off</button>
      </div>
      <p class="muted">Words to write each day, all notes together (0: no daily goal). A note's own goal is in its menu: Word goal.</p>
      <input type="number" min="0" step="100" value={settings.dailyGoal} onchange={(e) => set("dailyGoal", Math.max(0, Number((e.currentTarget as HTMLInputElement).value) || 0))} aria-label="Daily word goal" />
      <p class="muted">Your name, on the comments and versions you make here (Obsidian's Note Comments shows it too).</p>
      <input type="text" value={settings.author} onchange={(e) => set("author", (e.currentTarget as HTMLInputElement).value.trim())} aria-label="Your name" placeholder="Your name" />
    </div>
  </details>

  <details class="section" id="set-versions" open={page === "versions"}>
    <summary>Versions and export</summary>
    <div class="body">
      <p class="muted">Automatic versions: when you change a note after leaving it alone for a while, the text from before is kept as a version (V1, V2…), unless a version already holds it. Nothing is kept while you keep working.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.autoVersions} onclick={() => set("autoVersions", true)}>On</button>
        <button class="pill" aria-pressed={!settings.autoVersions} onclick={() => set("autoVersions", false)}>Off</button>
      </div>
      {#if settings.autoVersions}
        <p class="muted">After a break of</p>
        <div class="row">
          {#each [[1, "an hour"], [6, "6 hours"], [24, "a day"], [72, "3 days"], [168, "a week"]] as [h, label] (h)}
            <button class="pill" aria-pressed={settings.autoGapHours === h} onclick={() => set("autoGapHours", h as number)}>{label}</button>
          {/each}
        </div>
      {/if}
      <p class="muted">Export as… (the note's ⋯ menu, Ctrl+Shift+E) saves Word, PDF and Markdown files into this folder of the vault.</p>
      <input type="text" value={settings.exportFolder} onchange={(e) => set("exportFolder", (e.currentTarget as HTMLInputElement).value.trim().replace(/^\/+|\/+$/g, "") || "Exports")} aria-label="Export folder" />
    </div>
  </details>

  <details class="section" id="set-works" open={page === "works"}>
    <summary>Works</summary>
    <div class="body">
      <p class="label-small">Genre tags</p>
      <p class="muted">A genre tag says what kind of writing something is, and the app adapts to it: a genre tag for short stories or poems makes each note right inside its folder a work of that kind; one for a novel or a collection makes the tagged folder that work. All your other tags stay plain tags: they sort and colour your files and never change the screens.</p>
      <div class="tagkinds">
        {#each genreTags as t (t.id)}
          <div class="tk">
            <span class="dot" style="background:{t.color || 'transparent'}"></span>
            <span class="grow">{t.name}</span>
            <select value={t.kind} onchange={(e) => void works.store?.setTagKind(t.id, e.currentTarget.value)} aria-label="What “{t.name}” holds">
              {#each W.KINDS as k (k.id)}<option value={k.id}>{k.plural}</option>{/each}
            </select>
            <button class="ghost small" onclick={() => void works.store?.setTagKind(t.id, null)} aria-label="Make “{t.name}” a plain tag">Just a tag</button>
          </div>
        {:else}
          <p class="muted">No genre tags yet.</p>
        {/each}
        {#if plainTags.length}
          <select class="add" value="" onchange={(e) => { const id = e.currentTarget.value; e.currentTarget.value = ""; if (id) void works.store?.setTagKind(id, "short"); }} aria-label="Make a tag a genre tag">
            <option value="">Make a tag a genre tag…</option>
            {#each plainTags as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
          </select>
        {/if}
      </div>
      <p class="muted">A novel's versions: keep only the chapters that changed since the version before, so they stay small. Leave this off while Obsidian still opens this vault: the Story Planner plugin cannot read such versions. A short story is always kept whole.</p>
      <div class="row">
        <button class="pill" aria-pressed={!settings.storyChangedOnly} onclick={() => set("storyChangedOnly", false)}>Every chapter</button>
        <button class="pill" aria-pressed={settings.storyChangedOnly} onclick={() => set("storyChangedOnly", true)}>Only changed chapters</button>
      </div>
      <p class="muted">Poem mode shows line numbers, syllables and rhymes. It is always on for a note of a poem story; for other notes, ⋯ › Poem mode.</p>
      <div class="row">
        <button class="pill" aria-pressed={!settings.poemMode} onclick={() => set("poemMode", false)}>Only in poems</button>
        <button class="pill" aria-pressed={settings.poemMode} onclick={() => set("poemMode", true)}>In every note</button>
      </div>
      <p class="label-small">Story bible</p>
      <p class="muted">A novel's bible is the notes in its Bible folder (People, Places, Things), each with its other names in the aliases property; Story Planner's characters and places are matched by name. Its tab is in the panel beside the note. Mark names from the bible: the names of its people and places underlined faintly in the text, with who they are when you point at one.</p>
      <div class="row">
        <button class="pill" aria-pressed={!settings.markNames} onclick={() => set("markNames", false)}>Off</button>
        <button class="pill" aria-pressed={settings.markNames} onclick={() => set("markNames", true)}>Mark names from the bible</button>
      </div>
    </div>
  </details>

  <details class="section" id="set-links" open={page === "links"}>
    <summary>Links and search</summary>
    <div class="body">
      <p class="muted">Renaming or moving a note rewrites the links to it in your other notes, as Obsidian does. Each changed note's text from before is kept in its History.</p>
      <div class="row">
        <button class="pill" aria-pressed={settings.updateLinks} onclick={() => set("updateLinks", true)}>Update links</button>
        <button class="pill" aria-pressed={!settings.updateLinks} onclick={() => set("updateLinks", false)}>Leave them</button>
      </div>
      <p class="muted">Pictures and files pasted or dropped into a note go to this folder (empty: beside the note).</p>
      <input type="text" value={settings.attachments} onchange={(e) => set("attachments", (e.currentTarget as HTMLInputElement).value.trim().replace(/^\/+|\/+$/g, ""))} aria-label="Folder for pasted pictures" placeholder="Beside the note" />
      <p class="muted">Search, links and the bible read an index of your notes kept on this device. {indexText}</p>
      <div class="row">
        <button class="ghost" onclick={rebuild} disabled={rebuilding}>{rebuilding ? "Building…" : "Build the index again"}</button>
        <button class="ghost" onclick={() => (ui.tagMove = true)} disabled={!organizer.store}>Turn #tags into tags…</button>
      </div>
    </div>
  </details>

  <details class="section" id="set-files" open={page === "files"}>
    <summary>Files and tags</summary>
    <div class="body">
      <FilesSettings />
    </div>
  </details>

  <details class="section" id="set-buttons" open={page === "buttons"}>
    <summary>Buttons</summary>
    <div class="body">
      <ButtonsSettings />
    </div>
  </details>

  <details class="section" id="set-shortcuts" open={page === "shortcuts"}>
    <summary>Shortcuts</summary>
    <div class="body">
      <p class="muted">Every command and its shortcut. The same commands are in ⋯ and in the palette (Ctrl+K, ⌘K on a Mac).</p>
      <Shortcuts />
    </div>
  </details>

  <details class="section" id="set-sync" open={page === "sync"}>
    <summary>Sync and backup</summary>
    <div class="body">
      <p class="muted">Keeps this vault the same on your devices through a GitHub repository. Deleted files go to the trash, here and on GitHub; a note changed on two devices is merged, and nothing is ever lost.</p>
      {#if sync.info?.obsidian && !sync.info.configured}
        <p class="muted">Simple GitHub Sync is set up in this vault's Obsidian. Take its repository, token, device name and its record of the last sync, so this app goes on from where Obsidian was.</p>
        <button class="primary" onclick={fromObsidian} disabled={busy}>Use the settings from Obsidian</button>
      {/if}
      {#if draft}
        <p class="muted">Repository, as owner/name.</p>
        <input type="text" class="wide" bind:value={draft.repo} placeholder="tom/notes" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Repository" />
        <p class="muted">Branch.</p>
        <input type="text" class="wide" bind:value={draft.branch} placeholder="main" autocapitalize="off" spellcheck="false" aria-label="Branch" />
        <p class="muted">A GitHub token with “Contents: read and write” on that repository. It stays on this device.</p>
        <input type="password" class="wide" bind:value={token} placeholder={sync.info?.has_token ? "Saved (type a new one to replace it)" : "github_pat_…"} autocomplete="off" aria-label="Token" />
        <p class="muted">This device's name, shown on GitHub and on versions made when two devices changed the same note.</p>
        <input type="text" class="wide" bind:value={draft.device} placeholder={host.inApp ? "Laptop" : "Phone"} aria-label="This device's name" />
        <div class="row gap">
          <button class="primary" onclick={saveSync} disabled={busy}>Save</button>
          <button onclick={checkSync} disabled={busy || !repoOk}>Check</button>
        </div>
        {#if syncMsg}<p class:bad={syncBad}>{syncMsg}</p>{/if}
        <p class="muted">Auto sync: when the app opens, a few seconds after you stop typing, when you leave the app, and every 5 minutes. Off: only Sync now.</p>
        <div class="row">
          <button class="pill" aria-pressed={!draft.paused} onclick={() => setPaused(false)}>On</button>
          <button class="pill" aria-pressed={draft.paused} onclick={() => setPaused(true)}>Off</button>
        </div>
      {/if}
    
      <SyncMore />
    </div>
  </details>

  <details class="section" id="set-history" open={page === "history"}>
    <summary>History</summary>
    <div class="body">
      <p class="muted">Each time a note is saved, the text before is kept on this device for this long (fewer copies as they age).</p>
      <div class="row">
        {#each keeps as [v, label]}
          <button class="pill" aria-pressed={settings.keepDays === v} onclick={() => { set("keepDays", v); void host.keepDays(v); }}>{label}</button>
        {/each}
      </div>
    </div>
  </details>

</div>

{#if choosing}
  <FolderPicker title="Choose the vault folder" start={ws.root} onchoose={choose} oncancel={() => (choosing = false)} />
{/if}

<style>
  /* The list of sections: a card each, its icon on a tile in the section's colour (--sc0…5, per look in looks.css). */
  .sections {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 0 24px;
  }
  .seccard {
    height: auto;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 12px;
    text-align: left;
    white-space: normal;
    border-radius: var(--radius-card);
  }
  .seccard .stext {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }
  .seccard .stext .muted {
    font-size: 12.5px;
  }
  .seccard .chev {
    color: var(--muted);
    font-size: 18px;
  }
  .sico {
    flex: none;
    width: 36px;
    height: 36px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 10px;
    background: color-mix(in srgb, var(--h) 18%, transparent);
    color: var(--h);
  }
  .pagehead {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
    padding: 8px 0 4px;
  }
  .pagehead h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    font: 700 20px/1.2 var(--title-font);
  }
  .settings[data-page] :global(details.section) {
    border-bottom: 0;
  }
  .settings[data-page] :global(details.section > summary),
  .settings:not([data-page]) :global(details.section) {
    display: none;
  }
  .settings[data-page] :global(details.section:not([open])) {
    display: none;
  }
  .sub {
    margin: 14px 0 2px;
    font: 700 12px/1.2 var(--font);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--muted);
  }
  .pill.font {
    font-size: 15px;
    font-weight: 450;
  }
  .sample {
    margin-top: 8px;
    padding: 12px 14px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--raised, var(--panel));
  }
  .fontlabel {
    margin: 12px 0 4px;
  }
  .fontlabel strong {
    display: block;
    color: var(--text);
  }
  .sample-ui {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    margin-bottom: 8px;
    padding-bottom: 8px;
    border-bottom: 1px solid var(--line);
  }
  .sample .small {
    font: 400 12px var(--font);
  }
  .sample strong {
    display: block;
    font: 700 19px/1.2 var(--title-font);
    margin-bottom: 4px;
  }
  .sample p {
    margin: 0;
    line-height: 1.6;
    color: var(--text);
  }
  .looks {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(160px, 1fr));
    gap: 8px;
    margin-bottom: 6px;
  }
  .lookcard {
    height: auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 10px;
    text-align: left;
    white-space: normal;
  }
  .lookcard[aria-checked="true"] {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-soft);
  }
  .lsw {
    display: flex;
    gap: 4px;
    align-items: flex-end;
    width: 100%;
    height: 30px;
    padding: 5px;
    border-radius: 6px;
    border: 1px solid var(--line);
  }
  .lsw span:first-child {
    flex: 1;
    height: 100%;
    border-radius: 4px;
  }
  .lsw span:last-child {
    width: 18px;
    height: 18px;
    border-radius: 50%;
  }
  .small {
    font-size: 12px;
    line-height: 1.35;
  }
  .acc {
    width: 30px;
    min-width: 30px;
    height: 30px;
    padding: 0;
    border-radius: 50%;
    border: 2px solid transparent;
    box-shadow: inset 0 0 0 1px rgb(0 0 0 / 0.15);
  }
  .acc[aria-pressed="true"],
  .acc.on {
    border-color: var(--text);
  }
  .acc.custom {
    position: relative;
    display: inline-block;
    overflow: hidden;
    background: conic-gradient(red, yellow, lime, aqua, blue, magenta, red);
    cursor: pointer;
  }
  .acc.custom input {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
  }
  .settings {
    max-width: 640px;
    margin: 0 auto;
    padding: 8px 16px 48px;
  }
  p {
    margin: 10px 0 6px;
  }
  .folder {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    text-align: left;
  }
  .folder .mono {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    direction: rtl;
  }
  .wide {
    width: 100%;
  }
  .gap {
    margin-top: 10px;
  }
  .size {
    min-width: 28px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .tagkinds {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 12px;
  }
  .tk {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .tk .dot {
    width: 10px;
    height: 10px;
    border-radius: 50%;
    border: 1px solid var(--line);
    flex: none;
  }
  .tk .grow {
    flex: 1;
    min-width: 0;
  }
  .tk .small {
    font-size: 11px;
  }
</style>
