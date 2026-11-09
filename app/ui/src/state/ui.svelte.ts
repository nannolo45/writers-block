// What the screen is showing right now, shared between the frame and the editor; not saved.
export const ui = $state({
  /** Focus mode: only the text, nothing around it (Ctrl/Cmd+Shift+Enter, or the note's menu). */
  focus: false,
});
