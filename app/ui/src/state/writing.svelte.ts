// The writing tools' shared state: the speller (Rust's wb-spell behind a memory of answers), the personal
// dictionary (a note in the vault, `_dictionary/personal.md`, the same file Spelling and Dictionary keeps, so
// Obsidian and the app share it and sync carries it), words ignored for now, and the words written today.
import { CachedSpeller, languagesFor, seen, writtenToday, dayOf, type Change, type Platform, type QuoteStyle, DEFAULT_QUOTES } from "@wb/core";
import { host } from "../host";
import { settings, saveSettings } from "./settings.svelte";

export const PERSONAL = "_dictionary/personal.md";

class Writing {
  speller = new CachedSpeller({ check: (words, langs) => host.spellCheck(words, langs) });
  /** Bumped whenever an answer may have changed (a word added, a language switched): the editor checks again. */
  version = $state(0);
  private platform: Platform | null = null;
  private ignored = new Set<string>();
  private personalText = "";
  /** Words written today, all notes together. */
  today = $state(0);

  async opened(platform: Platform) {
    this.platform = platform;
    await this.loadPersonal();
    void host.spellWarm(settings.languages);
    this.today = writtenToday(settings.today);
  }

  changed(c: Change) {
    if (c.path === PERSONAL || (c.type === "renamed" && c.from === PERSONAL)) void this.loadPersonal();
  }

  private async loadPersonal() {
    const text = (await this.platform?.read(PERSONAL).catch(() => null)) ?? "";
    this.personalText = text;
    const words = new Set<string>();
    let started = false;
    for (const line of text.split("\n")) {
      const w = line.trim();
      // The heading and the line explaining the file come before the words.
      if (!started) {
        if (!w || w.startsWith("#") || /\s/.test(w)) continue;
        started = true;
      }
      if (w && !w.startsWith("#") && !/\s/.test(w)) words.add(w.toLowerCase().replace(/’/g, "'"));
    }
    this.speller.personal = new Set([...words, ...this.ignored]);
    this.version++;
  }

  /** Adds a word to the personal dictionary (in the vault, so every device and Obsidian know it). */
  async addWord(word: string) {
    const w = word.trim().toLowerCase().replace(/’/g, "'");
    if (!w || !this.platform) return;
    this.speller.personal.add(w);
    this.version++;
    const words = new Set(this.personalWords());
    words.add(w);
    const sorted = [...words].sort((a, b) => a.localeCompare(b));
    await this.platform.write(PERSONAL, `# My dictionary\n\nOne word per line. Kept by the spelling check; you can edit it too.\n\n${sorted.join("\n")}\n`);
  }

  private personalWords(): string[] {
    return [...this.speller.personal].filter((w) => !this.ignored.has(w));
  }

  /** Ignores a word until the app closes. */
  ignore(word: string) {
    const w = word.toLowerCase().replace(/’/g, "'");
    this.ignored.add(w);
    this.speller.personal.add(w);
    this.version++;
  }

  /** The languages checked in a note: its own property ("language: it") or the ones chosen in Settings. */
  langsFor(text: string): string[] {
    if (!settings.spelling) return [];
    const l = languagesFor(text.slice(0, 2000), settings.languages);
    return l === "off" ? [] : l;
  }

  /** The quotes for a language. */
  quotesFor(lang: string): QuoteStyle {
    return lang === "it" ? settings.quotesIt : (DEFAULT_QUOTES[lang] ?? "curly");
  }

  suggest(word: string, langs: string[]) {
    return host.spellSuggest(word, langs);
  }

  /** Called when today's words changed (the works keep them per day in `_stats`). */
  onWords: () => void = () => {};

  /** A note's word count, for the words written today. */
  count(path: string, words: number) {
    settings.today = seen(settings.today, path, words, dayOf());
    const n = writtenToday(settings.today);
    if (n !== this.today) {
      this.today = n;
      saveSettings();
      this.onWords();
    }
  }

  languagesChanged() {
    this.speller.forget();
    void host.spellWarm(settings.languages);
    this.version++;
  }
}

export const writing = new Writing();
