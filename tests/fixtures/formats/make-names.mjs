// Run from the repository root: node tests/fixtures/formats/make-names.mjs tests/fixtures/formats/names.jsonl
// (names.mjs is the plugin's names.ts bundled with esbuild).
import { safePath, isSafePath, safeSegment } from "./names.mjs";
import { writeFileSync } from "node:fs";
// Deterministic pseudo-random cases with every tricky piece: forbidden characters, dots and spaces at the end,
// reserved names, accents, control characters, empty parts.
let seed = 42; const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
const parts = ["con", "PRN", "aux.md", "Com3", "lpt9.txt", "nul", "Perché", "sì", "Why do I write", "?", ":", "*", '"', "<", ">", "|", "\\", ".", " ", "..", "  ", "\u0001", "V24 Eng 3+", "a", "Il faro", "È", "ß", "—", "_versions", ".obsidian", "x.md", "", "？", " "];
const cases = [];
for (let i = 0; i < 3000; i++) {
  const segs = []; const k = 1 + rnd(4);
  for (let j = 0; j < k; j++) { let s = ""; const m = rnd(5); for (let q = 0; q <= m; q++) s += parts[rnd(parts.length)]; segs.push(s); }
  const p = segs.join("/");
  cases.push({ path: p, safe: safePath(p), isSafe: isSafePath(p), firstSegment: safeSegment(segs[0]) });
}
writeFileSync(process.argv[2], "// Made from simple-github-sync 1.13.0 src/names.ts. One case per line: [path, safePath, isSafePath, safeSegment(first part)]\n" + cases.map(c => JSON.stringify([c.path, c.safe, c.isSafe, c.firstSegment])).join("\n") + "\n");
console.log(cases.length, "cases");
