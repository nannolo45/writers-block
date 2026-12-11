// Works on the screen (Phase 4C; APP_DESIGN, sections 3–5): every work in the vault (from `_works`, Story Planner's
// plans and the tags that mean a kind, decision 13), the open work and its mode, New work and "This is a novel…",
// and the words written per day in `_stats/<device>.md` (the streak, the week, the heatmap, sprints).
import { works as W, parentOf, type Change, type Platform } from "@wb/core";
import { ws, titleOf, isNote } from "./workspace.svelte";
import { organizer } from "./organizer.svelte";
import { settings, saveSettings } from "./settings.svelte";
import { planner } from "../story/controller.svelte";

export type Work = W.Work;
export type Mode = W.Mode;
/** A revision pass inside Edit: its number, his name for it, and when it began. */
export interface Pass {
  n: number;
  name?: string;
  from: string;
}

/** Modes the app can do (all of them since Publish, 0.15.0). */
const AVAILABLE: Mode[] = ["plan", "write", "edit", "submit", "order", "publish"];

class Works {
  store: W.WorkStore | null = null;
  /** Bumped when anything a work depends on changed. */
  rev = $state(0);
  stats: W.DeviceStats[] = $state.raw([]);
  /** The open work (its path), and what he is doing with it. */
  open: string | null = $state(null);
  mode: Mode = $state("write");
  /** Asks the frame to show the Library, a work's home, or a mode's screen. */
  want = $state({ what: "" as "" | "library" | "home" | "mode", n: 0 });
  sprint: { ends: number; start: number; minutes: number } | null = $state(null);
  private platform: Platform | null = null;
  private statsTimer: ReturnType<typeof setTimeout> | null = null;

  async opened(p: Platform) {
    this.platform = p;
    this.store = new W.WorkStore(p);
    this.store.onChange(() => this.rev++);
    await this.store.load();
    void this.repairKinds();
    this.stats = await W.loadStats(p);
    const last = settings.work;
    this.open = last && this.find(last) ? last : null;
    this.mode = (settings.workMode as Mode) ?? "write";
    this.rev++;
  }

  /** Once per vault: the genre tags an earlier version wrote wrongly (Poesie as Short stories), once tags are read. */
  private async repairKinds(tries = 0) {
    if (settings.tagKindsFixed) return;
    const tags = organizer.store;
    if (!tags || !tags.categories.length) {
      if (tries < 40) setTimeout(() => void this.repairKinds(tries + 1), 500);
      return;
    }
    await this.store?.repairTagKinds((id) => tags.category(id)?.name ?? "");
    settings.tagKindsFixed = true;
    saveSettings();
  }

  changed(c: Change) {
    void this.store?.changed(c);
    if (c.path.startsWith(W.STATS + "/") && this.platform) void W.loadStats(this.platform).then((s) => (this.stats = s));
    if (c.type === "renamed" && this.open && (this.open === c.from || this.open.startsWith(c.from + "/"))) this.open = c.path + this.open.slice(c.from.length);
    if (c.type !== "modified") this.rev++;
  }

  // ── which works there are ──────────────────────────────────────────────────────────────────────────────────

  /** Every work, worked out again when files, plans, tags or works change. */
  get list(): Work[] {
    void this.rev;
    void organizer.rev;
    void planner.plansTick;
    void ws.entries;
    const store = organizer.store;
    const tagName = (id: string) => store?.category(id)?.name ?? "";
    return W.resolveWorks({
      items: ws.entries.map((e) => ({ path: e.path, folder: e.kind === "folder" })),
      files: [...(this.store?.files.values() ?? [])],
      plans: planner.all().map((p) => ({ folder: p.folder, kind: p.keptKind ?? p.kind })),
      tagsOf: (p) => store?.tagsOf(p) ?? [],
      // his own answer wins, "not a kind" included: only without a store is the name guessed
      kindOfTag: (id) => (this.store ? this.store.kindOfTag(id, tagName(id)) : W.guessKind(tagName(id))),
    });
  }
  find(path: string): Work | null {
    return this.list.find((w) => w.path === path) ?? null;
  }
  /** The work a note belongs to. */
  workOf(path: string | null): Work | null {
    return path ? W.workOf(this.list, path) : null;
  }
  get current(): Work | null {
    return this.open ? this.find(this.open) : null;
  }
  modesOf(w: Work | null): Mode[] {
    if (!w) return [];
    const f = this.flowOf(w);
    if (f) return f.stages.filter((m) => AVAILABLE.includes(m));
    return W.modesOf(w.kind, w.data?.modes).filter((m) => AVAILABLE.includes(m));
  }

  // ── flows (0.35.0): the stages a story goes through, his way ───────────────────────────────────────────────
  /** Ready-made flows, then his own. */
  get flows(): W.Flow[] {
    void this.rev;
    return [...W.FLOWS, ...(this.store?.flows.mine ?? [])];
  }
  get mine(): W.Flow[] {
    void this.rev;
    return this.store?.flows.mine ?? [];
  }
  get defaultFlow(): string {
    void this.rev;
    const d = this.store?.flows.default ?? W.KIND_FLOW;
    return this.flows.some((f) => f.id === d) ? d : W.KIND_FLOW;
  }
  flowById(id: string | null | undefined): W.Flow | null {
    return id ? (this.flows.find((f) => f.id === id) ?? null) : null;
  }
  /** The flow a work follows: its own, else the default for stories and poems; null means its kind's stages. */
  flowOf(w: Work | null): W.Flow | null {
    if (!w) return null;
    const own = this.flowById(w.data?.flow as string | undefined);
    if (own) return own.id === W.KIND_FLOW ? null : own;
    if (w.data?.modes) return null;
    if (!["novel", "short", "poem"].includes(w.kind)) return null;
    const d = this.flowById(this.defaultFlow);
    return d && d.id !== W.KIND_FLOW ? d : null;
  }
  /** The flow's id shown for a work: its own pick, or "" when it follows the default. */
  ownFlow(w: Work): string {
    const id = w.data?.flow as string | undefined;
    return id && this.flowById(id) ? id : "";
  }
  async setFlow(w: Work, id: string | null) {
    await this.store?.update(w.path, w.kind, { flow: id ?? undefined, modes: undefined });
    if (this.open === w.path && !this.modesOf(w).includes(this.mode) && this.modesOf(w).length) this.mode = this.modesOf(w)[0];
  }
  async saveFlows(mine: W.Flow[], def: string) {
    await this.store?.setFlows({ mine, default: def });
  }
  /** Where a story is: the stage he moved it to, else the first of its flow that is not Plan once it has text. */
  stageOf(w: Work): Mode | null {
    const list = this.modesOf(w);
    const at = w.data?.stage as Mode | undefined;
    if (at && list.includes(at)) return at;
    if (list[0] === "plan" && !planner.store?.get(w.path)?.blocks.length) return "plan";
    return list.includes("write") ? "write" : (list[0] ?? null);
  }
  /** "Done with Write: on to Edit": the story moves to a stage; the day each stage was left is kept, and when each
   *  was entered. Reaching Edit starts its first revision pass; coming back to Edit later starts another. */
  async setStage(w: Work, m: Mode) {
    const list = this.modesOf(w);
    const cur = this.stageOf(w);
    const days = { ...((w.data?.stageDays as Record<string, string> | undefined) ?? {}) };
    const from = { ...((w.data?.stageFrom as Record<string, string> | undefined) ?? {}) };
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    if (cur && list.indexOf(m) > list.indexOf(cur)) for (const s of list.slice(list.indexOf(cur), list.indexOf(m))) days[s] ??= today;
    for (const s of list.slice(list.indexOf(m))) delete days[s];
    from[m] = now;
    let passes = this.storedPasses(w);
    if (m === "edit" && cur !== "edit") passes = [...passes, { n: passes.length + 1, from: now }];
    await this.store?.update(w.path, w.kind, { stage: m, stageDays: Object.keys(days).length ? days : undefined, stageFrom: from, passes: passes.length ? passes : undefined });
  }

  // ── revision passes and tags (0.36.0, his ask: "see what came when … through tags picked up depending on where I
  // stood in the flow"): every comment and version is tagged with the stage, or the revision pass, it was made in ──
  private storedPasses(w: Work): Pass[] {
    const raw = w.data?.passes;
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((p): p is Pass => !!p && typeof p === "object" && typeof (p as Pass).n === "number" && typeof (p as Pass).from === "string")
      .map((p) => ({ n: p.n, from: p.from, ...(typeof p.name === "string" && p.name ? { name: p.name } : {}) }));
  }
  /** The story's revision passes; at Edit (or after it) with none kept yet, pass 1 is taken as started when the stage
   *  before Edit was left. */
  passesOf(w: Work): Pass[] {
    void this.rev;
    const kept = this.storedPasses(w);
    if (kept.length) return kept;
    const list = this.modesOf(w);
    const at = this.stageOf(w);
    const e = list.indexOf("edit");
    if (e < 0 || !at || list.indexOf(at) < e) return [];
    const days = (w.data?.stageDays as Record<string, string> | undefined) ?? {};
    const before = list[e - 1];
    return [{ n: 1, from: before && days[before] ? `${days[before]}T23:59:59.999Z` : "" }];
  }
  /** "Start pass 3": the current pass ends here, the next begins (named if he gives a name). */
  async startPass(w: Work, name?: string) {
    const passes = this.passesOf(w);
    const next: Pass = { n: (passes[passes.length - 1]?.n ?? 0) + 1, from: new Date().toISOString(), ...(name ? { name } : {}) };
    await this.store?.update(w.path, w.kind, { passes: [...passes, next], ...(this.stageOf(w) !== "edit" ? { stage: "edit" } : {}) });
  }
  async namePass(w: Work, n: number, name: string) {
    const passes = this.passesOf(w).map((p) => (p.n === n ? { ...p, name: name.trim() || undefined } : p)).map((p) => (p.name ? p : { n: p.n, from: p.from }));
    await this.store?.update(w.path, w.kind, { passes });
  }
  passLabel = (p: Pass) => `Pass ${p.n}`;
  /** The tag of something made at `iso` in a story: Plan, Draft (Write), Pass 2, Submit…; null when the story kept
   *  no dates yet (made before 0.35.0's stages). */
  tagOf(w: Work, iso: string): { label: string; title: string } | null {
    const list = this.modesOf(w);
    const at = this.stageOf(w);
    const passes = this.passesOf(w);
    const days = (w.data?.stageDays as Record<string, string> | undefined) ?? {};
    const from = (w.data?.stageFrom as Record<string, string> | undefined) ?? {};
    const name = (m: Mode) => (m === "write" ? "Draft" : W.MODE_NAMES[m]);
    const passAt = () => {
      let p = passes[0];
      for (const x of passes) if (!x.from || x.from <= iso) p = x;
      return { label: this.passLabel(p), title: p.name ? `${this.passLabel(p)}: ${p.name}` : this.passLabel(p) };
    };
    if (passes.length && passes[0].from && iso >= passes[0].from && (!days.edit || iso.slice(0, 10) <= days.edit)) return passAt();
    const d = iso.slice(0, 10);
    for (const m of list) {
      if (m === at) break;
      if (days[m] && d <= days[m]) return m === "edit" && passes.length ? passAt() : { label: name(m), title: `Made during ${W.MODE_NAMES[m]}` };
    }
    if (at && (Object.keys(days).length || (from[at] && iso >= from[at]))) return at === "edit" && passes.length ? passAt() : { label: name(at), title: `Made during ${W.MODE_NAMES[at]}` };
    return null;
  }
  /** The note a work opens on in Write: a note work is its note; a folder, the note last worked on inside it, the
   *  plan's first chapter, or its first note. */
  mainNote(w: Work): string | null {
    if (!w.folder) return w.path;
    const inside = (p: string) => p.startsWith(w.path + "/") && isNote(p) && !p.split("/").some((x) => x.startsWith("_"));
    const recent = organizer.recent?.list(1, [{ kind: "open", join: "or" }, { kind: "edit", join: "or" }], inside)[0]?.path;
    if (recent) return recent;
    const plan = planner.all().find((p) => p.folder === w.path);
    const first = plan?.order.map((id) => plan.blocks.find((b) => b.id === id)?.note).find((n) => n && ws.entries.some((e) => e.path === n));
    if (first) return first;
    return ws.entries.filter((e) => e.kind === "file" && inside(e.path)).map((e) => e.path).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))[0] ?? null;
  }
  /** The notes of a folder work, for the binder: chapters in the plan's order first, then the rest by name. */
  /** A work's notes, in manuscript order (0.28.0, his note: "it makes no sense at all"). Each item at the top has a
   *  role: chapter (the manuscript), notes, research, or left out. Guessed: the Story Planner plan's notes are the
   *  chapters if there is a plan; otherwise what has a chapter number in its name ("Capitolo 15", "In Spagna-Capitolo
   *  16", a folder "Capitolo 1"); with no numbers at all, everything. He can change any role and the order (drag in
   *  the binder, or Sort: by chapter number, by name, or his own order). His own order is File Organizer's Custom
   *  order of the folder, so Files and the Obsidian plugin show the same; roles and the sorting live in the work's file. */
  notesOf(w: Work): { path: string; depth: number; folder: boolean; chapter: boolean; role: W.Role }[] {
    if (!w.folder) return [];
    void organizer.rev;
    const plan = planner.all().find((p) => p.folder === w.path);
    const order = plan ? plan.order.map((id) => plan.blocks.find((b) => b.id === id)?.note).filter((n): n is string => !!n) : [];
    const items = ws.entries.filter((e) => e.path.startsWith(w.path + "/") && !e.path.slice(w.path.length + 1).split("/").some((x) => x.startsWith("_") || x.startsWith(".")) && (e.kind === "folder" || isNote(e.path)));
    const byDir = new Map<string, typeof items>();
    for (const e of items) {
      const d = parentOf(e.path);
      if (!byDir.has(d)) byDir.set(d, []);
      byDir.get(d)!.push(e);
    }
    // his order from Files (File Organizer), folder by folder
    const tree = organizer.store ? organizer.tree() : null;
    const filesRank = new Map<string, number>();
    const rankIn = (dir: string) => {
      const node = tree?.get(dir);
      if (node && organizer.store) organizer.store.ordered(node).forEach((c, i) => filesRank.set(c.path, i));
    };
    const fr = (p: string) => filesRank.get(p) ?? 1e6;
    const name = (p: string) => p.split("/").pop()!.replace(/\.md$/i, "");
    const data = (w.data ?? {}) as { roles?: Record<string, W.Role>; sortBy?: "number" | "name" | "own" };
    const roles = data.roles ?? {};
    const top = byDir.get(w.path) ?? [];
    rankIn(w.path);
    const planRank = (p: string) => {
      const i = order.findIndex((n) => n === p || n.startsWith(p + "/"));
      return i < 0 ? 1e6 : i;
    };
    const anyNumbered = top.some((e) => W.chapterNumber(name(e.path)) !== null);
    const roleOf = (p: string): W.Role => {
      if (roles[p]) return roles[p];
      const chapter = order.length ? planRank(p) < 1e6 : !anyNumbered || W.chapterNumber(name(p)) !== null;
      return chapter ? "chapter" : W.guessRole(name(p));
    };
    const sortBy = data.sortBy ?? (order.length ? "plan" : anyNumbered ? "number" : "own");
    const nat = (a: string, b: string) => name(a).localeCompare(name(b), undefined, { numeric: true });
    const cmp = (a: string, b: string) =>
      sortBy === "plan" ? planRank(a) - planRank(b) || fr(a) - fr(b)
      : sortBy === "number" ? (W.chapterNumber(name(a)) ?? 1e5) - (W.chapterNumber(name(b)) ?? 1e5) || fr(a) - fr(b) || nat(a, b)
      : sortBy === "name" ? nat(a, b)
      : fr(a) - fr(b) || nat(a, b);
    const out: { path: string; depth: number; folder: boolean; chapter: boolean; role: W.Role }[] = [];
    const walk = (dir: string, depth: number, role: W.Role) => {
      rankIn(dir);
      const kids = (byDir.get(dir) ?? []).sort((a, b) => (sortBy === "plan" ? planRank(a.path) - planRank(b.path) : 0) || (sortBy === "name" ? nat(a.path, b.path) : fr(a.path) - fr(b.path)) || nat(a.path, b.path));
      for (const k of kids) {
        out.push({ path: k.path, depth, folder: k.kind === "folder", chapter: role === "chapter", role });
        if (k.kind === "folder") walk(k.path, depth + 1, role);
      }
    };
    for (const role of ["chapter", "notes", "research", "out"] as const)
      for (const k of top.filter((e) => roleOf(e.path) === role).sort((a, b) => cmp(a.path, b.path))) {
        out.push({ path: k.path, depth: 0, folder: k.kind === "folder", chapter: role === "chapter", role });
        if (k.kind === "folder") walk(k.path, 1, role);
      }
    return out;
  }
  /** An item's role at the top of a work (chapter, notes, research, out). */
  async setRole(w: Work, path: string, role: W.Role) {
    const d = (w.data ?? {}) as { roles?: Record<string, W.Role> };
    await this.store?.update(w.path, w.kind, { roles: { ...(d.roles ?? {}), [path]: role } });
  }
  /** How the work's items are sorted: by chapter number, by name, or his own order (File Organizer's Custom order). */
  async setSortBy(w: Work, by: "number" | "name" | "own") {
    await this.store?.update(w.path, w.kind, { sortBy: by });
  }
  /** His own order, after a drag in the binder: the folder's Custom order in File Organizer, and the work sorts by it. */
  async reorder(w: Work, dir: string, paths: string[]) {
    organizer.store?.setOrder(dir, paths);
    if ((w.data as { sortBy?: string } | undefined)?.sortBy !== "own") await this.setSortBy(w, "own");
  }

  // ── opening a work, and its modes ─────────────────────────────────────────────────────────────────────────

  /** Opens a work on its home, or straight into a mode. */
  async enter(path: string, mode?: Mode) {
    const w = this.find(path);
    if (!w) return;
    this.open = path;
    settings.work = path;
    saveSettings();
    if (mode) await this.setMode(mode);
    else this.want = { what: "home", n: this.want.n + 1 };
  }
  leave() {
    this.open = null;
    settings.work = null;
    saveSettings();
  }
  showLibrary() {
    this.want = { what: "library", n: this.want.n + 1 };
  }

  /** Switches the open work's mode: the story's screens move into Plan, Edit and Order; Write and Submit open the note. */
  private modeSeq = 0;
  async setMode(m: Mode) {
    const w = this.current;
    if (!w) return;
    const mine = ++this.modeSeq;
    this.mode = m;
    settings.workMode = m;
    saveSettings();
    const storyKey = w.path;
    if (m === "plan" || m === "edit" || m === "order") {
      if (planner.key !== storyKey) await planner.showStory(storyKey, false);
      // a later choice (a tap while the story was opening) wins
      if (mine !== this.modeSeq) return;
      if (m === "plan") planner.setUi({ view: "plan" });
      else if (m === "edit") planner.setUi({ view: "edit", showMs: true });
      else planner.setUi({ view: "edit", showMs: false, editPane: "board" });
    } else {
      const note = this.mainNote(w);
      if (note) ws.openNote(note);
    }
    this.want = { what: "mode", n: this.want.n + 1 };
  }

  // ── marking works ──────────────────────────────────────────────────────────────────────────────────────────

  /** "This is a novel…": gives a folder or note a kind; a story plan's kind follows for the kinds it knows. */
  async mark(path: string, kind: W.KnownKind) {
    await this.store?.setKind(path, kind);
    const info = W.kindInfo(kind);
    const plan = planner.store?.get(path);
    if (plan && info?.planner && plan.kind !== info.planner) await planner.store!.save({ ...plan, kind: info.planner });
    this.rev++;
  }
  /** "Not a work any more": only the app's file goes (or says "none", when a plan or a tag would still make it one). */
  async unmark(path: string) {
    const w = this.find(path);
    const still = !!w && (w.from === "plan" || w.from === "tag" || w.from === "folder-tag" || !!planner.store?.get(path));
    await this.store?.unmark(path, still);
    if (this.open === path) this.leave();
    this.rev++;
  }
  async setGoal(w: Work, words: number | null, date: string | null) {
    await this.store?.update(w.path, w.kind, { goal: words ? { words, ...(date ? { date } : {}) } : undefined });
  }
  /** Archived works go on the Library's folded "Archived" shelf; nothing else about them changes. */
  async setArchived(w: Work, on: boolean) {
    await this.store?.update(w.path, w.kind, { archived: on ? true : undefined });
    ws.say(on ? `“${w.title}” is on the Archived shelf.` : `“${w.title}” is back on its shelf.`);
  }
  /** A picture in the vault shown for the work in the Library and on its home; null takes it away. */
  async setCover(w: Work, path: string | null) {
    await this.store?.update(w.path, w.kind, { cover: path ?? undefined });
  }
  async setModes(w: Work, modes: Mode[] | null) {
    await this.store?.update(w.path, w.kind, { modes: modes ?? undefined });
  }

  /**
   * A note's property (a chapter's `status` or `synopsis`), set in its text so Obsidian sees it; null removes it.
   * The open note changes in the editor (so the cursor stays put and undo works); any other note is written.
   */
  metaTick = $state(0);
  /** 0.31.0: each work's words as its home last counted them (kept on this device), for the Library's progress line. */
  counted: Record<string, number> = $state((() => { try { return JSON.parse(localStorage.getItem("wb.counted") ?? "{}"); } catch { return {}; } })());
  setCounted(path: string, n: number) {
    if (this.counted[path] === n) return;
    this.counted[path] = n;
    try { localStorage.setItem("wb.counted", JSON.stringify(this.counted)); } catch { /* full or off */ }
  }
  async setMeta(path: string, key: "status" | "synopsis", value: string | null) {
    const p = ws.platform;
    if (!p) return;
    if (ws.active === path) {
      const old = ws.hooks.text();
      if (old !== null) {
        const next = W.withProperty(old, key, value);
        let a = 0;
        while (a < old.length && a < next.length && old[a] === next[a]) a++;
        let b = 0;
        while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
        ws.hooks.apply([{ from: a, to: old.length - b, insert: next.slice(a, next.length - b) }], "input.property");
        await ws.flushAll();
        this.metaTick++;
        return;
      }
    }
    await ws.flushAll();
    const text = await p.read(path);
    if (text === null) return;
    await p.write(path, W.withProperty(text, key, value));
    this.metaTick++;
  }

  /** New work…: makes the folder or note from the kind's template, marks it, and opens it. */
  async create(kind: W.KnownKind, name: string, where: string): Promise<string | null> {
    const p = ws.platform;
    if (!p) return null;
    const t = W.templateFor(kind, name, settings.languages[0] ?? "en");
    const target = where ? `${where}/${t.path}` : t.path;
    let made: string;
    if (t.folder) {
      made = await ws.newFolderNamed(target);
      for (const f of t.folders) await p.mkdir(`${made}/${f}`).catch(() => {});
      for (const n of t.notes) await p.create(`${made}/${n.path}`, n.text).catch(() => {});
    } else made = await p.create(target, "");
    await ws.refresh();
    await this.mark(made, kind);
    return made;
  }

  // ── words per day ──────────────────────────────────────────────────────────────────────────────────────────

  /** Today's words for this device (all notes, and per work), written to `_stats/<device>.md` a moment later. */
  recordSoon() {
    if (this.statsTimer) clearTimeout(this.statsTimer);
    this.statsTimer = setTimeout(() => void this.recordNow(), 4000);
  }
  async recordNow() {
    this.statsTimer = null;
    const p = this.platform;
    const t = settings.today;
    if (!p || !t?.day) return;
    let all = 0;
    const per: Record<string, number> = {};
    for (const path of Object.keys(t.now)) {
      const n = Math.max(0, t.now[path] - (t.start[path] ?? t.now[path]));
      if (!n) continue;
      all += n;
      const w = this.workOf(path);
      if (w) per[w.path] = (per[w.path] ?? 0) + n;
    }
    const file = W.statsFile(p.device);
    const mine = this.stats.find((s) => s.device === p.device) ?? { device: p.device, days: {} };
    if ((mine.days[t.day] ?? 0) === all && Object.entries(per).every(([w, n]) => mine.works?.[w]?.[t.day] === n)) return;
    const next = W.record(mine, t.day, all, per);
    await p.write(file, W.writeStats(next));
    this.stats = [...this.stats.filter((s) => s.device !== p.device), next];
  }
  days(work?: string): Record<string, number> {
    return W.total(this.stats, work);
  }

  startSprint(minutes: number, today: number) {
    this.sprint = { ends: Date.now() + minutes * 60_000, start: today, minutes };
  }
}

export const works = new Works();
export { titleOf };
