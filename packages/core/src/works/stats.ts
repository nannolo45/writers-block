// Words written per day, kept per device in a synced file, `_stats/<device>.md` (APP_DESIGN, section 9.2): two
// devices never write the same file, and the Library adds them up for the week, the streak and the heatmap.
import { readDataBlock, writeDataFile } from "../formats/datafile";
import type { Platform } from "../platform";

export const STATS = "_stats";
export const statsFile = (device: string) => `${STATS}/${device}.md`;

export interface DeviceStats {
  device: string;
  /** Words written by day ("2026-11-10": 684), on this device. */
  days: Record<string, number>;
  /** Words written by day per work path, on this device (for a work's own week). */
  works?: Record<string, Record<string, number>>;
}

export function readStats(text: string): DeviceStats | null {
  const d = readDataBlock(text) as DeviceStats | null;
  if (!d || typeof d !== "object" || typeof d.device !== "string" || !d.days || typeof d.days !== "object") return null;
  return d;
}
export const writeStats = (s: DeviceStats) =>
  writeDataFile(`# Words written on ${s.device}\n\nWords written each day on this device, for the streak and the week. Kept by Writer’s Block.`, s);

/** Every device's words added up, day by day; or one work's, if a path is given. */
export function total(all: DeviceStats[], work?: string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of all) {
    const days = work ? (s.works?.[work] ?? {}) : s.days;
    for (const [d, n] of Object.entries(days)) out[d] = (out[d] ?? 0) + (Number(n) || 0);
  }
  return out;
}

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const back = (day: string, n: number) => {
  const [y, m, d] = day.split("-").map(Number);
  return iso(new Date(y, m - 1, d - n));
};

/** The last `n` days, oldest first, ending today: { day, words }. */
export function lastDays(days: Record<string, number>, today: string, n = 7): { day: string; words: number }[] {
  return Array.from({ length: n }, (_, i) => {
    const day = back(today, n - 1 - i);
    return { day, words: days[day] ?? 0 };
  });
}

/** Days in a row with at least `min` words, ending today (or yesterday, when today has none yet: it is not over). */
export function streak(days: Record<string, number>, today: string, min = 1): number {
  let d = (days[today] ?? 0) >= min ? today : back(today, 1);
  let n = 0;
  while ((days[d] ?? 0) >= min) {
    n++;
    d = back(d, 1);
  }
  return n;
}

/** Records today's words for this device (and the work they belong to), keeping the other days as they are. */
export function record(s: DeviceStats, day: string, words: number, perWork?: Record<string, number>): DeviceStats {
  const next: DeviceStats = { ...s, days: { ...s.days, [day]: words } };
  if (perWork) {
    const works = { ...(s.works ?? {}) };
    for (const [w, n] of Object.entries(perWork)) works[w] = { ...(works[w] ?? {}), [day]: n };
    next.works = works;
  }
  return next;
}

/** Reads every device's stats. */
export async function loadStats(p: Platform): Promise<DeviceStats[]> {
  const out: DeviceStats[] = [];
  for (const e of await p.list(STATS, false).catch(() => [])) {
    if (e.kind !== "file" || !e.path.endsWith(".md")) continue;
    const t = await p.read(e.path).catch(() => null);
    const s = t ? readStats(t) : null;
    if (s) out.push(s);
  }
  return out;
}
