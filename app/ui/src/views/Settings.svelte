<script lang="ts">
  import { MARK_W, MARK_B } from "../kit/wbMark";
  // Settings: collapsible sections, each control explained in one plain sentence. These settings belong to this
  // device (the laptop and the phone can each have their own).
  import { host, type AppInfo } from "../host";
  import { settings, saveSettings, todayOrder, TODAY_BLOCKS, libraryOrder, LIBRARY_SECTIONS, type LineWidth, type Mode } from "../state/settings.svelte";
  import SortList from "../kit/SortList.svelte";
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
  import Parts from "./Parts.svelte";
  import { tick, untrack } from "svelte";
  import { icon } from "../kit/icon";
  import { works as W } from "@wb/core";
  import { works } from "../state/works.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { ui } from "../state/ui.svelte";
  import { links } from "../state/links.svelte";
  import FlowSettings from "./FlowSettings.svelte";
  import Toggle from "../kit/Toggle.svelte";
  import Menu from "../kit/Menu.svelte";
  import Dialog from "../kit/Dialog.svelte";
  import { pretty } from "../state/commands.svelte";
  let todayRow: string | null = $state(null);
  import { LOOKS, lookOf, prefsOf, fontFamily, myFonts, TEXT_OPTIONS, TEXT_WHERE } from "../kit/looks";
  import { scaleOf, stepScale } from "../kit/uiScale";
  import { addFontFile, addFontByName, removeFont, downloadFont, SUGGESTED } from "../kit/myFonts";
  import { iface } from "../state/interface.svelte";
  import { isPhone } from "../device";
  import { updates } from "../state/updates.svelte";

  let { info, at = null }: { info: AppInfo | null; at?: string | null } = $props();

  // Settings (0.23): a list of sections, each a card in its own colour; a section opens as its own page, so nothing
  // needs a long scroll. "at" opens one (⋯ › Shortcuts…, the cog in Files). Back (the header's or the phone's) returns
  // to the list: App.svelte's popstate closes the page first.
  // Five sections (0.24), each its own page with tabs, so a page is short: [tab id, label]. A tab's id is also its
  // panel's (#set-<id>), and the "at" of openSettings.
  const SECTIONS: { id: string; name: string; icon: string; hint: string; tabs: [string, string][] }[] = [
    { id: "general", name: "General", icon: "sliders-horizontal", hint: "Your name, language, the vault folder, the parts of the app", tabs: [["general", "App"], ["language", "Language"], ["parts", "Parts"]] },
    { id: "look", name: "Look", icon: "palette", hint: "Look and colours, text and size, bars, tags, File Organizer", tabs: [["look", "Look"], ["tags", "Tags"], ["files", "File Organizer"]] },
    { id: "writing", name: "Writing", icon: "pen-line", hint: "Editor, goals, versions", tabs: [["writing", "Editor"], ["goals", "Goals"], ["versions", "Versions"]] },
    { id: "works", name: "Views and works", icon: "folder-tree", hint: "Views, works, your flow, links", tabs: [["views", "Views"], ["works", "Works"], ["flow", "Flow"], ["links", "Links"]] },
    { id: "keys", name: "Buttons and keys", icon: "square-mouse-pointer", hint: "Toolbars, phone screens, shortcuts", tabs: [["buttons", "Buttons"], ["screens", "Screens"], ["shortcuts", "Shortcuts"]] },
    { id: "vault", name: "Sync", icon: "refresh-cw", hint: "Keep your devices the same", tabs: [["sync", "Sync"]] },
    // 0.47.0 (his ask): the app's details and its updates in a section of their own, last
    { id: "about", name: "About", icon: "info", hint: "This version, and updates", tabs: [["about", "About"]] },
  ];
  // Older names of sections, still asked for by openSettings (and the tests).
  const ALIAS: Record<string, string> = { history: "versions" };
  const sectionOf = (tabId: string) => SECTIONS.find((x) => x.id === tabId) ?? SECTIONS.find((x) => x.tabs.some(([t]) => t === tabId));
  const page = $derived(ui.settingsPage);
  const pageDef = $derived(SECTIONS.find((x) => x.id === page));
  const tab = $derived(pageDef && pageDef.tabs.some(([t]) => t === ui.settingsTab) ? ui.settingsTab : pageDef?.tabs[0][0]);
  // ── 0.29.3 (his ask): a search bar over the sections. Each entry: what it is called on its page, its tab, other words.
  const FIND: [string, string, string][] = [
    ["Look", "look", "lampada lamp study pagina printed page book schedario card catalogue index grafite pencil graphite taccuino notebook theme design style"],
    ["Light or dark", "look", "dark mode night evening theme"],
    ["Accent", "look", "colour color main"],
    ["Second accent", "look", "colour color numbers progress"],
    ["Bars", "look", "bottom bar tabs side by side one at a time layout views panels laptop desktop icons"],
    ["Panel tabs at once", "look", "how many panel tabs shown side panel right comments versions links story more number count"],
    ["Open item", "look", "tinted filled bold highlight bar"],
    ["Window buttons", "look", "close minimise laptop"],
    ["Flow for every story", "flow", "flow stages plan write edit submit publish planner pantser gardener snowflake default process"],
    ["Your own flows", "flow", "flow new custom stages order mine make define save"],
    ["Library sections", "works", "library order arrange rearrange sections hide show add remove note board inbox works shelves home"],
    ["Interface size", "text", "zoom ui bigger smaller scale buttons menus enlarge tiny small large"],
    ["Folders toolbar on the side", "buttons", "folders toolbar left right side vertical column new note new folder view thumb"],
    ["Menu text size", "text", "font size bigger smaller menus lists labels legible readable tiny small text ui"],
    ["Text size", "text", "font size bigger smaller writing"],
    ["Add a font", "text", "custom font file ttf otf woff installed my own fonts download google"],
    ["Your fonts", "text", "custom fonts remove"],
    ["Font", "text", "fonts typeface writing titles menus lists bold italic weight light"],
    ["Line width on a large screen", "text", "column width"],
    ["Notes show", "writing", "reading source live preview markdown"],
    ["Typewriter mode", "writing", "centre middle line"],
    ["Focus mode keeps bright", "writing", "focus dim paragraph sentence"],
    ["Spelling", "language", "spell check dictionary words"],
    ["Languages", "language", "italian english german"],
    ["Smart typography", "language", "quotes dashes ellipsis"],
    ["Quotes in Italian", "language", "guillemets"],
    ["Words a day", "goals", "goal target count"],
    ["Automatic versions", "versions", "history backup"],
    ["A break is", "versions", "pause minutes"],
    ["Export folder", "versions", "exports"],
    ["Every save is kept on this device for", "versions", "history days keep"],
    ["Poem mode in every note", "works", "poems syllables rhymes"],
    ["Underline names from the bible", "works", "characters bible"],
    ["Today and next", "works", "library today panel"],
    ["Update links when a note moves", "links", "rename move links"],
    ["Folder for pasted pictures", "links", "images attachments paste"],
    ["Tour of the app", "parts", "tour tutorial guide help show me around first start setup welcome introduction how to use"],
    ["Parts of the app", "parts", "names glossary help guide screenshots pictures top bar status line panels files views bar screen row header keyboard toolbar more menu what is called"],
    ["Your name", "general", "author comments"],
    ["Vault folder", "general", "folder vault location"],
    ["Notes open in a new tab", "general", "tabs tab browser firefox obsidian several notes at once multiple open keep"],
    ["Updates", "about", "update upgrade new version release apk install download github newest"],
    ["Finish updates by themselves", "general", "update reopen restart background display over other apps pop-up install prompt"],
    ["Tags", "tags", "tag colours colors palette genre"],
    ["File Organizer", "files", "folders notes rows indent grid list icons"],
    ["Views", "views", "views order served folders"],
    ["Buttons", "buttons", "toolbar keyboard header buttons"],
    ["Screens", "screens", "phone screens strip order"],
    ["Shortcuts", "shortcuts", "keys keyboard hotkeys"],
    ["Sync", "sync", "github nas device webdav backup"],
  ];
  let findText = $state("");
  const found = $derived.by(() => {
    const q = findText.trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    return FIND.filter(([label, , more]) => { const hay = `${label} ${more}`.toLowerCase(); return words.every((w) => hay.includes(w)); }).slice(0, 12);
  });
  const whereOf = (t: string) => { if (t === "text") return "Look › Text and size"; const sec = sectionOf(t); const tabName = sec?.tabs.find(([x]) => x === t)?.[1]; return sec ? (sec.tabs.length > 1 && tabName ? `${sec.name} › ${tabName}` : sec.name) : ""; };
  /** A result: its page and tab, then the setting itself, brought into view and marked for a moment. */
  async function goFound(label: string, t: string) {
    findText = "";
    openPage(t);
    await tick();
    await tick();
    const root = document.querySelector(".settings");
    const el = [...(root?.querySelectorAll<HTMLElement>(".lab, label, summary, h3, strong, .toggle, button") ?? [])].find((x) => x.textContent?.trim().toLowerCase().startsWith(label.toLowerCase()));
    if (!el) return;
    const d = el.closest("details");
    if (d && !d.open) d.open = true;
    el.scrollIntoView({ block: "center" });
    el.classList.add("found");
    setTimeout(() => el.classList.remove("found"), 1600);
  }
  /** Opens a section's page, on a tab when "id" names one. */
  function openPage(id: string) {
    // 0.33.0: Text is a section of the Look screen now, not a tab
    if (id === "text") {
      openPage("look");
      ui.settingsTab = "text";
      lookSec = "text";
      return;
    }
    id = ALIAS[id] ?? id;
    const sec = sectionOf(id);
    if (!sec) return;
    if (sec.id !== id) ui.settingsTab = id;
    else if (ui.settingsPage !== sec.id) ui.settingsTab = sec.tabs[0][0];
    if (ui.settingsPage === sec.id) return;
    if (!ui.settingsPage) history.pushState({ p: "settings-page" }, "");
    ui.settingsPage = sec.id;
    void tick().then(() => document.querySelector(".settings")?.scrollIntoView({ block: "start" }));
  }
  $effect(() => {
    const id = at;
    if (id) untrack(() => openPage(id)); // only when "at" changes, not when Back closes the page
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
  const writeFont = $derived(settings.lookPrefs?.[look.id]?.write ?? lookPrefs.write);
  let fontOpen: string | null = $state(null);
  let libRow: string | null = $state(null);
  // 0.33.0: the Look screen's sections, one open at a time; coming from Text (a search, Text tools) opens Text and size
  let lookSec: string = $state(ui.settingsTab === "text" ? "text" : "colours");
  $effect(() => { if (ui.settingsTab === "text") lookSec = "text"; });
  function secToggle(id: string, e: Event) {
    const open = (e.currentTarget as HTMLDetailsElement).open;
    if (open) lookSec = id;
    else if (lookSec === id) lookSec = "";
  }
  const fontOf = (id: string) => (id === "write" ? writeFont : lookPrefs[id]);
  function setLookPref(k: string, v: string) {
    settings.lookPrefs = { ...settings.lookPrefs, [look.id]: { ...prefsOf(look.id, settings.lookPrefs), [k]: v } };
    saveSettings();
  }
  // 0.30.0: each font's weight and italic, and fonts of his own
  const WEIGHTS: [number, string][] = [[0, "Its own"], [300, "Light"], [400, "Regular"], [500, "Medium"], [700, "Bold"]];
  function setFontStyle(slot: string, p: { w?: number; i?: boolean }) {
    const cur = settings.fontStyle?.[slot] ?? { w: 0, i: false };
    set("fontStyle", { ...settings.fontStyle, [slot]: { ...cur, ...p } });
  }
  let fontMenu: { x: number; y: number; slot: string } | null = $state(null);
  let askFont: string | null = $state(null);
  let fontName = $state("");
  let fontMsg = $state("");
  function addFontMenu(e: MouseEvent, slot: string) {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    fontMenu = fontMenu ? null : { x: r.left, y: r.bottom, slot };
  }
  function pickFontFile(slot: string) {
    const inp = document.createElement("input");
    inp.type = "file";
    inp.accept = ".ttf,.otf,.woff,.woff2,font/*";
    inp.onchange = async () => {
      const f = inp.files?.[0];
      if (!f) return;
      const id = await addFontFile(f);
      if (id) setLookPref(slot, id);
      fontMsg = id ? "" : "That file is not a font this device can read.";
    };
    inp.click();
  }
  let dlFont: string | null = $state(null);
  let dlBusy = $state("");
  async function download(name: string) {
    const slot = dlFont;
    dlBusy = name;
    fontMsg = "";
    const r = await downloadFont(name);
    dlBusy = "";
    if ("error" in r) {
      fontMsg = r.error;
      return;
    }
    if (slot) setLookPref(slot, r.id);
    dlFont = null;
    fontName = "";
  }
  function addNamedFont() {
    const id = addFontByName(fontName);
    if (id && askFont) setLookPref(askFont, id);
    askFont = null;
    fontName = "";
  }
  function resetLook() {
    const { [look.id]: _, ...rest } = settings.lookPrefs;
    settings.lookPrefs = rest;
    saveSettings();
  }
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
  // Device sync (Phase 10): the storage folder on his NAS, encrypted with a sync password. GitHub stays as it was
  // until he switches.
  let dev = $state({ address: "", user: "", nas: "", pass: "" });
  let devLoaded = false;
  $effect(() => {
    if (sync.info && !devLoaded) {
      devLoaded = true;
      dev = { address: sync.info.device.address, user: sync.info.device.user, nas: "", pass: "" };
    }
  });
  const usingDevice = $derived(!!sync.info?.device.on);
  let showDevice = $state<boolean | null>(null);
  const deviceTab = $derived(showDevice ?? usingDevice);
  function devInput(on: boolean) {
    return { on, address: dev.address.trim(), user: dev.user.trim(), nas_password: dev.nas || null, sync_password: dev.pass || null, device: draft?.device ?? null };
  }
  async function saveDevice(on = usingDevice) {
    busy = true;
    try {
      sync.info = await host.deviceSet(devInput(on));
      dev.nas = "";
      dev.pass = "";
      tell(on ? (sync.configured ? "Saved. This device now syncs with the storage folder." : "Saved. Add the address and the sync password to start.") : "Saved.");
    } catch (e) {
      tell(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function checkDevice() {
    busy = true;
    try {
      tell(await host.deviceCheck(devInput(true)));
    } catch (e) {
      tell(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function switchTo(on: boolean) {
    await saveDevice(on);
    if (on && sync.configured) void sync.run();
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
    <label class="wbfind sfind">
      <span use:icon={["search", 18]}></span>
      <input type="search" placeholder="Search settings" aria-label="Search settings" bind:value={findText} onkeydown={(e) => { if (e.key === "Enter" && found[0]) void goFound(found[0][0], found[0][1]); }} />
      {#if findText}<button class="wbclear" onclick={() => (findText = "")} aria-label="Clear"><span use:icon={["x", 16]}></span></button>{/if}
    </label>
    {#if findText.trim()}
      <div class="sfound" role="list" aria-label="Settings found">
        {#each found as [label, t] (label)}
          <button class="wbres sfrow" role="listitem" onclick={() => void goFound(label, t)}>
            <span class="wbico" use:icon={[sectionOf(t)?.icon ?? "settings", 18]}></span>
            <span class="wbtxt"><span class="wbt">{label}</span><span class="wbm">{whereOf(t)}</span></span>
            <span class="wbico" use:icon={["chevron-right", 16]}></span>
          </button>
        {:else}
          <p class="muted">Nothing called that. Try another word.</p>
        {/each}
      </div>
    {:else}
    <nav class="sections" aria-label="Settings">
      {#each SECTIONS as x (x.id)}
        <button class="seccard" data-id={x.id} onclick={() => openPage(x.id)}>
          <span class="sico" use:icon={[x.icon, 20]}></span>
          <span class="stext"><strong>{x.name}</strong><span class="muted">{x.hint}</span></span>
          <span class="chev" aria-hidden="true">›</span>
        </button>
      {/each}
    </nav>
    {/if}
  {:else}
    <div class="pagehead">
      <button class="ghost back" onclick={() => history.back()} aria-label="All settings" title="All settings"><span use:icon={["chevron-left", 22]}></span></button>
      <h2>{pageDef.name}</h2>
    </div>
    {#if pageDef.tabs.length > 1}
      <div class="stabs" role="tablist" aria-label={pageDef.name}>
        {#each pageDef.tabs as [id, label] (id)}
          <button class="stab" role="tab" aria-selected={tab === id} onclick={() => (ui.settingsTab = id)}>{label}</button>
        {/each}
      </div>
    {/if}
  {/if}

  {#if tab === "look" && page === "look"}
    <!-- 0.33.0 (his ask: pick a look, then change everything about it on the same screen, each setting showing what it
         changes): the looks on top, then the chosen one's sections, one open at a time, each with a small picture -->
    <section class="spanel" id="set-look">
      <div class="looks" role="radiogroup" aria-label="Look">
        {#each LOOKS as l (l.id)}
          <button class="lookcard" role="radio" aria-checked={settings.look === l.id} onclick={() => set("look", l.id)}>
            <span class="lsw" style="background:{l.swatch[0]}"><span style="background:{l.swatch[1]}"></span><span style="background:{l.swatch[2]}"></span></span>
            <strong>{l.name}</strong>
          </button>
        {/each}
      </div>
      <p class="muted small lpitch">{look.pitch}</p>

      <div class="csecs">
      <!-- Colours -->
      <details class="csec" open={lookSec === "colours"} ontoggle={(e) => secToggle("colours", e)}>
        <summary>
          <span class="ftext"><strong>Colours</strong><span class="muted">Light or dark, the accent for what you press, the second one for numbers</span></span>
          <span class="cpic" aria-hidden="true"><i style="background:var(--paper)"></i><i style="background:var(--accent)"></i><i style="background:var(--accent-2)"></i></span>
        </summary>
        <div class="cbody">
          {#each layoutOptions.filter((o) => o.id === "mode") as o (o.id)}
            <p class="lab">{o.label}</p>
            <div class="row">
              {#each o.choices as [v, label] (v)}
                <button class="pill pic" aria-pressed={lookPrefs[o.id] === v} onclick={() => setLookPref(o.id, v)}><span class="mode m-{v}" style="--l:{look.swatch[0]}" aria-hidden="true"></span>{label}</button>
              {/each}
            </div>
          {/each}
          <p class="lab">Accent <span class="muted">· buttons, the open item, links</span></p>
          <div class="row">
            {#each look.accents as c (c)}
              <button class="acc" style="background:{c}" aria-pressed={lookPrefs.accent.toLowerCase() === c} aria-label="Accent {c}" onclick={() => setLookPref("accent", c)}></button>
            {/each}
            <label class="anycol" class:on={!look.accents.includes(lookPrefs.accent.toLowerCase())}>
              More colours<input type="color" value={lookPrefs.accent} oninput={(e) => setLookPref("accent", e.currentTarget.value)} aria-label="Any accent colour" />
            </label>
          </div>
          <p class="lab">Second accent <span class="muted">· numbers, progress, counts</span></p>
          <div class="row">
            <button class="acc none" aria-pressed={lookPrefs.accent2 === "none"} aria-label="No second accent" title="None: plain text colours" onclick={() => setLookPref("accent2", "none")}><span use:icon={["ban", 16]}></span></button>
            {#each look.secondaries as c (c)}
              <button class="acc" style="background:{c}" aria-pressed={lookPrefs.accent2.toLowerCase() === c} aria-label="Second accent {c}" onclick={() => setLookPref("accent2", c)}></button>
            {/each}
            <label class="anycol" class:on={lookPrefs.accent2 !== "none" && !look.secondaries.includes(lookPrefs.accent2.toLowerCase())}>
              More colours<input type="color" value={lookPrefs.accent2 === "none" ? "#888888" : lookPrefs.accent2} oninput={(e) => setLookPref("accent2", e.currentTarget.value)} aria-label="Any second accent colour" />
            </label>
          </div>
          <div class="cdemo" aria-hidden="true"><span class="cbtn">New work…</span><span class="cnum">640</span><span class="muted small">words today</span><span class="cprog"><i></i></span></div>
        </div>
      </details>

      <!-- Text: fonts and sizes -->
      <details class="csec" id="set-text" open={lookSec === "text"} ontoggle={(e) => secToggle("text", e)}>
        <summary>
          <span class="ftext"><strong>Text and size</strong><span class="muted">Fonts, bold and italic, the size of the interface and of your writing</span></span>
          <span class="cpic aa" aria-hidden="true"><b style="font-family:{fontFamily(fontOf('headline'))}">A</b><b style="font-family:{fontFamily(fontOf('write'))}">a</b></span>
        </summary>
        <div class="cbody">
          <div class="sample" aria-label="The three fonts">
            <span class="sample-ui" style="font-family:{fontFamily(fontOf('ui'))}"><span use:icon={"folder"}></span> Racconti › Il faro <span class="muted">· Menus and lists</span></span>
            <strong style="font-family:{fontFamily(fontOf('headline'))}">The river at night <span class="muted small">· Titles</span></strong>
            <p style="font-family:{fontFamily(fontOf('write'))};font-size:{settings.textSize}px">She kept the letters in a tin box, under the stairs, where the damp could not reach them — or so she thought.</p>
          </div>
          <div class="fontlist">
            {#each textOptions as o (o.id)}
              {@const st = settings.fontStyle?.[o.id]}
              <button class="fontrow" aria-expanded={fontOpen === o.id} onclick={() => (fontOpen = fontOpen === o.id ? null : o.id)}>
                <span class="ftext"><strong>{o.label}</strong><span class="muted">{TEXT_WHERE[o.id]}</span></span>
                <span class="fnow" style="font-family:{fontFamily(fontOf(o.id))};{st?.w ? `font-weight:${st.w};` : ''}{st?.i ? 'font-style:italic' : ''}">{[...o.choices, ...myFonts()].find(([v]) => v === fontOf(o.id))?.[1] ?? "Font"}</span>
                <span class="fchev" use:icon={[fontOpen === o.id ? "chevron-up" : "chevron-down", 16]}></span>
              </button>
              {#if fontOpen === o.id}
                <div class="fbody">
                  <div class="row fonts" role="radiogroup" aria-label={o.label}>
                    {#each [...o.choices, ...myFonts()] as [v, label] (v)}
                      <button class="pill font" role="radio" aria-checked={fontOf(o.id) === v} style="font-family:{fontFamily(v)}" onclick={() => setLookPref(o.id, v)}>{label}</button>
                    {/each}
                    <button class="pill font addf" onclick={(e) => addFontMenu(e, o.id)}><span use:icon={["plus", 14]}></span> Add a font</button>
                    <button class="pill font addf" onclick={() => ((dlFont = o.id), (fontName = ""), (fontMsg = ""))}><span use:icon={["download", 14]}></span> Download</button>
                  </div>
                  <div class="row" role="radiogroup" aria-label="{o.label}: weight">
                    {#each WEIGHTS as [w, label] (w)}
                      <button class="pill" role="radio" aria-checked={(st?.w ?? 0) === w} style={w ? `font-weight:${w}` : ""} onclick={() => setFontStyle(o.id, { w })}>{label}</button>
                    {/each}
                  </div>
                  <Toggle label="Italic" checked={!!st?.i} onchange={(v) => setFontStyle(o.id, { i: v })} />
                </div>
              {/if}
            {/each}
          </div>
          {#if fontMsg}<p class="small bad">{fontMsg}</p>{/if}
          <!-- 0.30.0 (his ask): the interface's own size, not only the writing's -->
          <p class="lab">Interface size <span class="muted">· buttons, menus, lists{isPhone ? "" : ", the whole window"}</span></p>
          <div class="row">
            <button class="pill" aria-pressed={settings.uiScale === 0} onclick={() => set("uiScale", 0)}>Auto</button>
            <button onclick={() => set("uiScale", stepScale(scaleOf(settings.uiScale, isPhone), -1))} aria-label="Smaller interface">A−</button>
            <span class="size">{Math.round(scaleOf(settings.uiScale, isPhone) * 100)}%</span>
            <button onclick={() => set("uiScale", stepScale(scaleOf(settings.uiScale, isPhone), 1))} aria-label="Larger interface">A+</button>
          </div>
          <p class="muted small hint">{settings.uiScale === 0 ? (isPhone ? "Auto: 100% on a phone, a little bigger on a tablet." : "Auto: grows with the window on a large screen.") : "Auto fits it to the screen again."} {isPhone ? "" : `${pretty("Mod+=")} and ${pretty("Mod+-")} change it too.`}</p>
          <!-- 0.45.0 (his note: Obsidian's text is bigger, UI and notes): the text of menus and lists on its own -->
          <p class="lab">Menu text size <span class="muted">· menus, lists, labels</span></p>
          <div class="row">
            <button onclick={() => set("menuText", Math.max(85, (settings.menuText || 110) - 5))} aria-label="Smaller menu text">A−</button>
            <span class="size">{settings.menuText || 110}%</span>
            <button onclick={() => set("menuText", Math.min(150, (settings.menuText || 110) + 5))} aria-label="Larger menu text">A+</button>
            {#if (settings.menuText || 110) !== 110}<button class="pill" onclick={() => set("menuText", 110)}>Usual</button>{/if}
          </div>
          <p class="lab">Text size <span class="muted">· your writing</span></p>
          <div class="row">
            <button onclick={() => set("textSize", Math.max(13, settings.textSize - 1))} aria-label="Smaller text">A−</button>
            <span class="size">{settings.textSize}</span>
            <button onclick={() => set("textSize", Math.min(28, settings.textSize + 1))} aria-label="Larger text">A+</button>
          </div>
          {#if !isPhone}
            <p class="lab">Line width on a large screen <span class="muted">· how wide the writing runs</span></p>
            <div class="row">
              {#each widths as [v, label]}
                <button class="pill pic" aria-pressed={settings.lineWidth === v} onclick={() => set("lineWidth", v)}><span class="lw lw-{v}" aria-hidden="true"><i></i></span>{label}</button>
              {/each}
            </div>
          {/if}
          {#if iface.data.fonts.length}
            <details class="more">
              <summary>Your fonts</summary>
              {#each iface.data.fonts as f (f.id)}
                <div class="row myfont"><span class="grow" style="font-family:{fontFamily(f.id)}">{f.name}</span><span class="muted small">{f.file || f.files?.length ? "on every device" : "installed on this device"}</span><button class="small ghost" onclick={() => removeFont(f.id)}>Remove</button></div>
              {/each}
            </details>
          {/if}
        </div>
      </details>

      <!-- Bars -->
      <details class="csec" open={lookSec === "bars"} ontoggle={(e) => secToggle("bars", e)}>
        <summary>
          <span class="ftext"><strong>Bars</strong><span class="muted">The screen row, views bar, panel bar and keyboard toolbar</span></span>
          <span class="cpic bpic" class:one={(settings.barLayout ?? "tabs") === "one"} class:filled={settings.bars === "bold"} aria-hidden="true"><i class="on"></i><i></i><i></i></span>
        </summary>
        <div class="cbody">
          <!-- 0.29.3 (his ask: where do I switch?): the bars' layout and colour, for every bar at once -->
          <p class="lab">Bars <span class="muted">· views and panels, on the phone and the laptop</span></p>
          <div class="pics" role="radiogroup" aria-label="Bars">
            {#each [["tabs", "Side by side", "All the items in a row"], ["one", "One at a time", "One big button; the rest in a sheet"]] as [v, label, what] (v)}
              <button class="picopt" role="radio" aria-checked={(settings.barLayout ?? "tabs") === v} onclick={() => set("barLayout", v as "tabs")}>
                <span class="bdemo" class:one={v === "one"} class:filled={settings.bars === "bold"} aria-hidden="true">{#if v === "one"}<i class="on">Folders ⌃</i>{:else}<i>Library</i><i class="on">Folders</i><i>Note</i>{/if}</span>
                <strong>{label}</strong><span class="muted small">{what}</span>
              </button>
            {/each}
          </div>
          {#if (settings.barLayout ?? "tabs") === "tabs"}
            <!-- 0.36.2 (his ask: where can I change how many are shown at once?) -->
            <p class="lab">Panel tabs at once <span class="muted">· the side panel's tabs; the rest under More. Hold one and drag to change the order</span></p>
            <div class="row" role="radiogroup" aria-label="Panel tabs at once">
              {#each [[0, "As many as fit"], [3, "3"], [4, "4"], [5, "5"], [6, "6"]] as [v, label] (v)}
                <button class="pill" role="radio" aria-checked={(settings.panelTabs ?? 0) === v} onclick={() => set("panelTabs", v as number)}>{label}</button>
              {/each}
            </div>
          {/if}
          <p class="lab">Open item <span class="muted">· in every bar, top and bottom</span></p>
          <div class="pics" role="radiogroup" aria-label="Open item">
            {#each [["quiet", "Tinted", "A soft wash of the accent"], ["bold", "Filled", "Solid accent, paper-coloured text"]] as [v, label, what] (v)}
              <button class="picopt" role="radio" aria-checked={(settings.bars ?? "quiet") === v} onclick={() => set("bars", v as "quiet")}>
                <span class="bdemo" class:filled={v === "bold"} aria-hidden="true"><i>Library</i><i class="on">Folders</i><i>Note</i></span>
                <strong>{label}</strong><span class="muted small">{what}</span>
              </button>
            {/each}
          </div>
          {#if host.inApp && !isPhone}
            <p class="lab">Window buttons</p>
            <div class="row" role="radiogroup" aria-label="Window buttons">
              {#each [["system", "The system's"], ["left", "On the left"], ["right", "On the right"]] as [v, label] (v)}
                <button class="pill" role="radio" aria-checked={settings.windowButtons === v} onclick={() => set("windowButtons", v as "system")}>{label}</button>
              {/each}
            </div>
          {/if}
        </div>
      </details>

      <!-- The look's own settings -->
      {#if layoutOptions.some((o) => o.id !== "mode")}
        <details class="csec more" open={lookSec === "own"} ontoggle={(e) => secToggle("own", e)}>
          <summary>
            <span class="ftext"><strong>More of {look.name}</strong><span class="muted">{layoutOptions.filter((o) => o.id !== "mode").map((o) => o.label).join(", ")}</span></span>
            <span class="cpic" aria-hidden="true"><i style="background:{look.swatch[0]}"></i><i style="background:{look.swatch[1]}"></i><i style="background:{look.swatch[2]}"></i></span>
          </summary>
          <div class="cbody">
            {#each layoutOptions.filter((o) => o.id !== "mode") as o (o.id)}
              <p class="lab">{o.label}{#if o.hint}<span class="muted"> · {o.hint}</span>{/if}</p>
              <div class="row">
                {#each o.choices as [v, label] (v)}
                  <button class="pill" aria-pressed={lookPrefs[o.id] === v} onclick={() => setLookPref(o.id, v)}>{label}</button>
                {/each}
              </div>
            {/each}
          </div>
        </details>
      {/if}
      </div>
      <div class="row gap"><button class="ghost" onclick={resetLook}>Back to {look.name}'s own settings</button></div>
    </section>
  {:else if tab === "writing" && page === "writing"}
    <section class="spanel" id="set-writing">
      <p class="lab">Notes show</p>
      <div class="row">
        {#each modes as [v, label]}
          <button class="pill" aria-pressed={settings.mode === v} onclick={() => set("mode", v)}>{label}</button>
        {/each}
      </div>
      <Toggle label="Typewriter mode" hint="The line you write stays in the middle" checked={settings.typewriter} onchange={(v) => set("typewriter", v)} />
      <details class="more">
        <summary>More</summary>
        <p class="lab">Focus mode keeps bright</p>
        <div class="row">
          {#each dims as [v, label]}
            <button class="pill" aria-pressed={settings.focusDim === v} onclick={() => set("focusDim", v)}>{label}</button>
          {/each}
        </div>
      </details>
    </section>
  {:else if tab === "language" && page === "general"}
    <section class="spanel" id="set-language">
      <Toggle label="Spelling" hint="Unknown words get a wavy line" checked={settings.spelling} onchange={(v) => setSpelling(v)} />
      <p class="lab">Languages</p>
      <div class="row">
        {#each LANGUAGES as l}
          <button class="pill" aria-pressed={settings.languages.includes(l.code)} onclick={() => toggleLang(l.code)}>{l.name}</button>
        {/each}
      </div>
      <Toggle label="Smart typography" hint="Real quotes, -- makes —, ... makes …" checked={settings.typography} onchange={(v) => set("typography", v)} />
      <details class="more">
        <summary>More</summary>
        <p class="lab">Quotes in Italian</p>
        <div class="row">
          <button class="pill" aria-pressed={settings.quotesIt === "guillemets"} onclick={() => set("quotesIt", "guillemets")}>« »</button>
          <button class="pill" aria-pressed={settings.quotesIt === "curly"} onclick={() => set("quotesIt", "curly")}>“ ”</button>
        </div>
      </details>
    </section>
  {:else if tab === "goals" && page === "writing"}
    <section class="spanel" id="set-goals">
      <p class="lab">Words a day (0: no goal)</p>
      <input type="number" min="0" step="100" value={settings.dailyGoal} onchange={(e) => set("dailyGoal", Math.max(0, Number((e.currentTarget as HTMLInputElement).value) || 0))} aria-label="Daily word goal" />
    </section>
  {:else if tab === "versions" && page === "writing"}
    <section class="spanel" id="set-versions">
      <Toggle label="Automatic versions" hint="Kept when you come back after a break" checked={settings.autoVersions} onchange={(v) => set("autoVersions", v)} />
      <details class="more">
        <summary>More</summary>
      {#if settings.autoVersions}
        <p class="lab">A break is</p>
        <div class="row">
          {#each [[1, "an hour"], [6, "6 hours"], [24, "a day"], [72, "3 days"], [168, "a week"]] as [h, label] (h)}
            <button class="pill" aria-pressed={settings.autoGapHours === h} onclick={() => set("autoGapHours", h as number)}>{label}</button>
          {/each}
        </div>
      {/if}
      <p class="lab">Export folder</p>
      <input type="text" value={settings.exportFolder} onchange={(e) => set("exportFolder", (e.currentTarget as HTMLInputElement).value.trim().replace(/^\/+|\/+$/g, "") || "Exports")} aria-label="Export folder" />
      <p class="lab">Every save is kept on this device for</p>
      <div class="row">
        {#each keeps as [v, label]}
          <button class="pill" aria-pressed={settings.keepDays === v} onclick={() => { set("keepDays", v); void host.keepDays(v); }}>{label}</button>
        {/each}
      </div>
      </details>
    </section>
  {:else if tab === "tags" && page === "look"}
    <section class="spanel" id="set-tags"><FilesSettings part="tags" /></section>
  {:else if tab === "files" && page === "look"}
    <section class="spanel" id="set-files"><FilesSettings part="list" /></section>
  {:else if tab === "views" && page === "works"}
    <section class="spanel" id="set-views"><FilesSettings part="views" /></section>
  {:else if tab === "works" && page === "works"}
    <section class="spanel" id="set-works">
      <Toggle label="Poem mode in every note" hint="Otherwise only in poems" checked={settings.poemMode} onchange={(v) => set("poemMode", v)} />
      <Toggle label="Underline names from the bible" checked={settings.markNames} onchange={(v) => set("markNames", v)} />
      <!-- 0.34.0 (his ask): the Library's sections, in his order, shown or taken away; also by long-pressing a title -->
      <h3 class="sub">Library</h3>
      <p class="muted small">Its sections, top to bottom. Drag to reorder (or long-press a title in the Library and drag it there); tap to take one away or bring it back.{isPhone ? "" : " Inbox, This week and Everything else are the phone's; on the laptop they are in the right column."}</p>
      <SortList label="Library sections" ids={libraryOrder()} name={(id) => LIBRARY_SECTIONS.find((b) => b.id === id)?.name ?? id} ico={(id) => LIBRARY_SECTIONS.find((b) => b.id === id)?.icon ?? ""}
        dim={(id) => settings.libraryHidden.includes(id)} note={(id) => (settings.libraryHidden.includes(id) ? "Taken away" : LIBRARY_SECTIONS.find((b) => b.id === id)?.phone && !isPhone ? "Phone" : "")}
        bind:open={libRow} onmove={(id, to) => { const o = libraryOrder().filter((x) => x !== id); o.splice(to, 0, id); settings.libraryOrder = o; saveSettings(); }}>
        {#snippet edit(id)}
          <Toggle label="In the Library" checked={!settings.libraryHidden.includes(id)} onchange={(v) => { settings.libraryHidden = v ? settings.libraryHidden.filter((x) => x !== id) : [...settings.libraryHidden, id]; saveSettings(); }} />
        {/snippet}
      </SortList>
      <!-- 0.28.0 (his ask): what the Library's right column shows, and in what order -->
      <h3 class="sub">Today and next</h3>
      <p class="muted small">The Library's right column, and its panel beside a note. Drag to reorder; tap to hide or show.</p>
      <SortList label="Today and next" ids={todayOrder()} name={(id) => TODAY_BLOCKS.find((b) => b.id === id)?.name ?? id} ico={(id) => TODAY_BLOCKS.find((b) => b.id === id)?.icon ?? ""}
        dim={(id) => settings.todayHidden.includes(id)} note={(id) => (settings.todayHidden.includes(id) ? "Hidden" : "")}
        bind:open={todayRow} onmove={(id, to) => { const o = todayOrder().filter((x) => x !== id); o.splice(to, 0, id); settings.todayOrder = o; saveSettings(); }}>
        {#snippet edit(id)}
          <Toggle label="Shown" checked={!settings.todayHidden.includes(id)} onchange={(v) => { settings.todayHidden = v ? settings.todayHidden.filter((x) => x !== id) : [...settings.todayHidden, id]; saveSettings(); }} />
        {/snippet}
      </SortList>
      <details class="more">
        <summary>More</summary>
        <Toggle label="A novel's versions keep only changed chapters" hint="Smaller, but Obsidian's Story Planner can't read them" checked={settings.storyChangedOnly} onchange={(v) => set("storyChangedOnly", v)} />
      </details>
    </section>
  {:else if tab === "flow" && page === "works"}
    <section class="spanel" id="set-flow"><FlowSettings /></section>
  {:else if tab === "links" && page === "works"}
    <section class="spanel" id="set-links">
      <Toggle label="Update links when a note moves" checked={settings.updateLinks} onchange={(v) => set("updateLinks", v)} />
      <details class="more">
        <summary>More</summary>
      <p class="lab">Folder for pasted pictures</p>
      <input type="text" value={settings.attachments} onchange={(e) => set("attachments", (e.currentTarget as HTMLInputElement).value.trim().replace(/^\/+|\/+$/g, ""))} aria-label="Folder for pasted pictures" placeholder="Beside the note" />
      <p class="muted small">The index of your notes for search and links. {indexText}</p>
      <div class="row">
        <button class="ghost" onclick={rebuild} disabled={rebuilding}>{rebuilding ? "Building…" : "Build the index again"}</button>
        <button class="ghost" onclick={() => (ui.tagMove = true)} disabled={!organizer.store}>Turn #tags into tags…</button>
      </div>
      </details>
    </section>
  {:else if tab === "buttons" && page === "keys"}
    <section class="spanel" id="set-buttons"><ButtonsSettings /></section>
  {:else if tab === "screens" && page === "keys"}
    <section class="spanel" id="set-screens"><ButtonsSettings part="screens" /></section>
  {:else if tab === "shortcuts" && page === "keys"}
    <section class="spanel" id="set-shortcuts">
      <p class="muted">Every command and its shortcut. The same commands are in ⋯ › Search commands… (Ctrl+K, ⌘K on a Mac).</p>
      <Shortcuts />
    </section>
  {:else if tab === "sync" && page === "vault"}
    <section class="spanel" id="set-sync">
      <div class="row" role="group" aria-label="Sync through">
        <button class="pill" aria-pressed={!deviceTab} onclick={() => (showDevice = false)}>GitHub{usingDevice ? "" : " · in use"}</button>
        <button class="pill" aria-pressed={deviceTab} onclick={() => (showDevice = true)}>Your NAS{usingDevice ? " · in use" : ""}</button>
      </div>
      {#if deviceTab}
        <p class="muted">Keeps this vault the same on your devices through a folder on your NAS (WebDAV). Everything is encrypted on this device with your sync password before it leaves. A note changed on two devices is merged, deleted files go to the trash, and nothing is lost.</p>
        <p class="muted">The folder's address. On your UGREEN NAS: turn on Control Panel › File Service › WebDAV, then use the NAS's Tailscale address, port 5005 and the shared folder, for example http://100.64.0.5:5005/WritersBlock.</p>
        <input type="text" inputmode="url" class="wide" bind:value={dev.address} placeholder="http://100.64.0.5:5005/WritersBlock" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="Storage folder address" />
        <p class="muted">The NAS user and password (a user that can only open that folder).</p>
        <input type="text" class="wide" bind:value={dev.user} placeholder="NAS user" autocapitalize="off" autocomplete="off" spellcheck="false" aria-label="NAS user" />
        <input type="password" class="wide" bind:value={dev.nas} placeholder={sync.info?.device.has_nas_password ? "Saved (type a new one to replace it)" : "NAS password"} autocomplete="off" aria-label="NAS password" />
        <p class="muted">Sync password: the same on every device. Without it nobody can read what is on the NAS, and it can't be recovered, so keep it somewhere safe.</p>
        <input type="password" class="wide" bind:value={dev.pass} placeholder={sync.info?.device.has_sync_password ? "Saved (type a new one to replace it)" : "Sync password"} autocomplete="off" aria-label="Sync password" />
        {#if draft}
          <p class="muted">This device's name, shown on versions made when two devices changed the same note.</p>
          <input type="text" class="wide" bind:value={draft.device} placeholder={host.inApp ? "Laptop" : "Phone"} aria-label="This device's name" />
        {/if}
        <div class="row gap">
          <button onclick={() => saveDevice()} disabled={busy}>Save</button>
          <button onclick={checkDevice} disabled={busy || !dev.address.trim()}>Check</button>
          {#if usingDevice}
            <button onclick={() => switchTo(false)} disabled={busy}>Go back to GitHub</button>
          {:else}
            <button class="primary" onclick={() => switchTo(true)} disabled={busy || !dev.address.trim() || (!dev.pass && !sync.info?.device.has_sync_password)}>Switch to device sync</button>
          {/if}
        </div>
        {#if syncMsg}<p class:bad={syncBad}>{syncMsg}</p>{/if}
        {#if !usingDevice}<p class="muted">Before you switch: sync this device with GitHub one last time, so every device starts from the same notes.</p>{/if}
        {#if usingDevice && draft}
          <p class="muted">Auto sync: when the app opens, a few seconds after you stop typing, when you leave the app, and every 5 minutes. Off: only Sync now.</p>
          <div class="row">
            <button class="pill" aria-pressed={!draft.paused} onclick={() => setPaused(false)}>On</button>
            <button class="pill" aria-pressed={draft.paused} onclick={() => setPaused(true)}>Off</button>
          </div>
        {/if}
      {:else}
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
      {/if}
    
      <SyncMore />
    </section>
  {:else if tab === "parts" && page === "general"}
    <section class="spanel" id="set-parts">
      <button class="tourbtn" onclick={() => ui.wantTour++}><span use:icon={["signpost", 16]}></span> Take the tour of the app</button>
      <Parts />
    </section>
  {:else if tab === "general" && page === "general"}
    <section class="spanel" id="set-general">
      <p class="lab">Your name <span class="muted">on comments and versions</span></p>
      <input type="text" value={settings.author} onchange={(e) => set("author", (e.currentTarget as HTMLInputElement).value.trim())} aria-label="Your name" placeholder="Your name" />
      <p class="lab">Vault folder</p>
      <button class="folder" onclick={() => (choosing = true)} aria-label="Vault folder: tap to choose another">
        <span class="mono">{"‎" + ws.root + "‎"}</span><span class="muted">Change</span>
      </button>
      <Toggle label="Notes open in a new tab" hint="Off: a note you open takes the place of the one shown" checked={settings.newTabs} onchange={(v) => set("newTabs", v)} />
      <details class="more">
        <summary>More</summary>
        <p class="muted small">The list opens from what this device saw last time, then checks the vault for changes.</p>
        <button onclick={() => ws.refresh()} disabled={ws.checking}>{ws.checking ? "Checking…" : "Check for changes now"}</button>
      </details>
    </section>
  {:else if tab === "about" && page === "about"}
    <section class="spanel" id="set-about">
      <div class="about">
        <span class="aw" aria-hidden="true"><svg viewBox="255 370 530 325"><path d={MARK_W} fill="var(--accent-ink, var(--accent))" /><path d={MARK_B} fill="var(--text)" /></svg></span>
        <div><strong>Writer’s Block</strong><p class="muted">Version {info?.version ?? ""} · {info?.os ?? ""} {info?.arch ?? ""}</p></div>
      </div>
      <p class="lab">Updates</p>
      <div class="upd">
        {#if updates.phase === "found" || updates.phase === "error" && updates.release}
          <button class="primary" onclick={() => void updates.install()}><span use:icon={["download", 16]}></span> {updates.inApp ? `Update to ${updates.release?.version}` : `Download ${updates.release?.version}`}</button>
        {:else}
          <button onclick={() => void updates.check()} disabled={!host.inApp || ["checking", "download", "ready", "installing", "confirm", "permission"].includes(updates.phase)}><span use:icon={["refresh-cw", 16]}></span> Check for updates</button>
        {/if}
        {#if updates.status}<p class="muted small" role="status">{updates.status}</p>{/if}
        {#if updates.phase === "download" && updates.total > 0}<progress max={updates.total} value={updates.got}></progress>{/if}
        {#if updates.stoppable}<button class="ghost" onclick={() => void updates.cancel()}><span use:icon={["x", 16]}></span> Stop the update</button>{/if}
      </div>
      <Toggle label="Look for updates" hint="When the app opens, on GitHub" checked={settings.updateCheck} onchange={(v) => set("updateCheck", v)} />
      {#if updates.reopen !== null}
        {#key updates.reopen}<Toggle label="Finish updates by themselves" hint="Android asks to install even in another app, and the app opens again after. Uses Android's “Display over other apps”." checked={!!updates.reopen} onchange={() => updates.askReopen()} />{/key}
      {/if}
    </section>
  {/if}
</div>

{#if choosing}
  <FolderPicker title="Choose the vault folder" start={ws.root} onchoose={choose} oncancel={() => (choosing = false)} />
{/if}

{#if fontMenu}
  {@const slot = fontMenu.slot}
  <Menu title="Add a font" x={fontMenu.x} y={fontMenu.y} onclose={() => (fontMenu = null)} items={[
    { label: "Download a font…", icon: "download", run: () => ((dlFont = slot), (fontName = ""), (fontMsg = "")) },
    { label: "A font file (.ttf, .otf, .woff2)…", icon: "file-plus", run: () => pickFontFile(slot) },
    { label: "A font installed on this device…", icon: "type", run: () => ((askFont = slot), (fontName = "")) },
  ]} />
{/if}
{#if dlFont}
  <Dialog title="Download a font" sub="Free fonts from Google Fonts. Tap one, or type any name from fonts.google.com. It goes to every device with the vault." onclose={() => (dlFont = null)}>
    <div class="dlsug">
      {#each SUGGESTED.filter((n) => !iface.data.fonts.some((f) => f.name === n)) as n (n)}
        <button class="pill" disabled={!!dlBusy} onclick={() => void download(n)}><span use:icon={[dlBusy === n ? "loader" : "download", 14]}></span> {n}</button>
      {/each}
    </div>
    <!-- svelte-ignore a11y_autofocus -->
    <input type="text" class="wide" bind:value={fontName} placeholder="Or a font's name, like Alegreya" aria-label="Font name" onkeydown={(e) => e.key === "Enter" && fontName.trim() && void download(fontName)} />
    {#if fontMsg}<p class="small bad">{fontMsg}</p>{/if}
    {#snippet actions()}
      <button class="ghost" onclick={() => (dlFont = null)}>Close</button>
      <button class="primary" disabled={!fontName.trim() || !!dlBusy} onclick={() => void download(fontName)}>{dlBusy && dlBusy === fontName ? "Downloading…" : "Download"}</button>
    {/snippet}
  </Dialog>
{/if}
{#if askFont}
  <Dialog title="A font on this device" sub="Its name as your other apps show it, like Georgia or Garamond." onclose={() => (askFont = null)}>
    <!-- svelte-ignore a11y_autofocus -->
    <input type="text" class="wide" autofocus bind:value={fontName} placeholder="Font name" aria-label="Font name" style="font-family:'{fontName.replace(/'/g, '')}', system-ui" onkeydown={(e) => e.key === "Enter" && addNamedFont()} />
    {#snippet actions()}
      <button class="ghost" onclick={() => (askFont = null)}>Cancel</button>
      <button class="primary" disabled={!fontName.trim()} onclick={addNamedFont}>Add</button>
    {/snippet}
  </Dialog>
{/if}

<style>
  /* The list of sections: a card each, its icon on a tile in the section's colour (--sc0…5, per look in looks.css). */
  .sections {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 0 24px;
  }
  .sfind {
    margin: 0 0 10px;
  }
  .sfound {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  :global(.settings .found) {
    outline: 2px solid var(--accent);
    outline-offset: 3px;
    border-radius: 4px;
    transition: outline-color 0.4s;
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
    background: var(--bg-2);
    color: var(--text);
  }
  .about {
    display: flex;
    align-items: center;
    gap: 14px;
    margin: 12px 0 8px;
  }
  .about p {
    margin: 2px 0 0;
  }
  .aw {
    width: 52px;
    height: 52px;
    border-radius: 14px;
    background: var(--bg-2);
    color: var(--accent-ink, var(--accent));
    display: flex;
    align-items: center;
    justify-content: center;
  }
  .aw svg {
    width: 38px;
    height: 24px;
  }
  .upd {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 6px;
  }
  .upd progress {
    width: 100%;
    accent-color: var(--accent);
  }
  /* A section's tabs: one line, sideways if they do not fit; the one shown underlined in the accent. */
  .stabs {
    position: sticky;
    top: 0;
    z-index: 2;
    display: flex;
    flex-wrap: wrap;
    gap: 0 2px;
    margin: 6px 0 10px;
    padding: 4px 0 0;
    background: var(--bg);
    border-bottom: 1px solid var(--line);
  }
  .stab {
    flex: none;
    height: 40px;
    padding: 0 10px;
    border: 0;
    border-radius: 0;
    background: transparent;
    color: var(--muted);
    font-weight: 600;
  }
  .stab[aria-selected="true"] {
    color: var(--text);
    box-shadow: inset 0 -3px 0 var(--accent);
  }
  .spanel {
    padding-bottom: 24px;
  }
  .pagehead {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 0 0;
  }
  .pagehead .back {
    width: 40px;
    height: 40px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .pagehead h2 {
    display: flex;
    align-items: center;
    gap: 10px;
    margin: 0;
    font: 700 20px/1.2 var(--title-font);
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
  .fontlist {
    display: flex;
    flex-direction: column;
    margin: 10px 0;
  }
  .fontrow {
    height: auto;
    min-height: 56px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 4px;
    border: 0;
    border-bottom: 1px solid var(--line);
    border-radius: 0;
    background: transparent;
    text-align: left;
    white-space: normal;
  }
  .ftext {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .ftext .muted {
    font-size: 12.5px;
  }
  .fnow {
    font-size: 16px;
    flex: none;
  }
  .fchev {
    display: flex;
    color: var(--muted);
  }
  .fonts {
    padding: 8px 0 4px;
  }
  .fbody {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 0 12px;
  }
  .dlsug {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-bottom: 10px;
  }
  .dlsug .pill {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }
  .addf {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    border-style: dashed;
  }
  .myfont {
    gap: 10px;
    padding: 4px 0;
  }
  .hint {
    margin: 4px 0 10px;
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
    box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--text) 30%, transparent);
  }
  .acc.none {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    background: transparent;
    color: var(--muted);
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
  /* 0.30.0 (his note: on the laptop Settings should fill the space more): wider there, the sections side by side */
  :global(body:not(.is-mobile)) .settings {
    max-width: 960px;
    padding: 12px 28px 56px;
    font-size: 15px;
  }
  p {
    margin: 10px 0 6px;
  }
  .tourbtn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 12px;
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

  /* 0.26.3: short labels, controls in the look's colours, the rest under More */
  .lab {
    margin: 14px 0 6px;
    font-size: 13px;
    font-weight: 600;
    color: var(--text);
  }
  .lab .muted {
    font-weight: 400;
  }
  .more {
    margin-top: 14px;
    border-top: 1px solid var(--line);
    padding-top: 6px;
  }
  .more > summary {
    cursor: pointer;
    list-style: none;
    min-height: 40px;
    display: flex;
    align-items: center;
    color: var(--accent-ink);
    font-size: 14px;
    font-weight: 600;
  }
  .more > summary::-webkit-details-marker {
    display: none;
  }
  .more > summary::after {
    content: "›";
    margin-left: 6px;
    transition: transform 0.15s;
  }
  .more[open] > summary::after {
    transform: rotate(90deg);
  }
  .anycol {
    position: relative;
    display: inline-flex;
    align-items: center;
    height: 30px;
    padding: 0 12px;
    border-radius: 999px;
    border: 1px dashed var(--line);
    color: var(--muted);
    font-size: 13px;
    cursor: pointer;
  }
  .anycol.on {
    border: 2px solid var(--text);
    color: var(--text);
  }
  .anycol input {
    position: absolute;
    inset: 0;
    opacity: 0;
    width: 100%;
    cursor: pointer;
  }
  .settings :global(input[type="checkbox"]),
  .settings :global(input[type="range"]),
  .settings :global(input[type="radio"]) {
    accent-color: var(--accent);
  }
  /* ── 0.33.0: the Look screen: the looks, then folding sections with small pictures of what they change ── */
  .looks {
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)) !important;
  }
  .lookcard {
    padding: 8px !important;
  }
  .lpitch {
    margin: 4px 0 10px;
  }
  .csecs {
    display: flex;
    flex-direction: column;
    margin-bottom: 10px;
  }
  .csec > summary {
    list-style: none;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 60px;
    padding: 8px 4px;
    cursor: pointer;
    border-bottom: 1px solid color-mix(in srgb, var(--line) 70%, transparent);
  }
  .csec > summary::-webkit-details-marker {
    display: none;
  }
  .csec > summary::after {
    content: "›";
    color: var(--muted);
    font-size: 18px;
    transition: transform 0.15s;
  }
  .csec[open] > summary::after {
    transform: rotate(90deg);
  }
  .csec[open] > summary strong {
    color: var(--accent-ink, var(--accent));
  }
  .cbody {
    padding: 4px 2px 14px;
  }
  .cpic {
    display: flex;
    gap: 3px;
    flex: none;
  }
  .cpic i {
    width: 14px;
    height: 14px;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--text) 18%, transparent);
  }
  .cpic.aa b {
    font-size: 20px;
    line-height: 1;
  }
  .cpic.bpic {
    gap: 2px;
    padding: 3px;
    background: var(--bg-2);
    border-radius: var(--radius, 6px);
  }
  .cpic.bpic i {
    width: 12px;
    height: 10px;
    border: 0;
    border-radius: 2px;
    background: color-mix(in srgb, var(--text) 18%, transparent);
  }
  .cpic.bpic.one i:not(.on) {
    display: none;
  }
  .cpic.bpic.one i.on {
    width: 40px;
  }
  .cpic.bpic i.on {
    background: var(--accent-soft);
    outline: 1px solid var(--accent);
  }
  .cpic.bpic.filled i.on {
    background: var(--accent);
  }
  .pill.pic {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .mode {
    width: 16px;
    height: 16px;
    border-radius: 50%;
    border: 1px solid color-mix(in srgb, var(--text) 25%, transparent);
    background: var(--l, #f6f0e6);
  }
  .mode.m-dark,
  .mode.m-night {
    background: #1c1c1a;
  }
  .mode.m-evening {
    background: #3a3430;
  }
  .mode.m-system {
    background: linear-gradient(135deg, var(--l, #f6f0e6) 50%, #1c1c1a 50%);
  }
  .cdemo {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: var(--radius, 8px);
    background: var(--bg-2);
  }
  .cbtn {
    padding: 6px 12px;
    border-radius: var(--radius, 8px);
    background: var(--accent);
    color: var(--paper, #fff);
    font-size: 13px;
  }
  .cnum {
    font-weight: 600;
    font-size: 18px;
    color: var(--accent-2-ink, var(--accent-2));
  }
  .cprog {
    flex: 1;
    min-width: 60px;
    height: 3px;
    background: color-mix(in srgb, var(--accent-2) 20%, transparent);
  }
  .cprog i {
    display: block;
    width: 64%;
    height: 100%;
    background: var(--accent-2);
  }
  .lw {
    width: 22px;
    height: 14px;
    display: flex;
    justify-content: center;
    align-items: center;
    border: 1px solid color-mix(in srgb, var(--text) 25%, transparent);
    border-radius: 2px;
  }
  .lw i {
    height: 6px;
    background: currentColor;
    opacity: 0.5;
  }
  .lw-narrow i { width: 8px; }
  .lw-medium i { width: 12px; }
  .lw-wide i { width: 16px; }
  .lw-full i { width: 20px; }
  .pics {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 8px;
    margin-bottom: 6px;
  }
  .picopt {
    height: auto;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 10px;
    text-align: left;
    white-space: normal;
  }
  .picopt[aria-checked="true"] {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-soft);
  }
  .bdemo {
    display: flex;
    gap: 3px;
    width: 100%;
    padding: 4px;
    margin-bottom: 4px;
    border-radius: var(--radius, 6px);
    background: var(--bg-2);
  }
  .bdemo i {
    flex: 1;
    min-width: 0;
    padding: 6px 2px;
    border-radius: var(--radius, 6px);
    font: 500 10.5px/1 var(--font);
    font-style: normal;
    text-align: center;
    color: color-mix(in srgb, var(--text) 70%, var(--muted));
    overflow: hidden;
    white-space: nowrap;
  }
  .bdemo i.on {
    background: var(--accent-soft);
    color: var(--accent-ink, var(--accent));
  }
  .bdemo.filled i.on {
    background: var(--accent-ink, var(--accent));
    color: var(--paper, #fff);
  }
  .bdemo.one i.on {
    flex: 1;
  }
</style>
