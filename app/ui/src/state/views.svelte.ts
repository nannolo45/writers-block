// The views of the file list (0.26): Folders (the Library on the laptop), his own views, Search, Recent,
// Submissions, Plan, Trash and Archive, in one list he orders himself, each in a category.
// - phone: the first few (settings.served) are a tap away from the big view button; All views holds every view and
//   lets him drag them into his order;
// - laptop: a switcher (Ctrl+G) lists them by category, without the Library (its own tab, Ctrl+0); Ctrl+1–9 jump to them.
// A view is a zoomed-in Library: `scopeOf` says which notes belong to it, and the Library's overview follows it.
import { org } from "@wb/core";
import { organizer } from "./organizer.svelte";
import { works } from "./works.svelte";
import { settings, saveSettings } from "./settings.svelte";
import { ui } from "./ui.svelte";

export type Cat = "write" | "find" | "out" | "aside";
export const CATS: { id: Cat; name: string }[] = [
  { id: "write", name: "Writing" },
  { id: "find", name: "Find" },
  { id: "out", name: "Out in the world" },
  { id: "aside", name: "Kept aside" },
];
export type Tab = { id: string; name: string; icon: string; color?: string; def?: org.ViewDef; cat: Cat };

const TRASH = "_trash";
const ARCHIVE = "_archive";
const phone = typeof document !== "undefined" && document.body.classList.contains("is-mobile");

function catOf(id: string, def?: org.ViewDef): Cat {
  if (id === "~search" || id === "~recent" || def?.builtin === "recent") return "find";
  if (id === "~subs" || id === "~plan") return "out";
  if (id === "~trash" || id === "~archive" || def?.builtin === "trash" || def?.builtin === "archive") return "aside";
  return "write";
}

class Views {
  /** Every view, in File Organizer's order (his sidebar's), before his own order of 0.26 is applied. */
  private base = $derived.by((): Tab[] => {
    void organizer.rev;
    const store = organizer.store;
    const out: Omit<Tab, "cat">[] = [];
    const MAIN = { id: "main", name: phone ? "Folders" : "Library", icon: phone ? "folder" : "library" };
    const SEARCH = { id: "~search", name: "Search", icon: "search" };
    const SUBS = { id: "~subs", name: "Submissions", icon: "send" };
    const PLAN = { id: "~plan", name: "Plan", icon: "map" };
    // Laptop: the open work's binder is a view too (APP_DESIGN 5.1); the phone has it as a screen.
    // 0.28.0 (his note: it "gets randomly added"): the open work is not a view. It has its own row under the Library
    // in the switcher, named after the work, and leaves the list when the work is closed.
    const WORK = !phone && works.current ? [{ id: "~work", name: works.current.title, icon: "book-open" }] : [];
    if (!store) out.push(...WORK, MAIN, SEARCH, SUBS, PLAN);
    else {
      const hidden = new Set(store.layout.hidden ?? []);
      const others: Record<string, typeof SEARCH> = { "type:search": SEARCH, "type:submissions-view": SUBS, "type:plan-view": PLAN };
      let ids = store.tabIds(Object.keys(others));
      if (!store.layout.order.includes("type:plan-view") && ids.includes("type:submissions-view")) {
        ids = ids.filter((x) => x !== "type:plan-view");
        ids.splice(ids.indexOf("type:submissions-view") + 1, 0, "type:plan-view");
      }
      out.push(...WORK);
      for (const id of ids) {
        if (hidden.has(id)) continue;
        if (id === "main") out.push(MAIN);
        else if (others[id]) out.push(others[id]);
        else {
          const v = store.views.find((x) => x.id === id);
          if (v) out.push({ id: v.id, name: v.name, icon: v.icon, color: v.color, def: v });
        }
      }
      if (!out.some((t) => t.id === "main")) out.unshift(MAIN);
    }
    const has = (b: string) => !!store?.views.some((v) => v.builtin === b);
    if (!has("recent")) out.push({ id: "~recent", name: "Recent", icon: "clock", def: { id: "~recent", name: "Recent", icon: "clock", roots: [], recent: { count: 15, mode: "edit" }, builtin: "recent" } });
    if (!has("trash")) out.push({ id: "~trash", name: "Trash", icon: "trash-2", def: { id: "~trash", name: "Trash", icon: "trash-2", roots: [TRASH], builtin: "trash" } });
    if (!has("archive")) out.push({ id: "~archive", name: "Archive", icon: "archive", def: { id: "~archive", name: "Archive", icon: "archive", roots: [ARCHIVE], builtin: "archive" } });
    return out.map((t) => ({ ...t, cat: catOf(t.id, t.def) }));
  });

  /** Every view in his order (settings.viewOrder; new ones go last). Folders / the Library is first unless he moved it. */
  all = $derived.by((): Tab[] => {
    const base = this.base;
    const order = settings.viewOrder;
    const known = order.map((id) => base.find((t) => t.id === id)).filter((t): t is Tab => !!t);
    return [...known, ...base.filter((t) => !order.includes(t.id))];
  });

  /** Phone: the views a tap away (the sheet of the big button). */
  served = $derived(this.all.filter((t) => t.id !== "~work").slice(0, Math.max(1, Math.min(settings.served, this.all.length))));

  /** Laptop: the switcher's list, grouped by category, each in his order. The Library is not in it: it has its own
   *  tab at the head of the tab row and Ctrl+0 (Tom, 9 Dec). */
  grouped = $derived.by((): { cat: Cat; name: string; list: Tab[] }[] => {
    const rest = this.all.filter((t) => t.id !== "main" && t.id !== "~work");
    return CATS.map((c) => ({ cat: c.id, name: c.name, list: rest.filter((t) => t.cat === c.id) })).filter((g) => g.list.length);
  });
  /** The switcher's list flat: Ctrl+1…9 count it. */
  flat = $derived(this.grouped.flatMap((g) => g.list));

  current = $derived(this.all.find((t) => t.id === ui.left) ?? this.all[0]);

  /** Puts a view at `to` (an index among the other views, in his order): with the views a tap away (`serve`) or after them. */
  move(id: string, to: number, serve: boolean) {
    const all = this.all.map((t) => t.id);
    if (!all.includes(id)) return;
    const n = Math.min(settings.served, all.length) - (all.indexOf(id) < settings.served ? 1 : 0);
    const others = all.filter((x) => x !== id);
    const at = serve ? Math.min(to, n) : Math.max(to, n);
    others.splice(at, 0, id);
    settings.viewOrder = others;
    settings.served = Math.max(1, Math.min(6, serve ? n + 1 : n));
    saveSettings();
  }

  /** A view's words under its name: what it holds. */
  describe(t: Tab): string {
    if (t.id === "main") return phone ? "Every folder and note" : "Everything in your vault";
    if (t.id === "~search") return "Words in every note";
    if (t.id === "~subs") return "What you sent out, and the answers";
    if (t.id === "~plan") return "The plans of your works";
    if (t.id === "~work") return "The open work: its chapters, notes and boards";
    const d = t.def;
    if (!d) return "";
    if (d.builtin === "recent" || d.recent) return `The last ${d.recent?.count ?? 15} notes you worked on`;
    if (d.builtin === "trash") return "Deleted, until you empty it";
    if (d.builtin === "archive") return "Put away, kept";
    const store = organizer.store;
    const parts: string[] = [];
    if (d.roots.length) parts.push(d.roots.map((r) => (r === "/" ? "the top level" : r.split("/").pop())).join(", "));
    const f = store && d.filter ? org.describe(store, { ...d.filter, sorts: undefined }) : "";
    if (f) parts.push(f);
    return parts.length ? `The Library, only ${parts.join(" · ")}` : "The Library, as you arranged it";
  }

  /** Which notes a view holds, for the Library's overview (null: everything). Only his own views zoom the Library in. */
  scopeOf(t: Tab | undefined): ((path: string) => boolean) | null {
    const d = t?.def;
    if (!t || !d || d.builtin || d.recent) return null;
    const store = organizer.store;
    const roots = d.roots;
    const match = store && d.filter && org.filtering(d.filter) ? org.matcher(store, d.filter) : null;
    if (!roots.length && !match) return null;
    return (path: string) => {
      if (roots.length && !roots.some((r) => (r === "/" ? !path.includes("/") : path === r || path.startsWith(r + "/")))) return false;
      return !match || match(path) || ancestorsMatch(path, match);
    };
  }
}
/** A note inside a tagged folder belongs to a view of that tag. */
function ancestorsMatch(path: string, match: (p: string) => boolean) {
  let p = path;
  while (p.includes("/")) {
    p = p.slice(0, p.lastIndexOf("/"));
    if (match(p)) return true;
  }
  return false;
}

export const views = new Views();
