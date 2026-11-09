Test build 0.3.1: your notes from 0.3.0.

- **Opening a note** puts it in the current tab. Ctrl+click (or a middle click) opens it in a new tab; also "Open in a new tab" in the file list's menu. New notes get a tab of their own.
- **Many tabs** shrink, then scroll (mouse wheel over them); the open one is always in sight, and ⌄ lists them all. The × now sits at the right end of each tab.
- **Keyboard:** in the file list ↑ ↓ move, → opens a folder, ← closes it or steps out, Enter opens (Ctrl+Enter in a new tab), F2 renames. On the panel's tabs ← → switch History and Sync.
- **Focus mode** (Ctrl+Shift+Enter, or ⋯ › Focus mode): only the text; everything but the paragraph you are writing is dimmed. Esc, the same keys, or Back on the phone leave it. ⋯ › Typewriter mode keeps the line you write in the middle of the screen.
- **Where sync kept both texts**, each device has its own colour and name, with **Keep** on each side; "2 to choose" in the status line (laptop) or the note's bar (phone) jumps to the next one. The file still holds the plain `⟦Laptop: … ‖ Phone: …⟧`, so Obsidian shows it as before.

From 0.3.0:

**On the phone:** Files · Note · Panels sit in a row; swipe left or right to move one screen, or tap the names along the top. Panels holds History and Sync. Back goes back along the screens you visited. Not a swipe: scrolling up and down, a long press, selected text, the title, and a swipe that starts at the very edge (that is Android's back gesture).

**On the laptop:** History and Sync open in a panel beside the note instead of over it; Ctrl+Alt+← / → moves between the file list, the note and the panel.

Sync, if you have not tried it yet:

- **Phone:** the `.apk` (installs over 0.1.0 and 0.2.x). **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**Only one sync per device.** Where the app syncs, turn Simple GitHub Sync off in Obsidian on that device.

Try it first with a **new private test repository** and a copy of the vault, on two devices, before your real one:

1. Settings › Sync: the repository, a token with “Contents: read and write” on it, this device's name (“Laptop”, “Phone”). Check, then Save. On your real vault later, “Use the settings from Obsidian” takes everything from Simple GitHub Sync, including what it last synced.
2. The ⟳ button opens the sync panel: Sync now, and what each run did.
3. Change the same note on both devices in **different** paragraphs, then sync both: both edits are in it.
4. Change the **same words** on both: both are kept, marked `⟦Laptop: … ‖ Phone: …⟧`, and the other text is a version “Edit on …”. A message says so.
5. On a story with Story Planner marks: move a block on one device, write inside another on the other: both stay.
6. Delete a note on one device: it goes to `_trash`, here and on GitHub.
7. Repair › “Make this device match GitHub”: a list first; Cancel changes nothing.

A screenshot with a red circle on anything odd is perfect.
