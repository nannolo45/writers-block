// 0.35.0 (his ask: "for many stories I don't Plan at all. Let me customize my flow to my style"): a flow is the
// stages a story goes through, in his order. The Story panel's timeline shows them top to bottom, the work's mode
// tabs follow them, and Ctrl+Shift+1–4 open the first four. A few come ready-made; his own are kept in the vault
// (`_works/_flows.md`, beside what his tags mean) so the phone and the laptop share them, with the one that is used
// when a story has not picked one.
import { MODE_NAMES, type Mode } from "./kinds";

export interface Flow {
  id: string;
  name: string;
  /** The stages, in his order (a gardener writes before planning). */
  stages: Mode[];
  /** One line under the flow's name. */
  about?: string;
  /** A short line per stage, shown when the stage is open ("Don't reread, keep going"). */
  notes?: Partial<Record<Mode, string>>;
}

/** The stages a flow can have, in the order they are offered. */
export const FLOW_STAGES: Mode[] = ["plan", "order", "write", "edit", "submit", "publish"];
/** What each stage holds, for Settings › Flow and the timeline's later stages. */
export const STAGE_ABOUT: Record<Mode, string> = {
  plan: "The premise, the shape, the parts",
  order: "Put the pieces in order",
  write: "Draft the parts",
  edit: "Revise step by step, with comments and versions",
  submit: "Magazines and contests",
  publish: "Compile the book and export it",
};

/** "As its kind": no flow of its own; each kind keeps the stages it starts with. */
export const KIND_FLOW = "kind";

export const FLOWS: Flow[] = [
  { id: KIND_FLOW, name: "As its kind", stages: [], about: "A novel Plan · Write · Edit · Publish; a short story Plan · Write · Edit · Submit; a poem Write · Edit · Submit" },
  { id: "planner", name: "Planner", stages: ["plan", "write", "edit", "submit"], about: "Outline first, then write to the plan", notes: { plan: "Premise, shape and every part before the first line", write: "Write each part to its card" } },
  { id: "pantser", name: "Pantser", stages: ["write", "edit", "submit"], about: "No plan: write to find the story, fix it after", notes: { write: "Follow the story where it goes", edit: "Now find its shape" } },
  { id: "gardener", name: "Gardener", stages: ["write", "plan", "edit", "submit"], about: "Grow a first draft, then map what grew before revising", notes: { write: "Plant and let it grow", plan: "Map the draft: what is there, what is missing" } },
  { id: "snowflake", name: "Snowflake", stages: ["plan", "write", "edit", "submit"], about: "The plan grows in steps, from one sentence to every scene", notes: { plan: "One sentence, then a paragraph, the characters, a page, the scenes" } },
  { id: "sprint", name: "Fast draft", stages: ["write", "edit"], about: "A whole draft without looking back, revised later", notes: { write: "Don't reread, don't fix: keep going", edit: "Only now, read it through" } },
  { id: "poet", name: "Poet", stages: ["write", "edit", "submit"], about: "Write it, rework it line by line, send it out", notes: { edit: "Read it aloud: line breaks, sound, the title" } },
  { id: "book", name: "Book", stages: ["plan", "write", "edit", "publish"], about: "A novel to the end: the book compiled and exported" },
  { id: "gathered", name: "Collection", stages: ["order", "write", "edit", "publish"], about: "Pieces gathered, put in order, published together" },
];

/** "Plan · Write · Edit · Submit". */
export const stagesLine = (stages: Mode[]) => stages.map((m) => MODE_NAMES[m]).join(" · ");

/** What `_works/_flows.md` holds. */
export interface FlowsData {
  mine: Flow[];
  /** The flow used when a story has none of its own ("kind" when not set). */
  default: string;
}

const isMode = (m: unknown): m is Mode => typeof m === "string" && m in MODE_NAMES;
/** A flow read from his file: anything broken is left out, never guessed. */
export function cleanFlow(f: unknown): Flow | null {
  if (!f || typeof f !== "object") return null;
  const o = f as Record<string, unknown>;
  if (typeof o.id !== "string" || !o.id || typeof o.name !== "string") return null;
  const stages = Array.isArray(o.stages) ? o.stages.filter(isMode).filter((m, i, all) => all.indexOf(m) === i) : [];
  if (!stages.length) return null;
  const notes = o.notes && typeof o.notes === "object" ? Object.fromEntries(Object.entries(o.notes as Record<string, unknown>).filter(([k, v]) => isMode(k) && typeof v === "string")) : undefined;
  return { id: o.id, name: o.name, stages, ...(typeof o.about === "string" && o.about ? { about: o.about } : {}), ...(notes && Object.keys(notes).length ? { notes } : {}) };
}
