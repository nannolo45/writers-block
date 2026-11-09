// Carried over from File Organizer 2.30.1 (`src/modifiedRules.ts`), the rules without their settings screen.
import type { RecentKind, RecentRule } from "./types";

export const KINDS: [RecentKind, string][] = [
  ["edit", "Editing it"],
  ["comment", "Adding a comment"],
  ["version", "Creating a version"],
];

/** The rules for what counts as a note being modified: the same chain of rules joined by and / or as in the views. */
export function modifiedRules(s: { modifiedRules?: RecentRule[] }): RecentRule[] {
  const r = (s.modifiedRules ?? []).filter((x) => KINDS.some(([k]) => k === x.kind));
  return r.length ? r : [{ kind: "edit", join: "or" }];
}

/** True when only editing counts (the files' own time is then a fair fallback for notes never edited here). */
export const editOnly = (rules: RecentRule[]) => rules.length === 1 && rules[0].kind === "edit";

