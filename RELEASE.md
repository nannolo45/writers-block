Test build 0.12.0: **the start of Phase 6: comments, versions you can compare, and Export as…**. It includes 0.11.1, 0.11.0 and 0.10.0, still waiting for your tests: their lists are further down.

- **Phone:** the `.apk` (installs over 0.1.0 and later). **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

Try it on a copy of your vault, as before. The first open reads every note once to build the index (a few seconds on the laptop, longer on the phone); after that only what changed is read.

**New in 0.12.0:**

- **Comments.** Select some words and choose ⋯ › **Comment on the selection** (Ctrl+Alt+M on the laptop; on the phone, long-press to select, then ⋮). The words are tinted in the category's colour; a tap on them opens the comment in **Panels › Comments**. Each comment has Reply, Edit, Resolve and Delete; tap its category to change it; **Open** or **All** at the top. The status line says how many are open. They are Obsidian's Note Comments files (`_comments/`), so Obsidian shows the same comments and sync carries them. **Settings › Writing › Your name** goes on what you write (taken from Note Comments' settings if it is there).
- **Versions you can compare.** Open a version in Panels › Versions: **Changes to now** shows what changed since, word by word; **Its text** shows it as it was; **Show in the note** marks the changes in the note itself (added in green, gone struck through in red, moved in blue) until you choose **Stop showing**. Each version's **⋯** renames it, describes it, stars it or deletes it.
- **Automatic versions.** When you change a note after leaving it alone for a day, the text from before is kept as a version (V1, V2…) by itself. **Settings › Versions and export** turns it off or changes the pause (an hour to a week).
- **Export as…** (⋯ › Export as…, Ctrl+Shift+E): **Word**, **PDF** or **Markdown**, with the comments or without (resolved ones only if you ask). The file goes into the **Exports** folder of the vault; **Open** in the message opens it. The PDF is typeset with the app's own fonts and hyphenated in the note's language, with the commented words tinted and numbered and the comments listed at the end.
- **Renaming or moving a note in the app** now takes its versions and comments with it, as the plugins do in Obsidian.

**Try:** a comment made on the phone, then seen on the laptop and in Obsidian; a resolved comment; a version compared with the note after you rewrote a paragraph; Export as… Word with comments, opened in Word; a PDF of a story in Italian (look at the hyphenation and the quotes).

**From 0.11.1, still to try:**

- **Pictures at their size:** `![[photo.png|300]]` (or `|300x200`) is drawn 300 px wide, as in Obsidian. Pictures written the Markdown way, `![](photo.png)` or a web address, are drawn too.
- **Markdown links and web addresses open on a tap:** `[the notes](Notes.md)` opens the note; `https://…` opens in your browser (on the phone, the phone's browser).
- **Link it:** in the Links panel, under "Named without a link", each line has **Link it** (and **Link all** when a note names it more than once). The name becomes a link; what you wrote stays as the shown text ("la sorella" → `[[Annie|la sorella]]`). In the Bible, an entry named in this chapter has **Link it here** for its first unlinked mention.
- **The Bible in the binder:** a novel's home and the Work tab list its entries by People, Places and Things, with **New entry**; the manuscript no longer lists the Bible folder.
- **The Bible on the phone:** in Plan, the row is Binder · Plan · Map · **Bible** (the Bible takes the place of Panels there, so the row stays at four names).
- **Covers:** on a work's home, **Add a cover…** picks one of the pictures in your vault; it shows on the home and on the Library's shelf.
- **Archive:** on a work's home, **Archive** moves it to a folded **Archived** shelf at the end of the Library; **Take out of the archive** brings it back.
- **A piece of a collection** (a poem of "Poesie" that is also a work): opened from the collection's binder it keeps the collection's modes; the chip's menu has **Open "…" on its own**.

**From 0.11.0, still to try:**

- **Search** (the magnifier on the left, Ctrl+Shift+F): words in any order, accents and capitals aside: "perche" finds "Perché". Notes whose name or alias has the words come first. **Match case**, **Whole word** or **Replace** switch to the exact Find, as before.
- **Open a note…** (Ctrl+O on the laptop; ⋯ › Open a note… on the phone): type part of a name or an alias. If no note has that name, Enter makes it.
- **`[[` in a note:** suggestions as you type (notes, their aliases, pictures). `[[Note#` suggests that note's headings.
- **A tap on a link** opens its note; a link to a note not written yet makes it, in the same folder.
- **Rename a note or a folder** (or move one): the links to it in your other notes change with it. A message says how many. Each changed note's text from before is in its History. Settings › Links and search can turn this off.
- **The Links panel** (⋯ › Links of this note, Ctrl+Shift+L): what the note links to, the notes linking to it with the line, and the notes that name it without a link.
- **Pictures:** paste or drop one into a note; it is saved in **Attachments** (change the folder in Settings › Links and search) and shown in the text.
- **The story bible**, for a novel: its entries are the notes in its **Bible** folder (People, Places, Things), with their other names in `aliases`. ⋯ › The story bible: who is named in this chapter, and where else. Story Planner's characters and places without an entry get **Make its entry**. **Settings › Works › Mark names from the bible** underlines the names in the text.
- **Turn #tags into tags…** (⋯, or Settings › Links and search): the #tags written in your notes become tags in the file list, once, after a preview. Taking them out of the text is your choice.

**Exit test of this phase:** search finds a word from your vault on the phone, accents aside; renaming a chapter keeps every link to it working, in Obsidian too; a novel's bible lists the people named in a chapter.

A screenshot with a red circle on anything odd is perfect.
