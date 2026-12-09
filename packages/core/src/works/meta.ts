// A chapter's status and synopsis (Phase 6; APP_DESIGN, section 9.1): two properties of the note, `status` and
// `synopsis`, so Obsidian sees and keeps them. Status takes DESIGN's four steps; any other word he writes is kept
// and shown as it is. A synopsis may run over several lines (`synopsis: |`, as Scrivener's import writes it).

export const STATUSES = [
  { id: "to do", name: "To do", color: "#8a8f98" },
  { id: "first draft", name: "First draft", color: "#e8a33d" },
  { id: "to edit", name: "To edit", color: "#5b9bd5" },
  { id: "done", name: "Done", color: "#4caf7d" },
] as const;

export function statusInfo(status: string): { id: string; name: string; color: string } {
  const s = status.trim().toLowerCase();
  return STATUSES.find((x) => x.id === s || x.name.toLowerCase() === s) ?? { id: s, name: status.trim(), color: "#a67cf0" };
}

/** The properties block's lines (without the --- lines), and where the text after it starts; null when none. */
function head(text: string): { lines: string[]; end: number } | null {
  if (!text.startsWith("---\n") && !text.startsWith("---\r\n")) return null;
  const close = /\r?\n---[ \t]*(\r?\n|$)/g;
  close.lastIndex = 3;
  const m = close.exec(text);
  if (!m) return null;
  return { lines: text.slice(text.indexOf("\n") + 1, m.index).split(/\r?\n/), end: m.index + m[0].length };
}

/** Where `key` sits among the lines: its first line and one past its last (a block's indented lines included). */
function span(lines: string[], key: string): [number, number] | null {
  const re = new RegExp(`^${key}\\s*:`, "i");
  const i = lines.findIndex((l) => re.test(l));
  if (i < 0) return null;
  let j = i + 1;
  while (j < lines.length && (/^\s+\S/.test(lines[j]) || (lines[j].trim() === "" && j + 1 < lines.length && /^\s+\S/.test(lines[j + 1])))) j++;
  return [i, j];
}

/** A property's text: a plain or quoted value, or a `|` / `>` block. "" when absent. */
export function propertyText(text: string, key: string): string {
  const h = head(text);
  if (!h) return "";
  const s = span(h.lines, key);
  if (!s) return "";
  const first = h.lines[s[0]].replace(/^[^:]*:\s*/, "");
  if (/^[|>][+-]?\s*$/.test(first)) {
    const body = h.lines.slice(s[0] + 1, s[1]);
    const indent = Math.min(...body.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)![0].length));
    const lines = body.map((l) => l.slice(Number.isFinite(indent) ? indent : 0));
    return first.startsWith(">") ? lines.join(" ").replace(/\s+/g, " ").trim() : lines.join("\n").trim();
  }
  const v = first.trim();
  if (v.startsWith('"')) {
    try {
      return String(JSON.parse(v));
    } catch {
      return v.slice(1, -1);
    }
  }
  if (v.startsWith("'") && v.endsWith("'")) return v.slice(1, -1).replace(/''/g, "'");
  return v;
}

export const statusOf = (text: string) => propertyText(text, "status");
export const synopsisOf = (text: string) => propertyText(text, "synopsis");

/** YAML for a value: plain when safe, quoted when not, a `|` block when it has several lines. */
function yaml(key: string, value: string): string[] {
  if (value.includes("\n")) return [`${key}: |`, ...value.split("\n").map((l) => (l.trim() ? "  " + l : ""))];
  const plain = /^[^\s"'#&*!|>%@`{}[\],?:-][^#:]*$/.test(value) && !/\s$/.test(value) && !/^(true|false|null|yes|no|~|\d[\d.]*)$/i.test(value);
  return [`${key}: ${plain ? value : JSON.stringify(value)}`];
}

/** The note's text with a property set (null or "" removes it); the other properties and the text are kept. */
export function withProperty(text: string, key: string, value: string | null): string {
  const v = (value ?? "").replace(/\r\n/g, "\n").trim();
  const h = head(text);
  if (!h) return v ? `---\n${yaml(key, v).join("\n")}\n---\n${text}` : text;
  const lines = [...h.lines];
  const s = span(lines, key);
  if (s) lines.splice(s[0], s[1] - s[0], ...(v ? yaml(key, v) : []));
  else if (v) lines.push(...yaml(key, v));
  const rest = text.slice(h.end);
  if (!lines.some((l) => l.trim())) return rest.replace(/^\r?\n/, "");
  return `---\n${lines.join("\n")}\n---\n${rest}`;
}

/** The page of a compiled book (Compile…, PDF). */
export type { BookSize } from "../export/book";

/** 0.28.0: the chapter number in a name: "Capitolo 15", "In Spagna-Capitolo 16", "Chapter 3", "Kapitel 2", "12 - Title";
 *  null when it has none, or when the name is about a chapter rather than one ("Outline capitolo 13", "Correzioni capitolo 3"). */
export function chapterNumber(name: string): number | null {
  if (/^(outline|notes?|appunti|note|correzioni|idee|ideas|ricerca|research|bozza di|scaletta|plan)\b/i.test(name.trim())) return null;
  const m = /(?:^|[\s\-–_.])(?:capitolo|cap\.?|chapter|chap\.?|ch\.|kapitel|chapitre)\s*[-–_.]?\s*(\d+)/i.exec(name) ?? /^\s*(\d+)(?:[\s.\-–_)]|$)/.exec(name);
  return m ? Number(m[1]) : null;
}
/** What an item at the top of a work is: part of the manuscript, notes, research, or left out. */
export type Role = "chapter" | "notes" | "research" | "out";
/** A guess for an item that is not a chapter: research by its name, notes otherwise. */
export const guessRole = (name: string): Role => (/\b(ricerca|ricerche|research|recherche|fonti|sources|documentazione|bibliografia)\b/i.test(name) ? "research" : "notes");
