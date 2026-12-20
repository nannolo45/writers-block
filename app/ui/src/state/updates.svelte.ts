// 0.39.0 (his ask): the app finds its own updates on GitHub's Releases page and installs them, so a new test build
// no longer has to be downloaded and installed by hand.
//
// - The check: GitHub's list of releases (every build is a pre-release, so "latest" would skip them). The newest
//   release above this version that already carries this device's file wins: CI makes the release first and adds the
//   files a few minutes later, so a release without its APK yet is not offered.
// - The phone: MainActivity (scripts/android-activity.mjs) gives the page `window.WBUpdater`. It downloads the APK
//   straight into Android's package installer and Android asks once "Update this app?"; the first time, Android
//   first asks to allow installing apps from Writer’s Block, and the download starts by itself on the way back.
// - The laptop: the installer (Windows) or the AppImage (Linux) opens in the browser to download.
import { host } from "../host";
import { settings } from "./settings.svelte";
import { ws } from "./workspace.svelte";

export const REPO = "nannolo45/writers-block";
const API = `https://api.github.com/repos/${REPO}/releases?per_page=10`;
/** The only place the phone's installer accepts files from (MainActivity checks it too). */
export const DOWNLOADS = `https://github.com/${REPO}/releases/download/`;
/** Automatic checks: when the app opens, then at most this often when it comes back. */
const EVERY = 6 * 60 * 60 * 1000;

interface Bridge {
  install(url: string): string;
  state(): string;
}
const bridge = (): Bridge | null => (typeof window !== "undefined" ? ((window as unknown as { WBUpdater?: Bridge }).WBUpdater ?? null) : null);

export interface Release {
  version: string;
  /** The file for this device. */
  url: string;
  size: number;
  page: string;
}

type Phase = "idle" | "checking" | "none" | "found" | "permission" | "download" | "confirm" | "done" | "error";

class Updates {
  phase: Phase = $state("idle");
  release: Release | null = $state(null);
  got = $state(0);
  total = $state(0);
  error = $state("");
  checkedAt = $state(0);
  current = "";
  os = "";
  private poll: ReturnType<typeof setInterval> | null = null;

  /** Can this device install by itself (the phone), or does it download in the browser (the laptop)? */
  get inApp() {
    return !!bridge();
  }

  start(current: string, os: string) {
    this.current = current;
    this.os = os;
    if (!host.inApp) return;
    setTimeout(() => void this.auto(), 4000);
  }

  /** On opening and on coming back: quietly, at most every few hours; a found update shows a message. */
  async auto() {
    if (!host.inApp || !settings.updateCheck || !this.current) return;
    if (Date.now() - this.checkedAt < EVERY) return;
    const r = await this.check();
    if (r) ws.say(`Writer’s Block ${r.version} is ready`, { label: "Update", run: () => void this.install() }, 20000);
  }

  /** Looks on GitHub. Returns the update, or null when this is the newest (or the check failed: see `error`). */
  async check(): Promise<Release | null> {
    if (["download", "confirm", "permission"].includes(this.phase)) return this.release;
    this.phase = "checking";
    this.error = "";
    try {
      const res = await fetch(API, { headers: { Accept: "application/vnd.github+json" } });
      if (!res.ok) throw new Error(res.status === 403 ? "GitHub asks to wait a little (too many checks)." : `GitHub answered ${res.status}.`);
      const list = (await res.json()) as GhRelease[];
      this.checkedAt = Date.now();
      this.release = pick(list, this.current, this.os);
      this.phase = this.release ? "found" : "none";
      return this.release;
    } catch (e) {
      this.phase = "error";
      this.error = e instanceof Error && !/fetch/i.test(e.message) ? e.message : "No connection to GitHub.";
      return null;
    }
  }

  /** Phone: download and install. Laptop: the file opens in the browser. */
  async install() {
    const r = this.release ?? (await this.check());
    if (!r) return;
    const b = bridge();
    if (!b) {
      await host.openWeb(r.url);
      return;
    }
    this.got = 0;
    this.total = r.size;
    this.error = "";
    const answer = b.install(r.url);
    if (answer !== "ok") {
      this.phase = "error";
      this.error = answer;
      return;
    }
    this.phase = "download";
    this.follow();
  }

  /** The phone's download, read from MainActivity twice a second until Android's own screen takes over. */
  private follow() {
    if (this.poll) clearInterval(this.poll);
    this.poll = setInterval(() => {
      const b = bridge();
      if (!b) return;
      try {
        const s = JSON.parse(b.state()) as { phase: Phase; got: number; total: number; error: string };
        this.got = s.got;
        if (s.total > 0) this.total = s.total;
        this.error = s.error;
        this.phase = s.phase === "idle" ? "found" : s.phase;
        if (s.phase === "error" || s.phase === "done" || s.phase === "idle") this.stop();
      } catch {
        this.stop();
      }
    }, 500);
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

/** Which file a device takes from a release. */
export function fileFor(os: string, names: string[]): string | undefined {
  const test = os === "android" ? /\.apk$/i : os === "windows" ? /-setup\.exe$/i : os === "linux" ? /\.AppImage$/ : null;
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
