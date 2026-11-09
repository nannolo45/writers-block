// Word goals: a note's own goal (its property "goal: 2000", which Obsidian also shows) and the words written today.

/** The note's word goal from its properties, if it has one. */
export function goalOf(text: string): number | null {
  if (!text.startsWith("---")) return null;
  const end = text.indexOf("\n---", 3);
  if (end < 0) return null;
  const m = /^(?:word-goal|wordgoal|goal|words)\s*:\s*"?(\d[\d.,' ]*)"?\s*$/im.exec(text.slice(3, end));
  if (!m) return null;
  const n = Number(m[1].replace(/[.,' ]/g, ""));
  return n > 0 ? n : null;
}

/** The note's text with its goal set (or removed with null), properties kept. */
export function withGoal(text: string, goal: number | null): string {
  const line = goal ? `goal: ${goal}` : "";
  if (text.startsWith("---")) {
    const end = text.indexOf("\n---", 3);
    if (end > 0) {
      let head = text.slice(0, end);
      const re = /^(?:word-goal|wordgoal|goal|words)\s*:.*$\n?/im;
      head = re.test(head) ? head.replace(re, line ? line + "\n" : "") : head + (line ? "\n" + line : "");
      head = head.replace(/\n+$/, "");
      const rest = text.slice(end);
      if (head.trim() === "---") return rest.replace(/^\n---\n?/, "");
      return head + rest;
    }
  }
  return line ? `---\n${line}\n---\n${text}` : text;
}

/** Words written today: for each note, its words now less its words when first seen today (never below 0). */
export interface Today {
  day: string;
  start: Record<string, number>;
  now: Record<string, number>;
}
export const dayOf = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function seen(t: Today, path: string, words: number, day = dayOf()): Today {
  if (t.day !== day) t = { day, start: {}, now: {} };
  if (!(path in t.start)) t.start[path] = words;
  t.now[path] = words;
  return t;
}
export function writtenToday(t: Today, day = dayOf()): number {
  if (t.day !== day) return 0;
  let n = 0;
  for (const p of Object.keys(t.now)) n += Math.max(0, t.now[p] - (t.start[p] ?? t.now[p]));
  return n;
}
export function renamedToday(t: Today, from: string, to: string): Today {
  for (const m of [t.start, t.now]) if (from in m) {
    m[to] = m[from];
    delete m[from];
  }
  return t;
}
