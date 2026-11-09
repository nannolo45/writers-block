// Carried over from File Organizer 2.30.1 (`src/sortOptions.ts`), without the DOM helper `dirButton`.
import type { SortSpec } from "./types";

export type Choice = "inherit" | "manual" | "name" | "created" | "modified" | "tags";

/** What a folder can be set to. Name, Created and Modified each come with a direction. */
export const CHOICES: [Choice, string][] = [
  ["inherit", "Default (follows the global sorting)"],
  ["manual", "Custom"],
  ["name", "Name"],
  ["created", "Created"],
  ["modified", "Modified"],
  ["tags", "Group by tag"],
];

/** Shorter wording for narrow places like the settings list. */
export const shortLabel = (c: Choice, label: string) => (c === "inherit" ? "Default" : label);

export const choiceOf = (s: SortSpec | undefined): Choice => (!s ? "inherit" : s.key);
export const hasDirection = (c: Choice) => c === "name" || c === "created" || c === "modified"; // tags: grouped in the order of the tag list, no direction
/** Names start A to Z; dates start with the newest. */
export const startDesc = (c: Choice) => c !== "name";

export function specOf(c: Choice, desc: boolean): SortSpec | undefined {
  if (c === "inherit") return undefined;
  if (c === "manual") return { key: "manual", desc: false };
  return { key: c, desc };
}

export function dirText(c: Choice, desc: boolean): string {
  if (c === "name") return desc ? "Z to A" : "A to Z";
  return desc ? "Newest first" : "Oldest first";
}

/** The short text shown beside a folder. For dates, ↓ means newest first. */
export function badge(s: SortSpec | undefined): string | null {
  if (!s || s.key === "manual") return null;
  if (s.key === "name") return s.desc ? "Z–A" : "A–Z";
  if (s.key === "tags") return "Tags";
  return `${s.key === "created" ? "Created" : "Edited"} ${s.desc ? "↓" : "↑"}`;
}

/** What a folder is set to, in a few words. */
export function stateText(s: SortSpec | undefined): string {
  const c = choiceOf(s);
  if (c === "inherit") return "Default";
  if (c === "manual") return "Custom";
  return `${c === "name" ? "Name" : c === "created" ? "Created" : c === "tags" ? "Tags" : "Modified"}${c === "tags" ? "" : " · " + dirText(c, !!s?.desc)}`;
}
