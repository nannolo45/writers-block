// Submissions, carried over from the plugin 1.2.0 (`src/logic.ts`) as it is: no Obsidian, no DOM, tested in plain Node.
// New in the app: the most words a magazine takes (`words`), shown beside its usual wait, and a piece's words
// against it (word targets per magazine; a piece's own target is the note's `goal` property, Phase 3).

export type Status = "waiting" | "accepted" | "declined" | "withdrawn";

/** One piece sent to one magazine. Kept in its own small file, so two devices never write the same file. */
export interface Submission {
  id: string;
  piece: string; // the note's path; follows renames
  title: string; // the note's name when last seen, shown if the note is gone
  magazine: string;
  sent: string; // YYYY-MM-DD
  status: Status;
  personal?: boolean; // declined with a note
  answered?: string; // YYYY-MM-DD: the answer, or the day it was withdrawn
  said?: string; // their message, pasted
  notes?: string;
  version?: { id: string; name: string }; // the text as sent, kept by Note Versions
  dismissed?: boolean; // "Not now" on the accepted-elsewhere banner
  modified: string; // ISO time of the last change
}

export interface MagazineInfo {
  usual?: number; // usual wait, in days
  simultaneous?: boolean; // accepts simultaneous submissions
  words?: number; // the most words they take (new in the app)
}

export const STATUSES: Status[] = ["waiting", "accepted", "declined", "withdrawn"];
export const STATUS_LABEL: Record<Status, string> = { waiting: "Waiting", accepted: "Accepted", declined: "Declined", withdrawn: "Withdrawn" };
export const DEFAULT_USUAL = 90;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** Today on this device, as YYYY-MM-DD. */
export function today(d = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function isDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
/** "12 Aug 2026". */
export function fmtDate(s?: string): string {
  if (!isDate(s)) return "—";
  const [y, m, d] = s.split("-").map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}
/** Whole days from a to b (calendar days, whatever the time zone). */
export function daysBetween(a: string, b: string): number {
  if (!isDate(a) || !isDate(b)) return 0;
  const t = (s: string) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86400000);
}
const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function usualOf(mags: Record<string, MagazineInfo>, name: string): number {
  const u = mags[name]?.usual;
  return typeof u === "number" && u > 0 ? Math.round(u) : DEFAULT_USUAL;
}
/** Days waited so far (waiting) or until the answer. */
export function waitedDays(s: Submission, now: string): number {
  return Math.max(0, daysBetween(s.sent, s.status === "waiting" ? now : s.answered ?? now));
}

/** The short line under a row's status: how long, and whether it is past the magazine's usual wait. */
export function rowNote(s: Submission, mags: Record<string, MagazineInfo>, now: string): { text: string; late: boolean } {
  const d = waitedDays(s, now);
  if (s.status === "waiting") {
    const usual = usualOf(mags, s.magazine);
    const late = d > usual;
    return { text: plural(d, "day") + (late ? ` · past the usual ${usual}` : ""), late };
  }
  if (s.status === "withdrawn") return { text: fmtDate(s.answered), late: false };
  return { text: `after ${plural(d, "day")}${s.personal ? " · with a note" : ""}`, late: false };
}
export function answerText(s: Submission): string {
  if (s.status === "waiting") return "Not yet";
  if (s.status === "withdrawn") return `Withdrawn ${fmtDate(s.answered)}`;
  const what = s.status === "declined" && s.personal ? "Declined with a note" : STATUS_LABEL[s.status];
  return `${what}, ${fmtDate(s.answered)}`;
}

/** Newest sent first; the same day by the latest change. */
export function sortNewest(list: Submission[]): Submission[] {
  return [...list].sort((a, b) => b.sent.localeCompare(a.sent) || b.modified.localeCompare(a.modified));
}

/** Pieces still waiting at a magazine though another one accepted them. */
export function acceptedElsewhere(list: Submission[]): { waiting: Submission; accepted: Submission }[] {
  const out: { waiting: Submission; accepted: Submission }[] = [];
  for (const w of sortNewest(list)) {
    if (w.status !== "waiting" || w.dismissed) continue;
    const a = list.find((x) => x.id !== w.id && x.piece === w.piece && x.status === "accepted");
    if (a) out.push({ waiting: w, accepted: a });
  }
  return out;
}

export interface PieceGroup {
  piece: string;
  title: string;
  subs: Submission[];
  accepted?: Submission;
  waiting: number;
}
/** Every piece sent anywhere, the one sent most recently first. */
export function pieceGroups(list: Submission[]): PieceGroup[] {
  const map = new Map<string, Submission[]>();
  for (const s of sortNewest(list)) {
    const g = map.get(s.piece);
    if (g) g.push(s);
    else map.set(s.piece, [s]);
  }
  return [...map.entries()].map(([piece, subs]) => ({
    piece,
    title: subs[0].title,
    subs,
    accepted: subs.find((s) => s.status === "accepted"),
    waiting: subs.filter((s) => s.status === "waiting").length,
  }));
}

export interface MagazineRow {
  name: string;
  usual: number;
  simultaneous: boolean | undefined;
  words: number | undefined;
  sent: number;
  waiting: number;
  accepted: number;
  declined: number;
  avg: number | null; // average days to an answer (accepted or declined)
  answers: number;
}
/** Every magazine you sent to or described, by name. */
export function magazineRows(list: Submission[], mags: Record<string, MagazineInfo>): MagazineRow[] {
  const names = new Set<string>([...Object.keys(mags), ...list.map((s) => s.magazine)].filter(Boolean));
  return [...names]
    .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
    .map((name) => {
      const subs = list.filter((s) => s.magazine === name);
      const answered = subs.filter((s) => (s.status === "accepted" || s.status === "declined") && isDate(s.answered));
      const avg = answered.length ? Math.round(answered.reduce((t, s) => t + daysBetween(s.sent, s.answered!), 0) / answered.length) : null;
      return {
        name,
        usual: usualOf(mags, name),
        simultaneous: mags[name]?.simultaneous,
        words: mags[name]?.words,
        sent: subs.length,
        waiting: subs.filter((s) => s.status === "waiting").length,
        accepted: subs.filter((s) => s.status === "accepted").length,
        declined: subs.filter((s) => s.status === "declined").length,
        avg,
        answers: answered.length,
      };
    });
}
export const avgText = (r: MagazineRow) => (r.avg === null ? "No answers yet" : `${plural(r.avg, "day")} (${plural(r.answers, "answer")})`);

export const versionName = (magazine: string, sent: string) => `Sent to ${magazine}, ${fmtDate(sent)}`;

export function newId(now = Date.now(), rnd = Math.random()): string {
  return `${now.toString(36)}-${Math.floor(rnd * 36 ** 4).toString(36).padStart(4, "0")}`;
}

// ---------- files: a line of text, then one JSON block (backticks inside the data escaped) ----------

export function toFile(intro: string, data: unknown): string {
  const json = JSON.stringify(data, null, 2).replace(/`/g, "\\u0060");
  return `${intro}\n\n\`\`\`json\n${json}\n\`\`\`\n`;
}
export function fromFile(text: string): unknown | null {
  const m = /```json\s*\n([\s\S]*?)\n```/.exec(text);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** A submission read from a file, checked; anything unusable gives null (the file is left alone). */
export function toSubmission(raw: unknown, idFromFile: string): Submission | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (k: string) => (typeof r[k] === "string" ? (r[k] as string) : undefined);
  const status = STATUSES.includes(r.status as Status) ? (r.status as Status) : null;
  const piece = str("piece");
  const magazine = str("magazine");
  const sent = str("sent");
  if (!status || !piece || !magazine || !isDate(sent)) return null;
  const v = r.version as { id?: unknown; name?: unknown } | undefined;
  return {
    id: str("id") || idFromFile,
    piece,
    title: str("title") || baseName(piece),
    magazine,
    sent,
    status,
    personal: r.personal === true || undefined,
    answered: isDate(r.answered) ? (r.answered as string) : undefined,
    said: str("said") || undefined,
    notes: str("notes") || undefined,
    version: v && typeof v.id === "string" && typeof v.name === "string" ? { id: v.id, name: v.name } : undefined,
    dismissed: r.dismissed === true || undefined,
    modified: str("modified") || "",
  };
}
export function toMagazines(raw: unknown): Record<string, MagazineInfo> {
  const out: Record<string, MagazineInfo> = {};
  const m = (raw as { magazines?: unknown } | null)?.magazines;
  if (!m || typeof m !== "object") return out;
  for (const [name, v] of Object.entries(m as Record<string, unknown>)) {
    if (!name.trim() || !v || typeof v !== "object") continue;
    const o = v as Record<string, unknown>;
    out[name] = {
      usual: typeof o.usual === "number" && o.usual > 0 ? Math.round(o.usual) : undefined,
      simultaneous: typeof o.simultaneous === "boolean" ? o.simultaneous : undefined,
      words: typeof o.words === "number" && o.words > 0 ? Math.round(o.words) : undefined,
    };
  }
  return out;
}

export const baseName = (path: string) => (path.split("/").pop() ?? path).replace(/\.md$/i, "");

/** A note was renamed or moved: the path it has now, if this submission's piece was it (or inside a moved folder). */
export function renamedPath(piece: string, oldPath: string, newPath: string): string | null {
  if (piece === oldPath) return newPath;
  if (piece.startsWith(oldPath + "/")) return newPath + piece.slice(oldPath.length);
  return null;
}

// ---------- word targets (new in the app) ----------

/** "3,000 words" for a magazine's limit; "No limit set" when there is none. */
export const limitText = (words?: number) => (words ? `${words.toLocaleString("en")} words` : "No limit set");

/**
 * A piece's words against a magazine's limit and the note's own goal: "1,240 words · limit 3,000", flagged when over
 * the limit. Words are counted as a reader counts them (core/readers), by the caller.
 */
export function wordsAgainst(words: number, limit?: number, goal?: number | null): { text: string; over: boolean } {
  const parts = [`${words.toLocaleString("en")} ${words === 1 ? "word" : "words"}`];
  if (goal) parts.push(`goal ${goal.toLocaleString("en")}`);
  if (limit) parts.push(words > limit ? `${(words - limit).toLocaleString("en")} over the limit of ${limit.toLocaleString("en")}` : `limit ${limit.toLocaleString("en")}`);
  return { text: parts.join(" · "), over: !!limit && words > limit };
}
