// What the screen is showing right now, shared between the frame, the panels and the commands; not saved.
export const ui = $state({
  /** Focus mode: only the text, nothing around it (Ctrl/Cmd+Shift+Enter, or the note's menu). */
  focus: false,
  /** The left side's open tab: "main" (Files), a view's id, "~search", "~subs", "~recent", "~trash", "~archive". */
  left: "main",
  /** Asks the left side to show (laptop: the sidebar opens; phone: the Files screen). Bumped by commands. */
  wantLeft: 0,
  /** Asks the laptop's view switcher to open (Ctrl+G). Bumped by the command. */
  wantViews: 0,
  /** Full screen (the window, not focus mode). */
  full: false,
  /** The page colour of the theme shown now (for the contrast of his tag colours). */
  pageBg: "#f6f0e6",
  /** The command "Empty the trash…" asks the file list to confirm it. */
  wantEmptyTrash: false,
  /** Tools › Turn #tags into tags: its dialog is open. */
  tagMove: false,
  /** The Sync sheet is open (the sync dot, Sync… in ⋯). */
  syncSheet: false,
  /** Settings: the section open as its own page (null: the list of sections). */
  settingsPage: null as string | null,
  /** …and its tab. */
  settingsTab: "" as string,
  /** 0.35.0: the Story panel's timeline: a stage asked to open (Ctrl+Shift+1–4) and focus moved into it. */
  storyAsk: { stage: "", n: 0, at: 0 },
  /** Where the keyboard is in the Story panel ("Story › Edit › Comment"), for the laptop's status line. */
  storyWhere: "",
  /** 0.36.0: Comments and Versions show only what was made in this stage or pass ("": everything). */
  tagOnly: "",
  /** 0.41.0: the tour of the app is running (kit/Tour.svelte; started from the first setup, ⋮ › App, Settings). */
  tour: false,
  /** …asked for from Settings (bumped): the frame closes Settings, then starts it. */
  wantTour: 0,
});
