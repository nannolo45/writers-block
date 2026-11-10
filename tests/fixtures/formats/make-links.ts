// Writes the shared link fixtures (PLAN, section 4, rules 7 and 8): for each note in links/, how the TypeScript core
// reads it (core/links/parse.ts): the masked text, links, headings, #tags, properties and aliases, with UTF-16
// offsets. Rust's index (crates/index/src/parse.rs) must read every note the same way: crates/index/src/tests.rs.
// TypeScript checks the same in packages/core/test/links.test.ts.
//   node scripts/run-spike.mjs tests/fixtures/formats/make-links.ts      (from the repository root)
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { links } from "../../../packages/core/src/index";

const DIR = "tests/fixtures/formats/links/";
for (const f of readdirSync(DIR).filter((f) => f.endsWith(".md"))) {
  const text = readFileSync(DIR + f, "utf8");
  const out = { masked: links.maskedText(text), ...links.parseNote(text) };
  writeFileSync(DIR + f.replace(/\.md$/, ".json"), JSON.stringify(out, null, 1) + "\n");
}
