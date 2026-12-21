# The parts of the app and their names

13 Dec 2026 (0.38.0), his ask: one official name for each part of the app, shown in **Settings › General › Parts**
with pictures, and used the same way in every label, menu, hint, shortcut name and doc. The list in the app is
`app/ui/src/kit/parts.ts`; its pictures come from `scripts/parts-shots.mjs` (rerun it after a layout change, see the
script's head). New UI text must use these names; add a part here and in `kit/parts.ts` when the app gets a new one.

| Name | Where | What it is |
| --- | --- | --- |
| **Top bar** | laptop | The row at the top: Back, Forward, the Library tab, the note tabs, his buttons, Text tools, Settings, More menu. Settings › Buttons and keys › Buttons › "Top bar, laptop" arranges its buttons. |
| **Library tab** | laptop | The first tab of the top bar (Ctrl+0); the Library itself is the hub screen. |
| **Note tabs** | both | Laptop: one tab per open note in the Top bar; + opens another (Ctrl+T), drag to move, right click for its menu. Phone: the number in the note's Header opens the Note tabs list (since 0.44.0). |
| **Screen row** | phone | The screen names at the top (Library, Files, Note, Panels, or a work's stages); swipe between screens; since 0.47.0 the app button (W, its dot the sync) ends it. Settings › Buttons and keys › Screens. |
| **Header** | phone | The top of a phone screen: where you are and his buttons (Settings and the More menu moved to the Screen row in 0.45.3). "Header, phone" in Settings › Buttons. |
| **Files** | both | The list of notes and folders, shown through a view. The laptop's left column, the phone's Files screen (never "file list" or "sidebar"). Ctrl+\ shows or hides it. |
| **Folders** | both | The view of everything (all folders and notes). Same name on the laptop and the phone (before 0.38.0 the laptop called it "Library"). |
| **View switcher** | laptop | The big button at the top of Files (Ctrl+G): Folders, Search, Submissions, his views. |
| **Views bar** | phone | The views at the bottom of Files, with Views for the rest. |
| **Folders toolbar** | both | The buttons above the list in Files (new note, new folder, filter…). |
| **Note** | both | The open note, where he writes (the middle column / the Note screen). |
| **Text tools (Aa)** | both | Size, font, marks, highlight, zoom of the note's text (Ctrl+Shift+T). |
| **Keyboard toolbar** | phone | The bar above the keyboard while typing (never "toolbar above the keyboard"). |
| **Panels** | both | What belongs to the open note: Story, Versions, Comments, Links, Bible, Outline, Check, Today and next. The laptop's right column (never "right column" or "the panel"), the phone's Panels screen. Ctrl+Shift+\. Each one is "a panel". |
| **Panel tabs** | laptop | The tabs at the top of Panels (Ctrl+Shift+P); the columns button opens another panel beside. |
| **Panel bar** | phone | The panels at the bottom of the Panels screen. |
| **Status line** | both | Laptop: the line at the bottom (saved, words, goals, Live preview, Shortcuts, sync). Phone: the line under the note's title. |
| **Settings (⚙)** | both | Six sections with tabs, About (version, updates) last. On the phone inside the W menu. |
| **More menu (⋮, W on the phone)** | both | Laptop: quick items, then submenus (This note, Go to, Files, View, The work, Tools, App). Phone (0.47.0): the W button with the sync dot: Sync, Settings, Import, Tour of the app, Every command…; the note's own actions in the ⋯ on the note's Header. |

Older words still in code (ids, classes, comments) are fine: `settings.sidebar`, `ui.left`, `.side`, `data-col="panels"`.
