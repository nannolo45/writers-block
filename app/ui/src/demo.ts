// A small vault for the browser (screen tests, `npm run dev`): the same shapes as the fixture vault and his own,
// with a long note to scroll, a story with Story Planner marks, Markdown of every kind the editor draws, and the
// hidden data folders the file list must not show.

const LONG = Array.from({ length: 40 }, (_, i) =>
  i % 7 === 0
    ? `## Parte ${i / 7 + 1}`
    : `Il guardiano conta i gradini, ${i * 3 + 1} e poi ancora, e a ogni pianerottolo si ferma a guardare il mare che cambia colore con la sera. Paragrafo ${i}.`,
).join("\n\n");

export const DEMO_VAULT: Record<string, string> = {
  "Racconti/Il faro/Il faro.md": `---
lingua: it
---
%% sp:b1k · La luce %%
Alle sei il guardiano sale le scale. Conta i gradini come ogni sera, *centoquaranta*, e a ogni pianerottolo si ferma a guardare il mare.

%% sp:b2x crossed · Il bollettino %%
%%
La radio gracchia un bollettino che nessuno ascolta.
%%

%% sp:/ %%
Il mare è **calmo**, troppo calmo. «Chi va per mare di notte» diceva suo padre «o ha fretta o ha paura.»

%% sp:i4 · La boa %%
`,
  "Racconti/Il faro/Appunti.md": "Il mare è calmo, troppo calmo.\n\nVedi [[Il faro]] e il [[Romanzo/Capitolo 1|primo capitolo]].",
  "Racconti/La barca.md": "# La barca\n\n> Una barca senza luci, a mezzanotte.\n\n- la rete\n- la lanterna\n- il cane\n\n1. Partenza\n2. Ritorno\n\nUna parola con ==evidenza== e una ~~cancellata~~, e `codice`.",
  "Corso/Esercizio 0 - Why do I write？.md": "# Why do I write？\n\nA note named on the phone with a question mark, stored as Windows can store it.",
  "Corso/Lezione 2.md": "# Lezione 2\n\nNotes for the second lesson.",
  "Corso/Lezione 10.md": "# Lezione 10\n\nNumbers sort by value: 2 before 10.",
  "Romanzo/Capitolo 1.md": `# Capitolo 1\n\n${LONG}`,
  "Romanzo/Capitolo 2.md": "# Capitolo 2\n\n",
  "Idee.md": "Un'idea al giorno.",
  "_versions/Racconti/Il faro/v1.md": "hidden data",
  "_organizer/_categories.md": "hidden data",
  "_trash/Vecchia nota.md": "in the trash",
};
