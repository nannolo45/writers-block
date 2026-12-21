// Phase 4, the file list with File Organizer's logic, at laptop and phone size: his own order and looks from the
// plugin's files, dragging (mouse on the laptop; hold, then drag with a finger on the phone), each folder's sorting,
// Appearance and starred items, filters and a saved view, several items at once, Archive, Trash and Recent, and Undo.
// What the vault holds afterwards is checked in the plugin's own files (`_organizer/`).
import { expect, test, type Page } from "@playwright/test";
import { moreItem, openSection, openView, viewNames } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const data = async (page: Page, path: string) => {
  const t: string | null = await disk(page, path);
  const m = t && /```json\n([\s\S]*?)\n```/.exec(t);
  return m ? JSON.parse(m[1]) : null;
};
const row = (page: Page, name: string) =>
  page.locator(".files .item:not(.pinned)").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();
const names = (page: Page) => page.locator(".files .item:not(.pinned) .name").allTextContents();

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  // The phone opens on the Library (Phase 4C); these tests start from Files, one swipe away.
  if ((page.viewportSize()?.width ?? 1000) < 500) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await expect(page.locator(".screen.animate")).toHaveCount(0);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
  return errors;
}

/** Opens a folder in the list (a tap or a click on its row). */
async function openFolder(page: Page, name: string) {
  const r = row(page, name);
  if ((await r.getAttribute("aria-expanded")) !== "true") await r.click();
  await expect(r).toHaveAttribute("aria-expanded", "true");
}

/** The row's menu: right-click on the laptop, a long press on the phone. */
async function menuOf(page: Page, name: string) {
  const r = row(page, name);
  if (isPhone(page)) {
    const b = (await r.boundingBox())!;
    await r.dispatchEvent("pointerdown", { pointerType: "touch", pointerId: 3, button: 0, clientX: b.x + 60, clientY: b.y + b.height / 2, isPrimary: true });
    await page.waitForTimeout(600);
    await r.dispatchEvent("pointerup", { pointerType: "touch", pointerId: 3 });
  } else await r.click({ button: "right" });
  await expect(page.getByRole("menu")).toBeVisible();
}

/**
 * Drags the row `name` to `where` on the row `onto`: the mouse on the laptop; on the phone a real finger (Chromium's
 * own touch handling, as Android's WebView), held a moment so the row lifts, then moved.
 */
async function drag(page: Page, name: string, onto: string, where: "before" | "after" | "into") {
  const a = (await row(page, name).boundingBox())!;
  const b = (await row(page, onto).boundingBox())!;
  const x0 = a.x + 60;
  const y0 = a.y + a.height / 2;
  const x1 = b.x + 60;
  const y1 = b.y + (where === "before" ? b.height * 0.15 : where === "after" ? b.height * 0.85 : b.height / 2);
  if (!isPhone(page)) {
    await page.mouse.move(x0, y0);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10);
    await expect(page.locator(".ghostlabel")).toBeVisible();
    await page.mouse.up();
    return;
  }
  if (test.info().project.name.includes("chromium")) {
    const cdp = await page.context().newCDPSession(page);
    const at = (x: number, y: number) => [{ x: Math.round(x), y: Math.round(y), id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(x0, y0) });
    await page.waitForTimeout(330); // it lifts
    for (let i = 1; i <= 12; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * i) / 12) });
      await page.waitForTimeout(16);
    }
    await expect(page.locator(".ghostlabel")).toBeVisible();
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    const send = (type: string, x: number, y: number) =>
      page.evaluate(
        ([type, x, y]) => {
          const el = document.elementFromPoint(x as number, y as number) ?? document.body;
          el.dispatchEvent(new PointerEvent(type as string, { pointerType: "touch", pointerId: 9, isPrimary: true, button: 0, clientX: x as number, clientY: y as number, bubbles: true, composed: true }));
        },
        [type, x, y] as const,
      );
    await send("pointerdown", x0, y0);
    await page.waitForTimeout(330);
    for (let i = 1; i <= 12; i++) await send("pointermove", x0 + ((x1 - x0) * i) / 12, y0 + ((y1 - y0) * i) / 12);
    await send("pointerup", x1, y1);
  }
}

test("his order and looks from the plugin's files: Racconti in his order, the tag's colour, the icon", async ({ page }) => {
  const errors = await start(page);
  await openFolder(page, "Racconti");
  const n = await names(page);
  expect(n.indexOf("La barca")).toBeLessThan(n.indexOf("Il faro"));
  // the folder "Il faro" has the tag "In progress": its name tinted by the tag's colour, with the bar
  // (#e0a030, darkened just enough to read on the Paper page: his colour stays, the contrast check only adjusts it)
  // 0.42.1 (his note: too many colours): the name keeps a hint of the tag's colour; the bar and icon carry it in full
  const colourOf = (name: string) => row(page, name).locator(".name").evaluate((e) => getComputedStyle(e).color);
  expect(await colourOf("Il faro")).not.toBe(await colourOf("La barca"));
  await expect(row(page, "Il faro").locator(".bar")).toHaveCount(1);
  await expect(row(page, "La barca").locator(".emo")).toHaveText("⛵");
  // the tabs: Files, then Recent, Trash and Archive
  // (Search and Submissions sit beside Files, as in his Obsidian sidebar; names show whole or not at all)
  expect(await viewNames(page)).toEqual(["Folders", "Racconti", "Search", "Submissions", "Plan", "Recent", "Trash", "Archive"]);
  // 0.26: phone, the big view button opens the first four and All views; laptop, the switcher has the views by
  // category; 0.27.1: the Library on top, set apart (the way back from any view, Ctrl+0)
  if (isPhone(page)) {
    await page.locator(".files .vopen").click();
    await expect(page.locator(".vsheet .vrow")).toHaveText([/Folders/, /Racconti/, /Search/, /Submissions/, /New view/, /All views/]);
    await page.locator(".vsheet-back").click({ position: { x: 10, y: 10 } });
  } else {
    await page.keyboard.press("Control+g");
    await expect(page.locator(".vsw-pop .vsw-cat")).toHaveText(["Writing", "Find", "Out in the world", "Kept aside"]);
    await expect(page.locator(".vsw-pop .vsw-lib")).toContainText("Library");
    await expect(page.locator(".vsw-pop .vsw-row:not(.vsw-lib)").first()).toContainText("Racconti");
    await expect(page.locator(".vsw-pop .vsw-row:not(.vsw-lib)").first()).toContainText("Ctrl+1");
    await page.keyboard.press("Escape");
  }
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-organizer.png` });
  expect(errors).toEqual([]);
});

test("0.8.0's bugs: his toolbar in three rows, tabs with whole names and an outline, the title line, icons, tag pills, long names wrap", async ({ page }) => {
  const errors = await start(page);
  // the toolbar as he arranged it: seven buttons; Filter by name alone across the whole width; Undo, Redo, More, Settings
  const rows = page.locator(".files .tb");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator(".tbtn")).toHaveCount(7);
  await expect(rows.nth(1).locator(".tbtn")).toHaveCount(1);
  await expect(rows.nth(2).locator(".tbtn")).toHaveCount(5); // 0.45.3: View joins his last row (0.47.2: List or grid is in the View menu)
  const head = await page.locator(".files .head").boundingBox();
  const search = await rows.nth(1).locator(".tbtn").boundingBox();
  expect(search!.width).toBeGreaterThan(head!.width - 24);
  // medium icons are 24 px (27 on the phone), the big one 30 (34)
  expect(await rows.nth(1).locator("svg").getAttribute("width")).toBe(isPhone(page) ? "34" : "30");
  // tabs: whole names, the open one outlined; under them the open tab's title, not the vault's name in capitals
  await expect(page.locator(".files:visible [data-all] .vtn").first()).toHaveText("Folders"); // 0.37.0: one name on both
  // folder and note icons; the folder with a tag gets the tag's colour on its icon, and a pill with the tag's name
  await openFolder(page, "Racconti");
  await expect(row(page, "Racconti").locator(".ico svg")).toHaveCount(1);
  await expect(row(page, "Il faro").locator(".ico")).toHaveCSS("color", "rgb(179, 128, 38)"); // the tag's colour, readable for an icon
  await expect(row(page, "Il faro").locator(".tagpill")).toHaveText("In progress");
  // a long name wraps onto a second line instead of being cut with …
  const long = row(page, "Una storia dal titolo molto lungo che non entra in una sola riga").locator(".name");
  const h = await long.evaluate((e) => e.getBoundingClientRect().height);
  const lh = await long.evaluate((e) => parseFloat(getComputedStyle(e).lineHeight));
  expect(h).toBeGreaterThan(lh * 1.5);
  // a folder that sorts itself shows its badge
  await menuOf(page, "Corso");
  await moreItem(page, "Sort this folder…");
  await moreItem(page, /Modified, newest first/);
  await expect(row(page, "Corso").locator(".badge")).toHaveText("Edited ↓");
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-files-080.png` });
  expect(errors).toEqual([]);
});

test("dragging: his own order in a folder, and into another folder; the label says what will happen; Undo", async ({ page }) => {
  const errors = await start(page);
  await openFolder(page, "Romanzo");
  await drag(page, "Capitolo 2", "Capitolo 1", "before");
  await expect.poll(async () => (await names(page)).filter((x) => x.startsWith("Capitolo"))).toEqual(["Capitolo 2", "Capitolo 1"]);
  await expect.poll(async () => (await data(page, "_organizer/dirs/Romanzo.md"))?.order).toEqual(["Capitolo 2.md", "Capitolo 1.md"]);
  // into a folder (the middle of its row)
  await drag(page, "Idee", "Corso", "into");
  await expect.poll(() => disk(page, "Corso/Idee.md")).toBe("Un'idea al giorno.");
  await expect.poll(() => disk(page, "Idee.md")).toBe(null);
  // Undo puts it back where it was
  await page.getByRole("button", { name: "Undo the last change" }).click();
  await expect.poll(() => disk(page, "Idee.md")).toBe("Un'idea al giorno.");
  expect(errors).toEqual([]);
});

test("sorting a folder from its menu: the badge, the data file, back to Custom keeps the order shown", async ({ page }) => {
  await start(page);
  await openFolder(page, "Corso");
  await menuOf(page, "Corso");
  await moreItem(page, "Sort this folder…");
  await moreItem(page, /Name, Z to A/);
  await expect(row(page, "Corso").locator(".badge")).toHaveText("Z–A");
  const corso = (await names(page)).filter((x) => /^(Lezione|Esercizio)/.test(x));
  expect(corso).toEqual(["Lezione 10", "Lezione 2", "Esercizio 0 - Why do I write？"]);
  await expect.poll(async () => (await data(page, "_organizer/dirs/Corso.md"))?.sort).toEqual({ key: "name", desc: true });
  await menuOf(page, "Corso");
  await moreItem(page, "Sort this folder…");
  await moreItem(page, /Custom/);
  await expect(row(page, "Corso").locator(".badge")).toHaveCount(0);
  await expect.poll(async () => (await data(page, "_organizer/dirs/Corso.md"))?.order).toEqual(["Lezione 10.md", "Lezione 2.md", "Esercizio 0 - Why do I write？.md"]);
});

test("Appearance: a tag, a colour, bold; starred items pinned on top", async ({ page }) => {
  const errors = await start(page);
  await menuOf(page, "Idee");
  await moreItem(page, "Tags and colour…");
  const dlg = page.getByRole("dialog", { name: "Appearance" });
  await dlg.getByLabel("Draft").check();
  await dlg.getByLabel("★ Starred").check();
  await dlg.getByLabel("Bold").check();
  await dlg.getByRole("button", { name: "Plum" }).first().click(); // 0.26.3: the look's colours (Lampada's Plum)
  await dlg.getByRole("button", { name: "Done" }).click();
  await expect(row(page, "Idee").locator(".name")).not.toHaveCSS("color", "rgb(0, 0, 0)");
  await expect(row(page, "Idee").locator(".name")).toHaveCSS("font-weight", "700");
  await expect(page.locator(".files .item.pinned .name")).toHaveText(["Idee"]);
  await expect.poll(async () => (await data(page, "_organizer/dirs/~root.md"))?.items?.["Idee.md"]).toEqual({ color: "#957a92", tags: ["draft"], cat: "draft", star: true, bold: true });
  expect(errors).toEqual([]);
});

test("filters: by tag (a parent finds its children) and by name; saved as a view, with its own tab", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "Filter by tags" }).click();
  await page.locator(".tagpick label", { hasText: "In progress" }).locator("input").check();
  await expect.poll(() => names(page)).toEqual(["Racconti", "Il faro", "Appunti", "Il faro"]);
  await page.locator(".tagpick label", { hasText: "In progress" }).locator("input").uncheck();
  await page.getByRole("button", { name: "Filter by name" }).click();
  await page.getByPlaceholder("Filter by name").fill("lezione");
  await expect.poll(() => names(page)).toEqual(["Corso", "Lezione 2", "Lezione 10"]);
  await page.getByRole("button", { name: "Save the filter as a view" }).click();
  await moreItem(page, "Save as a new view…");
  await page.getByRole("dialog", { name: "A new view" }).locator("input").fill("Lezioni");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator(".files:visible [data-all] .vtn").first()).toHaveText("Lezioni");
  await expect.poll(async () => (await data(page, "_organizer/_categories.md"))?.views?.find((v: { name: string }) => v.name === "Lezioni")).toMatchObject({ name: "Lezioni", filter: { text: "lezione" } });
  // Files keeps its own filter while the app is open, as in the plugin, until it is saved or taken back
  await openView(page, "Files");
  await expect(page.locator(".files .chips")).toContainText("“lezione”");
});

test("several items at once: chosen, then moved together; archived and restored; the trash restores", async ({ page }) => {
  const errors = await start(page);
  await openFolder(page, "Corso");
  await page.getByRole("button", { name: "Select several items" }).click();
  await row(page, "Lezione 2").click();
  await row(page, "Lezione 10").click();
  await expect(page.locator(".selbar")).toContainText("2 chosen");
  await page.locator(".selbar").getByRole("button", { name: "Actions" }).click();
  await moreItem(page, "Move to…");
  await page.getByRole("dialog", { name: "Move to…" }).getByRole("button", { name: "Romanzo" }).click();
  await expect.poll(() => disk(page, "Romanzo/Lezione 2.md")).toBe("# Lezione 2\n\nNotes for the second lesson.");
  await expect.poll(() => disk(page, "Romanzo/Lezione 10.md")).not.toBe(null);
  // archive keeps the path, and puts it back
  await menuOf(page, "Idee");
  await moreItem(page, "Archive");
  await expect.poll(() => disk(page, "_archive/Idee.md")).toBe("Un'idea al giorno.");
  await openView(page, "Archive");
  await menuOf(page, "Idee");
  await moreItem(page, "Restore");
  await expect.poll(() => disk(page, "Idee.md")).toBe("Un'idea al giorno.");
  // the trash: a note there goes back where it was
  await openView(page, "Trash");
  await menuOf(page, "Vecchia nota");
  await moreItem(page, "Restore");
  await expect.poll(() => disk(page, "Vecchia nota.md")).toBe("in the trash");
  expect(errors).toEqual([]);
});

test("Recent: the notes worked on, from every device's log, newest first", async ({ page }) => {
  await start(page);
  await openFolder(page, "Corso");
  await row(page, "Lezione 2").click();
  await page.locator(".cm-content").click();
  await page.keyboard.type(" Ancora.");
  await expect.poll(() => disk(page, "Corso/Lezione 2.md"), { timeout: 8000 }).toContain("Ancora.");
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
  await openView(page, "Recent");
  await expect(page.locator(".files .item .name")).toHaveText(["Lezione 2", "Capitolo 1"]);
  await expect(page.locator(".files .item .sub").first()).toContainText("just now · Corso");
  // 0.43.1 (his note): Recent keeps the toolbar: View (sort, filter by tags) and the filter by name
  await expect(page.locator(".files:visible .tbtn[data-id=view]")).toBeVisible(); // 0.45.3: the one toolbar
  await page.locator(".files:visible .tbtn[data-id=search]").click(); // his toolbar has Filter by name
  await page.locator(".files:visible .panel input").fill("Capitolo");
  await expect(page.locator(".files .item .name")).toHaveText(["Capitolo 1"]);
});

test("nothing sticks out of the list at phone width (the bar of views scrolls sideways)", async ({ page }) => {
  test.skip(!isPhone(page));
  await start(page);
  const over = await page.evaluate(() => [...document.querySelectorAll(".files *")].filter((e) => !e.closest(".vtabs") && e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.className));
  expect(over).toEqual([]);
});

test("0.9.1: a view by a folder's tag lists what is inside; no pill repeating the folder; the view's rule is no chip; title in words; a canvas", async ({ page }) => {
  const errors = await start(page);
  // the title line names the open tab in words only
  await expect(page.locator(".files:visible [data-all] .vtn").first()).toHaveText("Folders"); // 0.37.0: one name on both
  // the folder Racconti carries the tag Racconti: no pill saying it again, its colour still on the bar
  await expect(row(page, "Racconti").locator(".tagpill")).toHaveCount(0);
  await expect(row(page, "Racconti").locator(".bar")).toHaveCount(1);
  // a canvas: its name without the extension, a canvas icon, not greyed out; a tap opens it (Phase 6B)
  const canvas = row(page, "Canvas di prova");
  await expect(canvas).toBeVisible();
  await expect(canvas).not.toHaveClass(/other/);
  await expect(canvas.locator(".ico")).toHaveAttribute("data-kind", "canvas");
  await canvas.click();
  await expect(page.locator(".canvas-view .cname")).toHaveText("Canvas di prova");
  if (isPhone(page)) await page.locator(".canvas-view").getByRole("button", { name: "Back" }).click();
  // his Racconti view (a tag, no folders chosen) lists the folder's notes, inside folders too
  await openView(page, "Racconti");
  await expect(page.locator(".files:visible [data-all] .vtn").first()).toHaveText("Racconti");
  await expect.poll(() => names(page)).toEqual(expect.arrayContaining(["Racconti", "La barca", "Il faro", "Appunti"]));
  expect(await names(page)).not.toContain("Lezione 2");
  // the view's own rule is not a removable chip, and View (or his toolbar's Tags button) does not light up
  await expect(page.locator(".files .chips")).toHaveCount(0);
  await expect(page.locator(".files .tbtn[data-id='tags']")).not.toHaveClass(/\bon\b/);
  // a filter he adds himself shows as a chip
  await page.getByRole("button", { name: "Filter by name" }).click();
  await page.getByPlaceholder("Filter by name").fill("barca");
  await page.getByRole("button", { name: "Filter by name" }).click();
  await expect(page.locator(".files .chips .pill:not(.savev)")).toHaveText(["“barca” ✕"]);
  // the row of screens on the phone, in sentence case
  if (isPhone(page)) await expect(page.locator(".strip .names .name").first()).toHaveCSS("text-transform", "none");
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-files-091.png` });
  expect(errors).toEqual([]);
});

test("0.26, phone: All views, a view dragged above the line is a tap away; below it, not", async ({ page }) => {
  test.skip(!isPhone(page));
  const errors = await start(page);
  await page.locator(".files .vopen").click();
  await page.locator(".vsheet .vallrow").click();
  const drag = async (name: string, to: string, below = false) => {
    const h = page.locator(`.allv [data-vid]`, { hasText: name }).locator(".vhandle");
    const a = (await h.boundingBox())!;
    const b = (await page.locator(".allv [data-vid]", { hasText: to }).boundingBox())!;
    await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2, a.y + 10, { steps: 3 });
    await page.mouse.move(a.x + a.width / 2, below ? b.y + b.height + 14 : b.y + 6, { steps: 8 });
    await page.mouse.up();
  };
  await drag("Recent", "Racconti");
  await expect.poll(() => page.evaluate(() => (window as any).wbSettings.viewOrder.length)).toBeGreaterThan(0);
  const order = await page.evaluate(() => (window as any).wbSettings.viewOrder as string[]);
  expect(order.indexOf("~recent")).toBe(1);
  expect(await page.evaluate(() => (window as any).wbSettings.served)).toBe(5);
  await page.getByRole("button", { name: "Done" }).click();
  await page.locator(".files .vopen").click();
  await expect(page.locator(".vsheet .vrow")).toHaveText([/Folders/, /Recent/, /Racconti/, /Search/, /Submissions/, /New view/, /All views/]);
  expect(errors).toEqual([]);
});

test("0.26.2: Look › Tags: the look's colours first, the row shows a new colour at once; a folder's tag colours what is inside", async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(() => (window as any).wbCommands.run("app.settings"));
  await openSection(page, "tags");
  const tag = page.locator(".tagrow").first();
  await tag.click();
  await page.locator(".lookpal .sw").nth(1).click(); // Sage (Lampada's)
  await expect(tag.locator(".tdot")).toHaveCSS("background-color", "rgb(140, 154, 125)");
  await expect(tag.locator(".tname")).toHaveCSS("color", "rgb(140, 154, 125)");
  await page.locator(".tagedit .tmore > summary").click();
  await expect(page.locator(".tagedit .opts")).toBeVisible(); // Bar, Coloured name: there without leaving the page
  // a folder's tag passes to everything inside by default; the setting says so (Look › File Organizer › More, 0.27)
  await openSection(page, "files");
  await page.locator("#set-files > .tmore > summary").click();
  await expect(page.locator(".passall .pick")).toContainText("everything inside");
  expect(errors).toEqual([]);
});

test("0.26.2, phone: a real long press opens the row's menu and it stays open when the finger lifts", async ({ page, context }) => {
  test.skip(!isPhone(page));
  const errors = await start(page);
  const r = row(page, "Corso");
  const b = (await r.boundingBox())!;
  const cdp = await context.newCDPSession(page);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: b.x + 80, y: b.y + b.height / 2 }] });
  await page.waitForTimeout(800);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(300);
  await expect(page.getByRole("menu")).toBeVisible();
  expect(errors).toEqual([]);
});

test("0.27.3, phone: long press after long press, with the phone's own contextmenu landing on the menu's veil", async ({ page, context }) => {
  test.skip(!isPhone(page));
  const errors = await start(page);
  const cdp = await context.newCDPSession(page);
  for (const name of ["Corso", "Romanzo", "Corso"]) {
    const b = (await row(page, name).boundingBox())!;
    const x = b.x + 80, y = b.y + b.height / 2;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    await page.waitForTimeout(520);
    // Android sends its own contextmenu for a long press, to what is under the finger: by now the menu's veil
    await page.evaluate(([x, y]) => document.elementFromPoint(x, y)!.dispatchEvent(new PointerEvent("contextmenu", { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerType: "touch" })), [x, y]);
    await page.waitForTimeout(200);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(300);
    await expect(page.getByRole("menu")).toBeVisible();
    await page.getByRole("menuitem", { name: "Cancel" }).click();
    await expect(page.getByRole("menu")).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test("0.27.3, laptop: hold the mouse still on a row and its menu opens; Shift+F10 too", async ({ page }) => {
  test.skip(isPhone(page));
  const errors = await start(page);
  const r = row(page, "Corso");
  await r.hover();
  await page.mouse.down();
  await page.waitForTimeout(750);
  await expect(page.getByRole("menu")).toBeVisible();
  await page.mouse.up();
  await expect(page.getByRole("menu")).toBeVisible();
  await page.keyboard.press("Escape");
  await r.focus();
  await page.keyboard.press("Shift+F10");
  await expect(page.getByRole("menu")).toBeVisible();
  expect(errors).toEqual([]);
});

test("0.27.4: saving a view is always there: the save button with nothing filtered, the switcher's New view…, and the sort panel's Save", async ({ page }) => {
  const errors = await start(page);
  // nothing sorted or filtered: it says so and offers the way there (his toolbar's save button; More in the slim bar)
  await page.getByRole("button", { name: "Save the filter as a view" }).click();
  await expect(page.getByText("Nothing is sorted or filtered yet")).toBeVisible();
  await moreItem(page, "Sort first…");
  await page.locator(".panel .pill", { hasText: "Name" }).click();
  await page.getByRole("button", { name: "Done" }).first().click();
  await expect(page.locator(".files:visible .chips .savev")).toBeVisible(); // the chips row offers it while a sort is on
  await page.getByRole("button", { name: "Sort", exact: false }).first().click();
  await page.locator(".psave").getByRole("button", { name: "Save as a view…" }).click();
  await moreItem(page, "Save as a new view…");
  await page.getByRole("dialog", { name: "A new view" }).locator("input").fill("By name");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect.poll(async () => (await data(page, "_organizer/_categories.md"))?.views?.find((v: { name: string }) => v.name === "By name")?.filter?.sorts?.[0]?.key).toBe("name");
  // the switcher (Ctrl+G) on the laptop, the views sheet on the phone: New view… always there
  if ((page.viewportSize()?.width ?? 0) > 700) {
    await page.keyboard.press("Control+g");
    await page.locator(".vsw-new").click();
  } else {
    await page.locator(".vopen").first().click();
    await page.locator(".vsheet .vnewrow").click();
  }
  await expect(page.locator(".menu").last()).toContainText("Save as a view");
  expect(errors).toEqual([]);
});
