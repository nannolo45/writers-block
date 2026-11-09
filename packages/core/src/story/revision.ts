// Carried over from Story Planner 2.0.0 (`src/revision.ts`) as it is (PLAN, section 6, "Story planning and editing").
// The revision, step by step: the author's own list (structure, protagonist and plot, … the first pages), without
// the publishing steps. Poems have their own list. Each step has its questions, a tool, and some have a pass:
// a badge on every block of the board, to tick off one by one.
import type { Kind } from "./frameworks";

export type Tool = "structure" | "plot" | "quest" | "theme" | "pov" | "time" | "generic";
export type Pass = "pov" | "time" | "scene" | "dial";
export interface Step {
  id: string;
  name: string;
  tool: Tool;
  questions: string[];
  pass?: Pass;
  checks?: string[];
}

const S = (id: string, name: string, tool: Tool, questions: string[], pass?: Pass, checks?: string[]): Step => ({ id, name, tool, questions, pass, checks });

export const STEPS: Record<string, Step> = Object.fromEntries(
  [
    S("structure", "Structure", "structure", ["Does every block earn its place?", "Where does the turn come, and is it late enough?", "Is any part of the arc missing or doubled?"]),
    S("plot", "Protagonist and plot", "plot", ["What does the protagonist want, and what do they need?", "What stands in the way, block by block?", "How are they different at the end?"]),
    S("quest", "Character questionnaire", "quest", ["Do you know them better than the reader needs to?", "Does each character want something in every scene?", "Is anyone there only to deliver information?"]),
    S("theme", "Theme", "theme", ["Can you say what it is about in one sentence?", "Which images carry the theme without naming it?", "Does the ending answer it, or change the question?"]),
    S("pov", "POV", "pov", ["Whose eyes are we behind in each block?", "Is every switch deliberate?", "Does the narrator know only what they can know?"], "pov"),
    S("time", "Time line", "time", ["In what order did things really happen?", "Is every jump in time clear to the reader?", "Does the order you tell it in build the suspense you want?"], "time"),
    S("scenes", "Scenes and summary", "generic", ["Which moments are shown, which summarised?", "Do the key moments get room as scenes?", "Can a slow scene become one line of summary?"], "scene", ["Mark each block as scene or summary", "Expand one key summary into a scene", "Compress one slow scene"]),
    S("dialogue", "Dialogue", "generic", ["Does each line do more than one job?", "Can you tell who speaks without tags?", "Is there small talk to cut?"], "dial"),
    S("description", "Description", "generic", ["Is each description seen through a character?", "Are details specific rather than general?", "Is there description a reader will skip?"]),
    S("beginend", "Beginning and ending", "generic", ["Does the first line make a promise?", "Does the ending keep it, or break it in a better way?", "Do beginning and ending echo each other?"]),
    S("chapters", "Chapters", "generic", ["Does each chapter end with a pull forward?", "Are chapter lengths varied on purpose?", "Does each chapter change something?"]),
    S("paragraphs", "Paragraphs", "generic", ["Does each paragraph have one job?", "Do breaks fall where the emphasis should?", "Are long paragraphs earning their length?"]),
    S("sentences", "Sentences (punctuation)", "generic", ["Is punctuation helping the rhythm?", "Where are three long sentences in a row?", "Are dialogue marks consistent («» or —)?"]),
    S("words", "Words", "generic", ["Which words repeat without intention?", "Are verbs doing the work, not adverbs?", "Which words are the vaguest?"]),
    S("spelling", "Spelling, grammar, syntax", "generic", ["Are tenses consistent within each block?", "Is there a sentence a reader must read twice?", "Run the spell check in the right language."]),
    S("sound", "Sound & rhythm", "generic", ["Read it aloud: where do you stumble?", "Do sentences end on strong words?", "Does the rhythm change at the key moments?"]),
    S("voice", "Voice, style & tone", "generic", ["Does the voice hold from start to end?", "Does the tone fit what is happening?", "Is there a sentence only you could have written?"]),
    S("first5", "The first 5 pages", "generic", ["Would a stranger keep reading after page one?", "Are protagonist, place and question clear early?", "Is there anything before the story really starts?"]),
    S("firstpage", "The first page", "generic", ["Would a stranger keep reading?", "Are protagonist, place and question clear early?", "Is there anything before the story really starts?"]),
    S("form", "Structure (form)", "structure", ["Does the form fit what the poem says?", "Where does the poem turn?", "Is every stanza needed?"]),
    S("speaker", "POV (speaker)", "generic", ["Who is speaking, and to whom?", "Is the speaker’s distance consistent?", "Does the address change, and on purpose?"]),
    S("images", "Description (images)", "generic", ["Is each image concrete and seen?", "Do the images build on each other?", "Is there an abstract word an image could replace?"]),
    S("stanzas", "Stanzas", "generic", ["Does each stanza break do something?", "Are stanza lengths deliberate?", "Does the white space carry meaning?"]),
    S("lines", "Line breaks", "generic", ["Does each line end on a word worth the pause?", "Are double meanings at the breaks deliberate?", "Read it without breaks: what is lost?"]),
    S("title", "Title", "generic", ["Does the title add something the poem doesn’t say?", "Is it too explanatory?", "Would it make you open the poem?"]),
  ].map((s) => [s.id, s]),
);

export const GENERIC_CHECKS = ["Read the whole story with only this step in mind", "Comment on each block that needs work", "Fix, then read it once more"];

/** The steps for a kind of work, in groups. */
export function flowFor(kind: Kind): [string, string[]][] {
  if (kind === "poem")
    return [
      ["Big picture", ["form", "theme", "speaker"]],
      ["Images", ["images", "beginend", "title"]],
      ["Line by line", ["stanzas", "lines", "words", "sound", "spelling", "voice"]],
    ];
  return [
    ["Big picture", ["structure", "plot", "quest", "theme", "pov", "time"]],
    ["Scenes", kind === "novel" ? ["scenes", "dialogue", "description", "beginend", "chapters"] : ["scenes", "dialogue", "description", "beginend"]],
    ["Line by line", ["paragraphs", "sentences", "words", "spelling", "sound", "voice"]],
    ["Last look", [kind === "novel" ? "first5" : "firstpage"]],
  ];
}
export const stepIds = (kind: Kind) => flowFor(kind).flatMap((g) => g[1]);

/** The version name for finishing a step, or for leaving it unfinished. */
export const doneName = (no: number, step: Step) => `after ${no} ${step.name}`;
export const leftName = (no: number, step: Step) => `${no} ${step.name}, in progress`;

export const QUESTIONNAIRE = ["What do they want more than anything?", "What do they do every day without thinking?", "What are they afraid to find out?", "What do they never say out loud?", "What would they save from a fire?", "How do they speak when they are angry?"];

/** How much of a text is dialogue, by the usual marks («…», “…”, "…", and lines starting with a dash). */
export function dialogueShare(text: string): number {
  if (!text.trim()) return 0;
  const quoted = (text.match(/«[^»]*»|“[^”]*”|"[^"\n]*"/g) ?? []).join("").length;
  const dashed = text.split("\n").filter((l) => /^\s*[—–-]\s/.test(l)).join("").length;
  return Math.min(100, Math.round((100 * (quoted + dashed)) / text.length));
}
