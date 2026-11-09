// The writing tools of the core: the grammar rules carried over from Spelling and Dictionary 1.1.0 with the
// plugin's own test lines (its test/g.test.ts and c.test.ts printed their findings; here they are asserted), the
// check of a whole note, typography and word goals.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  lineChecks,
  tenseIn,
  checkText,
  CachedSpeller,
  applyFixes,
  readerMask,
  languagesFor,
  smartInput,
  smartText,
  goalOf,
  withGoal,
  seen,
  writtenToday,
  type Issue,
  type Kind,
} from "../src/index";

const all = new Set<Kind>(["repeat", "forms", "spacing"]);
const found = (line: string, lang: "en" | "it" | "de") => {
  const o: Issue[] = [];
  lineChecks(line, 0, lang, all, o);
  return o.map((x) => `${x.kind} ${x.text} → ${x.fix}`);
};

test("grammar: the plugin's English lines", () => {
  assert.deepEqual(found("I could of gone to the the market.  She don't know an apple from a orange.", "en"), [
    "repeat the the → ",
    "forms could of → could have",
    "forms She don't → She doesn't",
    "forms a orange → an orange",
    "spacing    →  ",
  ]);
  assert.deepEqual(found("A university is an hour away , and it are big,really. he said hello. An FBI agent saw a unicorn.", "en"), [
    "forms it are → it is",
    "spacing  , → ,",
    "spacing , → , ",
    "spacing h → H",
  ]);
  assert.deepEqual(found("They was happy and I has a cat.", "en"), ["forms They was → They were", "forms I has → I have"]);
});

test("grammar: Italian and German forms", () => {
  assert.deepEqual(found("ich ist müde und du bin da. Er habe Hunger.", "de"), ["forms ich ist → ich bin", "forms du bin → du bist", "forms Er habe → Er hat"]);
  assert.deepEqual(found("Perchè un pò di pane? qual'è il problema e' tardi", "it"), [
    "forms qual'è → qual è",
    "forms un pò → un po'",
    "forms Perchè → Perché",
    "forms problema e' → problema è",
    "spacing q → Q",
  ]);
});

test("tense: a passage in the past with present slips", () => {
  const scene = [
    "The rain fell on the old town. She walked down the street and looked at the shop windows.",
    "He opened the door and stepped inside. The room smelled of dust. She sits down on the chair and waits.",
    "Nobody answered. He turned around and went back to the car. Then he starts the engine.",
    "They drove home in silence. The night was cold and the stars were bright.",
  ].map((text, n) => ({ n, text }));
  const has = () => null; // as with no dictionary: the rules accept what they cannot ask
  assert.deepEqual(
    tenseIn(scene, ["en"], has).map((x) => `${x.line} ${x.text} → ${x.fix}`),
    ["1 sits → sat", "1 waits → waited", "2 starts → started"],
  );
  const it = ["Marco andava al mercato ogni mattina. Comprava il pane e parlava con tutti.", "Poi tornava a casa. Sua madre lo aspettava davanti alla porta.", "Una mattina vide un uomo strano. Il vecchio camminava lentamente.", "Marco ha paura e corre via. Era tardi e pioveva forte."].map((text, n) => ({ n, text }));
  assert.deepEqual(tenseIn(it, ["it"], () => null).map((x) => `${x.line} ${x.text}`), ["3 ha"]);
  const de = ["Er ging zum Markt und kaufte Brot. Die Sonne schien hell.", "Dann kam er nach Hause. Seine Mutter wartete schon.", "Er sah einen fremden Mann. Der Mann sagte nichts.", "Plötzlich ist er weg. Es war still."].map((text, n) => ({ n, text }));
  assert.deepEqual(tenseIn(de, ["de"], () => null).map((x) => `${x.line} ${x.text}`), ["3 ist"]);
  const dial = ['He walked in. "I am tired," she says. "It is late."', "The room was quiet. He looked at her and said nothing.", 'She stood up. "I don\'t know," she whispers.', "He left. The door closed behind him."].map((text, n) => ({ n, text }));
  assert.equal(tenseIn(dial, ["en"], has).length, 0, "dialogue is left alone");
});

const WRONG = new Set(["recieve", "teh", "perchè", "Tommaso"]);
const fake = { check: async (ws: string[]) => ws.map((w) => !WRONG.has(w)) };

test("a whole note: what readers never see is not checked; code, links and the person's dictionary neither", async () => {
  const text = [
    "---",
    "title: teh",
    "---",
    "# Heading",
    "I recieve the the mail teh other day. She walked in.  He saw a apple.",
    "%% teh hidden %%",
    "```",
    "teh code",
    "```",
    "She walks out and sees Tommaso. `teh` [[teh]]",
    "%% sp:extra · Below %%",
    "teh set aside",
  ].join("\n");
  const sp = new CachedSpeller(fake, new Set(["tommaso"]));
  const issues = await checkText(text, { kinds: ["spelling", "repeat", "forms", "spacing"], langs: ["en"], rules: { minLength: 2, skipCaps: true, skipMixed: true }, speller: sp });
  assert.deepEqual(
    issues.map((x) => `${x.line}:${x.from} ${x.kind} ${x.text}`),
    ["4:2 spelling recieve", "4:13 repeat the the", "4:23 spelling teh", "4:52 spacing   ", "4:61 forms a apple"],
  );
  const fixed = applyFixes(text, [...issues.filter((x) => x.kind !== "spelling"), { ...issues[0], fix: "receive" }]);
  assert.match(fixed, /I receive the mail teh other day\. She walked in\. He saw an apple\./);
  assert.equal(readerMask("a %% b %% c").length, "a %% b %% c".length);
});

test("languages: a note's own property wins", () => {
  assert.deepEqual(languagesFor("---\nlanguage: it, de\n---\nCiao", ["en"]), ["it", "de"]);
  assert.deepEqual(languagesFor("---\nlang: Italiano\n---\n", ["en"]), ["it"]);
  assert.equal(languagesFor("---\nspellcheck: off\n---\n", ["en"]), "off");
  assert.deepEqual(languagesFor("No properties", ["en", "it"]), ["en", "it"]);
});

test("typography: quotes by language, apostrophes, dashes, ellipsis, guillemets", () => {
  assert.equal(smartText('Disse: "ciao" e l\'albero...', "guillemets"), "Disse: «ciao» e l’albero…");
  assert.equal(smartText('He said "it\'s fine" -- then left.', "curly"), "He said “it’s fine” — then left.");
  assert.equal(smartText('Er sagte "ja".', "low"), "Er sagte „ja“.");
  assert.equal(smartText("a <<b>> c", "curly"), "a «b» c");
  assert.equal(smartText("'tis the 'season'", "curly"), "‘tis the ‘season’");
  assert.equal(smartInput("- ", "-", "curly"), null, "a list item is left alone");
  assert.equal(smartInput("", "-", "curly"), null);
  assert.deepEqual(smartInput("word-", "-", "curly"), { back: 1, insert: "—" });
  assert.equal(smartInput(">", ">", "curly"), null, "a nested quote at the start of a line stays");
});

test("goals: a note's goal in its properties; words written today", () => {
  assert.equal(goalOf("---\ngoal: 2000\n---\nText"), 2000);
  assert.equal(goalOf("---\nword-goal: 1.500\n---\n"), 1500);
  assert.equal(goalOf("Text"), null);
  assert.equal(withGoal("Text", 800), "---\ngoal: 800\n---\nText");
  assert.equal(withGoal("---\ntitle: x\n---\nText", 800), "---\ntitle: x\ngoal: 800\n---\nText");
  assert.equal(withGoal("---\ntitle: x\ngoal: 800\n---\nText", 1200), "---\ntitle: x\ngoal: 1200\n---\nText");
  assert.equal(withGoal("---\ngoal: 800\n---\nText", null), "Text");
  let t = { day: "", start: {}, now: {} };
  t = seen(t, "a.md", 100, "2026-11-09");
  t = seen(t, "a.md", 160, "2026-11-09");
  t = seen(t, "b.md", 50, "2026-11-09");
  t = seen(t, "b.md", 40, "2026-11-09");
  assert.equal(writtenToday(t, "2026-11-09"), 60);
  t = seen(t, "a.md", 170, "2026-11-10");
  assert.equal(writtenToday(t, "2026-11-10"), 0, "a new day starts from zero");
});
