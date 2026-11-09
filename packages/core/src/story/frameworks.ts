// Carried over from Story Planner 2.0.0 (`src/frameworks.ts`) as it is (PLAN, section 6, "Story planning and editing").
// The story frameworks: their beats, where each usually falls (0 = first page, 1 = last), and plain guidance.
// Poems have their own two shapes (the turn, three movements).

export type Kind = "novel" | "short" | "poem";
export interface Beat {
  name: string;
  at: number;
  guide: string;
  questions: string[];
}
export interface Framework {
  id: string;
  name: string;
  kinds: Kind[];
  peak: number; // where the tension is highest, for drawing the curve
  flat?: boolean; // tension stays low until the twist (Kishōtenketsu)
  beats: Beat[];
}

const b = (name: string, at: number, guide: string, ...questions: string[]): Beat => ({ name, at, guide, questions });

export const FRAMEWORKS: Framework[] = [
  {
    id: "three",
    name: "Three acts",
    kinds: ["novel", "short"],
    peak: 0.88,
    beats: [
      b("Hook", 0.02, "The opening that makes a reader want to stay: a voice, a situation, a question.", "What is unusual about the first page?", "What does the reader want to know by the end of it?"),
      b("Inciting incident", 0.12, "Something happens that the main character cannot ignore; their ordinary life is disturbed.", "What breaks the routine?", "Why can it not be undone?"),
      b("First turning point", 0.25, "The character commits to a path. From here there is no going back to how things were.", "What does your character decide?", "What do they leave behind?"),
      b("Rising action", 0.38, "Attempts, complications and new people; each try raises what is at stake.", "What goes wrong each time they try?", "Who helps, and who stands in the way?"),
      b("Midpoint", 0.5, "A revelation or reversal changes the meaning of everything before it.", "What does your character learn that changes the goal?", "Does the reader see the story differently now?"),
      b("Second turning point", 0.75, "Everything seems lost; the character must face what they have avoided.", "What is the worst thing that could happen now?", "What lie does your character have to stop believing?"),
      b("Climax", 0.88, "The decisive confrontation, where the character acts on what they have learned.", "What choice proves who your character has become?"),
      b("Resolution", 0.97, "The new normal: show what changed and let the reader breathe.", "What is the last image?", "What echoes the opening?"),
    ],
  },
  {
    id: "cat",
    name: "Save the Cat",
    kinds: ["novel"],
    peak: 0.85,
    beats: [
      b("Opening image", 0.01, "A snapshot of the world and the character before the story changes them.", "What does a normal day look like?"),
      b("Theme stated", 0.05, "Someone says, often in passing, what the story is really about.", "What truth will your character have to learn?"),
      b("Set-up", 0.08, "Show the world, the people in it and what is missing in the character’s life.", "What does your character want, and what do they need?"),
      b("Catalyst", 0.1, "The event that sets the story in motion.", "What arrives, or who?"),
      b("Debate", 0.15, "The character hesitates: should they go?", "What makes them doubt?"),
      b("Break into two", 0.2, "They choose to enter the new situation.", "What is the decision, and what does it cost?"),
      b("B story", 0.22, "A second storyline, often a relationship, that carries the theme.", "Who teaches your character the lesson?"),
      b("Fun and games", 0.35, "The promise of the premise: the scenes the reader came for.", "Which scenes do you most want to write?"),
      b("Midpoint", 0.5, "A false victory or a false defeat; the stakes rise.", "Does it look like a win or a loss?"),
      b("Bad guys close in", 0.62, "Pressure from outside and doubt from inside grow.", "What falls apart, one piece at a time?"),
      b("All is lost", 0.75, "The lowest point; something or someone is lost.", "What dies, really or not?"),
      b("Dark night of the soul", 0.78, "The character takes in the loss.", "What do they finally understand?"),
      b("Break into three", 0.8, "A new idea, born from the B story, shows the way.", "Where does the answer come from?"),
      b("Finale", 0.9, "The character puts the lesson into action.", "How do they win, changed?"),
      b("Final image", 0.99, "The mirror of the opening image, showing the change.", "How does the last page answer the first?"),
    ],
  },
  {
    id: "hero",
    name: "Hero's journey",
    kinds: ["novel"],
    peak: 0.82,
    beats: [
      b("Ordinary world", 0.02, "The hero at home, with a lack they may not see.", "What is missing in their life?"),
      b("Call to adventure", 0.1, "A problem or an invitation arrives.", "What is the call?"),
      b("Refusal of the call", 0.15, "Fear or duty holds the hero back.", "What are they afraid of losing?"),
      b("Meeting the mentor", 0.2, "Someone gives advice, a gift or courage.", "Who believes in them?"),
      b("Crossing the threshold", 0.25, "The hero enters the unknown.", "What is the point of no return?"),
      b("Tests, allies, enemies", 0.38, "The rules of the new world are learned the hard way.", "Who becomes a friend, and who an enemy?"),
      b("Approach", 0.5, "Preparing for the central danger.", "What do they have to face?"),
      b("Ordeal", 0.6, "The greatest challenge so far; a kind of death and rebirth.", "What do they almost lose?"),
      b("Reward", 0.68, "Something is won: an object, knowledge, love.", "What do they take from the ordeal?"),
      b("The road back", 0.76, "The way home brings new danger.", "What follows them?"),
      b("Resurrection", 0.86, "A final test where the hero proves the change.", "How are they different now?"),
      b("Return with the elixir", 0.97, "Home again, bringing something to share.", "What do they bring back?"),
    ],
  },
  {
    id: "circle",
    name: "Story circle",
    kinds: ["novel", "short"],
    peak: 0.7,
    beats: [
      b("You", 0.02, "A character in a zone of comfort.", "Who are they, and where?"),
      b("Need", 0.14, "But they want something.", "What do they want?"),
      b("Go", 0.27, "They enter an unfamiliar situation.", "Where do they go?"),
      b("Search", 0.4, "They adapt to it.", "What do they try?"),
      b("Find", 0.52, "They get what they wanted.", "What do they get?"),
      b("Take", 0.65, "They pay a heavy price for it.", "What does it cost?"),
      b("Return", 0.8, "They return to their familiar situation.", "How do they come back?"),
      b("Change", 0.95, "Having changed.", "What is different in them?"),
    ],
  },
  {
    id: "seven",
    name: "Seven points",
    kinds: ["novel"],
    peak: 0.85,
    beats: [
      b("Hook", 0.02, "Start where the character is the opposite of where they will end.", "Where does the character start, compared with the end?"),
      b("Plot turn 1", 0.2, "The call that sets things moving.", "What changes the character’s world?"),
      b("Pinch 1", 0.35, "Pressure: the opposition shows its strength.", "What forces the character to act?"),
      b("Midpoint", 0.5, "The character stops reacting and starts acting.", "What makes them take charge?"),
      b("Pinch 2", 0.65, "The worst blow; the plan fails.", "What is taken away?"),
      b("Plot turn 2", 0.8, "The last piece the character needs to win.", "What do they find, or understand?"),
      b("Resolution", 0.96, "The ending the hook promised.", "How is the end the opposite of the start?"),
    ],
  },
  {
    id: "kisho",
    name: "Kishōtenketsu",
    kinds: ["short", "novel"],
    peak: 0.68,
    flat: true,
    beats: [
      b("Introduction", 0.05, "Ki: present the characters and their world, calmly.", "What is the scene we start in?"),
      b("Development", 0.35, "Shō: follow them further; nothing breaks yet.", "What deepens, without conflict?"),
      b("Twist", 0.68, "Ten: something unexpected, often unrelated at first sight.", "What new element changes how we read the first half?"),
      b("Conclusion", 0.95, "Ketsu: bring the two together; the reader sees the whole.", "How do the two halves meet?"),
    ],
  },
  {
    id: "freytag",
    name: "Freytag's pyramid",
    kinds: ["short", "novel"],
    peak: 0.55,
    beats: [
      b("Exposition", 0.05, "Who, where and what is at stake, as briefly as possible.", "What does the reader need, and no more?"),
      b("Rising action", 0.3, "The conflict builds.", "What makes it worse?"),
      b("Climax", 0.55, "The turning point of the story.", "What is the moment everything turns on?"),
      b("Falling action", 0.78, "The consequences unfold.", "What follows from the climax?"),
      b("Dénouement", 0.96, "The knot is untied.", "What is left with the reader?"),
    ],
  },
  {
    id: "volta",
    name: "Volta",
    kinds: ["poem"],
    peak: 0.5,
    beats: [
      b("Before the turn", 0.15, "Set up an image, an argument or a feeling.", "What does the reader believe here?"),
      b("The turn", 0.5, "The poem changes direction.", "What shifts, and on which word?"),
      b("After the turn", 0.85, "The first part seen in a new light.", "What does the ending reveal?"),
    ],
  },
  {
    id: "moves",
    name: "Three movements",
    kinds: ["poem"],
    peak: 0.6,
    beats: [
      b("Image", 0.15, "Something seen, exactly.", "What exactly is seen?"),
      b("Shift", 0.5, "A move away, or inward.", "Where does the poem go?"),
      b("Close", 0.85, "Land without explaining.", "What is the last image?"),
    ],
  },
];

export const frameworkById = (id: string): Framework => FRAMEWORKS.find((f) => f.id === id) ?? FRAMEWORKS[0];
/** The frameworks offered for a novel or a short story, the usual ones first. */
export const frameworksFor = (kind: Kind): Framework[] => FRAMEWORKS.filter((f) => f.kinds.includes(kind)).sort((a, b) => a.kinds.indexOf(kind) - b.kinds.indexOf(kind));
export const defaultFramework = (kind: Kind) => (kind === "short" ? "kisho" : kind === "poem" ? "volta" : "three");

/** How tense the story is at a point (0..1), for drawing the curve. */
export function tension(fw: Framework, p: number): number {
  if (fw.flat) return p < fw.peak - 0.08 ? 0.22 + p * 0.3 : p < fw.peak + 0.07 ? 0.92 : 0.45;
  const pk = fw.peak;
  return p <= pk ? 0.08 + 0.92 * Math.pow(p / pk, 1.4) : 1 - ((p - pk) / (1 - pk)) * 0.6;
}

/** The beat a point of the story belongs to: the nearest one. */
export function nearestBeat(fw: Framework, p: number): number {
  let best = 0;
  fw.beats.forEach((bt, i) => {
    if (Math.abs(bt.at - p) < Math.abs(fw.beats[best].at - p)) best = i;
  });
  return best;
}
