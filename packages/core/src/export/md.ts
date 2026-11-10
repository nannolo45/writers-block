// Carried over unchanged from Note Export 1.1.0 (src/md.ts).
import { fmtDate, type Remark } from "./model";

const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();

function definition(r: Remark): string {
  const quote = oneLine(r.quote);
  const on = quote ? `On “${quote.length > 90 ? quote.slice(0, 90) + "…" : quote}” — ` : "";
  const state = r.closed ? ` (${r.status.toLowerCase()})` : "";
  const gone = r.found ? "" : " (text no longer in the note)";
  const body = r.text.trim().split("\n").join("  \n    ");
  let out = `[^c${r.n}]: **${r.category}**${state} · ${r.author}, ${fmtDate(r.created)}${gone}\n    ${on}${body}`;
  for (const rep of r.replies) out += `\n\n    ↳ **${rep.author}**, ${fmtDate(rep.created)}: ${rep.text.trim().split("\n").join("  \n      ")}`;
  return out;
}

/** The note as it is, made readable without Obsidian, with each comment as a footnote after the text it refers to. */
export function toMarkdown(doc: string, remarks: Remark[], comments: boolean): string {
  let text = doc;
  const shown = comments ? remarks : [];
  const placed = shown.filter((r) => r.found).sort((a, b) => b.to - a.to || b.n - a.n);
  for (const r of placed) {
    // after any closing bold / italic / highlight marks, so the marker never ends up inside them
    let at = r.to;
    const close = /^(\*\*|__|~~|==|\*|_|`)/;
    for (let m = text.slice(at).match(close); m && r.to > r.from; m = text.slice(at).match(close)) at += m[0].length;
    text = text.slice(0, at) + `[^c${r.n}]` + text.slice(at);
  }
  // The note's own hidden comments stay out of what you send.
  text = text.replace(/%%[\s\S]*?%%/g, "");
  // Links and pictures that only mean something inside the vault become plain text.
  text = text
    .replace(/!\[\[([^\]|#]+)[^\]]*\]\]/g, (_m, f: string) => `*[image: ${f.trim()}]*`)
    .replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/g, "$2")
    .replace(/\[\[([^\]]+)\]\]/g, (_m, t: string) => t.replace(/^#/, "").replace(/#/g, " › "));
  text = text.replace(/\n{3,}/g, "\n\n").replace(/\s*$/, "\n");
  const found = shown.filter((r) => r.found);
  const lost = shown.filter((r) => !r.found);
  if (found.length) text += "\n" + found.map(definition).join("\n\n") + "\n";
  if (lost.length) {
    text += "\n## Comments on text that is no longer in the note\n\n";
    for (const r of lost) {
      const q = oneLine(r.quote);
      text += `- **${r.category}**${r.closed ? ` (${r.status.toLowerCase()})` : ""} · ${r.author}, ${fmtDate(r.created)}${q ? ` — On “${q.length > 90 ? q.slice(0, 90) + "…" : q}”` : ""}: ${oneLine(r.text)}\n`;
      for (const rep of r.replies) text += `    - **${rep.author}**, ${fmtDate(rep.created)}: ${oneLine(rep.text)}\n`;
    }
  }
  return text;
}
