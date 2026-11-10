/**
 * The story bible (APP_DESIGN, section 5.4; Phase 5). An entry is a note in the work's `Bible` folder (optionally in
 * People, Places, Things), with Obsidian's own `aliases`, so "Annie", "Anna" and "la sorella" are one person. Story
 * Planner's characters and places are the same entries, matched by name or alias: the plan keeps what the plan
 * needs, the entry holds everything else, and nothing new is written into the plan.
 *
 * Pure: the screen gives the vault's notes with their aliases (from the index), the plan's names and the mentions
 * the index found; this decides which entries there are, which plan names have no entry yet, and where each entry
 * is named.
 */
import { fold } from "../links/search";

export interface BibleEntry {
  path: string;
  name: string;
  aliases: string[];
  /** "People", "Places", "Things", or "" for an entry right in the Bible folder (or another subfolder's name). */
  group: string;
  /** The plan's character or place with this name, if any. */
  plan: { kind: "character" | "place"; id: string } | null;
}

export interface PlanName {
  kind: "character" | "place";
  id: string;
  name: string;
}

export interface Mentioned {
  path: string;
  line: number;
  from: number;
  to: number;
  text: string;
  at: number;
}

/** Where a work's bible lives: `<work>/Bible`, or the work's own `bible` field (a folder from the vault's top). */
export function bibleFolder(work: { path: string; folder: boolean; data?: { bible?: string } | null }): string | null {
  const own = work.data?.bible?.trim();
  if (own) return own.replace(/^\/+|\/+$/g, "");
  if (!work.folder) return null;
  return `${work.path ? `${work.path}/` : ""}Bible`;
}

const noteName = (p: string) => p.slice(p.lastIndexOf("/") + 1).replace(/\.md$/i, "");

/** The bible's entries: every note under its folder, with its aliases, matched with the plan's names. */
export function bibleEntries(folder: string, notes: { path: string; aliases: string[] }[], plan: PlanName[] = []): BibleEntry[] {
  const pre = `${folder}/`;
  const byName = new Map<string, PlanName>();
  for (const p of plan) if (p.name.trim()) byName.set(fold(p.name.trim()), p);
  const out: BibleEntry[] = [];
  for (const n of notes) {
    if (!n.path.startsWith(pre) || !/\.md$/i.test(n.path)) continue;
    const rest = n.path.slice(pre.length);
    const group = rest.includes("/") ? rest.slice(0, rest.indexOf("/")) : "";
    const name = noteName(n.path);
    const hit = [name, ...n.aliases].map((x) => byName.get(fold(x.trim()))).find(Boolean) ?? null;
    out.push({ path: n.path, name, aliases: n.aliases, group, plan: hit ? { kind: hit.kind, id: hit.id } : null });
  }
  return out.sort((a, b) => a.group.localeCompare(b.group) || a.name.localeCompare(b.name));
}

/** The plan's characters and places that have no entry yet ("Make its note"). */
export function withoutEntry(entries: BibleEntry[], plan: PlanName[]): PlanName[] {
  const named = new Set(entries.flatMap((e) => [e.name, ...e.aliases].map((x) => fold(x.trim()))));
  return plan.filter((p) => p.name.trim() && !named.has(fold(p.name.trim())));
}

/** Every name to look for: each entry's name and aliases (the longest first, so "Anna Rossi" wins over "Anna"). */
export function namesOf(entries: BibleEntry[]): { name: string; entry: string }[] {
  return entries
    .flatMap((e) => [e.name, ...e.aliases].filter((x) => x.trim()).map((name) => ({ name: name.trim(), entry: e.path })))
    .sort((a, b) => b.name.length - a.name.length);
}

/**
 * Each entry's mentions, from the index's answer for every name: a stretch of text counted once, for the longest
 * name covering it ("Anna Rossi" is not also a mention of "Anna"); the entry's own note left out.
 */
export function mentionsByEntry(entries: BibleEntry[], found: { name: string; mentions: Mentioned[] }[]): Map<string, Mentioned[]> {
  const owner = new Map<string, string>();
  for (const n of namesOf(entries)) if (!owner.has(fold(n.name))) owner.set(fold(n.name), n.entry);
  const taken = new Map<string, [number, number][]>();
  const out = new Map<string, Mentioned[]>(entries.map((e) => [e.path, []]));
  for (const f of [...found].sort((a, b) => b.name.length - a.name.length)) {
    const entry = owner.get(fold(f.name.trim()));
    if (!entry) continue;
    for (const m of f.mentions) {
      if (m.path === entry) continue;
      const spans = taken.get(m.path) ?? [];
      if (spans.some(([a, b]) => m.from < b && m.to > a)) continue;
      spans.push([m.from, m.to]);
      taken.set(m.path, spans);
      out.get(entry)!.push(m);
    }
  }
  for (const list of out.values()) list.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.from - b.from));
  return out;
}

/** A new entry's text: its aliases ready to fill, and the plan's lines if it has them. */
export function entryTemplate(name: string, plan?: { wants?: string; because?: string; but?: string; change?: string }): string {
  const lines = ["---", "aliases: []", "---", `# ${name}`, ""];
  const p = plan ?? {};
  const said = ([["Wants", p.wants], ["Because", p.because], ["But", p.but], ["Change", p.change]] as const).filter(([, v]) => v?.trim());
  if (said.length) lines.push(...said.map(([k, v]) => `- ${k}: ${v}`), "");
  return lines.join("\n");
}
