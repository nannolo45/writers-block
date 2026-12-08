// Sync with GitHub, as the screen sees it: the settings, what is happening now, the last run, and when to run.
// The work is in Rust (crates/sync); this decides when, saves the open notes first, and says what happened.
//
// When it runs (PLAN, section 7, "Backgrounding"): when the vault opens, 10 s after the last save, when the app goes
// to the background, back in the app after a minute or more away, every 5 minutes while it is in sight (not in the
// background: battery), and on the button. "Auto sync off" leaves only the button.
import { host, type PlanView, type SyncInfo, type SyncMode, type SyncProgress, type SyncSettings, type SyncStats } from "../host";
import { ws, titleOf } from "./workspace.svelte";

const AFTER_SAVE_MS = 10_000;
const EVERY_MS = 5 * 60_000;

export interface LogLine {
  at: number;
  ok: boolean;
  text: string;
  detail: string[];
}

const emptyView = (): PlanView => ({ send: [], send_delete: [], receive: [], receive_delete: [] });

class Sync {
  info: SyncInfo | null = $state(null);
  running = $state(false);
  progress: SyncProgress | null = $state(null);
  error = $state("");
  /** Changes waiting for an OK (ask rules), shown in the panel with tick boxes. */
  held: PlanView = $state(emptyView());
  /** This session's runs, newest first. */
  log: LogLine[] = $state([]);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private every: ReturnType<typeof setInterval> | null = null;
  private again = false;

  get configured() {
    return !!this.info?.configured;
  }

  async load() {
    try {
      this.info = await host.syncGet();
    } catch {
      this.info = null;
    }
    host.onSyncProgress((p) => (this.progress = p));
    if (this.every) clearInterval(this.every);
    // every 5 minutes while the app is in sight; in the background the phone sleeps, and leaving already synced
    this.every = setInterval(() => {
      if (typeof document === "undefined" || document.visibilityState !== "hidden") this.auto();
    }, EVERY_MS);
  }

  async save(settings: SyncSettings, token?: string) {
    this.info = await host.syncSet(settings, token);
  }

  async fromObsidian() {
    this.info = await host.syncFromObsidian();
  }

  /** A note was saved: sync a little later, once typing has paused. */
  soon(ms = AFTER_SAVE_MS) {
    if (!this.configured || this.info?.settings.paused) return;
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.run();
    }, ms);
  }

  /** The timer, opening the vault, leaving the app: only when automatic syncing is on. */
  auto(opts: { recheck?: boolean } = {}) {
    if (!this.configured || this.info?.settings.paused) return;
    void this.run({ recheck: opts.recheck });
  }

  /** One sync. The open notes are saved first, so what is sent is what is on the screen. */
  async run(opts: { mode?: SyncMode; recheck?: boolean; repair?: boolean; approved?: { paths: string[]; excluded: string[] } } = {}): Promise<SyncStats | null> {
    if (!this.configured) return null;
    if (this.running) {
      this.again = true; // another one right after, so nothing waits five minutes
      return null;
    }
    this.running = true;
    this.error = "";
    this.progress = { stage: "checking", pull: 0, push: 0, text: "Checking GitHub…" };
    let stats: SyncStats | null = null;
    try {
      await ws.flushAll();
      stats = await host.syncRun({ ...opts, offset_min: -new Date().getTimezoneOffset(), tags: this.tagsForRules() });
      this.report(stats);
    } catch (e) {
      this.error = String(e instanceof Error ? e.message : e).replace(/^Error: /, "");
      this.log = [{ at: Date.now(), ok: false, text: this.error, detail: [] }, ...this.log].slice(0, 40);
    } finally {
      this.running = false;
      this.progress = null;
      try {
        this.info = await host.syncGet();
      } catch {}
      if (this.again) {
        this.again = false;
        this.soon(1500);
      }
    }
    return stats;
  }

  /** Gives File Organizer's tags of every file (own and from its folders), set by the organizer. */
  tagsOf: (() => Record<string, string[]>) | null = null;
  /** The tags, only when an ask rule on tags is on (they are not needed otherwise). */
  private tagsForRules(): Record<string, string[]> | undefined {
    const s = this.info?.settings;
    if (!s || s.ask_mode !== "rules") return undefined;
    const rules = s.ask_rules as { kind?: string; on?: boolean }[];
    if (!rules.some((r) => r.kind === "tag" && r.on !== false)) return undefined;
    return this.tagsOf?.() ?? undefined;
  }

  /** What a repair would change, for the author to look at first. */
  preview(mode: SyncMode): Promise<SyncStats> {
    return host.syncRun({ mode, repair: true, preview: true, recheck: true, offset_min: -new Date().getTimezoneOffset() });
  }

  private report(s: SyncStats) {
    this.held = s.held;
    const parts: string[] = [];
    if (s.pulled) parts.push(`${s.pulled} received`);
    if (s.pushed) parts.push(`${s.pushed} sent`);
    if (s.deleted) parts.push(`${s.deleted} deleted`);
    if (s.merged.length) parts.push(`${s.merged.length} merged`);
    const detail = [
      ...s.files.pulled.map((p) => `Received: ${p}`),
      ...s.files.pushed.map((p) => `Sent: ${p}`),
      ...s.files.deleted.map((p) => `Deleted: ${p}`),
      ...s.merged.map((m) => `Merged with ${m.with}: ${m.path}${m.conflicts ? ` (${m.conflicts} place${m.conflicts === 1 ? "" : "s"} marked ⟦…⟧${m.version ? `; their whole text is the version “${m.version}”` : ""})` : ""}`),
      ...s.renamed.map((r) => `Renamed so Windows can store it: ${r}`),
      ...s.failed.map(([p, e]) => `Not saved here: ${p}: ${e}`),
      ...s.warnings,
    ];
    if (parts.length || detail.length) this.log = [{ at: Date.now(), ok: !s.failed.length && !s.warnings.length, text: parts.join(", ") || "Checked", detail }, ...this.log].slice(0, 40);
    // Say what needs saying, once, in plain words.
    for (const m of s.merged) {
      if (m.conflicts && m.how !== "fields") {
        ws.say(
          `“${titleOf(m.path)}” was changed here and on ${m.with}. Both edits are in it; ${m.conflicts === 1 ? "one place where both changed the same words is" : `${m.conflicts} places where both changed the same words are`} marked ⟦…⟧.${m.version ? ` Their whole text is the version “${m.version}”.` : ""}`,
          undefined,
          12000,
        );
      }
    }
    if (s.copies) ws.say(`${s.copies} file${s.copies === 1 ? "" : "s"} differed from GitHub at the first sync: GitHub's was kept and this device's saved as “(local copy)”.`, undefined, 10000);
    if (s.renamed.length) ws.say(s.renamed.length === 1 ? `Renamed “${s.renamed[0].split(" → ")[1]}” so Windows can store it.` : `Renamed ${s.renamed.length} files so Windows can store them.`, undefined, 8000);
    if (s.failed.length) ws.say(`${s.failed.length} file${s.failed.length === 1 ? "" : "s"} could not be saved on this device: ${s.failed[0][0]} (${s.failed[0][1]}). The rest was synced.`, undefined, 12000);
    for (const w of s.warnings) ws.say(w, undefined, 10000);
    if (s.pulled || s.deleted || s.copies || s.merged.length || s.renamed.length) void ws.refresh();
  }

  /** "Synced 14:32", "Syncing…", for the button and the status line. */
  get label(): string {
    if (!this.info) return "";
    if (this.running) return this.progress?.text || "Syncing…";
    if (!this.configured) return "Sync: not set up";
    if (this.error) return "Sync failed";
    const last = this.info.last;
    if (!last) return this.info.settings.paused ? "Auto sync off" : "Not synced yet";
    const t = new Date(last.at).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
    return last.ok ? `Synced ${t}` : `Sync failed ${t}`;
  }

  /** The sync dot: "" (nothing to show yet), ok, busy, needs (failed, or changes waiting for an OK), off. */
  get dot(): "" | "ok" | "busy" | "needs" | "off" {
    if (!this.info) return "";
    return this.running ? "busy" : this.error || this.waiting ? "needs" : !this.configured ? "off" : "ok";
  }
  /** The dot's word: "Synced 14:32", "Sending…", "Needs you". */
  get word(): string {
    const d = this.dot;
    return d === "busy" ? this.label : d === "needs" ? (this.error ? "Sync failed" : "Needs you") : d === "off" ? "Sync: not set up" : this.label;
  }

  get waiting(): number {
    const h = this.held;
    return h.send.length + h.send_delete.length + h.receive.length + h.receive_delete.length;
  }
}

export const sync = new Sync();
