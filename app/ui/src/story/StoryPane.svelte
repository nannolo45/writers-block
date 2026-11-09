<script lang="ts">
  // One place where a story screen is drawn (story/controller.svelte.ts draws into it): the laptop's head and body,
  // or one of the phone's story screens.
  import { onMount } from "svelte";
  import { planner, type Part } from "./controller.svelte";
  import "./story.css";

  let { part }: { part: Part } = $props();
  let el: HTMLDivElement;
  onMount(() => planner.attach(el, part));
</script>

<div class="story-pane story-{part}" bind:this={el}></div>

<style>
  .story-pane {
    flex: 1;
    min-height: 0;
    min-width: 0;
  }
</style>
