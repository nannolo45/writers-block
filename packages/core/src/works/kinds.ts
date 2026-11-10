// The kinds of work and what each starts with (APP_DESIGN, section 3). A kind the app does not know is kept as it is
// written and gets the minimal UI: Write only.

export type KnownKind = "novel" | "short" | "poem" | "collection" | "notes";
export type Mode = "plan" | "write" | "edit" | "submit" | "order" | "publish";

export interface KindInfo {
  id: KnownKind;
  /** His names: one and many, for menus and the Library's shelves. */
  name: string;
  plural: string;
  /** What it usually is on disk. A short story may also be a folder; a novel may also be one note. */
  is: "folder" | "note";
  modes: Mode[];
  /** Story Planner's own kind, for the kinds it knows (the plan's `kind` is kept in step). */
  planner: "novel" | "short" | "poem" | null;
}

export const KINDS: KindInfo[] = [
  { id: "novel", name: "Novel", plural: "Novels", is: "folder", modes: ["plan", "write", "edit", "publish"], planner: "novel" },
  { id: "short", name: "Short story", plural: "Short stories", is: "note", modes: ["plan", "write", "edit", "submit"], planner: "short" },
  { id: "poem", name: "Poem", plural: "Poems", is: "note", modes: ["write", "edit", "submit"], planner: "poem" },
  { id: "collection", name: "Collection", plural: "Collections", is: "folder", modes: ["order", "write", "publish"], planner: null },
  { id: "notes", name: "Notes", plural: "Notes", is: "folder", modes: [], planner: null },
];

export const MODE_NAMES: Record<Mode, string> = { plan: "Plan", write: "Write", edit: "Edit", submit: "Submit", order: "Order", publish: "Publish" };
/** The order modes always show in, whichever are on. */
export const MODE_ORDER: Mode[] = ["plan", "order", "write", "edit", "submit", "publish"];

export const kindInfo = (kind: string | null | undefined): KindInfo | null => KINDS.find((k) => k.id === kind) ?? null;
export const isKnownKind = (kind: string | null | undefined): kind is KnownKind => !!kindInfo(kind);
/** "Short story"; an unknown kind shows as he wrote it. */
export const kindName = (kind: string) => kindInfo(kind)?.name ?? (kind ? kind[0].toUpperCase() + kind.slice(1) : "Not set");

/** The modes a work shows: its own list if it has one, else its kind's; an unknown kind gets Write only. */
export function modesOf(kind: string, own?: unknown): Mode[] {
  const known = kindInfo(kind);
  const valid = (m: unknown): m is Mode => typeof m === "string" && m in MODE_NAMES;
  const list: Mode[] = Array.isArray(own) && own.every(valid) ? own : known ? known.modes : ["write"];
  return MODE_ORDER.filter((m) => list.includes(m));
}

/**
 * Decision 13 (his answer, 10 Nov: B): his genre tags can mean a kind. A tag he has not set is guessed from its name,
 * in Italian, English and German; the guess is only a starting point and nothing is written until he changes it.
 */
const GUESSES: [RegExp, KnownKind][] = [
  [/^(racconti|racconto|novelle|short ?stor(y|ies)|stories|storie brevi|kurzgeschichten?|erzählungen?)$/i, "short"],
  [/^(poesie|poesia|poems?|poetry|gedichte?|lyrik)$/i, "poem"],
  [/^(romanz[oi]|novels?|romane?)$/i, "novel"],
  [/^(raccolt[ae]|collections?|sammlung(en)?|antologi[ae])$/i, "collection"],
];
export function guessKind(tagName: string): KnownKind | null {
  const n = tagName.trim();
  for (const [re, k] of GUESSES) if (re.test(n)) return k;
  return null;
}
