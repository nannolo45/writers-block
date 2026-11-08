/**
 * Spike 4, Word half: the exporter carried over from Note Export 1.1.0 runs outside Obsidian, on the core alone,
 * and makes a Word file with real Word comments (replies inside them), headings, emphasis, a list and a quote.
 *
 * Run: node scripts/run-spike.mjs spikes/spike4-word.ts spikes/out/
 * Writes "Il faro (spike 4).docx" and the Markdown export next to it.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { prepare, render, Source } from "../packages/core/src/export/export";
import type { Anchor } from "../packages/core/src/export/anchor";

const doc = `# Il faro

Alle sei il guardiano sale le scale. Conta i gradini come ogni sera, **centoquaranta**, e a ogni pianerottolo si ferma a guardare il mare.

Il mare è *calmo*, troppo calmo. La radio gracchia un bollettino che nessuno ascolta.

## La barca

Verso le sette vede la barca:

- una luce rossa, poi verde;
- nessun motore;
- un uomo in piedi a prua.

> «Chi va per mare di notte» diceva suo padre «o ha fretta o ha paura.»

Il guardiano accende la lanterna e aspetta.
`;

function anchorOf(quote: string): Anchor {
  const at = doc.indexOf(quote);
  if (at < 0) throw new Error(`not in the note: ${quote}`);
  return { quote, length: quote.length, prefix: doc.slice(Math.max(0, at - 40), at), suffix: doc.slice(at + quote.length, at + quote.length + 40), hint: at };
}

const source: Source = {
  title: "Il faro",
  doc,
  cats: [
    { id: "style", name: "Stile", color: "#c2410c" },
    { id: "plot", name: "Trama", color: "#2563eb" },
  ],
  statuses: [
    { id: "open", name: "Aperto", closed: false },
    { id: "closed", name: "Chiuso", closed: true },
  ],
  threads: [
    {
      id: "c1",
      category: "style",
      status: "open",
      author: "Tom",
      created: "2026-11-09T09:12:00",
      text: "Troppo calmo: ripetizione voluta? Forse «immobile».",
      anchor: anchorOf("Il mare è *calmo*, troppo calmo."),
      replies: [{ author: "Tom", created: "2026-11-09T09:20:00", text: "Voluta. La lascio." }],
    },
    {
      id: "c2",
      category: "plot",
      status: "open",
      author: "Tom",
      created: "2026-11-09T09:30:00",
      text: "Chi è l'uomo a prua? Va preparato nella scena prima.",
      anchor: anchorOf("un uomo in piedi a prua"),
      replies: [],
    },
    {
      id: "c3",
      category: "plot",
      status: "closed",
      author: "Tom",
      created: "2026-11-08T21:00:00",
      text: "Chiuso: il padre resta.",
      anchor: anchorOf("diceva suo padre"),
      replies: [],
    },
  ],
};

const outDir = process.argv[2] ?? "spikes/out";
mkdirSync(outDir, { recursive: true });
const p = prepare(source, false);
const noImages = async () => null;
const docx = (await render("docx", p, true, noImages)) as Uint8Array;
const md = (await render("md", p, true, noImages)) as string;
writeFileSync(join(outDir, "Il faro (spike 4).docx"), docx);
writeFileSync(join(outDir, "Il faro (spike 4).md"), md);
console.log(`Word: ${docx.length} bytes, ${p.remarks.length} comments (the closed one left out), all found: ${p.remarks.every((r) => r.found)}`);
