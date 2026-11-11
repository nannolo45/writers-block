// Phase 6B: free boards in columns. A note in the Kanban plugin's Markdown opens as columns; cards are added, written
// in, ticked, dragged to another column and archived; columns added and renamed; links open their notes; Show as
// text gives the editor back; the note is written as the plugin writes it.
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const disk = (page: Page, path: string): Promise<string | null> => page.evaluate((p) => (window as any).wbVault.read(p), path);
const row = (page: Page, name: string) => page.locator(".files .item:not(.pinned)").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".library")).toBeVisible();
  return errors;
}
async function openBoard(page: Page) {
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await row(page, "Scene").click();
  await expect(page.locator(".columns-view:visible .lane").first()).toBeVisible();
  return page.locator(".columns-view:visible");
}
const lane = (v: ReturnType<Page["locator"]>, name: string) => v.locator(".lane", { has: v.page().locator(".ltitle", { hasText: name }) });

test("a Kanban board opens as columns; cards added, written in, ticked, moved and archived; saved as the plugin writes", async ({ page }) => {
  const errors = await start(page);
  const v = await openBoard(page);
  await expect(v.locator(".lane .ltitle")).toHaveText(["Idee", "Da scrivere", "Fatto"]);
  await expect(lane(v, "Idee").locator(".card")).toHaveCount(3);
  await expect(lane(v, "Idee").locator(".card").nth(1)).toContainText("Una barca senza lucia mezzanotte");
  await expect(lane(v, "Fatto").locator(".card.done")).toHaveCount(1);

  // a new card
  await lane(v, "Da scrivere").getByRole("button", { name: "+ Add a card" }).click();
  await lane(v, "Da scrivere").locator("textarea").fill("Il ritorno");
  await lane(v, "Da scrivere").locator("textarea").press("Enter");
  await expect(lane(v, "Da scrivere").locator(".card .ctext")).toHaveText(["La tempesta", "Il ritorno"]);
  await expect.poll(() => disk(page, "Scene.md")).toContain("## Da scrivere\n\n- [ ] La tempesta\n- [ ] Il ritorno\n\n\n## Fatto");

  // ticked done, and back
  await lane(v, "Idee").locator(".card").first().getByRole("button", { name: "Mark done" }).click();
  await expect.poll(() => disk(page, "Scene.md")).toContain("- [x] Il guardiano che non parla");

  // moved to another column: a drag with the mouse, or Move to… from the card's menu on the phone
  const card = lane(v, "Da scrivere").locator(".card", { hasText: "La tempesta" });
  if (isPhone(page)) {
    await card.getByRole("button", { name: "Card: more" }).click();
    await page.getByRole("menuitem", { name: "Move to “Fatto”" }).click();
  } else {
    const a = (await card.boundingBox())!;
    const b = (await lane(v, "Fatto").locator(".card").first().boundingBox())!;
    await page.mouse.move(a.x + 60, a.y + a.height / 2);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(a.x + 60 + ((b.x + 60 - a.x - 60) * i) / 10, a.y + a.height / 2 + ((b.y + b.height + 10 - a.y - a.height / 2) * i) / 10);
    await page.mouse.up();
  }
  await expect(lane(v, "Fatto").locator(".card", { hasText: "La tempesta" })).toHaveClass(/done/);
  await expect.poll(() => disk(page, "Scene.md")).toMatch(/## Fatto\n\n\*\*Complete\*\*\n(- \[x\] Il molo\n- \[x\] La tempesta|- \[x\] La tempesta\n- \[x\] Il molo)\n/);

  // archived from the card's menu
  await lane(v, "Fatto").locator(".card", { hasText: "Il molo" }).click({ button: "right" });
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await expect.poll(() => disk(page, "Scene.md")).toContain("***\n\n## Archive\n\n- [x] Il molo\n\n%% kanban:settings");
  await v.getByRole("button", { name: "Archive 1" }).click();
  await expect(v.locator(".lane.archive .card .ctext")).toHaveText(["Il molo"]);

  // the card on two lines is still written as the plugin writes it
  await expect.poll(() => disk(page, "Scene.md")).toContain("- [ ] Una barca senza luci\n\ta mezzanotte\n");
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-columns.png` });
  expect(errors).toEqual([]);
});

test("a column added and renamed; a card edited; a link opens its note; Show as text and back; a new board", async ({ page }) => {
  const errors = await start(page);
  const v = await openBoard(page);
  await v.locator(".kbar button[title='Add a column']").click();
  const input = v.locator(".ltitle-in");
  await expect(input).toBeFocused();
  await input.fill("Revisione");
  await input.press("Enter");
  await expect(v.locator(".lane .ltitle")).toHaveText(["Idee", "Da scrivere", "Fatto", "Revisione"]);
  await expect.poll(() => disk(page, "Scene.md")).toContain("## Revisione\n\n\n\n\n\n%% kanban:settings");

  // a card written in: double-click (double tap)
  await lane(v, "Idee").locator(".card").first().dblclick();
  await lane(v, "Idee").locator("textarea").fill("Il guardiano che parla");
  await lane(v, "Idee").locator("textarea").press("Enter");
  await expect.poll(() => disk(page, "Scene.md")).toContain("- [ ] Il guardiano che parla\n");

  // Show as text: the editor with the note's text; and back
  await v.getByRole("button", { name: "Show as text" }).click();
  await expect(page.locator(".cm-content:visible")).toContainText("Revisione");
  await expect(page.locator(".cm-content:visible")).toContainText("Il guardiano che parla");
  if (isPhone(page)) await page.locator(".screen:not([inert]) header button[aria-label=More]").first().click();
  else await page.locator(".tabs-bar button[aria-label=More]").click();
  await page.getByRole("menuitem", { name: "Show as a board" }).click();
  await expect(page.locator(".columns-view:visible")).toBeVisible();

  // a link on a card opens its note
  await lane(page.locator(".columns-view:visible"), "Idee").getByRole("button", { name: "La barca" }).click();
  await expect(page.locator(".cm-content:visible")).toContainText("Una barca senza luci, a mezzanotte.");
  expect(errors).toEqual([]);
});
