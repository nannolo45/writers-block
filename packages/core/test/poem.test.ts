// The poem tools: Italian metric syllables with synalepha, English syllables, rhymes and their letters.
import { test } from "node:test";
import assert from "node:assert/strict";
import { metricIt, syllablesIt, syllablesEn, rhymeIt, rhymeEn, readPoem, poemSummary } from "../src/index";

test("Italian words: diphthongs, hiatus, silent i, qu", () => {
  assert.equal(syllablesIt("cammin"), 2);
  assert.equal(syllablesIt("ritrovai"), 3);
  assert.equal(syllablesIt("paese"), 3);
  assert.equal(syllablesIt("poeta"), 3);
  assert.equal(syllablesIt("giorno"), 2);
  assert.equal(syllablesIt("scienza"), 2);
  assert.equal(syllablesIt("quando"), 2);
  assert.equal(syllablesIt("cuore"), 2);
  assert.equal(syllablesIt("via"), 2);
  assert.equal(syllablesIt("città"), 2);
});

test("Dante's first lines are hendecasyllables (synalepha, a monosyllable with hiatus)", () => {
  assert.equal(metricIt("Nel mezzo del cammin di nostra vita"), 11);
  assert.equal(metricIt("mi ritrovai per una selva oscura,"), 11);
  assert.equal(metricIt("ché la diritta via era smarrita."), 11);
  assert.equal(metricIt("Ahi quanto a dir qual era è cosa dura"), 11);
  assert.equal(metricIt("Voi ch’ascoltate in rime sparse il suono"), 11);
  assert.equal(metricIt("di quei sospiri ond’io nudriva ’l core"), 11);
});

test("a line ending on a stressed vowel counts one more (tronca)", () => {
  assert.equal(metricIt("e caddi come corpo morto cade"), 11);
  assert.equal(metricIt("la città"), 4);
});

test("English syllables", () => {
  assert.equal(syllablesEn("the"), 1);
  assert.equal(syllablesEn("woods"), 1);
  assert.equal(syllablesEn("lovely"), 2);
  assert.equal(syllablesEn("little"), 2);
  assert.equal(syllablesEn("promises"), 3);
  assert.equal(syllablesEn("time"), 1);
});

test("rhymes", () => {
  assert.equal(rhymeIt("vita"), rhymeIt("smarrita"));
  assert.equal(rhymeIt("oscura"), rhymeIt("dura"));
  assert.equal(rhymeIt("amore"), rhymeIt("cuore"));
  assert.notEqual(rhymeIt("vita"), rhymeIt("oscura"));
  assert.equal(rhymeIt("città"), "a");
  assert.equal(rhymeEn("night"), rhymeEn("light"));
  assert.equal(rhymeEn("time"), rhymeEn("rhyme"));
  assert.equal(rhymeEn("day"), rhymeEn("away"));
  assert.notEqual(rhymeEn("night"), rhymeEn("day"));
});

test("a poem: lines, stanzas, numbers, rhyme letters; hidden lines left out", () => {
  const text = [
    "---",
    "lingua: it",
    "---",
    "Nel mezzo del cammin di nostra vita",
    "mi ritrovai per una selva oscura,",
    "ché la diritta via era smarrita.",
    "",
    "Ahi quanto a dir qual era è cosa dura",
    "%% una nota %%",
    "esta selva selvaggia e aspra e forte",
  ].join("\n");
  const p = readPoem(text, "it", (l) => l < 3 || l === 8);
  assert.equal(p.lines.length, 5);
  assert.equal(p.stanzas, 2);
  assert.deepEqual(p.lines.map((l) => l.n), [1, 2, 3, 4, 5]);
  assert.deepEqual(p.lines.map((l) => l.line), [3, 4, 5, 7, 9]);
  assert.deepEqual(p.lines.map((l) => l.rhyme), ["A", "B", "A", "B", ""]);
  assert.deepEqual(p.lines.slice(0, 4).map((l) => l.syllables), [11, 11, 11, 11]);
  assert.equal(poemSummary(p), "5 lines · 2 stanzas");
  const w = p.lines[0].word!;
  assert.equal(text.split("\n")[3].slice(w.from, w.to), "vita");
});

test("English: Frost", () => {
  const p = readPoem("Whose woods these are I think I know.\nHis house is in the village though;\nHe will not see me stopping here\nTo watch his woods fill up with snow.", "en");
  assert.deepEqual(p.lines.map((l) => l.syllables), [8, 8, 8, 8]);
  assert.deepEqual(p.lines.map((l) => l.rhyme), ["A", "", "", "A"]);
});
