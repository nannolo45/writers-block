<script lang="ts" module>
  // The note's headings, in order and indented by level; a tap scrolls the note there. Shown only when the note has
  // headings (APP_DESIGN, section 5.1). Headings inside code blocks and hidden text are not counted.
  import { ws } from "../state/workspace.svelte";

  export interface Heading {
    level: number;
    text: string;
    at: number;
  }
  /** The headings of a Markdown text (# to ######), outside code blocks, comments and the properties. */
  export function headingsOf(text: string): Heading[] {
    const out: Heading[] = [];
    let pos = 0;
    let fence: string | null = null;
    let hidden = false;
    const lines = text.split("\n");
    let i = 0;
    if (lines[0] === "---") {
      const end = lines.indexOf("---", 1);
      if (end > 0) {
        for (; i <= end; i++) pos += lines[i].length + 1;
      }
    }
    for (; i < lines.length; i++) {
      const line = lines[i];
      const f = /^\s*(```+|~~~+)/.exec(line);
      if (f) {
        if (!fence) fence = f[1][0];
        else if (f[1][0] === fence) fence = null;
      } else if (!fence) {
        const pct = (line.match(/%%/g) ?? []).length;
        if (!hidden) {
          const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
          if (m && pct === 0) out.push({ level: m[1].length, text: m[2].replace(/[*_`=~]/g, ""), at: pos });
        }
        if (pct % 2 === 1) hidden = !hidden;
      }
      pos += line.length + 1;
    }
    return out;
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
