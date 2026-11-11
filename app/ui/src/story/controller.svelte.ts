// Story Planner in the app: one story seen as Plan (the shape), Map (free, shared) and Edit (the text, the blocks,
// the revision). Carried over from the plugin's `view.ts`; what changed for the app:
//
// - The screens are drawn into several places at once: on the laptop a head over the body (Plan, Map or Edit),
//   with the real editor beside Edit as the manuscript; on the phone one screen each in the story's row
//   (Plan · Map · Manuscript · Board · Revision · Versions), where the Manuscript is the real editor.
// - Make block works on the editor's selection (Ctrl/Cmd+Shift+B, the Make block button).
// - Versions: one place for the story's versions and the versions of its note (PLAN, section 14, question 19).
// - Modals, menus and notices are the app's own (ask.ts).
import "./dom";
import { story as sp, listVersions, addVersion, type Change, type Version as NoteVersion } from "@wb/core";
import {
  type Block,
  type Kind,
  type Plan,
  type Snapshot,
  type Version,
  INKS,
  STEPS,
  TAG_ORDER,
  blockById,
  blockId,
  branchesOf,
  diffSummary,
  doneName,
  emptyPlan,
  flowFor,
  frameworkById,
  frameworksFor,
  isMark,
  isNoteStory,
  leftName,
  liveBlocks,
  markLine,
  numberOf,
  sectionNumber,
  parse,
  sameContent,
  snapText,
  stepIds,
  storyName,
  tagsFor,
  titleFrom,
  uniqueVersionFileName,
  whenText,
} from "@wb/core/src/story/index";
import { btn, el, seg } from "./ui";
import { drawPlan } from "./ui-plan";
import { drawMap } from "./ui-map";
import { drawEdit } from "./ui-edit";
import { menuAt, notice, pickFolder, pickNote, textModal } from "./ask";
import { setIcon } from "./dom";
import { ws, titleOf } from "../state/workspace.svelte";
import { settings, saveSettings } from "../state/settings.svelte";
import { setHeadInfo, type HeadInfo } from "../editor/live";

export type ViewName = "plan" | "map" | "edit";
/** Where a story screen is drawn: the laptop's head and body, or one of the phone's screens. */
export type Part = "head" | "body" | "plan" | "map" | "board" | "revision" | "pane" | "versions";

export interface Ui {
  view: ViewName;
  planMode: "curve" | "lines";
  beatSel: number;
  editPane: "board" | "revision";
  showMs: boolean;
  lane: "top" | "side";
  tool: "move" | "link" | "note" | "pen";
  mtool: "move" | "link" | "branch" | "pen";
  ink: string;
  pass: "" | "pov" | "time" | "scene" | "dial";
  selItem: string | null;
  fold: boolean;
  showOrder: boolean;
  showCrossed: boolean;
  tl: "line" | "tracks" | "chart";
  vui: "list" | "strip";
  drawer: boolean;
  vfilter: string;
  char: string;
  /** Chapters whose sections are shown (novels with chapters cut into blocks). */
  openCh: string[];
  /** The Board as the story bar, or in columns (Phase 6B), and by what. */
  layout: "line" | "columns";
  groupBy: "beat" | "act" | "plotline" | "chapter";
}

/** What the screen shows: the story now, or a version of it (read only). */
export interface Data {
  plan: Plan;
  textOf: (id: string) => string;
  tailOf: (id: string) => string;
  lead: string;
  readOnly: boolean;
  written: (id: string) => boolean;
}

/** One entry of the Versions place: a version of the whole story, or of the note. */
type Entry = { kind: "story"; v: Version; when: string } | { kind: "note"; v: NoteVersion; when: string };

const phone = () => document.body.classList.contains("is-mobile");

export class PlannerView {
  // What the frame (App.svelte) follows.
  key: string | null = $state(null);
  shownView: ViewName = $state("plan");
  shownMs = $state(true);
  isViewing = $state(false);
  /** Bumped when the frame should bring the story forward (laptop: the story screen; phone: Plan). */
  wantShow = $state(0);
  /** Phone: the screen of the story's row the frame should move to (Manuscript after "Write it"). */
  wantScreen: { id: string; n: number } = $state({ id: "", n: 0 });
  /** Phone: the screen of the row shown now (set by the frame). */
  phoneAt = "";
  /** Bumped when any plan changed, so the frame works out again which story a note belongs to. */
  plansTick = $state(0);
  /** The story is open as a work (Phase 4C): the app's modes replace its own header's Story, kinds and Plan ⇄ Map ⇄ Edit. */
  inWork = false;

  ui: Ui;
  story: sp.Story | null = null;
  viewing: Version | null = null;
  versions: Version[] = [];
  noteVersions: { path: string; list: NoteVersion[] } = { path: "", list: [] };
  noteViewing: NoteVersion | null = null;
  narrow = false;

  store: sp.PlanStore | null = null;
  vstore: sp.VersionStore | null = null;
  private stories = new Map<string, sp.Story>();
  private offStory: (() => void) | null = null;
  private roots = new Map<HTMLElement, { part: Part; ro: ResizeObserver; size: string }>();
  private drawTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    const s = settings.storyUi;
    this.ui = {
      view: "plan", planMode: "curve", beatSel: 0, editPane: "board", showMs: s.showMs, lane: s.lane, tool: "move", mtool: "move", ink: INKS[1], pass: "",
      selItem: null, fold: s.fold, showOrder: true, showCrossed: true, tl: s.tl, vui: s.vui, drawer: false, vfilter: "All", char: "", openCh: [],
      layout: s.layout ?? "line", groupBy: s.groupBy ?? "beat",
    };
  }

  // ---------- the vault ----------

  async opened() {
    const p = ws.platform;
    if (!p) return;
    const s = settings.storyUi;
    Object.assign(this.ui, { showMs: s.showMs, lane: s.lane, tl: s.tl, vui: s.vui, fold: s.fold, layout: s.layout ?? "line", groupBy: s.groupBy ?? "beat" });
    this.shownMs = s.showMs;
    this.stories.clear();
    this.store = new sp.PlanStore(p);
    this.vstore = new sp.VersionStore(p, () => this.store!.versionsDir);
    this.store.onVersionFile = (path) => {
      this.vstore?.touched(path);
      if (this.key) void this.loadVersions();
    };
    this.store.onChange(() => {
      this.plansTick++;
      this.drawSoon();
    });
    await this.store.load();
    const last = settings.story;
    if (last && this.store.get(last)) await this.showStory(last, false);
    else this.key = null;
  }

  /** Every change in the vault (the app's watcher). */
  changed(c: Change) {
    this.store?.changed(c);
    for (const s of this.stories.values()) void s.touched(c.path);
    if (c.type === "renamed") for (const s of this.stories.values()) void s.touched(c.from);
    if (this.noteVersions.path && c.path.startsWith("_versions/")) void this.loadNoteVersions();
  }

  /** The story a note belongs to: a note story's manuscript, or a block of a folder story. */
  storyOfNote(path: string | null): string | null {
    if (!path || !this.store) return null;
    for (const p of this.store.all()) if (p.manuscript === path || p.blocks.some((b) => b.note === path)) return p.folder;
    return null;
  }
  /** Whether a note is part of a poem story (poem mode is always on there). */
  isPoem(path: string): boolean {
    const k = this.storyOfNote(path);
    return !!k && this.store?.get(k)?.kind === "poem";
  }
  storyFor(key: string): sp.Story {
    let s = this.stories.get(key);
    if (!s) this.stories.set(key, (s = new sp.Story(ws.platform!, this.store!, key, (m) => notice(m))));
    return s;
  }
  all(): Plan[] {
    return this.store?.all() ?? [];
  }

  /** Opens a story (its folder, or its note); a story with no plan yet gets an empty one. */
  async showStory(key: string, bringForward = true) {
    if (!this.store) return;
    this.viewing = null;
    this.isViewing = false;
    this.noteViewing = null;
    this.ui.selItem = null;
    this.ui.beatSel = 0;
    this.offStory?.();
    this.offStory = null;
    if (!key) {
      this.key = null;
      this.story = null;
      settings.story = null;
      saveSettings();
      this.render();
      return;
    }
    if (!this.store.get(key)) await this.store.save(emptyPlan(key));
    this.key = key;
    settings.story = key;
    saveSettings();
    this.story = this.storyFor(key);
    this.offStory = this.story.onChange(() => this.drawSoon());
    if (bringForward) this.wantShow++;
    this.render();
    await this.story.load();
    await this.loadVersions();
  }
  close() {
    void this.showStory("");
  }

  async loadVersions() {
    if (!this.key || !this.vstore) return;
    this.versions = await this.vstore.list(this.key);
    await this.loadNoteVersions();
    this.drawSoon();
  }
  /** The note whose versions show beside the story's: the manuscript, or the open note when it is part of the story. */
  private versionNote(): string {
    const p = this.story?.plan();
    if (!p) return "";
    if (p.manuscript) return p.manuscript;
    const a = ws.active;
    return a && p.blocks.some((b) => b.note === a) ? a : "";
  }
  async loadNoteVersions() {
    const path = this.versionNote();
    const list = path && ws.platform ? await listVersions(ws.platform, path) : [];
    this.noteVersions = { path, list };
    this.drawSoon();
  }

  // ---------- drawing into the frame ----------

  attach(el: HTMLElement, part: Part) {
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const key = `${Math.round(r.width)}x${Math.round(r.height)}`;
      const at = this.roots.get(el);
      if (!at || key === at.size || !r.width) return;
      at.size = key;
      this.drawRoot(el);
    });
    this.roots.set(el, { part, ro, size: "" });
    ro.observe(el);
    el.classList.add("sp-root");
    this.drawRoot(el);
    return () => {
      ro.disconnect();
      this.roots.delete(el);
    };
  }
  drawSoon() {
    if (this.drawTimer !== null) return;
    this.drawTimer = setTimeout(() => {
      this.drawTimer = null;
      this.render();
    }, 30);
  }
  setUi(patch: Partial<Ui>) {
    Object.assign(this.ui, patch);
    const s = settings.storyUi;
    if ("lane" in patch || "tl" in patch || "vui" in patch || "fold" in patch || "showMs" in patch || "layout" in patch || "groupBy" in patch) {
      settings.storyUi = { ...s, lane: this.ui.lane, tl: this.ui.tl, vui: this.ui.vui, fold: this.ui.fold, showMs: this.ui.showMs, layout: this.ui.layout, groupBy: this.ui.groupBy };
      saveSettings();
    }
    this.shownView = this.ui.view;
    this.shownMs = this.ui.showMs;
    if ((patch.view === "edit" || patch.showMs) && this.ui.view === "edit" && this.ui.showMs) this.manuscriptInEditor();
    this.render();
  }
  render() {
    for (const el of this.roots.keys()) this.drawRoot(el);
    ws.hooks.redraw();
  }

  /** A block's head in the editor: its number and its plotline's colour, when the note is part of the open story. */
  headFor(id: string): HeadInfo | null {
    const p = this.story?.plan();
    const a = ws.active;
    if (!p || !a || (p.manuscript !== a && !p.blocks.some((b) => b.note === a))) return null;
    const b = blockById(p, id);
    if (!b) return null;
    const n = b.crossed ? "×" : b.parent ? sectionNumber(p, id) || "§" : b.branchOf ? "⑂" : b.aside ? "–" : String(numberOf(p, id) || "·");
    return { n, color: p.lanes.find((l) => l.id === b.lane)?.color ?? "var(--accent)" };
  }

  private drawRoot(root: HTMLElement) {
    const at = this.roots.get(root);
    if (!at) return;
    const keep = new Map<string, [number, number]>();
    root.querySelectorAll<HTMLElement>("[data-keep]").forEach((e) => keep.set(e.dataset.keep!, [e.scrollLeft, e.scrollTop]));
    root.empty();
    try {
      this.drawPart(root, at.part);
    } catch (e) {
      // never a blank page: say what went wrong, so a screenshot is enough to fix it
      console.error("[Story]", e);
      const box = root.createDiv({ cls: "sp-start" });
      box.createEl("h2", { cls: "sp-h", text: "The story could not be drawn" });
      box.createDiv({ cls: "sp-warn", text: String((e as Error)?.stack ?? e).split("\n").slice(0, 4).join(" · ") });
    }
    root.querySelectorAll<HTMLElement>("[data-keep]").forEach((e) => {
      const k = keep.get(e.dataset.keep!);
      if (k) (e.scrollLeft = k[0]), (e.scrollTop = k[1]);
    });
  }

  private drawPart(root: HTMLElement, part: Part) {
    this.narrow = phone() || (root.clientWidth > 0 && root.clientWidth < 720);
    root.toggleClass("is-narrow", this.narrow);
    if (!this.key || !this.story) {
      if (part !== "head") this.drawStart(root);
      return;
    }
    const d = this.data();
    if (part === "head") {
      this.drawHead(root, d, false);
      if (this.viewing) this.drawBanner(root);
      if (this.noteViewing) this.drawNoteBanner(root);
      return;
    }
    if (part !== "body") {
      this.drawHead(root, d, true);
      if (this.viewing) this.drawBanner(root);
      if (this.noteViewing) this.drawNoteBanner(root);
    }
    if (part === "versions") {
      if (this.noteViewing) this.drawNoteText(root);
      else this.drawVersions(root, true);
      if (this.ui.vui === "strip") this.drawStrip(root);
      return;
    }
    const body = root.createDiv({ cls: "sp-main" });
    const view: ViewName | "board" | "revision" | "pane" = part === "body" ? this.ui.view : part;
    if (view === "plan") drawPlan(this, body, d);
    else if (view === "map") drawMap(this, body, d);
    else drawEdit(this, body, d, view === "edit" ? "edit" : view);
    const mine = part === "body" || part === this.phoneAt;
    if (mine) this.drawInspector(root, d, view);
    if (part === "body" && this.noteViewing) this.drawNoteText(root, true);
    if (part === "body" && this.ui.drawer) this.drawDrawer(root);
    if (this.ui.vui === "strip") this.drawStrip(root);
  }

  private drawStart(root: HTMLElement) {
    const box = root.createDiv({ cls: "sp-start" });
    box.createEl("h2", { cls: "sp-h", text: "Plan, map and edit a story" });
    box.createDiv({ cls: "sp-muted", text: "A short story or a poem: choose its note; its blocks are parts of that note. A novel: choose its folder; each note in it is a block. The plan is kept in a small file of its own." });
    const row = box.createDiv({ cls: "sp-row" });
    btn(row, "sp-btn mod-cta", "Choose a note…", () => pickNote("", new Set(), (f) => void this.showStory(f)), "file-text");
    btn(row, "sp-btn", "Choose a folder…", () => pickFolder((f) => void this.showStory(f)), "folder");
    const plans = this.all();
    if (!plans.length) return;
    box.createDiv({ cls: "sp-label", text: "Your stories" });
    for (const p of plans.sort((a, b) => storyName(a.folder).localeCompare(storyName(b.folder)))) {
      const b = el(box, "button", "sp-planrow");
      b.createSpan({ cls: "sp-planname", text: storyName(p.folder) });
      b.createSpan({ cls: "sp-muted", text: `${p.kind === "short" ? "Short story" : p.kind === "poem" ? "Poem" : "Novel"} · ${frameworkById(p.framework).name} · ${p.blocks.length} ${p.blocks.length === 1 ? "block" : "blocks"}` });
      b.addEventListener("click", () => void this.showStory(p.folder));
    }
  }

  private storyMenu(e: MouseEvent) {
    const items: { label: string; run: () => void }[] = this.all()
      .filter((x) => x.folder !== this.key)
      .map((q) => ({ label: storyName(q.folder), run: () => void this.showStory(q.folder) }));
    items.push({ label: "Another note…", run: () => pickNote("", new Set(), (f) => void this.showStory(f)) });
    items.push({ label: "Another folder…", run: () => pickFolder((f) => void this.showStory(f)) });
    items.push({ label: "Close the story", run: () => this.close() });
    menuAt(e, items, "Stories");
  }

  /** The head: which story, Novel / Short story / Poem, Plan ⇄ Map ⇄ Edit (laptop), and the versions. */
  private drawHead(root: HTMLElement, d: Data, compact: boolean) {
    const p = d.plan;
    const head = root.createDiv({ cls: "sp-head" + (compact ? " is-compact" : "") + (this.inWork ? " is-work" : "") });
    if (this.inWork) {
      // Inside a work the app's modes say where you are; the head keeps the versions only.
      head.createSpan({ cls: "sp-grow" });
      const last = this.lastVersion;
      const label = this.viewing ? `Viewing v${this.viewing.n ?? this.viewing.id}` : last ? `v${last.n ?? last.id} · ${last.name}` : "Versions";
      const vb = btn(head, "sp-verbtn" + (this.viewing ? " is-viewing" : this.ui.drawer ? " is-on" : ""), label, () => (compact ? this.goPhone("versions") : this.setUi({ drawer: !this.ui.drawer })), "history");
      if (!this.viewing && this.dirty()) vb.createSpan({ cls: "sp-dirty", attr: { title: last ? "Changed since this version" : "No version saved yet" } });
      return;
    }
    const who = el(head, "button", "sp-who");
    if (!compact) who.createSpan({ cls: "sp-label", text: "Story" });
    const nm = who.createSpan({ cls: "sp-storyname" });
    nm.createSpan({ text: storyName(this.key!) });
    setIcon(nm.createSpan({ cls: "sp-caret" }), "chevron-down");
    who.addEventListener("click", (e) => this.storyMenu(e));
    if (!compact || this.phoneAt === "plan") {
      const kinds = head.createDiv({ cls: "sp-kinds", attr: { role: "radiogroup", "aria-label": "Kind of work" } });
      const KINDS: [Kind, string, string][] = [["novel", "Novel", "book"], ["short", "Short story", "file-text"], ["poem", "Poem", "feather"]];
      for (const [k, t, icon] of KINDS) {
        const b = btn(kinds, "sp-kind" + (p.kind === k ? " is-on" : ""), t, () =>
          void this.change((q) => ({ ...q, kind: k, framework: frameworksFor(k).some((f) => f.id === q.framework) ? q.framework : frameworksFor(k)[0].id })), icon);
        b.setAttribute("role", "radio");
        b.setAttribute("aria-checked", String(p.kind === k));
      }
    }
    if (!compact) {
      const views = head.createDiv({ cls: "sp-views" });
      const VIEWS: [ViewName, string, string, string][] = [["plan", "Plan", "activity", "The plot planner: shape, beats, ideas"], ["map", "Map", "share-2", "The free map, shared by Plan and Edit"], ["edit", "Edit", "pencil", "The text, its blocks and the revision"]];
      VIEWS.forEach(([v, t, icon, tip], i) => {
        if (i) views.createSpan({ cls: "sp-flow", text: "⇄", attr: { title: "Changes flow both ways" } });
        const b = btn(views, "sp-viewtab" + (this.ui.view === v ? " is-on" : ""), t, () => this.setUi({ view: v }), icon);
        b.setAttribute("aria-pressed", String(this.ui.view === v));
        b.title = tip;
      });
    }
    const last = this.lastVersion;
    const label = this.viewing ? `Viewing v${this.viewing.n ?? this.viewing.id}` : last ? `v${last.n ?? last.id} · ${last.name}` : "Versions";
    const vb = btn(head, "sp-verbtn" + (this.viewing ? " is-viewing" : this.ui.drawer ? " is-on" : ""), label, () => (compact ? this.goPhone("versions") : this.setUi({ drawer: !this.ui.drawer })), "history");
    if (!this.viewing && this.dirty()) vb.createSpan({ cls: "sp-dirty", attr: { title: last ? "Changed since this version" : "No version saved yet" } });
  }

  private drawBanner(root: HTMLElement) {
    const v = this.viewing!;
    const b = root.createDiv({ cls: "sp-banner" });
    b.createSpan({ cls: "sp-bannername", text: `Viewing v${v.n ?? v.id} · ${v.name}` });
    b.createSpan({ cls: "sp-bannermuted", text: phone() ? "read only · swipe to look around" : "read only · switch Plan, Map and Edit to look around" });
    b.createSpan({ cls: "sp-bannerdiff", text: this.story ? `From this version to now: ${diffSummary(v.snap, this.story.snapshot(), snapText)}` : "" });
    btn(b, "sp-btn sp-bannerok", "Restore this version", () => void this.restore(v));
    btn(b, "sp-btn sp-bannerback", "Back to now", () => this.showVersion(null));
  }

  // ---------- the data on screen ----------

  data(): Data {
    if (this.viewing) {
      const s = this.viewing.snap;
      const m = s.plan.manuscript ? parse(s.texts[s.plan.manuscript] ?? "") : null;
      return {
        plan: s.plan,
        textOf: (id) => snapText(s, id),
        tailOf: (id) => m?.tail[id] ?? "",
        lead: m?.lead ?? "",
        readOnly: true,
        written: (id) => !!snapText(s, id).trim(),
      };
    }
    const st = this.story!;
    return { plan: st.plan(), textOf: (id) => st.textOf(id), tailOf: (id) => st.tailOf(id), lead: st.lead, readOnly: false, written: (id) => !!st.textOf(id).trim() || st.noteExists(id) };
  }
  /** Changes the story (not while looking at an old version). */
  async change(fn: (p: Plan) => Plan) {
    if (this.viewing || !this.story) return;
    // The manuscript open in the editor is saved first, so the plan works on the text as typed.
    await ws.flushAll();
    await this.story.change(fn);
  }
  block(id: string | null): Block | null {
    return id ? blockById(this.data().plan, id) : null;
  }

  // ---------- versions ----------

  get lastVersion(): Version | null {
    return this.versions.length ? this.versions[this.versions.length - 1] : null;
  }
  dirty(): boolean {
    if (!this.story?.loaded) return false;
    const last = this.lastVersion;
    return !last || !sameContent(last.snap, this.story.snapshot());
  }
  /** The name a version saved now would get. */
  versionFileFor(name: string) {
    return uniqueVersionFileName(this.key ?? "", new Date().toISOString(), ws.platform?.device ?? "", name);
  }
  async saveVersion(name: string, auto: boolean): Promise<Version | null> {
    if (!this.story || !this.vstore || !this.key) return null;
    await ws.flushAll();
    const snap = this.story.snapshot();
    const last = this.lastVersion;
    const id = await this.vstore.nextId(this.key);
    const v: Version = { id, name, when: new Date().toISOString(), auto, tags: last ? tagsFor(last.snap, snap) : ["Text", "Plan"], snap };
    const saved = await this.vstore.save(this.key, v, snapText, settings.storyChangedOnly);
    this.versions = await this.vstore.list(this.key);
    notice(`Saved v${saved.n ?? saved.id} · ${name}`);
    this.drawSoon();
    return saved;
  }
  async restore(v: Version) {
    if (!this.story) return;
    if (this.dirty()) await this.saveVersion(`Before restoring v${v.n ?? v.id}`, true);
    this.showVersion(null);
    await this.story.restore(v.snap);
    for (const path of Object.keys(v.snap.texts)) await ws.reloadIfOpen(path);
    await this.saveVersion(`Restored v${v.n ?? v.id} · ${v.name}`, true);
    notice(`Restored v${v.n ?? v.id}.`);
  }
  showVersion(v: Version | null) {
    this.viewing = v;
    this.isViewing = !!v;
    this.noteViewing = null;
    this.ui.selItem = null;
    this.render();
  }

  // ---------- the note's versions (Note Versions' files) ----------

  showNoteVersion(v: NoteVersion | null) {
    this.noteViewing = v;
    if (v) {
      this.viewing = null;
      this.isViewing = false;
    }
    this.render();
  }
  async saveNoteVersion(name: string) {
    const path = this.noteVersions.path;
    if (!path || !ws.platform) return;
    await ws.flushAll();
    const text = await ws.platform.read(path);
    if (text === null) return;
    await addVersion(ws.platform, path, name, "", text);
    await this.loadNoteVersions();
  }
  async restoreNote(v: NoteVersion) {
    const path = this.noteVersions.path;
    if (!path || !ws.platform) return;
    await ws.flushAll();
    const now = await ws.platform.read(path);
    if (now !== null && now !== v.content) await addVersion(ws.platform, path, `Before restoring ${v.name}`, "Kept by itself before a version was restored.", now);
    await ws.restore(path, v.content);
    this.noteViewing = null;
    await this.loadNoteVersions();
  }
  private drawNoteBanner(root: HTMLElement) {
    const v = this.noteViewing!;
    const b = root.createDiv({ cls: "sp-banner" });
    b.createSpan({ cls: "sp-bannername", text: `Viewing “${v.name}”` });
    b.createSpan({ cls: "sp-bannermuted", text: `a version of the note ${titleOf(this.noteVersions.path)} · read only` });
    btn(b, "sp-btn sp-bannerok", "Restore this version", () => void this.restoreNote(v));
    btn(b, "sp-btn sp-bannerback", "Back to now", () => this.showNoteVersion(null));
  }
  /** A note version's text, read only. */
  private drawNoteText(root: HTMLElement, over = false) {
    const v = this.noteViewing!;
    const box = root.createDiv({ cls: "sp-notetext" + (over ? " is-over" : ""), attr: { "data-keep": "notetext" } });
    box.createDiv({ cls: "sp-label", text: `${whenText(v.created)}${v.note ? " · " + v.note : ""}` });
    for (const para of v.content.replace(/^---\n[\s\S]*?\n---\n?/, "").split(/\n[ \t]*\n/)) if (para.trim()) box.createEl("p", { text: para.trim() });
  }

  // ---------- revision steps (the version names come from here) ----------

  async goStep(id: string) {
    const p = this.data().plan;
    const ids = stepIds(p.kind);
    const cur = ids.includes(p.revision.step) ? p.revision.step : ids[0];
    if (id === cur) return;
    if (!this.viewing && this.dirty()) await this.saveVersion(leftName(ids.indexOf(cur) + 1, STEPS[cur]), true);
    await this.change((q) => ({ ...q, revision: { ...q.revision, step: id } }));
    if (this.viewing) this.render();
  }
  async finishStep() {
    const p = this.data().plan;
    const ids = stepIds(p.kind);
    const cur = ids.includes(p.revision.step) ? p.revision.step : ids[0];
    const key = `${p.kind}:${cur}`;
    if (p.revision.done.includes(key)) return this.change((q) => ({ ...q, revision: { ...q.revision, done: q.revision.done.filter((d) => d !== key) } }));
    const next = ids[ids.indexOf(cur) + 1] ?? cur;
    await this.change((q) => ({ ...q, revision: { ...q.revision, done: [...q.revision.done, key] } }));
    await this.saveVersion(doneName(ids.indexOf(cur) + 1, STEPS[cur]), true);
    await this.change((q) => ({ ...q, revision: { ...q.revision, step: next } }));
  }
  currentStep(p: Plan): string {
    const ids = stepIds(p.kind);
    return ids.includes(p.revision.step) ? p.revision.step : ids[0];
  }
  flow(p: Plan) {
    return flowFor(p.kind);
  }

  // ---------- the manuscript is the real editor ----------

  /** Phone: move the strip to a screen of the story's row. */
  goPhone(id: string) {
    this.wantScreen = { id, n: this.wantScreen.n + 1 };
  }
  /** Edit with the manuscript on: the note story's note is the one in the editor. */
  private manuscriptInEditor() {
    const p = this.story?.plan();
    if (p?.manuscript && ws.active !== p.manuscript) ws.openNote(p.manuscript);
  }
  /** Where a block's mark line starts in a note's text, and where its text starts (the line after). */
  private markAt(text: string, id: string): { line: number; body: number } | null {
    let pos = 0;
    for (const l of text.split("\n")) {
      if (isMark(l) && (l.includes(`sp:${id} `) || l.includes(`sp:${id}%`))) return { line: pos, body: Math.min(text.length, pos + l.length + 1) };
      pos += l.length + 1;
    }
    return null;
  }
  /** Shows a block in the manuscript beside the board (laptop), without moving the cursor there. */
  reveal(id: string) {
    const p = this.story?.plan();
    if (!p || phone() || !this.ui.showMs) return;
    if (p.manuscript) {
      if (ws.active !== p.manuscript) return;
      const text = ws.hooks.text();
      const at = text ? this.markAt(text, id) : null;
      if (at) ws.hooks.scrollTo(at.line);
    } else {
      const b = blockById(p, id);
      const note = this.story?.chapterNote(id);
      if (note && ws.active !== note) ws.openNote(note);
      if (b?.parent && note) {
        setTimeout(() => {
          const text = ws.hooks.text();
          const at = text ? this.markAt(text, id) : null;
          if (at) ws.hooks.scrollTo(at.line);
        }, 120);
      }
    }
  }
  /** Opens the text of a block in the editor, at the block (Write it, Open the text, Edit the note). */
  async openText(id: string | null) {
    const st = this.story;
    if (!st) return;
    const p = st.plan();
    const b = id ? blockById(p, id) : null;
    let path = p.manuscript || (b ? st.chapterNote(b.id) : null) || "";
    if (!path && b) path = (await st.noteFor(b.id)) ?? "";
    if (!path || !(await ws.platform?.stat(path))) return void notice("There is no note for this yet.");
    ws.openNote(path);
    if (phone()) this.goPhone("manuscript");
    else this.setUi({ view: "edit", showMs: true });
    if ((!p.manuscript && !b?.parent) || !b) return;
    // The editor shows the note a moment later: then the cursor goes to the start of the block's text.
    setTimeout(() => {
      const text = ws.hooks.text();
      const at = text ? this.markAt(text, b.id) : null;
      if (at) ws.hooks.select(at.body, at.body);
    }, 120);
  }

  /** Make block from the editor: marks go around the selected paragraphs, in a short story's note or in a novel's
   *  chapter (where the new block is a section of that chapter). */
  async makeBlock() {
    if (this.viewing) return;
    const path = ws.active;
    const key = this.storyOfNote(path);
    if (!path || !key) return void notice("This note is not part of a story yet. Choose Plan this story in its menu first.");
    if (key !== this.key) await this.showStory(key, false);
    const st = this.story!;
    const plan = st.plan();
    const text = ws.hooks.text();
    const sel = ws.hooks.selection();
    if (text === null || !sel || sel.from === sel.to) return void notice("Select the text that should become a block.");
    const lines = text.split("\n");
    const lineOf = (pos: number) => text.slice(0, pos).split("\n").length - 1;
    const a = lineOf(sel.from);
    const toLine = lineOf(sel.to);
    const z = toLine > a && text.slice(0, sel.to).endsWith("\n") ? toLine - 1 : toLine;
    if (lines.slice(a, z + 1).some(isMark)) return void notice("The selection crosses the start of a block. Select text inside one block.");
    // A short story's note, or a novel's chapter (PLAN, section 14, question 17): marks go around the selection.
    const chapter = isNoteStory(key) ? null : plan.blocks.find((x) => x.note === path && !x.parent) ?? null;
    if (isNoteStory(key) || chapter) {
      const id = blockId(plan);
      const title = titleFrom(lines.slice(a, z + 1).join(" "));
      const after = lines.slice(z + 1).find((l) => l.trim());
      const needEnd = after !== undefined && !isMark(after);
      const start = lines.slice(0, a).reduce((n, l) => n + l.length + 1, 0);
      const end = lines.slice(0, z + 1).reduce((n, l) => n + l.length + 1, 0);
      const changes = [{ from: start, to: start, insert: markLine(id, [], title) + "\n" }];
      if (needEnd) changes.push({ from: Math.min(end, text.length), to: Math.min(end, text.length), insert: (end > text.length ? "\n" : "") + "%% sp:/ %%\n" });
      ws.hooks.apply(changes, "input.makeblock");
      // The cursor at the start of the new block's text, not touching a mark (which would show it as Markdown).
      const head = start + markLine(id, [], title).length + 1;
      ws.hooks.select(head, head);
      await ws.flushAll();
      if (chapter) {
        await st.chapterChanged(path);
        if (!this.ui.openCh.includes(chapter.id)) this.ui.openCh = [...this.ui.openCh, chapter.id];
      } else await st.touched(path);
      this.setUi({ selItem: id });
      return void notice(chapter ? `“${title}” is a section of “${chapter.title}” now.` : `“${title}” is a block now.`);
    }
    notice("This note is not part of this story.");
  }

  // ---------- the panel for one block: the same in Plan, Map and Edit ----------

  private drawInspector(root: HTMLElement, d: Data, view: ViewName | "board" | "revision" | "pane") {
    const id = this.ui.selItem;
    const b = this.block(id);
    if (!b || view === "revision" || ((view === "edit" || view === "pane") && this.ui.editPane === "revision")) return;
    const p = d.plan;
    const fw = frameworkById(p.framework);
    const ro = d.readOnly;
    const kind = view === "board" || view === "edit" || view === "pane" ? "edit" : view;
    const box = root.createDiv({ cls: "sp-ins sp-ins-" + kind + (view === "plan" && this.ui.planMode === "curve" ? " is-curve" : "") });
    box.addEventListener("pointerdown", (e) => e.stopPropagation());
    const top = box.createDiv({ cls: "sp-row" });
    const title = el(top, "input", "sp-input sp-institle");
    title.value = b.title;
    title.readOnly = ro;
    title.toggleClass("is-crossed", b.crossed);
    title.addEventListener("change", () => title.value.trim() && void this.change((q) => ({ ...q, blocks: q.blocks.map((x) => (x.id === b.id ? { ...x, title: title.value.trim() } : x)) })));
    const x = btn(top, "sp-iconbtn", "", () => this.setUi({ selItem: null }), "x");
    x.setAttribute("aria-label", "Close");
    const written = d.written(b.id);
    const n = numberOf(p, b.id);
    const parent = b.branchOf ? blockById(p, b.branchOf) : null;
    const chapter = b.parent ? blockById(p, b.parent) : null;
    const status = b.crossed
      ? "Crossed out · kept in its place"
      : chapter
        ? `Section ${sectionNumber(p, b.id)} · of ${chapter.title}${written ? ` · ${countWordsLite(d.textOf(b.id))} words` : ""}`
      : parent
        ? `Branch of ${numberOf(p, parent.id) || ""} ${parent.title} · a direction the story could take`
        : b.aside
          ? "Set aside · not in the story"
          : !written
            ? `${n} · not written yet`
            : `${n} · ${countWordsLite(d.textOf(b.id))} words`;
    box.createDiv({ cls: "sp-insstatus" + (b.crossed ? " is-x" : b.branchOf ? " is-br" : !written ? " is-plan" : ""), text: status });
    // plotline (thread)
    const lanes = box.createDiv({ cls: "sp-chips" });
    for (const l of [...p.lanes, null]) {
      const on = (l?.id ?? null) === b.lane;
      const c = btn(lanes, "sp-pill" + (on ? " is-on" : ""), l ? l.name : "No plotline", () => void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, lane: l?.id ?? null } : y)) })));
      const dot = c.createSpan({ cls: "sp-dot" });
      dot.style.background = l?.color ?? "var(--text-faint)";
      c.prepend(dot);
    }
    if (!ro) btn(lanes, "sp-pill sp-pilladd", "+ Plotline", () => this.newLane((laneId) => void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, lane: laneId } : y)) }))));
    // beat and time
    const beatRow = box.createDiv({ cls: "sp-insrow" });
    beatRow.createSpan({ cls: "sp-inslab", text: "Beat" });
    const sel = el(beatRow, "select", "dropdown");
    fw.beats.forEach((bt, i) => sel.createEl("option", { text: bt.name, attr: { value: String(i) } }));
    let best = 0;
    fw.beats.forEach((bt, i) => Math.abs(bt.at - b.at) < Math.abs(fw.beats[best].at - b.at) && (best = i));
    sel.value = String(best);
    sel.disabled = ro;
    sel.addEventListener("change", () => void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, at: fw.beats[+sel.value].at } : y)) })));
    const whenRow = box.createDiv({ cls: "sp-insrow" });
    whenRow.createSpan({ cls: "sp-inslab", text: "When" });
    const when = el(whenRow, "input", "sp-input");
    when.placeholder = "e.g. 30 years ago, Day 1 at dawn";
    when.value = b.when?.label ?? "";
    when.readOnly = ro;
    when.addEventListener("change", () =>
      void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, when: when.value.trim() || y.when ? { pos: y.when?.pos ?? defaultPos(q, y.id), label: when.value.trim() } : null } : y)) })),
    );
    if (this.ui.pass === "scene" || STEPS[p.revision.step]?.pass === "scene") {
      const r = box.createDiv({ cls: "sp-insrow" });
      r.createSpan({ cls: "sp-inslab", text: "Shown as" });
      seg(r, [["scene", "Scene"], ["summary", "Summary"]], b.mode, (m) => void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, mode: m } : y)) })));
    }
    if (!written || b.branchOf) {
      const idea = el(box, "textarea", "sp-input sp-area");
      idea.rows = 2;
      idea.placeholder = "The idea, in a line or two";
      idea.value = b.idea;
      idea.readOnly = ro;
      idea.addEventListener("change", () => void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, idea: idea.value } : y)) })));
    }
    // what can be done with it
    if (!ro) {
      const acts = box.createDiv({ cls: "sp-acts" });
      if (chapter) {
        // a section stays in its chapter: crossing it out (and back) and its text are what it has
      } else if (parent) {
        btn(acts, "sp-btn mod-cta", `Use after ${parent.title}`, () => void this.change((q) => useBranchSafe(q, b.id, false)).then(() => notice(`“${b.title}” is in the story now, after “${parent.title}”.`)));
        btn(acts, "sp-btn", `Use instead (cross out ${parent.title})`, () => void this.change((q) => useBranchSafe(q, b.id, true)).then(() => notice(`“${parent.title}” is crossed out and stays as a trace; “${b.title}” takes its place.`)));
      } else {
        btn(acts, "sp-btn", "Add a branch", () => void this.addBranch(b.id), "git-branch");
        if (p.order.includes(b.id)) btn(acts, "sp-btn", "Set aside", () => void this.change((q) => ({ ...q, order: q.order.filter((o) => o !== b.id), blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, aside: { x: 40 + (q.blocks.filter((z) => z.aside).length % 4) * 150, y: 60 } } : y)) })));
        else if (b.aside) btn(acts, "sp-btn", "Put back in the story", () => void this.change((q) => ({ ...q, order: [...q.order, b.id], blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, aside: null } : y)) })));
      }
      if (b.crossed) btn(acts, "sp-btn mod-cta", "Restore", () => void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, crossed: false } : y)) })), "rotate-ccw");
      else if (p.order.includes(b.id) || (chapter && !b.aside)) btn(acts, "sp-btn sp-danger", "Cross out", () => void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, crossed: true } : y)) })), "strikethrough");
      if (written || chapter || !p.manuscript || p.order.includes(b.id)) btn(acts, "sp-btn", written ? "Open the text" : p.manuscript ? "Write it" : "Start writing", () => void this.openText(b.id), "file-text");
      if (!written && !chapter && !p.manuscript && !b.note && !p.order.includes(b.id) && !branchesOf(p, b.id).length)
        btn(acts, "sp-btn sp-quiet", "Remove", () => void this.change((q) => ({ ...q, blocks: q.blocks.filter((y) => y.id !== b.id), links: q.links.filter((l) => l.a !== b.id && l.b !== b.id) })).then(() => this.setUi({ selItem: null })));
    }
    if (!phone()) {
      const go = box.createDiv({ cls: "sp-insrow sp-muted" });
      go.createSpan({ text: "Open in" });
      for (const [v, t] of [["plan", "Plan"], ["map", "Map"], ["edit", "Edit"]] as [ViewName, string][]) if (v !== this.ui.view) btn(go, "sp-pill", t, () => this.setUi({ view: v, editPane: v === "edit" ? "board" : this.ui.editPane }));
    } else {
      const go = box.createDiv({ cls: "sp-insrow sp-muted" });
      go.createSpan({ text: "Open in" });
      for (const [v, t] of [["plan", "Plan"], ["map", "Map"], ["board", "Board"]] as [string, string][]) if (v !== this.phoneAt) btn(go, "sp-pill", t, () => this.goPhone(v));
    }
    const links = p.links.filter((l) => l.a === b.id || l.b === b.id);
    if (links.length) {
      box.createDiv({ cls: "sp-label", text: "Links" });
      for (const l of links) {
        const o = blockById(p, l.a === b.id ? l.b : l.a);
        if (!o) continue;
        const r = box.createDiv({ cls: "sp-linkrow" });
        r.createSpan({ cls: "sp-dot" }).style.background = l.color;
        r.createSpan({ text: `${l.a === b.id ? "→" : "←"} ${o.title}` });
        if (!ro) btn(r, "sp-iconbtn", "", () => void this.change((q) => ({ ...q, links: q.links.filter((k) => !(k.a === l.a && k.b === l.b)) })), "x").setAttribute("aria-label", "Remove the link");
      }
    }
    box.createDiv({ cls: "sp-label", text: "Comments" });
    if (!b.comments.length) box.createDiv({ cls: "sp-muted", text: "No comments yet." });
    b.comments.forEach((c, i) => {
      const r = box.createDiv({ cls: "sp-comment" });
      r.createSpan({ text: c });
      if (!ro) btn(r, "sp-iconbtn", "", () => void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, comments: y.comments.filter((_, k) => k !== i) } : y)) })), "x").setAttribute("aria-label", "Remove the comment");
    });
    if (!ro) {
      const add = box.createDiv({ cls: "sp-row" });
      const inp = el(add, "input", "sp-input");
      inp.placeholder = "Write a comment…";
      const send = () => inp.value.trim() && void this.change((q) => ({ ...q, blocks: q.blocks.map((y) => (y.id === b.id ? { ...y, comments: [...y.comments, inp.value.trim()] } : y)) }));
      inp.addEventListener("keydown", (e) => e.key === "Enter" && send());
      btn(add, "sp-btn mod-cta", "Add", send);
    }
  }

  newLane(done?: (id: string) => void) {
    textModal({
      title: "New plotline",
      label: "Name",
      placeholder: "Il presente",
      ok: "Add",
      onDone: (v) => {
        const id = "l" + Date.now().toString(36);
        void this.change((q) => ({ ...q, lanes: [...q.lanes, { id, name: v, color: sp.LANE_COLORS[q.lanes.length % sp.LANE_COLORS.length] }] })).then(() => done?.(id));
      },
    });
  }
  async addBranch(parentId: string, at?: { x: number; y: number }) {
    const st = this.story;
    const par = this.block(parentId);
    if (!st || !par || this.viewing) return;
    const id = await st.addBlock("E se…", { branchOf: parentId, lane: par.lane, at: par.at, when: par.when, mx: at?.x ?? par.mx + 30, my: at?.y ?? par.my + 110 }, null);
    this.setUi({ selItem: id });
  }

  // ---------- versions: one place for the story's and the note's; a list, or a strip along the bottom ----------

  private entries(): Entry[] {
    const out: Entry[] = this.versions.map((v) => ({ kind: "story" as const, v, when: v.when }));
    for (const v of this.noteVersions.list) out.push({ kind: "note", v, when: v.created });
    return out.sort((a, b) => a.when.localeCompare(b.when));
  }

  private drawDrawer(root: HTMLElement) {
    const box = root.createDiv({ cls: "sp-drawer" + (this.ui.vui === "strip" ? " has-strip" : "") });
    this.drawVersions(box, false);
  }

  /** The Versions place: the drawer on the laptop, a screen of its own on the phone. */
  private drawVersions(box: HTMLElement, screen: boolean) {
    const top = box.createDiv({ cls: "sp-drawertop" });
    const r1 = top.createDiv({ cls: "sp-row" });
    r1.createSpan({ cls: "sp-label sp-grow", text: "Versions" });
    seg(r1, [["list", "List"], ["strip", "Strip"]], this.ui.vui, (v) => this.setUi({ vui: v, drawer: !screen && v === "list" }), "sp-segsmall");
    if (!screen) btn(r1, "sp-iconbtn", "", () => this.setUi({ drawer: false }), "x").setAttribute("aria-label", "Close");
    const note = this.noteVersions.path;
    top.createDiv({
      cls: "sp-muted",
      text: `Story versions copy the whole story: the text, the map, the plan and the revision steps. Finishing a revision step, or moving to another one after changes, saves one by itself.${note ? ` Note versions keep the text of “${titleOf(note)}” alone, as Note Versions does.` : ""}`,
    });
    const save = top.createDiv({ cls: "sp-row" });
    const nm = el(save, "input", "sp-input");
    nm.placeholder = "Name this version (optional)";
    const go = () => void this.saveVersion(nm.value.trim() || "Saved by hand", false);
    nm.addEventListener("keydown", (e) => e.key === "Enter" && go());
    btn(save, "sp-btn mod-cta", "Save version", go);
    if (note) btn(save, "sp-btn", "Save the note only", () => void this.saveNoteVersion(nm.value.trim() || "Saved by hand").then(() => notice(`Saved a version of “${titleOf(note)}”.`)));
    const chips = top.createDiv({ cls: "sp-chips" });
    const filters = ["All", "Story", ...(note ? ["Note"] : []), ...TAG_ORDER.slice(0, 4)];
    for (const f of filters) btn(chips, "sp-pill" + (this.ui.vfilter === f ? " is-on" : ""), f, () => this.setUi({ vfilter: f }));
    const list = box.createDiv({ cls: "sp-drawerlist", attr: { "data-keep": "drawer" } });
    if (this.story && this.dirty()) {
      const now = list.createDiv({ cls: "sp-vnow" });
      now.createDiv({ cls: "sp-vname", text: "Now · not saved yet" });
      const tags = now.createDiv({ cls: "sp-chips" });
      const last = this.lastVersion;
      for (const t of last ? tagsFor(last.snap, this.story.snapshot()) : ["Text", "Plan"]) tags.createSpan({ cls: "sp-tag sp-tag-" + t.toLowerCase(), text: t });
    }
    const f = this.ui.vfilter;
    const shown = [...this.entries()].reverse().filter((e) => f === "All" || (f === "Story" ? e.kind === "story" : f === "Note" ? e.kind === "note" : e.kind === "story" && e.v.tags.includes(f)));
    if (!shown.length) list.createDiv({ cls: "sp-muted", text: this.versions.length || this.noteVersions.list.length ? "None with this kind of change." : "No versions yet. Save one now, or finish a revision step." });
    for (const e of shown) {
      if (e.kind === "story") {
        const v = e.v;
        const row = list.createDiv({ cls: "sp-vrow" + (this.viewing?.path === v.path ? " is-viewing" : "") });
        const h = row.createDiv({ cls: "sp-row" });
        h.createSpan({ cls: "sp-vkind", text: "Story" });
        h.createSpan({ cls: "sp-vname sp-grow", text: `v${v.n ?? v.id} · ${v.name}` });
        if (v.auto) h.createSpan({ cls: "sp-auto", text: "AUTO" });
        row.createDiv({ cls: "sp-muted sp-ellipsis", text: `${whenText(v.when)} · ${v.path?.split("/").pop() ?? ""}` });
        const fr = row.createDiv({ cls: "sp-row" });
        const tags = fr.createDiv({ cls: "sp-chips sp-grow" });
        for (const t of v.tags) tags.createSpan({ cls: "sp-tag sp-tag-" + t.toLowerCase(), text: t });
        const viewingIt = this.viewing?.path === v.path;
        btn(fr, "sp-btn sp-small", viewingIt ? "Viewing" : "View", () => this.showVersion(viewingIt ? null : v));
        btn(fr, "sp-btn sp-small", "Restore", () => void this.restore(v));
      } else {
        const v = e.v;
        const row = list.createDiv({ cls: "sp-vrow is-note" + (this.noteViewing?.id === v.id ? " is-viewing" : "") });
        const h = row.createDiv({ cls: "sp-row" });
        h.createSpan({ cls: "sp-vkind is-note", text: "Note" });
        h.createSpan({ cls: "sp-vname sp-grow", text: v.name });
        row.createDiv({ cls: "sp-muted sp-ellipsis", text: `${whenText(v.created)}${v.note ? " · " + v.note : ""}` });
        const fr = row.createDiv({ cls: "sp-row" });
        fr.createSpan({ cls: "sp-muted sp-grow", text: titleOf(this.noteVersions.path) });
        const viewingIt = this.noteViewing?.id === v.id;
        btn(fr, "sp-btn sp-small", viewingIt ? "Viewing" : "View", () => this.showNoteVersion(viewingIt ? null : v));
        btn(fr, "sp-btn sp-small", "Restore", () => void this.restoreNote(v));
      }
    }
  }
  private drawStrip(root: HTMLElement) {
    const s = root.createDiv({ cls: "sp-vstrip" });
    s.createSpan({ cls: "sp-label", text: "Versions" });
    const line = s.createDiv({ cls: "sp-vline", attr: { "data-keep": "vstrip", "data-no-swipe": "" } });
    const track = line.createDiv({ cls: "sp-vtrack" });
    const dirty = this.dirty();
    for (const e of this.entries()) {
      if (e.kind === "story") {
        const v = e.v;
        const on = this.viewing?.path === v.path;
        const d = btn(track, "sp-vdot" + (v.auto ? " is-auto" : "") + (on ? " is-viewing" : ""), `v${v.n ?? v.id}`, () => this.showVersion(on ? null : v));
        d.title = `v${v.n ?? v.id} · ${v.name} · ${whenText(v.when)}`;
      } else {
        const v = e.v;
        const on = this.noteViewing?.id === v.id;
        const d = btn(track, "sp-vdot is-note" + (on ? " is-viewing" : ""), "N", () => this.showNoteVersion(on ? null : v));
        d.title = `Note: ${v.name} · ${whenText(v.created)}`;
      }
    }
    const now = btn(track, "sp-vdot is-now" + (this.viewing || this.noteViewing ? "" : " is-viewing"), dirty ? "Now •" : "Now", () => this.showVersion(null));
    now.title = dirty ? "Now, with changes not saved in a version" : "Now";
    btn(s, "sp-btn mod-cta sp-small", "Save version", () => void this.saveVersion("Saved by hand", false));
    btn(s, "sp-btn sp-small", "List", () => (phone() ? this.goPhone("versions") : this.setUi({ drawer: true })));
    setTimeout(() => (line.scrollLeft = line.scrollWidth), 0);
  }
}

function countWordsLite(t: string) {
  return (t.replace(/%%[\s\S]*?%%/g, "").match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
}
/** A place on the time line for a block that has none: by its place in the story. */
export function defaultPos(p: Plan, id: string): number {
  const live = liveBlocks(p);
  const k = live.findIndex((b) => b.id === id);
  return k < 0 ? 50 : Math.round(5 + (90 * k) / Math.max(1, live.length - 1));
}
function useBranchSafe(p: Plan, id: string, instead: boolean): Plan {
  const b = blockById(p, id);
  if (!b?.branchOf) return p;
  const parent = b.branchOf;
  const blocks = p.blocks.map((x) => (x.id === id ? { ...x, branchOf: null, aside: null } : instead && x.id === parent ? { ...x, crossed: true } : x));
  const order = p.order.filter((o) => o !== id);
  const k = order.indexOf(parent);
  order.splice(k < 0 ? order.length : k + 1, 0, id);
  return { ...p, blocks, order };
}

export const planner = new PlannerView();
setHeadInfo((id) => planner.headFor(id));
export type { Snapshot };
