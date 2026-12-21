Test build 0.48.0: **Toolbar and View, one list.** Let the app install it (Update).

- Hold the Folders toolbar (right click on the laptop), or View › Arrange the toolbar…: one list in three shelves, **On the toolbar**, **In the View menu** and **Hidden**, with the toolbar drawn on top. Drag a row by its grip (⋮⋮) across a heading to move it; a tap moves it one shelf along (toolbar → View menu → Hidden → toolbar). Alt+↑/↓ with the keyboard. View always stays on the toolbar.
- A button on the toolbar, or hidden, is no longer repeated in the View menu.
- Settings › Buttons and keys › Folders toolbar opens the same list ("Arrange the toolbar and View…"); sizes and rows stay there.

**Try (0.48.0), on the phone:**

1. Files: hold the toolbar for half a second: Toolbar and View opens (no new note is made).
2. Drag Sort by its ⋮⋮ above "In the View menu": it joins the picture on top. Done: Sort is on the toolbar, and View no longer lists Sort….
3. Tap Filter by tags until it is under Hidden: it is in neither the toolbar nor View.
4. View › Arrange the toolbar… opens the same list.

Test build 0.47.2: **List or grid lives in the View menu.** Let the app install it (Update).

- The Folders toolbar no longer has its own List or grid button: by default it shows New note, New folder and View. View › Show as a grid / Show as a list switches it (also on Recent, the trash and the archive). The button can still be switched on in Settings › Buttons and keys › Buttons.

**Try (0.47.2), on the phone:**

1. Files: the toolbar shows New note, New folder, View (no grid button).
2. View › Show as a grid: the folder shows as tiles; View › Show as a list: back to rows.

Test build 0.47.1: **Back, for real, and the logo on the W.** Let the app install it (Update).

- Android's Back: the app's framework took Back before 0.46.2's fix could see it. Now the app listens to Back itself: it closes an open menu or sheet first, then steps back (the screen, the Settings page before), and only puts the app away when there is nothing left.
- The W button (and Settings › About) shows the app icon's mark: the big W and the small B.

**Try (0.47.1), on the phone:**

1. Library → Files → a note. Back: Files. Back: the Library. Back: the app goes to the background (it isn't closed: reopening shows the same place).
2. Open the W menu, then Back: the menu closes, the app stays.
3. Settings › About, then Back: the list of sections; Back again: where you were.

Test build 0.47.0: **one app button, the note's own menu, and About.** Let the app install it (Update).

- Phone: the sync dot, ⚙ and ⋮ are now one **W** button at the end of the top row, so the screen names have room. The dot on its corner is the sync (green synced, pulsing while it runs, red on a problem). Tapping it shows only: the sync line, Settings, Import a Word or Scrivener file, Tour of the app, and Every command… (a search over all the rest, so nothing is lost).
- Phone: a **⋯ on the note's header** holds the note's own actions: Rename, Word goal, Comments, Versions, Export, Submit, Find in this note, Check my note, Focus, Typewriter and Poem modes, Move to the trash.
- Settings has a new last section, **About**: the version, the device, and the updates (moved from General › App).

**Try (0.47.0), on the phone:**

1. The top row: Library · Files · Note · Panels · W, with a dot on the W. Tap W: Sync, Settings, Import, Tour, Every command. Tap W again: it closes.
2. Open a note: the ⋯ at the right of its header opens Rename, Word goal, Comments…
3. Settings: About is the last section, with the version and Check for updates.
4. W › Every command…: type "board" and pick Show as a board.

Test build 0.46.2: **the grid in big folders, and Back.** Let the app install it (Update).

- Grid: in a big folder the rows were squeezed to fit the screen, so tiles piled on each other (and long names ran into the row below). Each row is now as tall as its tallest tile.
- Android's Back button or gesture goes back one step in the app (the screen, the sheet or the setting before) and only puts the app away when there is nothing left to go back to.

**Try (0.46.2), on the phone:**

1. Files › grid › Poesie: tiles in neat rows, long names whole, nothing overlapping.
2. Library → Files → a note → Back, Back: Files, then the Library. Back again puts the app away.

Test build 0.46.1: **your notes on 0.46.0.** Let the app install it (Update).

- Grid: names were cut on the phone because Android's own font size enlarged the text after the app had laid it out. The app now applies the phone's font size itself, so tiles grow with their names. Folders and notes have the same size of name in the grid.
- Library: New note and New work sit on one line each, side by side under the title, icons centred.
- Folders toolbar: the same space between every button.
- ⋮ menu: Rename, Word goal, Comments, Versions, Export and Submit show only while a note is on screen; elsewhere the note's group is called "Notes".

**Try (0.46.1), on the phone:**

1. Files › grid: long names show whole, on two or three lines, nothing sliced.
2. Library: New note and New work fit on one line each.
3. Files: the toolbar's buttons are evenly spaced.
4. Open ⋮ on Files: no Rename, Word goal… at the top. Open it on a note: they are there.
5. Text should be the same size as in 0.46.0 (if it looks smaller or bigger, tell me).

Test build 0.46.0: **Buttons and keys shows what you change, and where.** Let the app install it (Update).

- Settings › Buttons and keys › Buttons: each place (Folders toolbar, Laptop top bar, Phone note header, Keyboard toolbar) opens on a small picture of the screen with that place lit. The picture follows every change at once: Where it sits moves the toolbar to the top or a side, buttons you show, hide or move appear there, and the button you are editing is ringed.
- Screens: each row shows the phone's Screen row as it will look, with the name you are moving lit.
- Plainer titles and texts ("Laptop top bar", "Phone note header").

**Try (0.46.0), on the phone:**

1. Settings › Buttons and keys › Buttons › Folders toolbar: a picture of the phone with the toolbar lit. Tap Left side, then Right side: the picture's toolbar moves.
2. Tap New folder in the list: it is ringed in the picture. Switch Shown off: it leaves the picture.
3. Keyboard toolbar: the picture lights the row above the keyboard; move Bold later and watch it move.
4. Screens › any row: hold and move a name; the picture's top row follows.

Test build 0.45.3: **one Folders toolbar; Settings and sync move to the top row.** Let the app install it (Update).

- **One toolbar.** The switch "Use this toolbar in Folders" is gone: Folders always shows the toolbar from Settings › Buttons and keys › Buttons › Folders toolbar. Until you arrange it, it holds New note, New folder, List or grid, and View (the other buttons are there to switch on). **Where it sits** (On top, Left side, Right side) works whatever buttons it has. Recent, the trash and the archive use the same toolbar (without New folder, or New note in the trash).
- **Settings, sync and ⋮ end the Screen row** (Library · Files · Note · Panels · ● ⚙ ⋮) on the phone, so the Folders toolbar is only for views and new files. The headers of the Library, the note and a work no longer repeat them.
- Grid: names wrap in full, never cut.
- The toolbar's icons sit in the middle of their buttons (some sat higher).
- Settings › General › Parts: the numbers fit their circles again, and the pictures show the new top row.

**Try (0.45.3), on the phone:**

1. Files: the toolbar shows New note, New folder, grid and View; the dot, ⚙ and ⋮ are at the right end of the top row, on every screen.
2. Grid view: long folder names show whole.
3. Settings › Buttons and keys › Buttons › Folders toolbar: Where it sits › Left side; switch on another button (e.g. Sort): it appears in the column.
4. Settings › General › Parts: the numbers sit inside their circles.

Test build 0.45.2: **roomier Folders, whole names in the grid, the toolbar on a side.** Let the app install it (Update).

- Folders: more room between the screen's edge and the rows, and between a folder's colour bar, its icon and its name (on the laptop a little more too).
- Grid: names are no longer cut through the middle of a line; up to three whole lines, a very long name ends with "…".
- New setting: Settings › Buttons and keys › Buttons › Folders toolbar › **Where it sits**: On top, Left side or Right side. On a side, New note, New folder, grid, View, sync, Settings and ⋮ stand in a column beside the list. (For the slim toolbar; a toolbar you arranged yourself stays on top.)

**Try (0.45.2), on the phone:**

1. Files: the colour bars, icons and names have room between them.
2. Grid view: long names show whole lines.
3. Settings › Buttons and keys › Buttons › Folders toolbar › Right side: the buttons stand in a column on the right; tap New note there.

Test build 0.45.1: **bigger controls at the top and bottom.** Let the app install it (Update).

- Every icon follows Menu text size now (it stayed at its old size in 0.45.0), and is a further 15% bigger on the phone.
- Phone: the buttons above the list (New note, New folder, grid, View, sync, Settings, ⋮) are 44 px targets, and View's label is as big as the rows; the Screen row (Library · Files · Note · Panels) and the views bar at the bottom have bigger text.
- A toolbar you arranged yourself in File Organizer keeps the icon sizes you picked there.

**Try (0.45.1), on the phone:**

1. Files: the New note / New folder icons and View are clearly bigger and easy to hit.
2. The Screen row on top and Folders at the bottom read as big as the rows.
3. Settings › Look › Text and size › Menu text size A+: the icons grow with the text.

Test build 0.45.0: **bigger, clearer text and a quicker new note.** Let the app install it (Update).

**New in 0.45.0:**

- **Text you can read.** Menus, lists, labels and the Status line are 10% bigger, and fonts that draw small for their size (EB Garamond in Pagina, Courier, Spectral, Instrument Serif…) are drawn up to 18% bigger, in the note too, so they read about as big as a plain sans. Settings › Look › Text and size › **Menu text size** (A− / A+, 85–150%) sets the menus and lists on their own; Text size still sets your writing.
- **More contrast** in all five looks, light and dark: text a step darker (light) or brighter (dark), and grey hints and dates much nearer the text colour.
- **New tab, like Obsidian:** + (or Ctrl+T, or New tab in the phone's Note tabs) shows a screen of choices instead of a search: **New note** (makes an empty Untitled note at once, its title ready to type over), New quick note, New canvas, New board in columns, Open a note…, and your five latest notes. A note area with nothing open shows the same. On the laptop the first choice is focused, so Ctrl+T then Enter makes a note; Esc goes back.
- **One tap to a new note:** a **New note** button in the Library's header (beside New work…) and in the phone's Note tabs list.

**Try (0.45.0), on the phone:**

1. Look at Files, Settings and a note: the text is bigger and the grey text clearer than in 0.44.
2. Settings › Look › Text and size › Menu text size: A+ twice, then Usual.
3. Library: tap **New note**: an empty note opens with its title selected; type a name, Enter, write.
4. In a note, tap the tab count in the Header › **New note**: another empty note, 2 tabs.
5. Tab count › **New tab**: the choices; tap a recent note, it opens in its own tab.
6. Laptop: Ctrl+T, Enter: a new note. Ctrl+T, Esc: back to the note you were on.

Test build 0.44.1: **the tour's buttons stay in one place.** Let the app install it (Update).

- The tour's card no longer moves from stop to stop: it stays at the bottom middle of the screen, always the same size, so End tour, Back and Next are in the same spot on every stop (the lit part still moves).
- Keys on the laptop, shown on the buttons: **→**, ↓ or Enter for Next, **←**, ↑ or Backspace for Back, **Esc** to end the tour.

**Try (0.44.1):**

1. Laptop: ⋮ › App › Tour of the app. Press → several times: the card and its buttons stay put. ← goes back, Esc ends it.
2. Phone: the same from ⋮ › App: tap Next with the thumb in one place through every stop.

Test build 0.44.0: **note tabs on the phone, and more of a browser's tabs everywhere.** Let the app install it (Update).

**New in 0.44.0:**

- **Phone:** the note's Header always shows how many notes are open, in a small square (like Firefox). Tap it for **Note tabs**: every open note with its folder. Tap one to show it, × or a swipe to the left closes it, hold and drag to move it. At the bottom: **New tab**, **Close the others**, **Reopen** (the tab closed last).
- A second note opens in a tab of its own from Files (long press › Open in a new tab), from New tab, or always: Settings › General › App › **Notes open in a new tab** (off: a note takes the place of the one shown, as before).
- **Laptop:** drag a tab to move it; right click a tab (or Shift+F10) for Close, Close the other tabs, Close the tabs to the right, Reopen the closed tab, Open beside, All note tabs. **Ctrl+Alt+Shift+T** reopens the tab closed last (Ctrl+Shift+T stays Text tools). Alt+← / → moves the focused tab. The ⌄ at the end of a full tab row opens the Note tabs list.

**Try (0.44.0), on the phone:**

1. Open a note: the small square in its Header shows 1.
2. Tap it: Note tabs. Tap New tab, type a note's name, Enter: the square shows 2.
3. Files: long press a note › Open in a new tab: 3.
4. Tap the square, tap another note: it shows, the list closes.
5. In the list, swipe a note to the left: it closes. Reopen brings it back.
6. Hold a note in the list and drag it up: the order stays after you close and reopen the app.
7. Settings › General › App: switch on Notes open in a new tab, then open notes from Files: each gets its own tab.

Test build 0.43.3: **the Keyboard toolbar swipes.** Let the app install it (Update on the message, or Settings › General › App › Updates).

**New in 0.43.3:**

- The Keyboard toolbar (above the keyboard while you type) now comes in pages instead of ⋯. Swipe it left or right: it slides one page and snaps into place. Every slot holds a button, so more show at once.
- Dots under the buttons show which page is open; tap a dot to jump there.
- Hold a button and drag still rearranges it, within its page. A swipe never presses a button, and touching the bar never closes the keyboard.

**Try (0.43.3), on the phone:**

1. Open a note and tap in the text: Aa, B, I, Comment, H, list, link, and two dots under them.
2. Swipe the bar to the left: it slides to the next page (Undo, Redo, and the rest) and stops exactly there; the second dot is now the long one.
3. Swipe right: back to the first page. Past the first or last page it only stretches a little and springs back.
4. Tap a dot: it jumps to that page. Tap Bold: it still works, and the keyboard stays up.
5. In a story's part: Make block is on the page after link.

Test build 0.43.2: **Recent, the trash and the archive keep their toolbar.** Let the app install it (Update on the message, or Settings › General › App › Updates).

- Since 0.42.3 those views showed an empty row with only sync, Settings and ⋮. Now they have the toolbar like the others: View (sort, filter by tags, save as a view), the list/grid switch, the filter by name, then sync, Settings and ⋮. Recent also has New note.
- Recent stays newest first unless you pick a sort in View.

**Try (0.43.2), on the phone:**

1. Files › Recent: the toolbar and the filter by name are there; type part of a title and the list narrows.
2. View › Sort… in Recent: pick By name, then clear it: back to newest first.
3. The trash: the toolbar is there, without New note or New folder.

Test build 0.43.1: **a tidier Versions panel.** Let the app install it (Update).

**New in 0.43.1:**

- Each version in Panels › Versions sits on its own soft tile, with space between them, so one ends clearly where the next begins.
- Only the last 5 versions show. "Show N older versions" under them opens the rest; "Show only the last 5" folds them again. Opening another note starts folded.

**Try (0.43.1), on the phone:**

1. Open a note with more than 5 versions, then Panels › Versions: 5 tiles, newest first, and "Show N older versions" under them.
2. Tap it: the older ones appear; tap "Show only the last 5": they fold away.
3. Tap a version: its changes open as before; ‹ Versions comes back to the list.
4. A note with 5 versions or fewer: no button.

Test build 0.43.0: **five new looks, from the round 3 mockups you picked.** They replace the five from 0.42. Let the app install it (Update on the message, or Settings › General › App › Updates).

**New in 0.43.0:**

- **Five looks, each with Light and Dark** (Settings › Look, and the first setup), clean but cozy, with soft accents:
  - **Lampada** (a warm study at night): lamp-lit paper, a faint glow at the top of the Library, soft tiles for what is open, a pastel clay accent. Fraunces, Literata, Figtree.
  - **Pagina** (the printed page): no bars or boxes; small capitals for the screen names and views, the open one in a muted rose-brown; EB Garamond throughout.
  - **Schedario** (the card catalogue): manila folder tabs on top, the open one the colour of the page; a faded brick line under the Library's headings; framed cards; the goal lines typed in Plex Mono. IBM Plex Serif, Source Serif, IBM Plex Sans.
  - **Grafite** (pencil on paper): greys only, a pale sage highlighter on what is open, a larger display serif for the Library's title. Instrument Serif, Spectral, Geist.
  - **Taccuino**, reworked: a soft charcoal cover for the bars round an ivory page, italic titles, a pale taupe accent; no ribbon, no band.
- Your look moves by itself, keeping Light or Dark: Rossa → Lampada, Stilografica → Pagina, Quadretti → Schedario, Cristallo → Grafite; Taccuino stays Taccuino in its new colours.
- Folders are in the same ink as everything else in every look. The new fonts are offered in every font list too.

**Try (0.43.0), on the phone:**

1. Let it update: the app opens in the new look nearest to the one you had, still light or dark.
2. Settings › Look: tap each of the five; Library, Files and a note in each, then Dark in each.
3. Pagina: the screen names and the views bar in small capitals, the open one in rose-brown with nothing behind it.
4. Schedario: the screen names as folder tabs, the open tab joined to the page under it.
5. Grafite: the open screen and view marked with a pale sage stroke; Lampada: the soft glow at the top of the Library.
6. Taccuino: charcoal bars top and bottom, italic titles, nothing hanging over the page.

Test build 0.42.5: **a dummy build to try updates.** Nothing changed from 0.42.4. From 0.42.4 with Finish updates by themselves on, tap Update and follow 0.42.4's Try list, steps 3 and 4.

Test build 0.42.4: **updates that finish by themselves on the phone.** Let the app install it (Update).

**New in 0.42.4:**

- Settings › General › App › Updates › **Finish updates by themselves**: switching it on opens Android's page for Writer’s Block. Allow "Display over other apps" (on Xiaomi the page also has "Display pop-up windows while running in the background": allow that too), then go back: the switch shows on.
- With it on, "Update this app?" opens as soon as the download is in, even while you are in another app, and after the update the app opens again by itself. Android allows neither without that permission (that is why 0.42.2 still waited for you and stayed closed).
- Without it nothing changes: a notification "Update ready", the question when you come back, a notification to reopen.

**Try (0.42.4, then 0.42.5):**

1. Update to 0.42.4 (it still installs the old way).
2. Settings › General › App › Updates › Finish updates by themselves: allow it on Android's page, go back.
3. When 0.42.5 is out (a dummy build, right after): tap Update, then switch to another app. "Update this app?" pops up over it. Tap Update.
4. The app opens again on 0.42.5.

Test build 0.42.3: **your notes on the new looks.** Let the app install it (Update on the message, or Settings › General › App › Updates).

**New in 0.42.3:**

- **Files has no title row any more.** The open note's name is gone from the top; sync, Settings and ⋮ now end the Files toolbar, so the list starts higher. The Note tab takes you back to the note.
- **Stilografica:** one fine gold line under the top bar and over the bottom bars, instead of three.
- **Taccuino:** the ribbon is short and no longer hangs over a title.
- **Fewer colours:** a tagged folder's name keeps only a hint of its tag's colour (the bar and the icon keep it in full), in every look. Rossa: a softer red, no orange circles behind folder icons. Cristallo: no lines across the bars, no hexagons.
- **Quadretti:** the grid is half as strong and lines up: in Files one row is two squares, starting at the first row and the icons' edge; in a note one square is one line of text. The Library has no grid.
- **The line at the end of a note** is today's goal (or the work's word goal) filling up. With no goal set, only the word count shows.

**Try (0.42.3), on the phone:**

1. Files: no title row; sync, the cog and ⋮ at the right of the toolbar; ⋮ and the cog open as before.
2. Stilografica: one thin gold line at the top and over the bottom bar.
3. Taccuino: the ribbon under the open screen's name stays clear of text on Library, Files and Note.
4. Quadretti: rows sit on the grid in Files; in a note each line of text sits in one row of squares.
5. A tagged folder (Racconti, Poesie): its name almost the normal colour, its bar and icon in the tag's colour.
6. The end of a note: a word count, and the line only if you have a goal.

Test build 0.42.2: **a build to try 0.42.1's update flow.** Nothing else changed. From 0.42.1, tap Update and follow 0.42.1's Try list below, steps 2 to 4.

Test build 0.42.1: **phone updates finish by themselves.** Let the app install it: Update on the message (or Settings › General › App › Updates).

**New in 0.42.1:**

- **A download finished while you were in another app:** a notification says "Update ready". Tap it, or just go back to Writer’s Block: Android's "Update this app?" opens at once, with nothing else to tap first.
- **After the update:** the app opens again by itself where your phone allows it; otherwise a notification "Writer’s Block updated, tap to open" brings it back.
- The first time you tap Update, Android asks whether Writer’s Block may send notifications: allow it for both of the above.

**Try (0.42.1, then the next build):**

1. Update to 0.42.1 from 0.42.0 as usual (this one still behaves the old way, because the old build installs it). Allow notifications when asked on the next Update.
2. When the next build is out: tap Update, switch to another app while it downloads. A notification "Update ready" appears.
3. Go back to Writer’s Block (or tap the notification): "Update this app?" opens straight away. Tap Update.
4. The app opens again by itself, or the "updated" notification is there: tap it.

Test build 0.42.0: **five new looks, each from a real writing object.** They replace all the old looks. Let the app install it (Update on the message, or Settings › General › App › Updates).

**New in 0.42.0:**

- **Five looks, each with Light and Dark** (Settings › Look, and the first setup), from the round 2 mockups you picked:
  - **Taccuino** (the black hardcover notebook): ivory pages, black bars, a ribbon hanging under the open screen's name, the elastic band down the right edge, italic titles, black and ivory only. On the laptop the file list sits on the black cover.
  - **Rossa** (the red portable typewriter): red bars top and bottom, the open item a black key, orange spool caps on folders and works, heavy titles, round corners.
  - **Stilografica** (the black and gold fountain pen): black bars with three gold rings, small capitals in the bars, the open one gold and underlined, gold-edged cards, square corners, cream paper. The laptop's file list is on the black.
  - **Quadretti** (the orange grid pad): an orange top bar with a perforated edge, the violet grid under the Library, Files and the note, stapled cards, the open item black.
  - **Cristallo** (the clear ballpoint): frosted bars with facet lines, hexagon icons, round tabs, the open one cap blue, your writing in blue ink.
- **Classic, Fiume, Rivista (Edizione), Studio Pop and Lettera are gone.** Your look moves by itself: Classic → Taccuino, Edizione → Stilografica, Lettera → Rossa, Fiume → Cristallo, Pop → Quadretti, keeping Light or Dark.
- Each look has its own fonts (Newsreader, Archivo, Cormorant Garamond and EB Garamond, DM Sans and Literata, IBM Plex Sans), all bundled and also offered in every font list. Each look has its own icon drawing.
- Kept from Edizione in every look: today's goal under the Library's title, numbered chapters in Folders, the goal line at the end of a note.
- File Organizer's toolbar keeps your rows of buttons in every look.

**Try (0.42.0), on the phone:**

1. Let it update: the app opens in the new look nearest to the one you had, still light or dark as before.
2. Settings › Look: tap each of the five; Library, Files and a note in each, then Dark in each.
3. Taccuino: the ribbon under the open screen's name; the band down the right edge never covers words.
4. Stilografica: the three gold rings under the top bar and over the bottom bars; Quadretti: the grid under the note while you type.
5. Cristallo: your text in blue in a note; Rossa: the black key moves when you change screen.
6. Settings › Look › Text: the new fonts are in the lists; pick one and go back to the look's own settings.

Test build 0.41.0: **a guided first setup, and a tour of the app.** Let the app install it (Update on the message, or Settings › General › App › Updates).

**New in 0.41.0:**

- **First setup** (a new install, or a vault that no longer opens): three short steps with Back / Next at the bottom. 1. Choose a look (it changes at once) and light or dark. 2. Your vault: open the folder found at Documents/Vault, **make a new one** there if it is missing, or choose another (an Obsidian vault works). 3. Ready: **Show me around** or Start writing.
- **Tour of the app:** one stop per part (named as in Settings › General › Parts): on the phone the Screen row, Library, Files, Folders toolbar, Views bar, Note, Panels, Settings and the More menu; on the laptop the Top bar, Library, Files, View switcher, Folders toolbar, Note, Text tools, Panels, Status line, Settings, More menu. Everything else is dimmed; the app moves to each part by itself (it opens your newest note if none is open). Laptop: → / Enter next, ← back, Esc ends.
- Take it again from **⋮ › App › Tour of the app**, or **Settings › General › Parts › Take the tour of the app** (Settings search: "tour").
- This install already has a vault, so the first time 0.41.0 opens a message offers the tour once (**Take the tour**).

**Try (0.41.0), on the phone:**

1. Open 0.41.0: the message "New: a short tour of the app" appears; tap Take the tour.
2. Tap Next through every stop: each part is lit, the screens move by themselves, the card never covers the lit part, Back goes back. Done closes it.
3. ⋮ › App › Tour of the app: it starts again; End tour stops it.
4. Settings › General › Parts › Take the tour of the app: Settings closes and the tour starts.
5. Laptop: the same from ⋮ › App; try → ← Enter and Esc.
6. (Optional, to see the first setup) a fresh install on another device or in a new Windows/Linux user: the three steps, then Make a new vault creates Documents/Vault.

Test build 0.40.1: **a build for the laptop to update to.** Nothing else changed from 0.40.0.

- Don't download it: with 0.40.0 installed (phone or laptop), tap **Update** on the message or in Settings › General › App › Updates. Follow 0.40.0's Try list below.

Test build 0.40.0: **the laptop updates itself too.** It installs over 0.39.1. On the phone, let the app install it (Update on the message). On the laptop, install this one by hand, the last time.

- **Phone:** `writers-block-0.40.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.40.0:**

- Windows and Linux: **Update** (on the "is ready" message, or Settings › General › App › Updates) now downloads the new build inside the app, saves everything, installs it and opens the new version. No browser, no installer to click through.
- **Windows:** the installer runs on its own with only a progress bar, then the app reopens.
- **Linux AppImage:** the new AppImage replaces the old file where it is, and starts.
- **Linux .rpm / .deb:** a window asks for your password (installing a package needs it), then the app restarts on the new version. Cancel it and Update tries again later.
- The app takes the same kind of file it was installed from (the .rpm stays an .rpm).
- **Stop the update** (Settings › General › App › Updates, while it downloads), on the phone and the laptop: the download stops and its file is removed; Update starts it again. Switching off Look for updates does not stop a download already running.

**Try (0.40.0):**

1. Phone: open 0.39.1, tap Update on the message: 0.40.0 installs (no "Install unknown apps" this time).
2. Laptop: install 0.40.0 by hand. When 0.40.1 is out (right after), open the app and tap Update.
3. Windows: a small installer window with a bar, then the app opens again on 0.40.1. Linux .rpm: the password window, then the app restarts. AppImage: it restarts by itself.
4. Settings › General › App: 0.40.1.
5. Stop: start an update, tap Stop the update while it downloads: it stops, and Update is offered again.

Test build 0.39.1: **the first build that arrives by itself.** Nothing else changed from 0.39.0.

- Don't download this one: with 0.39.0 installed, open the app and tap **Update** on the message (or Settings › General › App › Updates). Follow 0.39.0's Try list below, steps 2 to 4.

Test build 0.39.0: **updates from inside the app.** It installs over 0.38.2. Install this one by hand, the last time: from the next build on, the app updates itself.

- **Phone:** `writers-block-0.39.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.39.0:**

- The app looks on GitHub for a newer build when it opens (and when you come back to it, at most every 6 hours). When there is one, a message says "Writer’s Block 0.39.1 is ready" with **Update**.
- **Phone:** Update downloads the APK inside the app and Android asks "Update this app?": tap Update and the app restarts on the new build. The very first time, Android first opens "Install unknown apps" for Writer’s Block: switch it on and go back; the download then starts by itself.
- **Laptop:** Update opens the new installer (Windows) or AppImage (Linux) in the browser to download.
- Settings › General › App › **Updates**: the version you have, Check for updates, the download's progress, and Look for updates (on by default) to stop the automatic check.
- A build is offered only once its file is on the release (CI adds the APK a few minutes after the release appears).

**Try (0.39.0):**

1. Install 0.39.0 by hand as usual. Settings › General › App › Updates › Check for updates: "You have the newest (0.39.0)".
2. When 0.39.1 is out (pushed right after this one), open the app: the message offers it. Tap Update.
3. The first time: allow Install unknown apps for Writer’s Block, go back; the progress shows in Settings › General › App.
4. Android asks to update: tap Update. The app reopens; Settings › General › App shows 0.39.1.

Test build 0.38.2: **icons in line, a clearer note name in Files.** It installs over 0.38.1.

- **Phone:** `writers-block-0.38.2.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.38.2:**

- Files: each row's icon sits on the name's first line, also when a long name wraps onto two lines (it was centred between them), in every look, also the boxed icons of Fiume and Pop. The ⋯ button follows the first line too.
- Phone, Files' header: the open note's name is bigger, in the title font, and takes up to two lines before it is cut; the › after it is in the accent. It, the sync dot and the buttons are now centred on one line (the ⚙ and ⋮ sat a few pixels high).

**Try (0.38.2):**

1. Files with a long folder or note name that wraps (Settings › Look › File Organizer, names on more lines): the icon is on the first line.
2. Open a note with a long title, go to Files: its name shows in two lines, bigger, with › in the accent; the dot, ⚙ and ⋮ in line with it.
3. Switch look (Fiume, Pop, Lettera): icons still on the first line.

Test build 0.38.1: **the fonts follow their settings.** It installs over 0.38.0.

- **Phone:** `writers-block-0.38.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.38.1:**

- Settings › Look › Text and size: the weight (Light, Regular, Medium, Bold) and Italic of each font now reach everything in that font, in every look. Before, only some places followed them and the rest kept the look's own weights (folder names stayed bold at Light, titles kept the look's italic weight, Rivista's small-caps labels ignored them).
- **Menus and lists:** everything in that font takes the weight you pick; things the look makes stronger (folders, the open item, section labels) take one step more (Light → folders in Regular-Medium, Regular → Semibold). Italic makes the whole interface italic.
- **Titles:** every title, heading and big number in the title font takes exactly the weight you pick, and Italic makes them italic. Labels set in the menus font stay out of it.
- **Writing:** the text of your notes takes the weight; **bold** in a note stays clearly bold (at least Bold).
- With "Its own" nothing changes: every look looks as before (checked element by element in all five looks).
- How: a build step rewrites every weight and italic in the app's styles to follow these settings (app/fontRoles.ts), so new screens follow them too.

**Try (0.38.1):**

1. Rivista dark, Settings › Look › Text and size › Menus and lists › Light: folder names in Files are no longer bold; notes are light.
2. Regular: folders a little stronger than notes, not bold.
3. Titles › Light + Italic: the note's title, the Library's headings and Files' title turn light italic; the small-caps labels (INBOX, NOTE BOARD) don't.
4. Writing › Light: the note's text is light; **bold** words stay bold.
5. Back to "Its own" for all three: everything as before. Try another look (Lettera, Pop) too.

Test build 0.38.0: **the parts of the app, named.** It installs over 0.37.1.

- **Phone:** `writers-block-0.38.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.38.0:**

- Settings › General › **Parts**: pictures of the app (laptop, and the phone's Files, Note and Panels screens) with a number on each part, and the list of names below with what each is and its shortcut. Tap a number or a name to mark it on both; tap a picture to see it larger. Laptop / Phone switches between the two. Also in ⋮ › App › Parts of the app…, and in the Settings search ("parts", "names").
- One name per part everywhere: Top bar, Library tab, Note tabs, Screen row, Header, Files, View switcher, Views bar, Folders toolbar, Note, Text tools, Keyboard toolbar, Panels, Panel tabs, Panel bar, Status line, Settings, More menu.
- The laptop's left column now calls the view of everything **Folders**, as the phone does (it said "Library", the same word as the Library tab). Its × says "Back to Folders".
- "File list" became **Files**, "the panel" and "right column" became **Panels** (Show or hide Files, Show or hide Panels, column widths, hints). Settings › Buttons: "Top bar, laptop", "Header, phone", "Keyboard toolbar".
- The laptop's More menu button is ⋮ like the phone's (it was ⋯).

**Try (0.38.0):**

1. Phone: Settings › General › Parts. Three small pictures with numbers, the list under them. Tap "Keyboard toolbar": its number grows on the Note picture.
2. Tap the Note picture: it opens large; tap again to close. Tap Laptop: the laptop picture and its 13 names.
3. ⋮ › App › Parts of the app… opens the same page.
4. Laptop: Files' big button says Folders (not Library); Ctrl+\ and Ctrl+Shift+\ are "Show or hide Files / Panels" in Shortcuts.
5. Settings search: type "status line" or "parts": it finds Parts.

Test build 0.37.1: **the side panel's tabs, clearly apart, and how many show.** It installs over 0.37.0.

- **Phone:** `writers-block-0.37.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.37.1:**

- The panel's tabs (Story, Versions, Comments…) are now separate places: each sits on its own soft tile with space between (in Edizione and Lettera, on its own faint short line instead). The ⌄ at the end says how many are under it ("+4") and names them when you hover it.
- **How many show at once:** Settings › Look › Bars › Panel tabs at once: As many as fit (as before), 3, 4, 5 or 6. The rest wait under More (⌄ on the laptop). It shows when Bars is "Side by side".
- **Which ones come first:** hold a tab and drag it (now on the laptop too, as on the phone).
- Phone: in Lettera the open panel tab lost its name behind its [brackets]; in Edizione and Lettera "Comments" was cut. Both fixed.

**Try (0.37.1):**

1. Open a note, then the panels (Story, Versions, Comments at the bottom). In Edizione and Lettera "Comments" shows whole; in Lettera as [COMMENTS].
2. Settings › Look › Bars › Panel tabs at once: pick 3. Back in the note's panels: 3 tabs, then More.
3. Pick "As many as fit" again.
4. Hold Links and drag it to the first place.
5. Laptop: the tabs at the top of the right panel sit apart; ⌄ shows "+N". Hold one and drag to move it.

**0.37.0:** **zoom in and out of a note.** It installs over 0.36.2.

- **Phone:** `writers-block-0.37.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.37.0:**

- **Zoom in a note:** the text, the title and the line width grow or shrink together, like a browser's zoom, from 50% to 300%. 100% is the text size you chose in Settings, which stays as it is. Each device keeps its own zoom.
- **Phone:** two fingers on the note, apart to zoom in, together to zoom out (it settles on 100% when you pass close to it).
- **Laptop:** Ctrl+scroll over the note (a trackpad pinch too), or Ctrl+Alt+= to zoom in, Ctrl+Alt+- to zoom out, Ctrl+Alt+0 back to 100%. Ctrl+= and Ctrl+- still size the whole interface. The keys can be changed in Settings › Shortcuts ("Zoom in on the note", "Zoom out of the note", "Note zoom back to 100%").
- After every change the zoom shows for a moment at the top, with Reset. Aa (Text tools) has a Zoom row: − 125% +, tap the number for 100%.
- "Bigger text" and "Smaller text" lost their keys to the zoom (still in the commands list), and "Interface size: Auto" lost Ctrl+Alt+0 (Settings › Look still has Auto).

**Try (0.37.0):**

1. Open a note and put two fingers on the text, then spread them. The text grows and "Zoom 1xx%" shows at the top.
2. Pinch them together past 100%: it stops on 100% for a moment, then shrinks.
3. Tap Reset on the zoom label: back to 100%.
4. Aa in the keyboard toolbar: Zoom row, tap + twice, then the number. Back to 100%.
5. Close and reopen the app: the zoom you left is still there.
6. On the laptop: Ctrl+scroll over the note, then Ctrl+Alt+0.

**0.36.2:** **shortcut groups that stand out and fold.** It installs over 0.36.1.

- **Phone:** `writers-block-0.36.2.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.36.2:**

- Settings › Buttons and keys › Shortcuts: each group (Note, View, Work, Tools, Files, Go, App) is now a card of its own with an icon, a bigger name and how many shortcuts it has. They start closed, so the screen is a short list of groups; tap one to open it, tap again to close. Open all / Close all sits above them.
- An open group's header stays at the top while you scroll its shortcuts, so you can close it from anywhere.
- Typing in "Find a command" opens every group that has a match.

**Try (0.36.2):**

1. Settings › Buttons and keys › Shortcuts: you see seven closed group cards.
2. Tap View: it opens, its header turns the accent colour. Scroll down: the header stays under the tabs. Tap it to close.
3. Tap Open all, then Close all.
4. Type "focus" in Find a command: View opens by itself with Focus mode in it.
5. Switch look (Rivista, Lettera, dark mode) and check the groups still read clearly.

**0.36.1:** **comments one tap away.** It installs over 0.36.0.

- **Phone:** `writers-block-0.36.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.36.1:**

- **Phone:** a Comment button in the toolbar above the keyboard, right after Italic (added once to an arrangement you made before; Settings › Buttons and keys › Buttons moves or removes it). Select words and tap it; with nothing selected it comments at the cursor.
- **Laptop:** right-click on selected words › Comment on the selection (Ctrl+Alt+M still works). A misspelled word keeps its spelling menu.
- The Story panel's Edit stage no longer says "Long-press words": it says how it really works.

**Try (0.36.1):**

1. Open a note, select a few words, tap the speech-bubble button above the keyboard. The comment box opens in Comments.
2. On the laptop: select words, right-click, Comment on the selection.

**0.36.0:** **every comment and version tagged with when it was made; revision passes.** It installs over 0.35.0.

- **Phone:** `writers-block-0.36.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.36.0:**

- **Tags:** Comments and Versions still show everything, and each item carries a small tag with where the story stood when it was made: Plan, Draft (Write), Pass 1, Pass 2, Submit… Tap a tag (or one in the "Show" row on top) to see only those; tap again or All to see everything. Tags come from the dates the Story panel keeps, so items made before you moved a story through its stages have no tag.
- **Revision passes inside Edit** (option A of round 8): reaching Edit starts Pass 1. "+ Start pass 3" in the Story panel keeps this part as a version, "End of pass 2", and opens the next pass. Tap a pass to name it (Structure, Lines, Read aloud). Going back to Edit later also starts a new pass. The revision steps stay as they were, inside whichever pass you are in.
- If you would rather plan passes in your flow (option B: Edit · Structure, Edit · Lines as stages of their own), it can still be added.

**Try (0.36.0):**

1. Story panel of a short story: "Done with …" until it reaches Edit. Under Edit, Passes shows Pass 1.
2. Tap "+ Start pass 2", type a name, Enter. Pass 2 is highlighted; Versions under Edit shows "End of pass 1" tagged PASS 1.
3. Add a comment on some words: in Comments it is tagged PASS 2.
4. Comments or Versions: tap a tag. Only that pass shows; "Show: All" brings everything back.

**0.35.0:** **the story's timeline, and your own flow.** It installs over 0.34.0.

- **Phone:** `writers-block-0.35.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.35.0:**

- **Story panel** (design H): the first panel tab when a note belongs to a story. Its stages run top to bottom (Plan · Write · Edit · Submit, or whatever its flow has). The stage the story is at opens by itself, one at a time. Write holds this part's card and the parts; Edit holds the revision step, this part's comments and versions; Submit and Publish hold their tools. "Done with Write: on to Edit" moves the story on, and the stages before it get a tick and the day.
- **"Part 3 of Romanzo ›"** under a part's title (a one-note story says "Short story, at Write ›") opens the Story panel. The old "Novel · Open its story" chip is gone.
- **Your flow:** Settings › Views and works › Flow. Ready-made flows: As its kind, Planner, Pantser (no Plan), Gardener (write, then plan), Snowflake, Fast draft, Poet, Book, Collection. Each shows its stages as the Story panel will. "Make my own from it" copies one: rename it, drag stages into your order, take stages out, give each a line. "Use for every story" makes it the default; any story can pick its own at the bottom of its Story panel. Flows are saved in the vault (`_works/_flows.md`), so the phone and the laptop share them.
- **Laptop keys:** Ctrl+Shift+S goes into the Story panel and back to the text; Ctrl+Shift+1–4 open that stage; ↑↓ move, → opens, ← goes up, Enter writes the part, Esc returns to the text. A focus ring shows where you are, and so does the status line ("Story › Edit › Step 1"). The work's mode tabs lost these keys (they are in the Story panel now).

**Try (0.35.0):**

1. Open a chapter of a novel (or a short story): under the title tap "Part … ›". The Story panel opens with the stage it is at.
2. Tap Edit: the revision step, the comments and the versions of this part are there. Tap Write: tap another part to open it.
3. Open the stage it is at and tap "Done with …: on to …". The stage gets a tick.
4. At the bottom of the Story panel: Flow › Pantser. Plan disappears from the timeline and from the mode tabs.
5. "Your flows…" › Pantser › Make my own from it: rename it, drag Edit above Write, take Submit out, Use for every story. Back in the story the timeline follows.
6. On the laptop: Ctrl+Shift+S, then the arrows, Enter on a part, Esc, Ctrl+Shift+2.

**0.34.0:** **arrange the Library your way; shorter shelves; the title once, whole.** It installs over 0.33.0.

- **Phone:** `writers-block-0.34.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.34.0:**

- **Arrange the Library:** long-press a section's title (Pick up, Inbox, your works, Note Board, Out in the world, This week…) and drag it up or down, like icons on a home screen. Or Settings › Views and works › Library: drag to reorder, tap a section to take it away or bring it back.
- **Shelves are short:** each kind shows its first 4 works (8 on the laptop). "All 92 in Files ›" opens their folder in Files; "Show all here" opens the shelf in place.
- **Pick up where you left off:** Continue writing takes the whole row; the other notes are cards of their own (Edizione), and a note that is its own work no longer says its name twice.
- **The note's title wraps** onto more lines instead of being cut off. On the phone the note's header shows where the note is (its folder), not the title a second time.
- The Titles font (Settings › Look › Text and size › Titles and headings) now says it also sets the app's name and screen titles.

**Try (0.34.0):**

1. Library: long-press "OUT IN THE WORLD" and drag it to the top. Let go: it stays there.
2. Settings › Views and works › Library: tap Note Board › take it away. The Library no longer shows it.
3. Short stories: only 4 show; tap "All … in Files ›".
4. Open a note with a long title: the title wraps; the header above says its folder.
5. Settings › Look › Text and size › Titles and headings: change it; "Writer’s Block" and "Library" change.

**0.33.0:** **one screen to change a look, with pictures; calmer lines in Folders.** It installs over 0.32.1.

- **Phone:** `writers-block-0.33.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.33.0:**

- **Settings › Look is one screen:** pick a look at the top, then change everything about it below, in four folding sections (one open at a time): **Colours** (light or dark, accent, second accent, with a sample button, number and progress line), **Text and size** (the three fonts, weight and italic, interface size, text size, line width), **Bars** (Side by side or One at a time, Tinted or Filled, each shown as a small bar), and **More of the look** (its own options, each saying what it changes). The old Text tab is gone; search and Aa › Settings open its section.
- **Folders:** a folder's tag colour shows on the folder's own bar only, no longer repeated on every row inside it beside the nesting lines.
- Also in this build (0.32.1): the open note is a soft fill with a bolder name, not a green edge; Keyboard shortcuts… in ⋮ and the laptop status line.

**Try (0.33.0):**

1. Settings › Look: tap Lettera, then Rivista. The look changes and its sections stay below.
2. Open Bars: the two layouts and the two open-item styles are drawn as small bars. Pick One at a time; every bar follows.
3. Open Colours: change the accent; the sample button and number change with it.
4. Open Text and size: change a font and the interface size.
5. Folders: a coloured folder with notes inside: one coloured bar on the folder, a plain line beside its notes.
6. ⋮ › Keyboard shortcuts…

**0.32.1:** **the open note marked clearly, the shortcuts easy to find.** It installs over 0.32.0.

- **Phone:** `writers-block-0.32.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.32.1:**

- The open note in Folders is marked by a soft fill and a bolder name, in every look. The coloured edge on the left now only ever means a tag's or a folder's colour (it was the open-note marker in Rivista, Fiume and Lettera, and looked like a tag).
- **Keyboard shortcuts…** is in the ⋮ menu everywhere, and the laptop's status line has a "Ctrl+/ Shortcuts" button. Both open the full list, where each shortcut can be changed.

**Try (0.32.1):**

1. Folders: open a note. Its row is tinted and its name bolder; no green edge.
2. A folder with a tag colour still shows its colour edge.
3. ⋮ › Keyboard shortcuts…: the full list opens.
4. Laptop: the status line's "Ctrl+/ Shortcuts" opens the same list; Ctrl+/ or F1 too.

**0.32.0:** **round 2 of Edizione and Lettera, as you approved.** It installs over 0.31.0.

- **Phone:** `writers-block-0.32.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.32.0:**

- **Edizione (Rivista):** today's goal under the Library's title (words today, % of your daily goal, days in a row); chapters numbered in Folders in italic Playfair, in place of the note icon; a goal line at the end of each note (words, a thin bar, "640 of 1,000 today"); headings in italics.
- **Lettera:** a place and date line, right-aligned in italics, above the note's title (the day it was last changed; add `place: Trieste` to a note's properties for the place); the red margin line on the phone too; italic meta lines in lists; [brackets] on the open panel tab; a dotted goal line at the end of a note; chapters numbered in Folders.
- Chapter numbers come from the name: "Capitolo 3" or "Chapter 3" anywhere, "3 Harbour" inside a work.

**Try (0.32.0):**

1. Phone, Rivista: the Library shows words today, the goal % and days in a row under its title.
2. Folders › Romanzo: Capitolo 1 and 2 show 1 and 2 instead of the note icon.
3. Open a chapter and scroll to its end: a line with its words and today's goal.
4. Lettera: open a note; the date sits on the right above the title, a faint red line runs down the left.
5. Add `place: Trieste` to a note's properties: the line reads "Trieste, 10 December".
6. Lettera › Panels: the open tab is in [brackets].

**0.31.0:** **Edizione and Lettera, your two picks, light and dark.** It installs over 0.30.0.

- **Phone:** `writers-block-0.31.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.31.0:**

- **Rivista is now Edizione:** space instead of rules (one hairline over each section, none between rows), quiet capitals in the bars with the open one underlined, a Continue writing card at the top of the Library, works as big italic titles (a list by default; Covers is still in its settings), a hairline under the note's title. Its dark is the warmer, softer one from round 2.
- **New look, Lettera (typewriter):** Courier Prime for writing and lists, Special Elite for titles, cream paper, ribbon red and blue, [BRACKETS] round the open item, typed underlined headings, folders in capitals, a red margin line beside the note on the laptop, the Library's works as numbered contents with dotted leaders. Light and dark. Icons drawn bolder.
- A work with a word goal shows a thin progress line in the Library, once its home has counted the words.
- With Bars set to Filled, both looks still fill the open item.

**Try (0.31.0):**

1. Phone: Settings › Look › Design: pick Rivista. The bar on top is in small capitals with a line under the open screen; the Library opens with Continue writing on a tinted card.
2. Same look, Light or dark › Dark: soft near-black, warm text, quiet lines.
3. Pick Lettera: typewriter type everywhere, [LIBRARY] in red brackets, works numbered with dots to the kind.
4. Lettera, open a note: x, headings underlined. On the laptop, a red margin line on the left of the text.
5. Lettera in Dark: dark paper, cream type, the red and blue lighter.
6. Folders in Lettera: folders in capitals, bold; notes plain.
7. Open a work with a goal (its home › Goal), go back to the Library: a thin line under its title shows how far it is.

**0.30.0:** **a bigger, more adjustable interface.** It installs over 0.29.5.

- **Phone:** `writers-block-0.30.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.30.0:**

- **Interface size** (Settings › Look › Text): Auto grows the whole interface with a large window (laptop); A− / A+ set it yourself, on the phone too. Ctrl+= and Ctrl+− on the laptop.
- **Each font** (writing, titles, menus and lists) has a weight (Light to Bold) and Italic. **Add a font:** download one by name from Google Fonts with one tap (it goes to every device), pick a font file, or use one installed on the device.
- **Text tools (Aa)** in the note: text size, font, bold or italic writing, marks for the selection, highlight colour. On the laptop beside ⚙ in the note's header (Ctrl+Shift+T); on the phone first in the toolbar above the keyboard. ==Highlighted== text now shows highlighted.
- **Nesting is clear:** a note inside a folder steps in as a whole row (its colour, frame and bar too), with a line from under its folder.
- **One search style:** Open a note (Ctrl+O, Ctrl+T), Commands (Ctrl+K), Settings, Folders' filter, Search all notes and Shortcuts share one field and one result row (name, then where it is).
- **The app's own pickers** replace the grey system lists (Add a button opens Note ›, View › … one group at a time).
- **Folders toolbar** (was "Files toolbar"): a switch says whether Folders uses it.
- **Panels on the laptop follow Bars** (Settings › Look › Design): side by side as on the phone, or one at a time.
- **Keyboard:** more shortcuts (F2 rename, Ctrl+Shift+H highlight, Ctrl+Shift+X strike, Ctrl+Alt+H heading, Ctrl+Shift+8 list, Ctrl+Shift+O outline, Ctrl+Shift+M comments, Ctrl+Alt+C check, F6 next column, Ctrl+/ or F1 all shortcuts); the focus always shows.
- Settings is wider on the laptop.

**Try (0.30.0):**

1. Phone: Settings › Look › Text › Interface size: A+ twice. Everything gets bigger, buttons too, and nothing scrolls sideways. Back to Auto.
2. Phone: open a note and type; Aa is first above the keyboard. Change the size and font there; select a word and tap the highlighter.
3. Settings › Look › Text › Your writing › Download: tap EB Garamond. It shows in the list and the note uses it.
4. In the same place, Menus and lists › Bold, then Italic: the lists and menus change; folders stay bolder than notes.
5. Folders: open a folder inside a folder; the notes inside sit clearly inside it.
6. Settings › Buttons and keys › Buttons › Add a button: the app's own menu, a group at a time.
7. Laptop: the window is bigger on a large screen (Auto); Ctrl+= and Ctrl+− change it. The note's panel shows its tabs side by side.
8. Laptop: Ctrl+O and Ctrl+K look like the Settings search.

**0.29.5:** **your icon, Capolettera.** It installs over 0.29.4.

- **Phone:** `writers-block-0.29.5.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.29.5:**

- **The app icon is R4 Capolettera:** a big Playfair W like a drop cap with a small B, on Rivista's ivory paper. On the phone the W takes your look's accent; on the laptop it is Rivista's forest green. The install screen shows it too.

**Try (0.29.5):**

1. Phone: install; the install screen and the home screen show the Capolettera icon.
2. Change the accent, go to the home screen and wait a few seconds: the W takes the new colour.
3. Laptop: the taskbar and the app menu show it.

**0.29.4:** **the WB icon on Windows and Linux too.** It installs over 0.29.3.

- **Phone:** `writers-block-0.29.4.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.29.4:**

- **Windows and Linux:** the app's icon (taskbar, window, menu) is the WB lettering, white on Rivista's forest green. The phone's icon keeps following your accent.

**Try (0.29.4):**

1. Laptop: install it; the taskbar and the app menu show the green WB icon.

**0.29.3:** **every bar in one layout, a search bar in Settings, the WB icon.** It installs over 0.29.2.

- **Phone:** `writers-block-0.29.3.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.29.3:**

- **One layout for every bar at the bottom:** Folders and the panels now both show their items side by side (the views you serve, then Views for the rest). Settings › Look › Design › Bars: "One at a time" turns both into one big button with a list; "Open item": tinted or filled.
- **Settings has a search bar:** type a word (spell, dark, font, bars…); a result opens its page and tab and marks the setting.
- **App icon:** the WB lettering from the Manifesto mockup, white on your accent. The switch now looks in both places the app may keep its choice, and no longer gives up on the first alias it can't read.

**Try (0.29.3):**

1. Files: the views sit side by side at the bottom like the panels' tabs; Views opens the rest.
2. Settings › Look › Design › Bars › One at a time: Folders and the panels both become one big button.
3. Settings: type "spell" in the search bar, tap Spelling: Language opens with Spelling marked.
4. Change the accent, go to the home screen and wait a few seconds: the WB icon takes the colour. If the old icon disappears, add it again from the app list.

**0.29.2:** **one design language for every bar, the icon in your accent.** It installs over 0.29.1.

- **Phone:** `writers-block-0.29.2.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.29.2:**

- **One language for the bars:** the screen names on top, the keyboard toolbar, the panels' tabs and the Folders button share the same bar, type, corners and open-item colour in every look. Settings › Look › More › Bars: Quiet (the open item tinted, the default) or Bold (filled with the accent), for all of them at once.
- **Keyboard toolbar:** long-press a button and drag it to rearrange it in place (saved, the same order as Settings › Buttons).
- **Files header:** no app name there any more (it stays in the Library); the open note's name leads.
- **Files grid:** tiles grow with their names (two lines at most) and never run over the next row.
- **App icon:** the dot on the phone's launcher icon takes the look's accent (or the nearest of 16 colours). It changes when you leave the app. The first time, your launcher may drop the old icon from the home screen: add it again from the app list.

**Try (0.29.2):**

1. Every look: the top screen names and the bottom bars look the same (same tint on the open one). Settings › Look › More › Bars › Bold: both turn filled.
2. In a note, long-press B on the keyboard toolbar, drag it right, let go: it stays there.
3. Files: the header shows only the note's name, the sync dot, the cog and ⋮.
4. Files › grid view: long names take two lines and nothing overlaps.
5. Change the accent (Settings › Look), go to the home screen: the icon's dot has the new colour (allow a few seconds).

**0.29.1:** **panels at the bottom, blocks with an end mark.** It installs over 0.29.0.

- **Phone:** `writers-block-0.29.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.29.1:**

- **Blocks:** a block now closes like a bracket: "§ Name" opens it on the left, "Name §" closes it on the right, and a soft accent rule runs down the lines between them.
- **Versions:** "Every save on this device" is a quiet line instead of a big heading.
- **Phone keyboard toolbar:** the hide-keyboard symbol is gone; the buttons spread over the row.
- **Phone panels:** the panel tabs (Versions, Comments, Links, Check, Today…) sit in a bar at the bottom, as many as fit plus More; no sideways scrolling. Long-press a tab and drag it to reorder (saved).
- **Phone spelling bar:** up to 3 suggestions, no sideways scrolling.

**Try (0.29.1):**

1. Phone, a note with a story block: "§ Name" at the start, "Name §" on the right at the end, a soft line along the block.
2. Panels: the tabs are at the bottom, nothing scrolls sideways; extra panels are under More.
3. Long-press a panel tab, drag it left or right, let go: the order stays after closing and reopening.
4. Versions panel: "Every save on this device" is small and quiet.
5. Keyboard toolbar: no hide-keyboard symbol; buttons fill the row, ⋯ at the end.
6. Misspell a word: at most 3 suggestions plus "+ Dictionary", on one row.

**0.29.0:** **sync through your NAS, without GitHub** (first try). It installs over 0.28.2. GitHub stays the sync until you switch, on each device.

- **Phone:** `writers-block-0.29.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.29.0:**

- **Settings › Sync › Your NAS:** the vault syncs through a folder on your NAS (WebDAV) instead of GitHub. Everything is encrypted on the device with your sync password before it leaves, so the NAS only holds sealed files. Notes changed on two devices are merged word by word as before, an edit beats a deletion, deleted files go to the trash, and renames follow the note. Check tests the folder and the password without syncing; "Go back to GitHub" switches back.
- Direct sync between devices (no NAS needed when they are near) comes next.

**Before you try:** on the NAS, Control Panel › File Service › WebDAV, turn on HTTP (port 5005). Make a shared folder `WritersBlock` and a user that can only open it. The address is the NAS's Tailscale address, e.g. `http://100.x.y.z:5005/WritersBlock`. Choose a sync password and keep it safe: it can't be recovered.

**Try (0.29.0):**

1. Laptop: Sync now with GitHub one last time. Then Settings › Sync › Your NAS: fill in the address, NAS user and password, a sync password, and the device's name. Tap Check: it should say the folder is reachable.
2. Tap Switch to device sync, then Sync now. The first sync sends the whole vault, so give it a few minutes.
3. Phone: Sync now with GitHub, then the same settings with the same sync password, Check, Switch, Sync now. Nothing in the vault should change or double.
4. Edit a note on the phone, Sync now, then Sync now on the laptop: the edit is there.
5. Edit different paragraphs of one note on both, sync both twice: both edits are in the note.
6. Rename a note on the laptop, sync both: the phone has the new name, once.
7. Delete a note on the phone, sync both: on the laptop it is in `_trash`.
8. Try a wrong sync password on a third device (or after Go back to GitHub): Check says it is wrong, and nothing syncs.

**0.28.2:** **the laptop's top row on one line.** It installs over 0.28.1.

- **Phone:** `writers-block-0.28.2.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.28.2:**

- **Laptop:** everything in the top row now sits on the tabs' line at the same height: back and forward, the open work's name, its ×, the modes, +, the header buttons, the cog and ⋯. Back and forward used to sit higher than the tabs.

**Try (0.28.2):**

1. Laptop: back, forward, the tabs, + and the cog sit on one line in every look (Settings › Look).
2. Open a work: its name, ×, the modes and + line up with the Library tab.

**0.28.1:** **a bigger keyboard toolbar with no sideways scrolling, and clear story block marks.** It installs over 0.28.0.

- **Phone:** `writers-block-0.28.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.28.1:**

- **Toolbar above the keyboard:** the buttons are bigger (48px, larger icons) and show only icons, so Make block is no longer wide. What fits shows. The rest is behind ⋯, which opens a second row, and tapping ⋯ again folds it. Nothing scrolls sideways.
- **Story block marks:** the uppercase boxes in a note are the starts of Story Planner blocks. They now read as a quiet "§ Title" with an accent rule. Tapping one opens a short menu: what it is, See it in Plan, Move it on the board (Edit), and Show the mark to edit it.

**Try (0.28.1):**

1. Phone, a note: the buttons above the keyboard are bigger. Tap ⋯ for the rest, then tap it again.
2. In a story's note, Make block is a scissors icon, in the first row or behind ⋯.
3. Tap a "§" label: the menu says what it is. Try See it in Plan.

**0.28.0:** **a calmer Check, a grid for files, works that make sense, and an alignment pass.** It installs over 0.27.4.

- **Phone:** `writers-block-0.28.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.28.0:**

- **Files:** the filter box has its own row. A list/grid button sits beside View, and the same switch is in the View menu. The grid shows one folder at a time as tiles. Tap a folder to go in, and use ‹ (or Backspace) to go back up.
- **File tree:** the chevron column is gone. A folder's icon shows whether it is open, so a note and a folder at the same level line up.
- **Check:** by default it shows one finding at a time: the words around it, up to three fixes, and Skip. Move with ‹ › or the arrow keys; 1–3 choose a fix and D adds a word to the dictionary. "Show all" brings back the full list. The kinds to check and "Fix many at once" are under More.
- **Works:**
  - **Chapter order:** a novel's chapters follow the plan if there is one. Otherwise they go by the chapter number in their names ("Capitolo 15", "In Spagna-Capitolo 16", or a folder "Capitolo 1").
  - **Notes and research:** General, Raw, Outline… go under Notes, and research goes under Research. Left out stays folded.
  - **Your control:** drag ⠿ to reorder (this also becomes the folder's order in Files and Obsidian). Sort by number, by name or your own order. Each item's menu says what it is (A chapter, Notes, Research, Leave it out) and has Move up and Move down.
  - **Numbers:** the table lists only chapters, and the words count only the manuscript.
  - **Opening a work:** a work is no longer a view. While one is open, it has its own row under the Library in the switcher, with × to close it, and an × next to its name in the header. Switching to another view, or opening a note from outside the work, closes it.
- **Today and next:** it is now a panel you can open beside a note. Settings › Views and works › Works lets you choose and order its blocks.
- **Laptop:**
  - The Library tab, the note tabs and + sit on one line at one height, and the cog and ⋯ line up.
  - Pressing the cog again closes Settings.
  - A closed file list or panel leaves a slim edge button that brings it back.
  - A panel beside that doesn't fit waits until the window is wider, so the note keeps its room.

**Try (0.28.0):**

1. Phone, Folders: the filter box has its own row. Tap the grid button, open a folder, then go back with ‹.
2. A note beside a folder at the same level: their icons line up.
3. Check a note: one finding at a time. Tap a fix, then Skip; try Show all and One at a time.
4. Open Giovanni e Annie: chapters in number order, with General, Raw and Outline under Notes. Drag one, change one with its ⋯ menu, and try Sort.
5. Switch to Racconti: the work's header goes away.
6. Laptop: Ctrl+G shows the open work under the Library. The panel menu has Today and next. Settings › Views and works › Works › Today and next lets you hide or reorder blocks.
7. Laptop: close the panel and bring it back from the right edge. Click the cog twice.

**0.27.4:** **saving a view is always there.** It installs over 0.27.3.

- **Phone:** `writers-block-0.27.4.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.27.4:**

- **View menu:** "Save as a view…" is always in it (since 0.27.2 it showed only while a filter was on). With a sort or filter on, it saves it (as a new view, or updates the open one); with nothing on, it says so and offers Sort first…, Filter by tags first…, A view of this folder…, or From a folder, a tag or a search….
- **While a sort or filter is on:** a "Save as a view" pill beside the filter chips, and a Save as a view… button at the bottom of the Sort and Tags panels (with Done).
- **Views:** "New view…" in the phone's views sheet, in All views, and in the laptop switcher (Ctrl+G), beside Edit views….

**Try (0.27.4):**

1. Phone, Folders: View › Save as a view… with nothing on: the menu says nothing is sorted yet. Tap Sort first…, add Name, tap Save as a view…, name it: the new view opens and stays.
2. Filter by a tag: the "Save as a view" pill shows beside the tag chip.
3. Phone: tap the big view button at the bottom: "New view…" is there.
4. Laptop: Ctrl+G: "New view…" at the bottom left.

**0.27.3:** **long press every time, its laptop twin, no stray dash.** It installs over 0.27.2.

- **Phone:** `writers-block-0.27.3.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.27.3:**

- **Long press, the real cause:** Android sends its own "contextmenu" during a long press, a moment after our menu has opened, to whatever is under the finger: the menu's veil, which took it for a right-click outside and closed the menu at once. The first time the system's event came before our menu (so it worked); after that, ours won the race and was closed. The veil now ignores it (only a real right-click outside, well after opening, closes a menu), and the row's own handler no longer opens the menu twice.
- **On the laptop:** hold the mouse still on a row for a moment and its menu opens, like a long press; right-click, the Menu key and Shift+F10 do the same.
- **The stray "—":** in Rivista a tag pill squeezed to nothing showed only its dash. Pills now show whole or not at all.

**Try (0.27.3):**

1. Phone, Folders: long press five different folders and notes in a row (close each menu between): the menu every time.
2. Long press, then lift and choose an item: it runs.
3. Laptop: hold the mouse on a row; right-click; Shift+F10 on a focused row.
4. Rivista: "Amicieparenti" has no dash after its name.

**0.27.2:** **a short View menu, panels side by side, columns that fit, a calm Versions list.** It installs over 0.27.1.

- **Phone:** `writers-block-0.27.2.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.27.2:**

- **View menu (Files):** Sort and Filter by tags first, each showing what is on; Clear and Save as a view only while filtering; then Open/close all folders and Select several; New › and More › open their own short menus (undo and redo, sort the top of the vault, look for changes, toolbar, File Organizer settings). Icons on every item.
- **Panels side by side (laptop):** the ⫴ button beside the panel's name, or Ctrl+Alt+P, opens another panel in its own column (Versions beside Comments…); each has its own switcher and ×; drag or ←/→ their edge to resize.
- **Columns that fit:** double-click a column's edge (or focus it and press Enter) and it widens until no name is cut; Ctrl+Alt+W fits them all.
- **New tab:** a + after the note tabs, or Ctrl+T: pick a note (or type a new name) and it opens in a new tab.
- **Versions:** a calm list, the name and date on one line and a short description under it; "Imported from a Scrivener snapshot" is a small SCRIVENER label; identical copies (an import run twice: same name, time and text) show once with ×N, and the version's ⋯ menu can remove the copies (they are identical, nothing is lost).
- **Rivista:** its rules and the Library's covers are soft now (no bright lines on dark).

**Try (0.27.2):**

1. Laptop, Files › View: is it easy to sort and filter? New › and More ›.
2. Open a note, Ctrl+Alt+P › Comments: Versions and Comments side by side.
3. Double-click the file list's edge: it fits the longest name.
4. Ctrl+T, pick a note: a new tab.
5. Versions of "Amare e tutto il resto": V16 shows once with ×7; ⋯ › Remove the 6 identical copies.

**0.27.1:** **icons drawn for each look, steady rows, a Library you can always get back to, resizable columns.** It installs over 0.27.0.

- **Phone:** `writers-block-0.27.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.27.1:**

- **Icons per look:** Classic keeps its stroked icons; Fiume, Rivista and Studio Pop each draw every icon in their own style (Phosphor's regular, light and duotone).
- **Rows:** in Recent and other lists every row is two lines: the name, then when, where and its tags (a coloured dot each). In the folder tree, tags stay on the name's line and never spill onto a new one. A little more space between rows.
- **Folders open and close again in filtered views** (Racconti and other tag views showed every folder open and a tap did nothing).
- **Second accent:** None (plain text colours) is the first choice.
- **Laptop:** the Library is the first row of the views switcher (Ctrl+G), set apart, with Ctrl+0; the switcher shows the whole view name; the Library tab is always tinted and sits over the file list, so the note tabs start where the note does; the file list and the right column can be resized by dragging their edge or with ←/→ when the edge has focus (Home: the usual width; double-click too); the panel menu is as wide as its button, with icons.
- **Look › File Organizer:** every folder is listed (open one for what is inside, or find any note), painted as the list paints it; tap one to set its colour, bar, background and icon.
- Colour swatches are round everywhere.

**Try (0.27.1):**

1. Files › Recent: every row two lines, notes easy to tell apart.
2. Open the Racconti view: tap a folder, it closes; tap again, it opens.
3. Look › Design in Fiume, Rivista and Pop: the icons change with the look.
4. Look › File Organizer: tap Racconti, give it a colour; round swatches.
5. Look › Design › Second accent: None.

**0.27.0:** **calmer settings: General first, File Organizer under Look, Buttons you tap and drag.** It installs over 0.26.3.

- **Phone:** `writers-block-0.27.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.27.0:**

- **General** (first in Settings): App (your name, the vault folder) and Language (spelling languages, smart typography, Italian quotes).
- **Look › File Organizer:** how folders and notes look in the list. It lists every folder and note with colours of its own (tap one to change it), what rows show, the order of folders; the rest under More (indent, "Edited ↓", what a folder's tag colours, what counts as modified). The ⚙ of the file list opens it. Look › Tags is only the tags now.
- **Buttons and keys › Buttons:** four places (Files toolbar, note header on laptop and phone, above the keyboard), each one line until tapped. Inside, one calm list: drag ⋮⋮ to move a button, tap it for its few settings (shown, size, new row; or Earlier, Later, Remove). Alt+↑/↓ moves the focused one on the laptop.
- **Buttons and keys › Screens:** the phone's screen rows, one line each ("A work, Plan: Binder · Plan · Map · Panels"); tap to open, drag to reorder.
- Sections: General, Look, Writing (Editor, Goals, Versions), Views and works, Buttons and keys, Sync. Tabs wrap instead of scrolling sideways.

**Try (0.27.0):**

1. Settings: General is first; App has your name and the vault folder, Language the spelling languages.
2. Look › File Organizer: your coloured folders are listed; tap one and change its colour.
3. Buttons and keys › Buttons: open Files toolbar, drag a button by ⋮⋮, then tap one and make it Big.
4. Buttons and keys › Screens: open "A note" and drag Panels before Note; swipe between the screens.

**0.26.3:** **long press for good, simpler settings, colours from the look.** It installs over 0.26.2.

- **Phone:** `writers-block-0.26.3.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.26.3:**

- **Long press, every time:** lifting the finger could tap the menu that had just opened under it (closing it, or choosing an item). That tap is ignored now. The pressed folder or note stays highlighted while its menu is open.
- **Simpler settings:** on/off settings are one line with a switch; labels are short; rarer options sit under **More** on each page (a look's layout choices, focus mode, Italian quotes, version timing, link folders, the index).
- **Colours from the look:** the colour wheel is gone. Colour rows show the look's colours, then **More colours** (and, inside it, Any colour…). Swatches have a thin ring, so dark ones show on a dark page; Rivista's near-black accent is now ochre. Checkboxes and sliders take the look's accent instead of the system's blue. Tags and colour… (an item's own colours) offers the look's colours and your saved ones.

**Try (0.26.3):**

1. Phone, Folders: long press several folders and notes in a row, high and low on the screen.
2. Settings: open each section; is the first view of each page clean?
3. Look › Design in Rivista dark: are all accent swatches visible?
4. Long press a folder › Tags and colour…: the look's colours.

**0.26.2:** **your notes on 0.26.1: colours, tags and the long press.** It installs over 0.26.1.

- **Phone:** `writers-block-0.26.2.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.26.2:**

- **Long press works again** on folders and notes: the menu opened, then the lifted finger closed it at once.
- **Tags live under Look:** Settings › Look › **Colours and tags** (no longer under Files and works).
- **The tag page shows a change at once:** the row's colour, its name, and Bar / Coloured name appear as soon as you pick a colour.
- **Folders with their old colours:** those folders carry colours of their own (from File Organizer), which win over their tags. Colours and tags says how many and which, and **Let their tags colour them…** takes those own colours away (tags, stars and icons stay).
- **A folder's tag colours everything inside it** by default. One setting on the same page changes it for all tags (everything inside, directly inside, nothing), and each tag can still say otherwise.
- **Poesie and Romanzo were "Short stories":** an earlier version had written that. It is repaired once: a tag stored as Short stories whose name says another kind goes back to what its name says.
- **Two accents in every look:** the first for what you press and what is open, the second for what informs (numbers and progress in the Library, counts, kinds like "— Romanzo", the week's bars, what waits). Settings › Look › Design › Second accent.
- **A larger palette per look:** ten colours that go together, mid tones readable on light and dark (Rivista's near-black is gone). The tag colour picker shows the look's ten first; the others are behind **More colours**.

**Try (0.26.2):**

1. Phone, Folders: long press a folder and a note; the menu stays open.
2. Settings › Look › Colours and tags: pick a colour for a tag; the row changes at once.
3. Same page: Let their tags colour them…, then check Racconti, Poesie and Giovanni e Annie in Folders, and the notes inside them.
4. Same page: Poesie and Romanzo no longer say Short stories.
5. Settings › Look › Design: change the second accent, then look at the Library on the laptop.

**0.26.1:** **fewer lines, and each look's own colours for tags.** It installs over 0.26.0.

- **Phone:** `writers-block-0.26.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.26.1:**

- **Fewer lines:** Rivista no longer rules every row of the file list, frames the screen names or rules the filter row; one hairline under the top bar is left. No look puts a line above the big view button.
- **Each look has six colours of its own** (Classic: copper, ink blue, moss, oxblood, ochre, sea; Fiume, Rivista and Studio Pop their own). A tag's colour (Settings › Files and works › Tags) and an item's colours (Tags and colour…) offer the look's colours first, then the others and any colour. A new tag takes the next of the look's colours no tag uses yet.

**Try (0.26.1):**

1. Phone, Rivista dark, Folders: is the list calmer?
2. Phone, every look: the file list and the top bars, light and dark.
3. Settings › Files and works › Tags: open a tag, the look's colours on top; add a new tag and see its colour.

**0.26.0:** **one view in sight, the rest a tap away; the Library as the laptop's hub.** It installs over 0.25.0.

- **Phone:** `writers-block-0.26.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.26.0:**

- **Phone, Files:** the open view's name is a big button at the bottom. A tap opens a sheet with the first four views and **All views**. All views is a full screen with every view; drag one by ⠿ to change the order, above the line to keep it a tap away, below it to keep it aside (grouped under Find, Out in the world, Kept aside). No pins. The main view is now called **Folders**.
- **Laptop, the tab row:** the **Library** is the first tab, in the same row and shape as the notes' tabs (Ctrl+0). The two panel buttons and the small Library crumb are gone (Ctrl+\ and Ctrl+Shift+\ still hide the columns).
- **Laptop, the Library is a hub:** all the files on the left, the overview in the middle (pick up, the works, out in the world), **Today and next** on the right (words today and the goal, waiting to hear, the longest wait, the Inbox, this week).
- **Laptop, views zoom it in:** the switcher above the file list (**Ctrl+G**) lists your views by category, without the Library; Ctrl+1–9 open them. In one of your views, the file list, the Library tab (named after the view) and its overview show only that view's notes; × beside the view's name, or Ctrl+0, goes back to the whole Library.
- **Laptop, beside a note:** the right column shows the panels, chosen from one button (**Ctrl+Shift+P**; ← and → step through them).
- **Shortcuts:** a work's modes moved to Ctrl+Shift+1–4 (Ctrl+1–9 are the views now).

**Try (0.26.0):**

1. Phone, Files: tap the big button at the bottom, open a view from the sheet, then All views.
2. Phone, All views: drag a view above the line, then one below it; tap Done and check the sheet.
3. Laptop: the Library tab first in the row; the Library's three columns, in every look.
4. Laptop: Ctrl+G, pick Racconti; does the Library tab say Racconti and show only its works? Then × or Ctrl+0.
5. Laptop: open a note, change the panel with Ctrl+Shift+P.

**0.25.0:** **no sideways scrolling anywhere, and Classic as its own look.** It installs over 0.24.1.

- **Phone:** `writers-block-0.25.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.25.0:**

- **The views of Files never scroll sideways, on the laptop too:** as many as fit with their whole names (icon over name), and **More** for the rest. A wider sidebar shows more. The open view always has a place. Studio Pop's tiles, Fiume's chips and Rivista's words follow the same rule.
- **The Files header:** the filter box (now just "Filter") and View (an icon and its name; only the icon when the sidebar is narrow) fit the sidebar in every look; nothing runs past the divider.
- **Classic is a bound notebook, no longer Obsidian:** on the laptop the file list sits on an ink-blue cover stitched along its edge, the writing on cream paper, folders in copper, the open note's tab an index tab with a copper edge, names of screens in the title font. On the phone the cover's colour marks the open screen and view.
- **Night is ink, not Obsidian's grey and violet:** a deep blue-black page, cream text, an amber accent.

**Try (0.25.0):**

1. Laptop, every look: the row of views above Files: no sideways scrolling, whole names, More lists the rest.
2. Laptop: the filter and View above the file list in every look, light and dark (Rivista dark especially).
3. Classic on the laptop, Paper, Evening and Night: does it still look like Obsidian?
4. Phone, Classic: the top bar and the bottom bar of views.

**0.24.1:** **the phone's bars, and the window's buttons.** It installs over 0.24.0.

- **Phone:** `writers-block-0.24.1.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.24.1:**

- **The views at the bottom never scroll sideways:** four views and **More**, which lists the rest (however many you add). The view you open always gets a place in the bar. Names wrap onto two lines instead of being cut.
- **The screen names on top:** one bar the width of the screen in every look, each name an equal part, the names in the text colour, the open screen filled (the accent; ink in Rivista).
- **Laptop app: the window's buttons** (close, minimise, maximise): the system's, or the app's own on the left or on the right of the top bar (Settings › Look › Design). With the app's own, drag the window by the top bar; a double click there maximises it.

**Try (0.24.1):**

1. Phone, Files: the bottom bar with More; open a view from More, then another.
2. Phone: the top bar in each look, light and dark: is the open screen clear?
3. Laptop app: Settings › Look › Design › window buttons on the left, then on the right; drag the window by the top bar, maximise, minimise, close.

**0.24.0:** **simpler menus.** After your notes on 0.23.0: the phone's bars swapped, Settings in five sections with tabs, tags edited one at a time with a preview, and shorter menus. It installs over 0.23.0.

- **Phone:** `writers-block-0.24.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.24.0:**

- **Phone: the screen names (Library, Files, Note, Panels) on top in every look, the views of Files (Files, Racconti, Poesie, Search…) at the bottom,** icon over name, easier to reach. The "Screen names" setting of each look is gone.
- **Settings: five sections instead of eleven,** no colours: Look (Design, Text), Writing (Editor, Language, Goals, Versions), Files and works (Tags, List, Views, Works, Links), Buttons and keys (Buttons, Shortcuts), Vault and sync (Sync, Vault). Each opens as a page with **tabs**, so a page is short; the long explanations are cut to a line.
- **Fonts:** three rows (Your writing, Titles and headings, Menus and lists), each saying where it shows and its font; tap one for the list. The sample is on top.
- **Tags:** each tag one row drawn as the file list draws it (bar, colour, name); tap it to change its name, colour (swatches, or any colour), **what it is** (just a tag, or a genre tag: short stories, poems, novels, collections), bar, coloured name, background, what folders pass on, its place. The separate genre list with "Just a tag" is gone (it also showed every tag as Short stories: fixed).
- **A file's menu (long press):** Rename, Move to…, Star, Tags and colour…, then **New here ›** and **As writing ›** (a work, plan, submit, Note Board), Archive, Trash: 8 lines instead of 16.
- Gone: names under the tabs of Files (always shown now), a view's colour.

**Try on the phone (0.24.0):**

1. Files: the screen names on top, the views at the bottom; tap a view, swipe between screens.
2. Settings: the five sections; inside each, the tabs. Is anything you need hard to find?
3. Settings › Files and works › Tags: tap a tag, change its colour and what it is (Poesie → Poems, Romanzo → Novels).
4. Settings › Look › Text: the three fonts.
5. Long press a file: the shorter menu, New here › and As writing ›.

**0.23.0:** **your notes on 0.22.0.** The phone's icon, the swipe from the Library, fonts that say where they show, Settings as pages, and the file list cleaned up in every look. It installs over 0.22.0.

- **Phone:** `writers-block-0.23.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.23.0:**

- **The phone's icon is Flusso.** The APKs so far carried Tauri's default icon: the build made the icons before the Android project existed. Fixed, with Flusso's grey behind the adaptive icon. If the launcher still shows the old one, it is the phone's icon cache: restart the launcher or the phone.
- **Swiping from the Library works.** A Library a few pixels too wide (a long title) scrolled sideways, which stopped the swipe; it never scrolls sideways now, and only a real sideways row (a few pixels more is not one) holds the swipe.
- **Fonts: three, each saying where it shows,** in Settings › Look › Text, all changeable in every look: **Your writing** (the text of notes), **Titles and headings** (note titles, headings, screen titles, the Library's works), **Menus and lists** (Files, menus, buttons, tabs, Settings). Each from the same ten fonts, each name written in its font, and a sample with all three.
- **Settings as pages:** a card per section, each with its icon on a tile of its own colour (the look's palette), opening as its own page; ‹ All settings or Back returns to the list.
- **The file list, one font and a clear hierarchy, in every look:** rows in the Menus and lists font (no more serif notes, spaced caps folders and italics mixed in Rivista); folders bold with their icon in the accent or their tag's colour, a top folder a step larger, notes regular with a small grey icon, a thin guide beside each level inside a folder.

**Try on the phone (0.23.0):**

1. The app icon on the home screen and in the app list.
2. In the Library, swipe left to Files, Note and Panels (also with the screen full of works).
3. Settings › Look › Text: change each of the three fonts and see where it shows; switch look and back.
4. Settings: the cards; open a few, Back to the list, Back again to leave.
5. Files in each look, with a folder open inside a folder: is it clear what is a folder, a note, and what is inside what?

**0.22.0:** **one look, all the way through.** After your notes on 0.21.3: fonts in one place with a preview, the same text sizes everywhere in a look, folders and notes told apart, a short ⋮ menu and a settings cog. It installs over 0.21.3.

- **Phone:** `writers-block-0.22.0.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.22.0:**

- **A settings cog** at the top of every screen (Library, Files, the note, a work; on the laptop beside ⋯). It opens Settings.
- **The ⋮ menu is short:** Search commands…, the few things you use most (Rename, Word goal, Comments, Versions, Export, Submit), then groups that open as submenus: This note ›, Go to ›, Files ›, View ›, The work ›, Tools ›, App ›, each with ‹ Back. Everything is still in Search commands… too.
- **Fonts in one place:** Settings › Look › **Text**: the writing font, Rivista's headlines, text size and line width, with a sample paragraph that changes as you choose. Each font's name is written in that font. Every look, Classic included, offers the same ten fonts (Literata, Source Serif, Fraunces, Playfair, Manrope, DM Sans, Nunito Sans, Jost, Bricolage, Mono), starting on its own; each look remembers its choice. The old Typeface row is gone (your Classic choice carries over).
- **Settings › Look** is now in three parts: the look, **Colours** (accent, light or dark), its layout settings, then **Text**.
- **One type scale per look:** lists, menus, settings, hints and dialogs share the same few sizes within a look.
- **Folders vs notes:** Fiume: folders bold on a violet tile, notes lighter with a small grey icon. Rivista: folders as small-caps heads with a thin folder mark and a full rule, notes in serif. Pop: folders as white cards with a filled colour blob, notes as lighter rows with a plain icon. Classic: folder icons in the accent.

**Try on the phone (0.22.0):**

1. The cog at the top of Library, Files and a note opens Settings; Back returns.
2. ⋮ on a note: the short list; open This note › and Tools ›, then ‹ Back.
3. Settings › Look › Text: tap a few fonts; the sample and then the note change. Switch look and back: each keeps its font.
4. Files in each look: folders and notes clearly different at a glance.
5. Text sizes: anything still oddly big or small in some menu or screen (a screenshot, and which look).

**0.21.3:** **a proper APK.** The phone build is now `writers-block-0.21.3.apk`: the release build instead of the debug one (the Rust part optimised, so a much smaller file and a faster app, and no longer marked as a debug app, which Play Protect can block), signed with the same test key as 0.21.1 and 0.21.2, so it installs over them. If Android still refuses it, uninstall Writer's Block once and install this one; send me the message if it still fails.

**0.21.2:** **the new app icon, Flusso** (F2 from the icon mockups: lines of text running on like a current, ending on Fiume's violet cursor), on the phone, Windows and Linux. It installs over 0.21.1. Nothing else changes.

**0.21.1:** **installs over the last one again.** Since some releases ago each Android build was signed with a new key, so Android refused to install it over the one on the phone. Now every build is signed with the repository's fixed test key, and CI checks that before publishing. **One last time:** uninstall Writer's Block from the phone, then install this one (your vault is untouched; this device's settings go back to the defaults). From 0.21.1 on, each new APK installs over the last. Nothing else changes from 0.21.0.

**0.21.0:** **the looks, all the way through**. After your screenshot of 0.20.0 (Pop's Files still looked like Obsidian): each look now draws the whole app its own way, not only its colours. It includes 0.20.0 and the releases before it.

- **Phone:** the `.apk`. **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**New in 0.21.0:**

- **Files, per look.** The row of views (Files, Racconti, Search…) scrolls sideways with every name shown: **Fiume** as chips with icon and name, **Rivista** as words in small caps with the open one underlined (no icons), **Pop** as big colour tiles. The view's name: a small label (Fiume), a Playfair headline (Rivista), a big Bricolage title (Pop). Your toolbar's buttons flow in one line in your order, sized to the look. The tree: Fiume's rounded rows with a violet edge on the open note; Rivista's notes in Source Serif, folders in small caps, no icons, dotted rules, tags in italics; Pop's rows as cards, each icon in a colour blob.
- **Icons:** thin in Rivista, light in Fiume, chunky in Pop.
- **Sizes:** each look has its own type scale (Fiume small and tight, Rivista and Pop larger), and its own note title, headings and header under the note's name.
- **Writing font,** a setting of each look: Fiume Manrope, Literata or Mono; Rivista Source Serif, Literata or Jost; Pop DM Sans, Literata or Bricolage. (Settings › Look's Typeface is now Classic's only.)
- Menus and dialogs, pills and tabs in each look's shape (sharp with a shadow in Rivista, very round in Pop).

**Try on the phone (0.21.0):**

1. Pop › Files: the colour tiles, your toolbar, the tree as cards. Then the same in Rivista and Fiume.
2. Open a chapter in each look: title, headings, the header above. Try each look's Writing font.
3. ⋮ menus and a dialog (Word goal…) in each look.
4. Anything still looking like Obsidian or like Classic: a screenshot, and which look.

**0.20.0:** **looks**. Three of the ten design directions you picked (Fiume, Rivista, Studio Pop) are now looks you can switch between inside the app, each with its own settings, so you can live with each one for a while before choosing. Classic is the look you had. Nothing about how the app works changes with the look. It includes 0.19.0 and the releases before it, still waiting for your tests: their lists are further down.

- **Phone:** the `.apk` (installs over 0.1.0 and later). **Windows:** the `…x64-setup.exe`. **Linux:** the `.AppImage`, or the `.rpm` on Fedora.

**From 0.20.0, still to try:**

- **Settings › Look:** four cards, **Classic**, **Fiume**, **Rivista** and **Studio Pop**. Under the chosen one, its own settings. Each look keeps its settings on this device, so you can go back and forth; **Back to … 's own settings** resets the one you are in. Also ⋯ › **Change the look…** (and in the command palette), which you can put in the header with Settings › Buttons.
- Every look has an **accent** (five that suit it, or any colour with the rainbow dot; text and buttons in it are darkened or lightened just enough to stay readable) and **Light or dark** (or the device's own).
- **Fiume:** graphite on cool grey, Manrope, one violet. The Library is a river: each section a stop on one line. Settings: **Grey** (cool, warm, or ink: dark bars over a light page), **Screen names** on the phone (chips on top, or a bar at the bottom), **Library** (a river or cards), **The note** on the laptop (a sheet beside the lists, or flat), **Spacing** (comfortable, compact, airy).
- **Rivista:** a literary magazine. Playfair Display headlines, Source Serif for your text, Jost in tracked small caps for labels, hairline rules, one forest green. Settings: **Paper** (ivory, white, newsprint), **Screen names** on the phone (a dark pill floating at the bottom, or a rule on top), **Headlines** (Playfair, Source Serif, or Jost small caps), **Library** (works as covers, or as a table of contents), **Rules** (hairline, double, none).
- **Studio Pop:** rounded blocks on a soft colour, Bricolage Grotesque and DM Sans, a pink accent, each work its own candy colour. Settings: **Background** (lilac, mint, peach, sky, cream), **Screen names** on the phone (a big bottom bar with icons and names, icons only, or blocks on top), **Corners** (round, soft, very round), **Works** (a colour each, or all white), **Panels** on the laptop (floating cards, or flat).
- On the phone, a row of screen names at the bottom steps aside while the keyboard is up, so it never sits between your text and the keyboard toolbar.
- "Literata (serif)" in Settings › Look › typeface is Source Serif in Rivista (the look's own serif); the other looks keep Literata.

**Try on the phone (0.20.0):**

1. Settings › Look › **Studio Pop**: the bottom bar with icons. Swipe between screens, and tap the icons. Then Background › Mint, Corners › Very round, Light or dark › Dark.
2. In Pop, open a note and type: the bottom bar should disappear while the keyboard is up, and come back when you hide it (⌄ or Android's back).
3. **Rivista**: the dark pill at the bottom. Library › A table of contents, then Covers. Open a chapter: is Source Serif nice to write in?
4. **Fiume**: Screen names › Bar at the bottom, then Chips on top; Grey › Ink. The Library as a river, then as cards.
5. In each look, pick a different accent, and one of your own with the rainbow dot. Check that buttons and links stay readable.
6. Your novel in each look: its home, Plan, the Board, Edit. Tell me what looks wrong or unfinished (a screenshot helps).
7. Go back to **Classic**: everything should be as in 0.19.0.
8. On the laptop: Fiume's sheet, Pop's floating panels, Rivista's masthead rules.

**From 0.19.0 (with 0.18.0), still to try:**

- **The toolbar above the keyboard** (phone). While you type: **Bold**, **Italic**, **Heading** (none, ##, ###), **Bulleted list**, **Link to a note** (`[[ ]]`, with its suggestions), **Undo**, **Redo**, and **⌄** to hide the keyboard. Bold and italic work on the selected words, or on the word the cursor is in, and a second tap takes the marks away. **Make block** is there too, only in a story's note (Write or Edit): select the paragraphs with a long press, then Make block. It left the Manuscript's header.
  - **Settings › Buttons › The toolbar above the keyboard:** add, remove and order the buttons (also Strikethrough, Highlight, Checklist, Quote, and any command with an icon: Comment on the selection, Find…). They follow you to every device (`_app/interface.md`). When they don't fit, the row scrolls sideways.
  - On the laptop: **Ctrl+B** bold, **Ctrl+I** italic.
- **The Inbox,** in the Library under "Pick up where you left off": the notes in the folder **Inbox** (made when first needed), newest first.
  - **+ Quick note** (also ⋯ › New quick note, Ctrl+Shift+N): an empty note in the Inbox, named by the time ("Quick note 2026-12-08 14.05"), with the cursor in it.
  - **On the phone, the app's icon:** press and hold it, then **New note**: the app opens on a new quick note. Drag that "New note" to the home screen to keep it there as its own icon.
  - **Share › Writer's Block** from any app (a web page from Chrome, a passage from a book app, a message): the text becomes a note in the Inbox, named by the page's title or the first words, and opens. A web page becomes a link with its title.
- **The sync dot** on the phone: the ⟳ button in the Library's and Files' headers is now a dot, green when synced, pulsing while it runs, red when it failed or waits for you. Under a note's title the dot comes with its word ("Synced 14:32"). A tap opens Sync, as before.
- **Speed with a large vault:** tried with 2,900 notes and a 60-chapter novel at a phone's speed: the Library comes up in about 1.2 s, the file list in under half a second, a chapter opens in under a second, typing stays immediate. The index's accent-folding (search, Link it) is several times faster.
- **Accessibility:** buttons and links in the accent colour are a little darker on the light theme, so they read well (4.5:1, the usual rule); the note's text, the screens and the menus have names a screen reader (TalkBack) can say; the screens are marked as the page's main part.
- **Battery:** the sync every 5 minutes runs only while the app is on screen. Coming back to the app after less than a minute (a glance at a message) no longer starts a sync; after a longer absence it does, as before. Leaving the app still saves and sends everything at once.

**Try on the phone (0.19.0):**

1. Open a note, type, select a word: **B**, then **B** again; **I**; the list button on a line; **⌄** hides the keyboard and the toolbar.
2. A note of a story (Write or Edit): long-press to select a paragraph, then **Make block** in the toolbar.
3. Settings › Buttons: take Heading out of the keyboard toolbar and put Quote in; check it on the laptop's Settings too.
4. Library › **+ Quick note**, type a line, go back to the Library: it is in the Inbox.
5. Press and hold the app's icon › **New note**, with the app closed and with it open in the background.
6. From Chrome: Share › **Writer's Block** on a page; from another app, share some text. Each should open as a note in the Inbox. (If Writer's Block is not in the share list, tell me.)
7. The dot in the Library's header: tap it; under a note's title, "Synced …" after a sync.
8. A day of normal use: does the battery look any different from before?
9. Your whole vault: how long from tapping the icon to the Library, and to your last note? Does typing in a long chapter keep up?
10. Android's Settings › Display › Font size at its largest: does the app still fit (buttons, the toolbar, the Library)?

**From 0.17.0, still to try:**

- **Canvas.** Your Obsidian canvases (`.canvas` files) open in the app: tap one in Files, in a work's binder (the new **Boards** section), or find it with the quick switcher (Ctrl+O). They are read and saved exactly as Obsidian writes them, so Obsidian opens the same file, with anything the app does not know left as it was.
  - **On it:** text cards (Markdown), **notes shown live** (the card follows the note as it changes; a card naming a heading shows that part), pictures, web pages, **groups** with their names, and **arrows** with labels and colours.
  - **Laptop:** drag the empty board to move around, the wheel scrolls, Ctrl+wheel zooms (or − % + in the bar). Double-click the board for a new card; double-click a card to write in it, or to open its note. Drag a card to move it (a group moves what is in it); its **corner** resizes it; drag one of its **side dots** onto another card to draw an arrow (let go on the empty board: a new card, already joined). Shift+drag selects several. Right-click a card or an arrow for its menu: colour, label, arrow ends, bring to front, put in a group, delete. Delete removes what is selected; Ctrl+Z undoes.
  - **Phone:** one finger moves around or drags a card, two fingers zoom, a double tap writes or opens, **a long press opens the menu**. The bar has + card, + note, + picture, group, undo and Show everything.
  - **New canvas** in Files' menus (and in the palette), and **New canvas** in a work's Boards. When the app renames or moves a note, the canvases showing it follow.
- **Boards in columns** (the Kanban plugin's boards). A note made with Obsidian's Kanban plugin opens as columns of cards. Add a card at the bottom of a column (Enter keeps it), double-click (double tap) a card to change it, tick it done, drag it to another column (phone: **press and hold**, then drag; or ⋯ › **Move to "…"**). A column marked "cards here are done" ticks the cards dropped in it. A card's ⋯: archive, delete. A column's ⋯: rename, move left or right, archive its cards, delete. **Archive** in the bar shows the cards put away. **Show as text** gives you the note's text (and ⋯ › **Show as a board** brings the columns back). **New board in columns** in Files' menus makes one with To do, Doing, Done. Written exactly as the plugin writes, so Obsidian's Kanban shows the same board.
- **The story's Board in columns.** In Edit, the Board has **Line | Columns**. Columns shows the story's blocks **by beat**, **by act**, **by plotline**, or (a novel with chapters cut into sections) **by chapter**. Drag a card to another column: by beat or act it takes that place in the shape of the story, by plotline it joins that plotline; where you drop it in the column is its place in the story (and in the manuscript). By chapter, a section moves inside its chapter. A tap shows the block in the manuscript. Your choice is kept.

**Try (0.17.0):** one of your Obsidian canvases opened on the laptop and on the phone, moved around and zoomed, a card added and joined with an arrow, then the same canvas in Obsidian; a Kanban board of yours (if you have one) with a card moved between columns, then in Obsidian; your novel's Board in columns by act on the phone, a scene dragged to another act.

**From 0.16.0, still to try:**

- **Notes side by side** (Notes tiling, rebuilt). **Open beside** on a note in Files (right-click; long-press on the phone), **Tile its notes** on a folder, ⋯ › **Open a note beside…** (Ctrl+Alt+B), or ⋯ › **Tile all open tabs**.
  - Each tile is the real editor (live preview, spelling, typography, links, pictures) and saves as you type. The note you opened first stays the **main note**: the panels, the status line and ⋯ work on it. A tile's ⋯ › **Make it the main note** swaps the two.
  - The bar over the main note: **Side by side**, **Stacked** or **Grid**; **link** (all tiles scroll together, by the same share of their length, as in the plugin); **+** adds a note; ⋯ saves the tiles as a **layout** by name and opens it again, or closes them all.
  - A tile's head: **fold** it to a strip, ⋯ (scroll with another tile, move it, close it), ×. Drag a tile's head onto another tile to move it there.
  - **Phone (Tiles):** the tiles are stacked under the note, one under the other; Side by side shows one tile per screen width, swiped sideways.
  - Kept per device, like Obsidian's workspace. A tile closes by itself when its note is deleted or moved to the trash, and follows it when it is renamed.
- **The Note Board** is in the **Library**, under the shelves: the notes you want at hand, as cards with their first lines, like Google Keep. **Pin** keeps a card on top; drag cards to arrange them (on the phone, press and hold), onto a pinned card to pin it too; **Search the board**; **+** adds notes; a card's ⋯ removes it. **Add to Note Board** is in a note's ⋯ menu and on notes, folders (all their notes) and several selected items in Files. It is the plugin's own file (`_note-board/board.md`), so Obsidian's Note Board shows the same board and sync carries it.
- **The binder as a table.** On the laptop, a novel's or a collection's home has a **Chapters** table: number, chapter, status, words and synopsis, with the total; a tap on the status or the synopsis changes it, a tap on the name opens the chapter. The binder's table button (beside Manuscript) goes there. On the phone the binder has **List | Table**.
- In the binder, a chapter with a synopsis no longer overlaps the next one.

**Try (0.16.0):** two chapters of your novel side by side on the laptop with the scrolling linked, typing in the one beside; a note and its notes stacked on the phone; a few notes on the Note Board, then the board in Obsidian (Note Board plugin) on the other device; your novel's Chapters table.

**From 0.15.0, still to try:**

- **Publish**, a novel's and a collection's fourth mode (after Plan, Write and Edit; on the laptop Ctrl+4 in a novel).
  - **Laptop:** the chapter in the middle, the **book page** on the right: the real page, laid out by the same engine as the PDF. It follows the chapter you open, and is laid out again a moment after you type or change a setting. ‹ › or the slider turn the pages; **Edit "…"** opens the chapter on the page. **Book settings** is the tab beside it.
  - **Phone:** the row is **Binder · Book · Book settings**. **Edit "…"** on the Book screen opens the chapter in Write.
  - **Publish PDF** (or EPUB, Word, Markdown) makes the book into the Exports folder, with **Open**.
- **Book settings** are kept with the work (its `_works` file), so the laptop and the phone make the same book:
  - **Style:** **Classic** (a printed novel: titles centred lower down, the title and your name at the top of the pages), **Modern** (titles to the left under a large number, a rule, spaced paragraphs) or **Manuscript** (standard manuscript format for agents and publishers: A4 or Letter, double spaced, your name, the title and the page at the top, the word count on the first page).
  - **Page:** A5, 5 × 8 in, 6 × 9 in, A4, Letter.
  - **Chapters:** no number, 1, Chapter 1, or Chapter One, in the book's language (Capitolo tre, Chapter Three, Kapitel drei). **Scene break** (a `---` line in the note): three stars, ⁂, ❦, a short line, or a blank line.
  - **Front matter:** the cover (the work's cover, as the e-book's cover too), the title page with a subtitle, a copyright page, a dedication, an epigraph with its author, the contents. **Back matter:** acknowledgements, about the author.
  - **What goes in:** each note on or off, folders as part titles, in the binder's order (the plan's order first).
- **Compile…** starts from the same settings.

**Try:** your novel in Publish on the laptop, Classic at A5, with a dedication and chapter numbers in words, turning to a chapter while you edit it; then Publish PDF and look at it, and EPUB on the phone or your Kindle (the cover, the dedication, the chapter labels); a short story collection as a Manuscript at A4.

**From 0.14.0, still to try:**

- **Compile…** (on a novel's or a collection's home, or ⋯ › Compile…): its chapters, in the binder's order, as one book.
  - **PDF:** a book's pages (A5, 6 × 9 in or A4), a title page, the contents, each chapter on a new page with its title centred, hyphenated in the book's language.
  - **EPUB:** an e-book for the phone, e-readers and Send to Kindle, with its contents.
  - **Word:** a title page and each chapter on a new page. **Markdown:** one text file.
- You choose the title, the author, which notes go in (a Scrivener project starts with only its draft), and whether a folder gives a part title. Each chapter's name becomes its heading (numbers like "01 " left out), unless the note starts with a heading of its own. Properties, hidden text and comments stay out. The file goes to the Exports folder.
- PDFs of single notes no longer show a wide gap where hidden text was.
- **Sync:** a story note whose scene marks were changed by hand (a word typed on the line that closes a crossed-out scene, say, which Obsidian allows) could lose a word typed on another device when both were merged. Such a note is now merged as ordinary text, so no word is lost.

**Try:** your novel compiled to PDF (look at the title page, the contents and the chapter openings) and to EPUB, opened on the phone or sent to your Kindle.

**From 0.13.0, still to try:**

- **Import…** (⋯ › Import a Word file or Scrivener project…). A **Word file** becomes one note, or a note per chapter (each Heading 1 starts one, numbered so they keep their order); its comments become comments here, with their replies, and tracked changes come in accepted. A **Scrivener project** comes in as Scrivener Importer did (folders, documents, properties and synopses, document notes; copies made in Scrivener and snapshots become versions). Choose the file from the device (a `.docx`; a `.zip` of the `.scriv` folder; on the laptop the `.scriv` folder itself) or from your vault: on the phone, put the file in the vault's folder with the Files app and it is listed there. The result goes in the Library as a novel (or the kind you choose) and its home opens.
- **Status and synopsis of chapters.** In a work's binder (the Work tab, or the binder on the phone), each chapter has a pill: tap it for **To do, First draft, To edit, Done**, or **Write a synopsis…**. The synopsis shows under the chapter's name; the home's Progress counts the chapters by status. Both are kept in the note's properties (`status`, `synopsis`), so Obsidian shows them too.
- **The phone's test app is smaller again**: the PDF engine is now built optimised even in test builds.

**Try:** a Word file of yours with comments, imported as a novel and opened on the phone; a Scrivener project (zipped) imported on the phone from the vault; statuses set on a few chapters, then the home's Progress.

**From 0.12.0, still to try:**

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
