<script lang="ts" module>
  // The note's headings, in order and indented by level; a tap scrolls the note there. Shown only when the note has
  // headings (APP_DESIGN, section 5.1). Headings inside code blocks and hidden text are not counted.
  import { ws } from "../state/workspace.svelte";
  import { links } from "@wb/core";

  export interface Heading {
    level: number;
    text: string;
    at: number;
  }
  /** The headings of a Markdown text (# to ######), outside code blocks, hidden text and the properties: the same
   *  reading as the index and the links (core/links/parse.ts). */
  export function headingsOf(text: string): Heading[] {
    return links.parseNote(text).headings.map((h) => ({ level: h.level, text: h.text.replace(/[*_`=~]/g, ""), at: h.from }));
  }
</script>

<script lang="ts">
  let { headings }: { headings: Heading[] } = $props();
  const top = $derived(Math.min(...headings.map((h) => h.level)));
</script>

<nav class="outline" aria-label="Outline">
  {#each headings as h, i (i)}
    <button style="padding-left:{10 + (h.level - top) * 14}px" class:h1={h.level === top} onclick={() => ws.hooks.select(h.at, h.at)}>{h.text}</button>
  {/each}
</nav>

<style>
  .outline {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    padding: 6px;
  }
  button {
    flex: none;
    height: auto;
    min-height: 30px;
    border: 0;
    background: transparent;
    text-align: left;
    padding-right: 8px;
    border-radius: 6px;
    color: var(--text);
  }
  button:hover {
    background: var(--bg-2);
  }
  .h1 {
    font-weight: 600;
  }
</style>
