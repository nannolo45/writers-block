// The Library's Inbox (APP_DESIGN 5.7, Phase 8): one folder where quick notes land, so an idea is written down
// first and filed later. Three ways in: New quick note (the Library, ⋯, Ctrl/Cmd+Shift+N), Android's "New note"
// shortcut on the app's icon, and Share › Writer's Block from any other app (MainActivity keeps what was shared
// until the screen takes it here; scripts/android-activity.mjs).
import { host, type SharedItem } from "../host";
import { ws, titleOf, isNote } from "./workspace.svelte";
import { settings } from "./settings.svelte";

/** A name a file can have on every device: no / \ : * ? " < > |, no dots or spaces at the ends, not too long. */
export function safeTitle(text: string, max = 60): string {
  let t = text
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[\\/:*?"<>|#^[\]]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^[.\s]+|[.\s]+$/g, "");
  if (t.length > max) {
    const cut = t.slice(0, max);
    const sp = cut.lastIndexOf(" ");
    t = (sp > max / 2 ? cut.slice(0, sp) : cut).trim() + "…";
  }
  return t;
}

const two = (n: number) => String(n).padStart(2, "0");
/** "Quick note 2026-12-08 14.05": sorts by time, and readable. */
export function quickName(at = new Date()): string {
  return `Quick note ${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())} ${two(at.getHours())}.${two(at.getMinutes())}`;
}

const URL_ONLY = /^https?:\/\/\S+$/i;

/** The note made from a shared text: its name, and what goes in it. */
export function fromShare(item: Pick<SharedItem, "subject" | "text" | "at">): { title: string; text: string } {
  const subject = item.subject?.trim() ?? "";
  const text = item.text.trim();
  if (URL_ONLY.test(text)) {
    // a web page: its title as the name, a link to it in the note
    return { title: safeTitle(subject || text.replace(/^https?:\/\/(www\.)?/i, "")) || quickName(new Date(item.at || Date.now())), text: subject ? `[${subject.replace(/[[\]]/g, "")}](${text})\n` : `${text}\n` };
  }
  const firstLine = text.split("\n").find((l) => l.trim()) ?? "";
  const title = safeTitle(subject || firstLine.split(/\s+/).slice(0, 8).join(" ")) || quickName(new Date(item.at || Date.now()));
  const body = subject && text && !text.startsWith(subject) ? `${text}\n` : `${text || subject}\n`;
  return { title, text: body };
}

class Inbox {
  get folder() {
    return settings.inbox.trim().replace(/^\/+|\/+$/g, "") || "Inbox";
  }

  /** The notes in the Inbox, newest first. */
  get notes() {
    const pre = this.folder + "/";
    return ws.entries.filter((e) => e.kind === "file" && isNote(e.path) && e.path.startsWith(pre)).sort((a, b) => b.mtime - a.mtime);
  }

  /** A new note in the Inbox, opened; its text, if any, already in it. Returns its path. */
  async add(title: string, text = ""): Promise<string | null> {
    const p = ws.platform;
    if (!p) return null;
    const folder = this.folder;
    if (!ws.entries.some((e) => e.path === folder && e.kind === "folder")) {
      await p.mkdir(folder).catch(() => {});
      if (!ws.entries.some((e) => e.path === folder)) ws.entries = [...ws.entries, { path: folder, kind: "folder", size: 0, mtime: Date.now() }];
    }
    const path = await p.create(ws.freeName(folder, title, ".md"), text);
    if (!ws.entries.some((e) => e.path === path)) ws.entries = [...ws.entries, { path, kind: "file", size: text.length, mtime: Date.now() }];
    ws.openNote(path, true);
    ws.changed();
    return path;
  }

  /** New quick note: an empty note in the Inbox, named by the time. */
  quick(): Promise<string | null> {
    return this.add(quickName());
  }

  /** Takes what Android brought (shares, the shortcut) into the Inbox. Returns the last note made, to show it. */
  async takeShared(): Promise<string | null> {
    if (!ws.ready) return null;
    let items: SharedItem[] = [];
    try {
      items = await host.sharedTake();
    } catch {
      return null;
    }
    let last: string | null = null;
    for (const it of items) {
      if (it.kind === "capture") last = await this.add(quickName(new Date(it.at || Date.now())));
      else {
        const n = fromShare(it);
        last = await this.add(n.title, n.text);
      }
    }
    if (items.some((i) => i.kind === "share")) ws.say(items.length === 1 ? `Saved in ${this.folder}: “${titleOf(last ?? "")}”.` : `${items.length} shared notes saved in ${this.folder}.`);
    return last;
  }
}

export const inbox = new Inbox();
