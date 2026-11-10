// What New work… makes for each kind (APP_DESIGN, section 9.2: templates for new works). His own templates come in
// Phase 9. Names follow the first language he writes in (English, Italian, German).
import type { KnownKind } from "./kinds";

export interface Template {
  /** The work itself: a folder or a note, relative to where it goes. */
  path: string;
  folder: boolean;
  /** Folders and notes inside a folder work, relative to it; the first note listed opens. */
  folders: string[];
  notes: { path: string; text: string }[];
}

const WORDS: Record<string, { chapter: string; bible: string; notes: string }> = {
  en: { chapter: "Chapter 1", bible: "Bible", notes: "Notes" },
  it: { chapter: "Capitolo 1", bible: "Bible", notes: "Appunti" },
  de: { chapter: "Kapitel 1", bible: "Bible", notes: "Notizen" },
};

/** The shape a new work starts with. `name` is already safe to store (the vault checks it again). */
export function templateFor(kind: KnownKind, name: string, lang = "en"): Template {
  const w = WORDS[lang] ?? WORDS.en;
  const n = name.trim() || "Untitled";
  switch (kind) {
    case "novel":
      return { path: n, folder: true, folders: [w.bible], notes: [{ path: `${w.chapter}.md`, text: `# ${w.chapter}\n\n` }] };
    case "collection":
      return { path: n, folder: true, folders: [], notes: [] };
    case "notes":
      return { path: n, folder: true, folders: [], notes: [] };
    case "short":
    case "poem":
      return { path: `${n}.md`, folder: false, folders: [], notes: [] };
  }
}
