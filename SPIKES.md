# Phase 0 spikes: what to try, and what to send back

Four quick checks before anything is built on them (PLAN, Phase 0). Each is a yes or no. Send a screenshot or the
line the app shows; a red circle on anything odd is perfect.

## Installing

Download from the GitHub release (or the latest build's artifacts):

- **Phone:** the `.apk`. Android will ask to allow installing from your browser or file manager; allow it once.
  This first APK is a test build: a later one may need this one uninstalled first. Your notes are not touched.
- **Laptop (Windows):** the `…setup.exe`. No admin rights needed.
- **Linux:** the `.AppImage` (make it executable, then run it), or the `.rpm` on Fedora.

## Spike 1 · Storage (phone)

1. Open Writer’s Block. The first time, Android opens the **All files access** page for it: turn the switch on, then
   go back to the app. (If that page does not appear: Android **Settings › Apps › Special app access › All files
   access › Writer’s Block**.)
2. Tab **1 · Storage**: tap the folder address. A list of folders opens: **Phone** (and any SD card) at the top, the
   folders inside, **Up**. A folder holding an Obsidian vault shows a **vault** badge.
3. Go to your vault, tap **Use this folder**. The app reads it straight away. The folder is remembered.

Send: the table, or the line under it. **Yes** if it finds about 2,900 files with no problems and lists them in
well under 1.5 s. If the list says the app is not allowed, send that screenshot.

## Spike 2 · Keyboard (phone)

Tab **2 · Keyboard**. In the text:

1. Type a few sentences in Italian, then in English, with Gboard's suggestions and autocorrect.
2. Dictate a sentence by voice.
3. Check the toolbar sits right above the keyboard and stays there while you type; try **B**, **I**, **H**, undo.
4. Long-press to select two whole paragraphs, drag the handles, then tap **Make block**: a line
   `%% sp:test · Block %%` should appear before them.

Send: anything that felt wrong (a letter lost or doubled, the cursor jumping, a suggestion not applied, the toolbar
hidden or jumping, selection handles missing). **Yes** if typing feels as good as in Obsidian.

## Spike 3 · Linux

Open the AppImage on your Linux machine. Both tabs should show and the text should be typeable.

Send: a screenshot, and your distribution and graphics card if the window is blank or odd.

## Spike 4 · Export

- **Word:** open `Il faro (spike 4).docx` (sent in the chat, and in the build's `spike4-export` artifact) in Word.
  Two comments should sit on "Il mare è calmo, troppo calmo." and "un uomo in piedi a prua", the first with your
  reply inside. Done in LibreOffice already; Word itself not yet.
- **PDF (Typst):** open `Il faro (spike 4).pdf` (sent in the chat, and in the build's `spike4-export` artifact). Real fonts, justified text, the two comments numbered in yellow and listed at the end.
