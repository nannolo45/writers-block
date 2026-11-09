// The plugin's test story (tooling/headless/pretend/sp3-entry.ts), as files for the app's in-memory vault: a short
// story in one note with seven blocks, a crossed-out one, loose text, a set-aside block and two branches, and its
// plan with plotlines, times, a link, a sticky note and a revision under way.
import { story } from "@wb/core";
const { emptyPlan, newBlock, toFile, planFileName } = story;

export const MS = "Racconti/Il guardiano.md";
export const MS_TEXT = `%% sp:s1 · La luce %%
Alle sei il guardiano sale i centodiciotto gradini e accende la luce, come ogni sera da trent’anni. Il mare sotto è grigio e quieto, e lui conta i lampi: tre lunghi, uno breve.

%% sp:s2 crossed · Il bollettino %%
%%
La radio gracchia il bollettino: vento da nord-ovest, onde di due metri, nessuna nave attesa. Lui annota tutto sul quaderno, con la stessa matita corta.
%%

%% sp:s3 · Elena %%
Elena sulla scogliera, il vestito blu, la mano alzata contro il sole. «Un giorno torno dal mare» gli aveva detto, «e tu mi riconosci dalla luce.»

%% sp:/ %%
Quell’estate avevano diciannove anni. Lei nuotava fino alla boa e tornava indietro senza fiato, ridendo, i capelli pieni di sale.

%% sp:s4 · La barca %%
Alle undici la vede: una barca senza luci, ferma oltre gli scogli. Nessuno al timone. Ogni volta è un po’ più vicina.

%% sp:s5 · Vuota %%
Scende con la torcia. La barca è vuota, il motore ancora caldo. Sul sedile, un nastro blu, bagnato.

%% sp:i1 · La boa %%

%% sp:s6 · L’alba %%
All’alba la barca non c’è più. Sulla sabbia, impronte piccole di piedi nudi, verso il faro.

%% sp:extra · Below: set aside and branches, not part of the story %%

%% sp:x1 aside · Il cane %%
%%
Il cane del guardiano abbaia alla barca, poi si accuccia e trema. Non abbaia mai al mare.
%%

%% sp:x2 branch · Un altro finale %%
%%
All’alba, sulla sabbia, il vestito blu: piegato con cura, asciutto.
%%
`;

export function planText(): string {
  const P = "Present", M = "Memory";
  const b = (id: string, title: string, lane: string, at: number, pos: number | null, label: string, mx: number, my: number, x: any = {}) => newBlock(id, title, { lane, at, when: pos === null ? null : { pos, label }, mx, my, ...x });
  const plan = {
    ...emptyPlan(MS),
    premise: "Un guardiano del faro aspetta da trent’anni una donna che il mare non ha restituito.",
    framework: "freytag",
    characters: [{ id: "c1", name: "Il guardiano", wants: "Che il mare gli restituisca Elena", because: "Le ha promesso di tenere la luce accesa", but: "La barca che torna è sempre vuota", change: "" }, { id: "c2", name: "Elena", wants: "", because: "", but: "", change: "" }],
    ideas: [{ id: "d1", text: "Il guardiano ha smesso di contare le navi" }],
    lanes: [{ id: P, name: "Present", color: "#6aa5f5" }, { id: M, name: "Memory", color: "#e9a94f" }],
    blocks: [
      b("s1", "La luce", P, 0.05, 25, "Day 1, 18:00", 60, 60),
      b("s2", "Il bollettino", P, 0.12, 29, "Day 1, 18:30", 270, 30, { crossed: true, comments: ["Rallenta troppo l’inizio. Tolto, ma lo tengo qui."] }),
      b("s3", "Elena", M, 0.28, 6, "30 years ago", 210, 230, { comments: ["Troppo spiegato: togliere «gli aveva detto»?"] }),
      b("s4", "La barca", P, 0.32, 54, "Day 1, 23:00", 470, 110),
      b("br1", "E se lei fosse sulla barca?", M, 0.4, 60, "", 520, 330, { branchOf: "s4", idea: "All’alba la trova seduta a prua, asciutta, che lo guarda." }),
      b("s5", "Vuota", P, 0.55, 57, "Day 1, 23:30", 740, 150),
      b("i1", "La boa", P, 0.78, 80, "Day 2, 03:00", 900, 290, { idea: "Nuota fino alla boa, come faceva lei, e torna indietro senza fiato." }),
      b("s6", "L’alba", P, 0.95, 94, "Day 2, dawn", 1060, 90),
      b("x2", "Un altro finale", M, 0.95, 94, "Day 2, dawn", 1080, 400, { branchOf: "s6" }),
      b("x1", "Il cane", P, 0.45, 55, "Day 1, 23:10", 330, 430, { aside: { x: 40, y: 40 } }),
    ],
    order: ["s1", "s2", "s3", "s4", "s5", "i1", "s6"],
    links: [{ a: "s3", b: "s5", color: "#e9a94f" }],
    stickies: [{ id: "n1", text: "Il cane: tenerlo o no?", x: 250, y: 50 }],
    revision: { step: "plot", done: ["short:structure"], pov: {}, answers: {}, theme: "Aspettare qualcuno che non può tornare", motifs: ["luce", "mare", "blu"], checks: [], passDone: [] },
  };
  return toFile(plan as any);
}
export const PLAN_PATH = `_planner/${planFileName(MS)}`;

/** A novel: the folder Romanzo, two chapters, one note each (the demo vault's own). */
export function planNovel(): string {
  const plan = {
    ...emptyPlan("Romanzo"),
    blocks: [newBlock("c1", "Capitolo 1", { note: "Romanzo/Capitolo 1.md", at: 0.1, mx: 60, my: 60 }), newBlock("c2", "Capitolo 2", { note: "Romanzo/Capitolo 2.md", at: 0.5, mx: 300, my: 60 })],
    order: ["c1", "c2"],
  };
  return toFile(plan as any);
}
