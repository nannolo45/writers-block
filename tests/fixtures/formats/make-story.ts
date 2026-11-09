// Writes the shared story fixtures (PLAN, section 4, rule 7): story notes in Story Planner's format, each with the
// way the TypeScript core reads it (core/story, the owner of the format). Rust's story merge (crates/sync,
// merge/story.rs) must read every note the same way and write it back unchanged: crates/sync/tests/shared_story.rs.
// TypeScript checks the same in packages/core/test/story.test.ts.
//   node scripts/run-spike.mjs tests/fixtures/formats/make-story.ts      (from the repository root)
import { writeFileSync } from "node:fs";
import { story } from "../../../packages/core/src/index";

const DIR = "tests/fixtures/formats/story/";
const DRAFTS = {
  "il-faro": `---
lingua: it
---
Una riga prima dei blocchi.

%% sp:b1k · La luce %%
Alle sei il guardiano sale le scale. Conta i gradini, *centoquaranta*.

Poi si ferma a guardare il mare.

%% sp:b2x crossed · Il bollettino %%
%%
La radio gracchia un bollettino che nessuno ascolta.
%%

%% sp:/ %%
Il mare è calmo, troppo calmo.

%% sp:i4 · La boa %%

%% sp:extra · Below: set aside and branches, not part of the story %%

%% sp:x5 aside · Il cane %%
%%
Il cane abbaia alla barca.
%%

%% sp:br7 branch · E se fosse sulla barca? %%
%%
Lei è già sulla barca.
%%
`,
  "percent": `%% sp:a1 · Uno %%
Il cento %.

%% sp:a2 crossed · Due %%
<!--
Uno %% due, e %% tre.
-->
`,
  "plain": `Una poesia senza blocchi.\nUn verso.\n\nUn'altra strofa.\n`,
};

for (const [name, draft] of Object.entries(DRAFTS)) {
  const m0 = story.parse(draft);
  const text = story.serialize(m0, (id) => m0.titles[id] ?? "");
  const m = story.parse(text);
  writeFileSync(`${DIR}${name}.md`, text);
  writeFileSync(`${DIR}${name}.json`, JSON.stringify(m, null, 2) + "\n");
}
console.log("written", Object.keys(DRAFTS).join(", "));
