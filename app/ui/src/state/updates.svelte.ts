// 0.39.0 (his ask): the app finds its own updates on GitHub's Releases page and installs them, so a new test build
// no longer has to be downloaded and installed by hand.
//
// - The check: GitHub's list of releases (every build is a pre-release, so "latest" would skip them). The newest
//   release above this version that already carries this device's file wins: CI makes the release first and adds the
//   files a few minutes later, so a release without its APK yet is not offered.
// - The phone: MainActivity (scripts/android-activity.mjs) gives the page `window.WBUpdater`. It downloads the APK
//   straight into Android's package installer and Android asks once "Update this app?"; the first time, Android
//   first asks to allow installing apps from Writer’s Block, and the download starts by itself on the way back.
// - The laptop (0.40.0, his ask): Rust downloads this installation's file (src-tauri/src/update.rs: the Windows
//   installer, the AppImage, or the .deb / .rpm it was installed from); when it is in, the screen saves everything
//   and Rust installs it and starts the new version.
import { host, inTauri } from "../host";
import { commands } from "../bindings";
import { saveSettingsNow } from "./settings.svelte";
import { settings } from "./settings.svelte";
import { ws } from "./workspace.svelte";

export const REPO = "nannolo45/writers-block";
const API = `https://api.github.com/repos/${REPO}/releases?per_page=10`;
/** The only place the phone's installer accepts files from (MainActivity checks it too). */
export const DOWNLOADS = `https://github.com/${REPO}/releases/download/`;
/** Automatic checks: when the app opens, then at most this often when it comes back. */
const EVERY = 6 * 60 * 60 * 1000;

interface Bridge {
  /** "ok", or why not. */
  install(url: string): Promise<string>;
  state(): Promise<{ phase: Phase; got: number; total: number; error: string }>;
  /** Laptop: installs what was downloaded (the app closes and the new one opens). */
  apply?(): Promise<void>;
  /** Stops the download (his ask: a way to stop an update). */
  cancel(): Promise<void>;
}
/** The phone's, from MainActivity. */
interface Android {
  install(url: string): string;
  state(): string;
  /** From 0.40.0 (older builds have none). */
  cancel?(): void;
  /** From 0.42.4: may the app open from the background ("Display over other apps")? */
  canReopen?(): boolean;
  askReopen?(): void;
}
const android = (): Android | null => (typeof window !== "undefined" ? ((window as unknown as { WBUpdater?: Android }).WBUpdater ?? null) : null);
/** The laptop's, from Rust; only where the app was installed from a release (`update_kind` is not "none"). */
const desktop: Bridge = {
  async install(url) {
    try {
      await commands.updateDownload(url);
      return "ok";
    } catch (e) {
      return String(e);
    }
  },
  state: async () => {
    const s = await commands.updateState();
    return { phase: s.phase as Phase, got: s.got ?? 0, total: s.total ?? 0, error: s.error };
  },
  apply: async () => void (await commands.updateApply()),
  cancel: async () => void (await commands.updateCancel()),
};

export interface Release {
  version: string;
  /** The file for this device. */
  url: string;
  size: number;
  page: string;
}

type Phase = "idle" | "checking" | "none" | "found" | "permission" | "download" | "ready" | "installing" | "confirm" | "done" | "error";

class Updates {
  phase: Phase = $state("idle");
  release: Release | null = $state(null);
  got = $state(0);
  total = $state(0);
  error = $state("");
  checkedAt = $state(0);
  current = "";
  os = "";
  /** Which release file fits this installation: android, windows, appimage, deb, rpm, none. */
  kind = $state("");
  /** Phone: may the app open from the background (the update's question over other apps, reopening after)?
   *  null: this build cannot tell (not the phone). Read again each time the app comes back. */
  reopen: boolean | null = $state(null);
  private poll: ReturnType<typeof setInterval> | null = null;

  private bridge(): Bridge | null {
    const a = android();
    if (a)
      return {
        install: async (url) => a.install(url),
        state: async () => JSON.parse(a.state()),
        cancel: async () => a.cancel?.(),
      };
    return inTauri && ["windows", "appimage", "deb", "rpm"].includes(this.kind) ? desktop : null;
  }

  /** Can this device install by itself, or only download in the browser (a copy not installed from a release)? */
  get inApp() {
    return !!android() || ["windows", "appimage", "deb", "rpm"].includes(this.kind);
  }

  /** Reads Android's "Display over other apps" for Writer’s Block again (after its settings page). */
  readReopen() {
    const a = android();
    this.reopen = a?.canReopen ? !!a.canReopen() : null;
  }

  /** Opens Android's page to allow (or take back) opening from the background. */
  askReopen() {
    android()?.askReopen?.();
  }

  start(current: string, os: string) {
    this.current = current;
    this.os = os;
    this.readReopen();
    if (!host.inApp) return;
    void commands
      .updateKind()
      .then((k) => (this.kind = k))
      .catch(() => (this.kind = os === "android" ? "android" : "none"))
      .finally(() => setTimeout(() => void this.auto(), 4000));
  }

  /** On opening and on coming back: quietly, at most every few hours; a found update shows a message. */
  async auto() {
    this.readReopen();
    if (!host.inApp || !settings.updateCheck || !this.current) return;
    if (Date.now() - this.checkedAt < EVERY) return;
    const r = await this.check();
    if (r) ws.say(`Writer’s Block ${r.version} is ready`, { label: "Update", run: () => void this.install() }, 20000);
  }

  /** Looks on GitHub. Returns the update, or null when this is the newest (or the check failed: see `error`). */
  async check(): Promise<Release | null> {
    if (["download", "ready", "installing", "confirm", "permission"].includes(this.phase)) return this.release;
    this.phase = "checking";
    this.error = "";
    try {
      const res = await fetch(API, { headers: { Accept: "application/vnd.github+json" } });
      if (!res.ok) throw new Error(res.status === 403 ? "GitHub asks to wait a little (too many checks)." : `GitHub answered ${res.status}.`);
      const list = (await res.json()) as GhRelease[];
      this.checkedAt = Date.now();
      this.release = pick(list, this.current, this.kind && this.kind !== "none" ? this.kind : this.os);
      this.phase = this.release ? "found" : "none";
      return this.release;
    } catch (e) {
      this.phase = "error";
      this.error = e instanceof Error && !/fetch/i.test(e.message) ? e.message : "No connection to GitHub.";
      return null;
    }
  }

  /** Download and install (a copy not installed from a release: the file opens in the browser). */
  async install() {
    const r = this.release ?? (await this.check());
    if (!r) return;
    const b = this.bridge();
    if (!b) {
      await host.openWeb(r.url);
      return;
    }
    this.got = 0;
    this.total = r.size;
    this.error = "";
    const answer = await b.install(r.url);
    if (answer !== "ok") {
      this.phase = "error";
      this.error = answer;
      return;
    }
    this.phase = "download";
    this.follow();
  }

  /** The download, read twice a second until Android's own screen takes over, or (laptop) it is in. */
  private follow() {
    if (this.poll) clearInterval(this.poll);
    this.poll = setInterval(async () => {
      const b = this.bridge();
      if (!b) return;
      try {
        const s = await b.state();
        this.got = s.got;
        if (s.total > 0) this.total = s.total;
        this.error = s.error;
        this.phase = s.phase === "idle" ? "found" : s.phase;
        if (s.phase === "error" || s.phase === "done" || s.phase === "idle") this.stop();
        if (s.phase === "ready" && b.apply) {
          this.stop();
          await this.apply(b);
        }
      } catch {
        this.stop();
      }
    }, 500);
  }

  /** Can the update be stopped now? (Not once installing: Android's own screen has its Cancel.) */
  get stoppable() {
    return ["download", "permission"].includes(this.phase);
  }

  /** Stops the download; the update stays offered (Update starts it again). */
  async cancel() {
    const b = this.bridge();
    if (!b) return;
    await b.cancel();
    this.stop();
    this.got = 0;
    this.error = "";
    this.phase = this.release ? "found" : "idle";
  }

  /** Laptop: everything saved, then Rust installs and the new version opens. */
  private async apply(b: Bridge) {
    this.phase = "installing";
    try {
      await ws.flushAll();
      await saveSettingsNow();
      await b.apply!();
    } catch (e) {
      this.phase = "error";
      this.error = String(e instanceof Error ? e.message : e);
      // a refused password leaves the file downloaded: Update tries again
      const s = await b.state().catch(() => null);
      if (s?.phase === "ready") this.phase = "found";
    }
  }

  private stop() {
    if (this.poll) clearInterval(this.poll);
    this.poll = null;
  }

  /** One line for Settings and the message. */
  get status(): string {
    const r = this.release;
    switch (this.phase) {
      case "checking":
        return "Looking on GitHub…";
      case "none":
        return `You have the newest (${this.current}).`;
      case "found":
        return `${r?.version} is ready (${mb(r?.size ?? 0)}).`;
      case "permission":
        return "Allow Writer’s Block to install apps, then come back: the download starts by itself.";
      case "download":
        return `Downloading ${r?.version}… ${this.total > 0 ? Math.round((this.got / this.total) * 100) + "%" : mb(this.got)}`;
      case "installing":
        return this.kind === "deb" || this.kind === "rpm" ? "Installing: give your password in the window that opens." : "Installing: the app closes and opens again.";
      case "confirm":
        return "Android asks to install it: tap Update. The app restarts.";
      case "done":
        return "Installed.";
      case "error":
        return this.error || "Something went wrong.";
      default:
        return "";
    }
  }
}

const mb = (n: number) => `${(n / 1048576).toFixed(n < 10485760 ? 1 : 0)} MB`;

interface GhRelease {
  tag_name: string;
  draft: boolean;
  html_url: string;
  assets: { name: string; size: number; browser_download_url: string }[];
}

/** "0.38.2" → [0, 38, 2]; a tag's "v" is dropped. */
export function parts(v: string): number[] {
  return v.replace(/^v/, "").split(/[.-]/).slice(0, 3).map((x) => parseInt(x, 10) || 0);
}

export function newer(a: string, b: string): boolean {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}

/** Which file an installation takes from a release (`kind` from update_kind; "linux" alone means the AppImage). */
export function fileFor(kind: string, names: string[]): string | undefined {
  const FILES: Record<string, RegExp> = { android: /\.apk$/i, windows: /-setup\.exe$/i, appimage: /\.AppImage$/, linux: /\.AppImage$/, deb: /\.deb$/, rpm: /\.rpm$/ };
  const test = FILES[kind];
  return test ? names.find((n) => test.test(n)) : undefined;
}

/** The newest release above `current` that already has this device's file. */
export function pick(list: GhRelease[], current: string, os: string): Release | null {
  let best: Release | null = null;
  for (const r of list) {
    if (r.draft || !newer(r.tag_name, current)) continue;
    const name = fileFor(os, r.assets.map((a) => a.name));
    const a = r.assets.find((x) => x.name === name);
    if (!a || !a.browser_download_url.startsWith(DOWNLOADS)) continue;
    const version = r.tag_name.replace(/^v/, "");
    if (!best || newer(version, best.version)) best = { version, url: a.browser_download_url, size: a.size, page: r.html_url };
  }
  return best;
}

export const updates = new Updates();
