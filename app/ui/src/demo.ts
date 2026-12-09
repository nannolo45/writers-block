// A small vault for the browser (screen tests, `npm run dev`): the same shapes as the fixture vault and his own,
// with a long note to scroll, a story with Story Planner marks, Markdown of every kind the editor draws, and the
// hidden data folders the file list must not show.

const LONG = Array.from({ length: 40 }, (_, i) =>
  i % 7 === 0
    ? `## Parte ${i / 7 + 1}`
    : `Il guardiano conta i gradini, ${i * 3 + 1} e poi ancora, e a ogni pianerottolo si ferma a guardare il mare che cambia colore con la sera. Paragrafo ${i}.`,
).join("\n\n");

/** A File Organizer data file, as the plugin writes it. */
function organizerFile(title: string, intro: string, data: unknown) {
  return `# ${title}\n\n${intro} Managed by the File Organizer plugin: change it from Obsidian, not by hand.\n\n\`\`\`json\n${JSON.stringify(data, null, 1)}\n\`\`\`\n`;
}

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
  // A canvas as Obsidian writes it: a text card, a note shown live, a group, an arrow, and a field the app does not know.
  "Canvas di prova.canvas": [
    "{",
    '\t"nodes":[',
    '\t\t{"id":"g000000000000001","type":"group","x":-60,"y":-80,"width":820,"height":520,"label":"Il mare","color":"5"},',
    '\t\t{"id":"a000000000000001","type":"text","text":"# Prova\\n\\nUna barca, una luce.","x":0,"y":0,"width":260,"height":120,"color":"2"},',
    '\t\t{"id":"b000000000000002","type":"file","file":"Racconti/La barca.md","x":400,"y":0,"width":320,"height":300,"styleAttributes":{}}',
    "\t],",
    '\t"edges":[',
    '\t\t{"id":"e000000000000001","fromNode":"a000000000000001","fromSide":"right","toNode":"b000000000000002","toSide":"left","label":"diventa"}',
    "\t]",
    "}",
  ].join("\n"),
  // A board of the Kanban plugin, as the plugin writes it: it opens as columns.
  "Scene.md": [
    "---", "", "kanban-plugin: board", "", "---", "",
    "## Idee", "", "- [ ] Il guardiano che non parla", "- [ ] Una barca senza luci", "\ta mezzanotte", "- [ ] Rileggere [[La barca]]", "", "", "",
    "## Da scrivere", "", "- [ ] La tempesta", "", "", "",
    "## Fatto", "", "**Complete**", "- [x] Il molo", "", "", "",
    "", "%% kanban:settings", "```", '{"kanban-plugin":"board"}', "```", "%%",
  ].join("\n"),
  "Racconti/Una storia dal titolo molto lungo che non entra in una sola riga.md": "Un titolo lungo va a capo, non viene tagliato.",
  "_versions/Racconti/Il faro/v1.md": "hidden data",
  // File Organizer's data, as the plugin writes it: his tags (one inside another), his order of "Racconti" with a tag
  // and a colour, and the Recent log of another device (the phone in Obsidian).
  "_organizer/_categories.md": organizerFile("Categories", "The categories you can give to files and folders.", {
    format: 1,
    categories: [
      { id: "important", name: "Important", color: "#e5534b" },
      { id: "active", name: "In progress", color: "#e0a030" },
      { id: "done", name: "Done", color: "#3fb27f" },
      { id: "status", name: "Status", color: "" },
      { id: "draft", name: "Draft", color: "#5b8def", parent: "status" },
      // his genre tags on folders (0.9.1): the tag "Racconti" sits on the folder "Racconti"
      { id: "racconti", name: "Racconti", color: "#8a5cc2", extend: "all" },
    ],
    colors: [],
    globalSort: "custom",
    // A view made from a filter with no folders chosen, as his Racconti view in Obsidian: it looks through the vault.
    views: [{ id: "v-racconti", name: "Racconti", icon: "book-open", roots: [], filter: { tags: ["racconti"], mode: "any", text: "" } }],
    // His arrangement in Obsidian: seven buttons; Filter by name across the whole width; Undo, Redo, More, Settings.
    // (?slim opens the demo without it, as a vault that never had File Organizer: the slim row and View.)
    toolbars: typeof location !== "undefined" && location.search.includes("slim") ? {} : {
      main: [
        ...["note", "folder", "select", "collapse", "sort", "tags", "save"].map((id) => ({ id, on: true, size: "m" })),
        { id: "search", on: true, size: "l", nl: true },
        { id: "undo", on: true, size: "m", nl: true },
        ...["redo", "more", "settings"].map((id) => ({ id, on: true, size: "m" })),
      ],
    },
    layout: { order: [], hideMain: false },
  }),
  "_organizer/dirs/Racconti.md": organizerFile("Order and looks", 'The order and appearance of the items in "Racconti".', {
    format: 1,
    path: "Racconti",
    order: ["La barca.md", "Il faro"],
    items: { "Il faro": { tags: ["active"], cat: "active" }, "La barca.md": { icon: "⛵" } },
    v: 2,
  }),
  "_organizer/dirs/~root.md": organizerFile("Order and looks", "The order and appearance of the items at the top of the vault.", {
    format: 1,
    path: "/",
    order: [],
    items: { Racconti: { tags: ["racconti"], cat: "racconti" } },
    v: 2,
  }),
  "_organizer/recent/k3x9a1.md": organizerFile("Recent notes", "The notes you last worked on, on one device.", { format: 1, device: "k3x9a1", files: { "Romanzo/Capitolo 1.md": { e: Date.parse("2026-11-08T21:00:00Z") } } }),
  "_trash/Vecchia nota.md": "in the trash",
  // Submissions, as the plugin writes them: one waiting long past the usual wait, one accepted while another
  // magazine still waits (the banner), one declined with a note.
  "_submissions/demo-0001.md": sub({ id: "demo-0001", piece: "Racconti/La barca.md", title: "La barca", magazine: "Granta", sent: "2026-05-04", status: "waiting" }),
  "_submissions/demo-0002.md": sub({ id: "demo-0002", piece: "Racconti/Il faro/Il faro.md", title: "Il faro", magazine: "Narrative", sent: "2026-06-10", status: "accepted", answered: "2026-08-01", said: "We'd love to publish it in the winter issue." }),
  "_submissions/demo-0003.md": sub({ id: "demo-0003", piece: "Racconti/Il faro/Il faro.md", title: "Il faro", magazine: "Nuovi Argomenti", sent: "2026-06-12", status: "waiting" }),
  "_submissions/demo-0004.md": sub({ id: "demo-0004", piece: "Idee.md", title: "Idee", magazine: "Granta", sent: "2026-02-01", status: "declined", personal: true, answered: "2026-04-20", said: "Not for us, but send more." }),
  "_submissions/_magazines.md": "What you set for each magazine. Kept by the Submissions plugin: change it there.\n\n```json\n" + JSON.stringify({ magazines: { Granta: { usual: 120, simultaneous: true, words: 6000 }, "Nuovi Argomenti": { usual: 90, words: 20 } } }, null, 2) + "\n```\n",
};

function sub(data: Record<string, unknown>): string {
  return `Submission of “${data.title}” to ${data.magazine}. Kept by the Submissions plugin: change it there.\n\n\`\`\`json\n${JSON.stringify({ ...data, modified: "2026-08-01T10:00:00.000Z" }, null, 2)}\n\`\`\`\n`;
}

/** A vault the size of his own (about 2,900 notes in 30 folders, some nested, with links and tags), for the speed
 *  pass: generated, the same every time. Includes a novel of 60 chapters ("Grande romanzo"). */
export function bigVault(n: number): Record<string, string> {
  const out: Record<string, string> = {};
  const words = "il mare la luce del faro una notte di vento e poi la barca torna al porto mentre il guardiano conta i gradini e scrive nel registro quello che vede".split(" ");
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const para = (k: number) => Array.from({ length: k }, () => words[Math.floor(rnd() * words.length)]).join(" ");
  const folders = Array.from({ length: 30 }, (_, i) => (i % 5 === 4 ? `Archivio/Cartella ${i}` : `Cartella ${i}`));
  for (let i = 0; i < n; i++) {
    const f = folders[i % folders.length];
    const link = i > 0 ? ` Vedi [[Nota ${i - 1}]].` : "";
    const tag = i % 9 === 0 ? " #idea" : i % 13 === 0 ? " #personaggi" : "";
    out[`${f}/Nota ${i}.md`] = `# Nota ${i}\n\n${para(60)}.${link}${tag}\n\n${para(90)}.\n\n${para(40)}.\n`;
  }
  for (let c = 1; c <= 60; c++) out[`Grande romanzo/Capitolo ${String(c).padStart(2, "0")}.md`] = Array.from({ length: 12 }, () => para(120) + ".").join("\n\n") + "\n";
  return out;
}
