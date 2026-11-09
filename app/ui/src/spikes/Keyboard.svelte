<script lang="ts">
  // Spike 2: does CodeMirror 6 in Android's WebView type well with Gboard in Italian and English (suggestions,
  // autocorrect, voice dictation), keep a toolbar above the keyboard, and let you select paragraphs by long-press
  // for "Make block"? Native selection is kept on purpose (no drawn selection), so Android's own handles appear.
  import { onDestroy, onMount } from "svelte";
  import { EditorState, EditorSelection } from "@codemirror/state";
  import { EditorView, keymap, placeholder } from "@codemirror/view";
  import { defaultKeymap, history, historyKeymap, undo, redo } from "@codemirror/commands";
  import { markdown } from "@codemirror/lang-markdown";

  const SAMPLE = `# Il faro

Alle sei il guardiano sale le scale. Conta i gradini come ogni sera, centoquaranta, e a ogni pianerottolo si ferma a guardare il mare.

Il mare è calmo, troppo calmo. La radio gracchia un bollettino che nessuno ascolta.

Verso le sette vede la barca. «Chi va per mare di notte» diceva suo padre «o ha fretta o ha paura.»

Type here in Italian and in English, try voice dictation, then select two paragraphs by long-press and tap Make block.
`;

  let host: HTMLDivElement;
  let view: EditorView | null = null;
  let barBottom = $state(0);
  let selInfo = $state("No selection");
  let log = $state<string[]>([]);
  let counts = $state({ keys: 0, compositions: 0, inputs: 0 });

  function note(s: string) {
    log = [`${new Date().toLocaleTimeString()} ${s}`, ...log].slice(0, 12);
  }

  function describeSelection(v: EditorView) {
    const r = v.state.selection.main;
    if (r.empty) return "No selection";
    const a = v.state.doc.lineAt(r.from).number;
    const b = v.state.doc.lineAt(r.to).number;
    return `${r.to - r.from} characters selected, lines ${a}–${b}`;
  }

  function wrap(mark: string) {
    if (!view) return;
    view.dispatch(
      view.state.changeByRange((r) => ({
        changes: [
          { from: r.from, insert: mark },
          { from: r.to, insert: mark },
        ],
        range: EditorSelection.range(r.from + mark.length, r.to + mark.length),
      })),
    );
    view.focus();
  }

  function heading() {
    if (!view) return;
    const line = view.state.doc.lineAt(view.state.selection.main.head);
    view.dispatch({ changes: { from: line.from, insert: line.text.startsWith("#") ? "#" : "## " } });
    view.focus();
  }

  /** What Make block will do in Phase 7: a hidden mark line before the selected paragraphs. Here only a test. */
  function makeBlock() {
    if (!view) return;
    const r = view.state.selection.main;
    if (r.empty) {
      note("Make block: select one or more paragraphs first");
      return;
    }
    const first = view.state.doc.lineAt(r.from);
    view.dispatch({ changes: { from: first.from, insert: "%% sp:test · Block %%\n" } });
    note(`Make block: mark added before line ${first.number}`);
    view.focus();
  }

  // Tapping a toolbar button must not take the focus from the text, or the keyboard closes.
  const keepFocus = (e: PointerEvent) => e.preventDefault();

  function placeBar() {
    const vv = window.visualViewport;
    barBottom = vv ? Math.max(0, window.innerHeight - vv.height - vv.offsetTop) : 0;
  }

  onMount(() => {
    view = new EditorView({
      parent: host,
      state: EditorState.create({
        doc: SAMPLE,
        extensions: [
          history(),
          keymap.of([...defaultKeymap, ...historyKeymap]),
          markdown(),
          EditorView.lineWrapping,
          placeholder("Write here…"),
          EditorView.updateListener.of((u) => {
            if (u.selectionSet) selInfo = describeSelection(u.view);
          }),
          EditorView.domEventHandlers({
            keydown: () => {
              counts.keys++;
            },
            compositionstart: () => {
              counts.compositions++;
            },
            beforeinput: (e) => {
              counts.inputs++;
              if ((e as InputEvent).inputType === "insertReplacementText") note("suggestion or autocorrect accepted");
            },
          }),
        ],
      }),
    });
    window.visualViewport?.addEventListener("resize", placeBar);
    window.visualViewport?.addEventListener("scroll", placeBar);
    placeBar();
  });

  onDestroy(() => {
    view?.destroy();
    window.visualViewport?.removeEventListener("resize", placeBar);
    window.visualViewport?.removeEventListener("scroll", placeBar);
  });
</script>

<details class="section" open>
  <summary>Spike 2 · Keyboard</summary>
  <div class="body">
    <div class="editor" bind:this={host}></div>
    <p class="muted">{selInfo} · {counts.keys} keys · {counts.compositions} compositions · {counts.inputs} inputs</p>
    <details class="section">
      <summary>What happened</summary>
      <div class="body mono">
        {#each log as line}<div>{line}</div>{:else}<div class="muted">Nothing yet.</div>{/each}
      </div>
    </details>
  </div>
</details>

<div class="bar row" style="bottom: {barBottom}px">
  <button onpointerdown={keepFocus} onclick={() => wrap("**")} aria-label="Bold"><b>B</b></button>
  <button onpointerdown={keepFocus} onclick={() => wrap("*")} aria-label="Italic"><i>I</i></button>
  <button onpointerdown={keepFocus} onclick={heading} aria-label="Heading">H</button>
  <button onpointerdown={keepFocus} onclick={() => view && undo(view)} aria-label="Undo">↶</button>
  <button onpointerdown={keepFocus} onclick={() => view && redo(view)} aria-label="Redo">↷</button>
  <button class="primary" onpointerdown={keepFocus} onclick={makeBlock}>Make block</button>
</div>

<style>
  .editor {
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--paper);
    min-height: 50vh;
    margin-bottom: 8px;
  }
  /* CodeMirror sets its own monospace font on .cm-scroller, so the serif goes there. */
  .editor :global(.cm-scroller) {
    font: 17px/1.6 var(--serif);
  }
  .editor :global(.cm-content) {
    padding: 16px;
  }
  .editor :global(.cm-editor.cm-focused) {
    outline: none;
  }
  .bar {
    position: fixed;
    left: 0;
    right: 0;
    gap: 6px;
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom));
    background: var(--bg-2);
    border-top: 1px solid var(--line);
    z-index: 10;
  }
  .bar .primary {
    margin-left: auto;
  }
</style>
