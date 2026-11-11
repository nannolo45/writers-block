// Phase 6: the Note Board in the Library (note-board 1.3.11 rebuilt: cards, pins, dragging, search, added from the
// note's menu, the file list and +, the plugin's own `_note-board/board.md`), and the binder's table (status, words
// and synopsis per chapter: on the laptop a section of the work's home, on the phone the binder's Table switch).
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const board = async (page: Page) => {
  const t: string | null = await disk(page, "_note-board/board.md");
  const m = t && /```json\n([\s\S]*?)\n```/.exec(t);
  return m ? JSON.parse(m[1]) : null;
};
const row = (page: Page, name: string) => page.locator(".files .item:not(.pinned)").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".library")).toBeVisible();
  return errors;
}
async function toLibrary(page: Page) {
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: "Library" }).click();
  else await page.getByRole("button", { name: "Library" }).first().click();
  await expect(page.locator(".library")).toBeVisible();
  await still(page);
}
async function toFiles(page: Page) {
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
}
async function command(page: Page, name: string | RegExp) {
  if (isPhone(page)) await page.locator(".screen:not([inert]) header button[aria-label=More]").first().click();
  else await page.locator(".tabs-bar button[aria-label=More]").click();
  await page.getByRole("menuitem", { name }).click();
}

test("the Note Board: notes added from +, the note's menu and a folder in Files; pinned, arranged, searched, removed", async ({ page }) => {
  const errors = await start(page);
  const nb = page.locator(".library .nboard");
  await nb.scrollIntoViewIfNeeded();
  await expect(nb).toContainText("Notes you want at hand");

  // + : the picker stays open for more
  await nb.getByRole("button", { name: "Add notes to the board" }).click();
  const pick = page.getByRole("dialog", { name: "Add a note to the board…" });
  await pick.getByRole("textbox").fill("Idee");
  await pick.getByRole("textbox").press("Enter");
  await pick.getByRole("textbox").fill("La barca");
  await pick.getByRole("textbox").press("Enter");
  await expect(pick).toContainText("2 added");
  await pick.getByRole("button", { name: "Done" }).click();
  await expect(nb.locator(".nbcard")).toHaveCount(2);
  await expect.poll(async () => (await board(page))?.files).toEqual(["Racconti/La barca.md", "Idee.md"]);
  // the card shows the note's first part as it reads (the heading that repeats its name left out, the quote, the list)
  const barca = nb.locator(".nbcard", { hasText: "La barca" });
  await expect(barca.locator(".ctext")).toContainText("Una barca senza luci, a mezzanotte.");
  await expect(barca.locator(".ctext .li").first()).toHaveText("• la rete");
  await expect(barca.locator(".ctext .h")).toHaveCount(0);

  // a folder from Files adds every note in it; the note's menu adds the open note
  await toFiles(page);
  const r = row(page, "Racconti");
  if ((await r.getAttribute("aria-expanded")) !== "true") await r.click();
  await row(page, "Il faro").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Add to Note Board" }).click();
  await expect(page.locator(".toast", { hasText: "Added 2 notes to the Note Board." })).toBeVisible();
  await row(page, "Idee").click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await command(page, "Remove from the Note Board");
  await command(page, "Add to Note Board");
  await expect.poll(async () => (await board(page))?.files).toEqual(["Idee.md", "Racconti/Il faro/Appunti.md", "Racconti/Il faro/Il faro.md", "Racconti/La barca.md"]);

  // pin one: it goes to Pinned, and the file says so
  await toLibrary(page);
  await nb.scrollIntoViewIfNeeded();
  await nb.locator(".nbcard", { hasText: "La barca" }).getByRole("button", { name: "Pin" }).click();
  await expect(nb.locator(".label").first()).toHaveText("Pinned");
  await expect.poll(async () => (await board(page))?.pinned).toEqual(["Racconti/La barca.md"]);

  // drag a card (a mouse at once; a finger after holding): onto the pinned card pins it too
  if (!isPhone(page)) await page.setViewportSize({ width: 1280, height: 1600 });
  const from = nb.locator(".nbcard", { hasText: "Appunti" });
  const to = nb.locator(".nbcard", { hasText: "La barca" });
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  if (!isPhone(page)) {
    await page.mouse.move(a.x + a.width / 2, a.y + 12);
    await page.mouse.down();
    await page.mouse.move(a.x + a.width / 2 + 10, a.y + 20, { steps: 3 });
    await page.mouse.move(b.x + b.width / 2, b.y + 6, { steps: 8 });
    await page.mouse.up();
    await expect.poll(async () => (await board(page))?.pinned).toEqual(["Racconti/Il faro/Appunti.md", "Racconti/La barca.md"]);
    const files: string[] = (await board(page))?.files;
    expect(files.indexOf("Racconti/Il faro/Appunti.md")).toBe(files.indexOf("Racconti/La barca.md") - 1);
    await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-board.png` });
    await page.setViewportSize({ width: 1280, height: 800 });
  } else await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-board.png`, fullPage: true });

  // search, then remove a card from its menu
  await nb.getByRole("searchbox", { name: "Search the board" }).fill("lanterna");
  await expect(nb.locator(".nbcard")).toHaveCount(1);
  await nb.getByRole("searchbox", { name: "Search the board" }).fill("");
  await nb.locator(".nbcard", { hasText: "Idee" }).getByRole("button", { name: "More" }).click();
  await page.getByRole("menuitem", { name: "Remove from the board" }).click();
  await expect(nb.locator(".nbcard", { hasText: "Idee" })).toHaveCount(0);
  await expect.poll(async () => (await board(page))?.files).not.toContain("Idee.md");

  // a board brought by a sync (Obsidian's Note Board on the other device)
  await page.evaluate(async () => {
    const t = '# Note Board\n\n> Managed by the Note Board plugin. Add, pin and arrange notes from the board, not in this file.\n\n```json\n{\n  "version": 1,\n  "files": [\n    "Idee.md"\n  ],\n  "pinned": []\n}\n```\n';
    await (window as any).wbVault.write("_note-board/board.md", t);
  });
  await expect(nb.locator(".nbcard")).toHaveCount(1);
  // a card opens its note
  await nb.locator(".nbcard", { hasText: "Idee" }).click({ position: { x: 16, y: 44 } });
  await expect(page.locator(".cm-content:visible").first()).toBeVisible();
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-board-open.png` });
  expect(errors).toEqual([]);
});

test("the binder's table: number, chapter, status, words and synopsis; status and synopsis set from it", async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(async (f) => {
    for (const [p, t] of Object.entries(f)) await (window as any).wbVault.write(p, t);
  }, {
    "_works/Romanzo.md": 'How Writer’s Block treats “Romanzo”.\n\n```json\n{"path": "Romanzo", "kind": "novel"}\n```\n',
    "Romanzo/Capitolo 3.md": "---\nstatus: first draft\nsynopsis: Il molo, la sera.\n---\nLa sera.\n\nLa mattina dopo, il molo era vuoto.\n",
  });
  await page.waitForTimeout(300);
  await page.locator(".shelf[data-shelf='novel'] .work", { hasText: "Romanzo" }).click();
  await expect(page.locator(".home h1").first()).toHaveText("Romanzo");
  if (isPhone(page)) {
    await page.getByRole("button", { name: "Table", exact: true }).click();
  } else {
    // the binder's table button opens the home's table
    await page.locator(".binder").getByRole("button", { name: "Show as a table" }).click();
  }
  const t = page.locator(".chtable:visible").first();
  await expect(t).toBeVisible();
  const r3 = t.locator(".tr", { hasText: "Capitolo 3" });
  await expect(r3.locator(".no")).toHaveText("3");
  await expect(r3.locator(".stpill")).toHaveText("First draft");
  await expect(r3.locator(".wc")).toHaveText("9");
  await expect(r3.locator(".syn")).toHaveText("Il molo, la sera.");
  await expect(t.locator(".tf")).toContainText("3 chapters");
  // status from the table
  await t.locator(".tr", { hasText: "Capitolo 2" }).locator(".stpill").click();
  await page.getByRole("menuitem", { name: "To edit" }).click();
  await expect.poll(() => disk(page, "Romanzo/Capitolo 2.md")).toContain("status: to edit");
  await expect(t.locator(".tr", { hasText: "Capitolo 2" }).locator(".stpill")).toHaveText("To edit");
  // synopsis from the table
  await t.locator(".tr", { hasText: "Capitolo 2" }).locator(".syn").click();
  await page.getByRole("textbox", { name: "Synopsis" }).fill("Anna arriva al faro.");
  await page.getByRole("button", { name: "Save" }).click();
  await expect.poll(() => disk(page, "Romanzo/Capitolo 2.md")).toContain("synopsis: Anna arriva al faro.");
  await expect(t.locator(".tr", { hasText: "Capitolo 2" }).locator(".syn")).toHaveText("Anna arriva al faro.");
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-binder-table.png` });
  // a chapter opens from its name
  await t.locator(".tr", { hasText: "Capitolo 3" }).locator(".link").click();
  await expect(page.locator(".cm-content:visible").first()).toContainText("il molo era vuoto");
  expect(errors).toEqual([]);
});
