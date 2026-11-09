// Carried over from File Organizer 2.30.1 (`src/filter.ts`) as it is.
import type { OrganizerStore } from "./store";
import type { SortSpec, ViewFilter } from "./types";

/** Stands for "has no tag at all" in a filter's tag list. */
export const NO_TAG = "__none__";

export const emptyFilter = (): ViewFilter => ({ tags: [], mode: "any", text: "" });
export const cloneFilter = (f: ViewFilter | undefined): ViewFilter => {
  if (!f) return emptyFilter();
  const o = structuredClone(f) as ViewFilter & { sort?: SortSpec };
  if (o.sort) {
    if (!o.sorts?.length) o.sorts = [o.sort]; // a filter saved with the one-level sorting of earlier versions
    delete o.sort;
  }
  if (!o.sorts?.length) delete o.sorts;
  return o;
};
/** Does the filter hide anything? (A sorting alone doesn't.) */
export const filtering = (f: ViewFilter | undefined) => !!f && (f.tags.length > 0 || f.text.trim() !== "");
export const hasFilter = (f: ViewFilter | undefined) => !!f && (filtering(f) || !!f.sorts?.length);

/** A filter for one render: asks about each path once. */
export function matcher(store: OrganizerStore, f: ViewFilter): (path: string) => boolean {
  const words = f.text.toLowerCase().split(/\s+/).filter(Boolean);
  const memo = new Map<string, boolean>();
  return (path: string) => {
    const hit = memo.get(path);
    if (hit !== undefined) return hit;
    let ok = true;
    if (words.length) {
      const low = path.toLowerCase();
      ok = words.every((w) => low.includes(w));
    }
    if (ok && f.tags.length) {
      const have = store.memberTags(path);
      const test = (id: string) => (id === NO_TAG ? have.size === 0 : have.has(id));
      ok = f.mode === "all" ? f.tags.every(test) : f.tags.some(test);
    }
    memo.set(path, ok);
    return ok;
  };
}

/** What can be sorted by. A sorting is a list of these, each one breaking the ties of the one before. */
export const CRITERIA: { key: SortSpec["key"]; label: string; desc: boolean }[] = [
  { key: "tags", label: "Group by tag", desc: false },
  { key: "name", label: "Name", desc: false },
  { key: "modified", label: "Last modified", desc: true },
  { key: "created", label: "Created", desc: true },
];
export const criterionLabel = (s: SortSpec) => CRITERIA.find((c) => c.key === s.key)?.label ?? "Name";
/** Which way a level goes (a grouping has no direction). */
export const directionLabel = (s: SortSpec): string =>
  s.key === "tags" ? "" : s.key === "name" ? (s.desc ? "Z to A" : "A to Z") : s.desc ? "Newest first" : "Oldest first";
export const sortsLabel = (l: SortSpec[] | undefined) =>
  l?.length ? l.map((s) => (s.key === "tags" ? "group by tag" : `${criterionLabel(s).toLowerCase()} ${directionLabel(s).toLowerCase()}`)).join(" › ") : "as arranged in the folders";

/** A short description of a filter, for lists. */
export function describe(store: OrganizerStore, f: ViewFilter | undefined): string {
  if (!f || !hasFilter(f)) return "";
  const parts: string[] = [];
  if (f.tags.length) {
    const names = f.tags.map((id) => (id === NO_TAG ? "no tag" : store.category(id)?.name ?? "?"));
    parts.push(`tags: ${names.join(f.mode === "all" ? " + " : " / ")}`);
  }
  if (f.text.trim()) parts.push(`“${f.text.trim()}”`);
  if (f.sorts?.length) parts.push(sortsLabel(f.sorts));
  return parts.join(" · ");
}
