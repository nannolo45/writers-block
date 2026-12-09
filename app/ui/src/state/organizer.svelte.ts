// The file list's organizer (Phase 4): File Organizer's store, undo and Recent log from `core/organizer`, kept in step
// with the vault. The data files are the plugin's own (`_organizer/`), so Obsidian and the app show the same order,
// sorting, tags and looks. `rev` changes whenever anything the list shows changes, so the screen redraws.
import { org, isHidden, type Change, type Entry, type Platform } from "@wb/core";
import { ws } from "./workspace.svelte";
import { settings } from "./settings.svelte";
import { sync } from "./sync.svelte";

class OrganizerState {
  store: org.OrganizerStore | null = null;
  history: org.History | null = null;
  recent: org.RecentLog | null = null;
  /** Bumped on every change of the order, looks, tags, views or the Recent log. */
  rev = $state(0);
  canUndo = $state(false);
  canRedo = $state(false);
  private treeOf: { entries: Entry[]; tree: org.Tree; all: org.Tree } | null = null;

  /** The vault as the list shows it (no `_` or `.` folders), rebuilt when the file list changes. */
  tree(): org.Tree {
    return this.trees().tree;
  }
  /** Everything, data folders included (for the Trash and Archive views). */
  allTree(): org.Tree {
    return this.trees().all;
  }
  private trees() {
    const entries = ws.entries;
    if (this.treeOf?.entries !== entries) {
      this.treeOf = { entries, tree: new org.Tree(entries), all: new org.Tree(entries, (p) => !p.split("/").some((x) => x.startsWith("."))) };
      this.store?.invalidateDates();
    }
    return this.treeOf;
  }

  async opened(platform: Platform) {
    const store = new org.OrganizerStore(platform, () => this.tree(), (from, to) => ws.moveTo(from, to));
    store.say = (t) => ws.say(t);
    store.onChange(() => this.rev++);
    const history = new org.History(store);
    store.history = history;
    history.onChange = () => {
      this.canUndo = history.canUndo();
      this.canRedo = history.canRedo();
    };
    const recent = new org.RecentLog(platform, () => store.folder(), (p) => !!this.tree().get(p));
    recent.onChange = () => {
      store.invalidateDates();
      this.rev++;
    };
    // "Last modified" means what the rules say (editing, by default), as the Recent log knows it from every device.
    store.editedAt = (path, mtime) => {
      const rules = org.modifiedRules({ modifiedRules: settings.fo.modifiedRules });
      const t = recent.atOf(path, rules);
      return t || (org.editOnly(rules) ? mtime : 0);
    };
    store.defaultExtend = settings.fo.tagsPass ?? "all";
    this.store = store;
    this.history = history;
    this.recent = recent;
    ws.worked = (path, kind) => recent.record(path, kind);
    ws.followMove = (from, to) => {
      const folder = ws.entries.find((e) => e.path === to)?.kind === "folder";
      store.handleRename(to, from, folder);
      recent.onRename(to, from);
    };
    // The sync's ask rules on tags: every file's tags, its own and its folders' (as Simple GitHub Sync asked the plugin).
    sync.tagsOf = () => {
      const out: Record<string, string[]> = {};
      for (const e of ws.entries) {
        if (e.kind !== "file") continue;
        const t = store.memberTags(e.path);
        if (t.size) out[e.path] = [...t];
      }
      return out;
    };
    await store.load();
    await recent.load();
    history.reset();
    this.rev++;
  }

  /** Every change in the vault, from the app or outside it (a sync, Obsidian). */
  changed(c: Change) {
    const store = this.store;
    if (!store) return;
    if (c.type === "modified" || c.type === "created") {
      if (store.inData(c.path)) {
        void store.handleModify(c.path);
        void this.recent?.handleModify(c.path);
      }
    } else if (c.type === "renamed") {
      if (store.inData(c.path)) void store.handleModify(c.path);
      else if (!isHidden(c.from) || !isHidden(c.path)) {
        const folder = ws.entries.find((e) => e.path === c.path)?.kind === "folder";
        store.handleRename(c.path, c.from, folder);
        this.recent?.onRename(c.path, c.from);
      }
    } else if (c.type === "deleted") {
      if (store.inData(c.path)) store.handleDataDelete(c.path);
      else {
        const folder = this.treeOf?.all.get(c.path)?.folder ?? false;
        store.handleDelete(c.path, folder);
        this.recent?.onDelete(c.path);
      }
    }
  }

  /** What counts as modified changed (Settings › Files and tags): dates and "Edited" sorting follow at once. */
  rulesChanged() {
    this.store?.invalidateDates();
    this.rev++;
  }

  /** Before the app closes or goes to the background. */
  async flush() {
    await this.store?.flush();
    await this.recent?.flush();
  }
}

export const organizer = new OrganizerState();
