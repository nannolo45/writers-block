// Phase 6: notes side by side (Notes tiling rebuilt; Tiles on the phone). A note opened beside the main one, typed in
// and saved; side by side, stacked or a grid; scrolling linked; a tile made the main note; folded, moved, closed; the
// tiles saved as a layout and opened again; a folder tiled. Against the demo vault in memory (host.ts).
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const row = (page: Page, name: string) => page.locator(".files .item:not(.pinned)").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();
const LONG = Array.from({ length: 120 }, (_, i) => `Paragrafo ${i + 1}: il guardiano guarda il mare e conta le onde una per una.`).join("\n\n");

async function toFiles(page: Page) {
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
}
async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".library")).toBeVisible();
  await page.evaluate(async (t) => {
    await (window as any).wbVault.write("Lungo A.md", t);
    await (window as any).wbVault.write("Lungo B.md", t.replace(/guardiano/g, "pescatore"));
  }, LONG);
  await page.waitForTimeout(300);
  await toFiles(page);
  await row(page, "Lungo A").click();
  await expect(page.locator(".cm-content").first()).toContainText("Paragrafo 1:");
  if (isPhone(page)) {
    await toFiles(page);
  }
  return errors;
}

test("a note beside the main one: typed in and saved, layouts, linked scrolling, made the main note, folded, closed", async ({ page }) => {
  const errors = await start(page);
  // Files › Open beside
  await row(page, "Lungo B").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Open beside" }).click();
  if (isPhone(page)) await still(page);
  const tile = page.locator(".tile[data-path='Lungo B.md']");
  await expect(tile.locator(".cm-content")).toContainText("pescatore");
  await expect(page.locator(".tiled.on")).toHaveClass(isPhone(page) ? /rows/ : /columns/);
  // typing in the tile saves the note
  await tile.locator(".cm-content").click();
  await page.keyboard.press("Control+Home");
  await page.keyboard.type("Nuovo inizio. ");
  await expect.poll(() => disk(page, "Lungo B.md"), { timeout: 5000 }).toMatch(/^Nuovo inizio\. Paragrafo 1/);
  // the main note is still the one the panels and the status line follow
  await expect(page.locator(".mainpane .cm-content")).toContainText("guardiano");

  if (!isPhone(page)) {
    // stacked, then a grid
    await page.getByRole("button", { name: "Stacked" }).click();
    await expect(page.locator(".tiled.on")).toHaveClass(/rows/);
    await page.getByRole("button", { name: "Grid" }).click();
    await expect(page.locator(".tiled.on")).toHaveClass(/grid/);
    await page.getByRole("button", { name: "Side by side" }).click();
    const boxes = await Promise.all([page.locator(".mainpane").boundingBox(), tile.boundingBox()]);
    expect(boxes[1]!.x).toBeGreaterThan(boxes[0]!.x + 200);
  }

  // scrolling linked: the tile follows the main note
  await page.getByRole("button", { name: "Link the scrolling of all tiles" }).click();
  await expect(tile).toHaveClass(/linked/);
  await page.locator(".mainpane .scroll").evaluate((el) => (el.scrollTop = (el.scrollHeight - el.clientHeight) / 2));
  await expect.poll(() => tile.locator(".scroll").evaluate((el) => Math.round((el.scrollTop / (el.scrollHeight - el.clientHeight)) * 10))).toBe(5);
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-tiles.png` });

  // the tile becomes the main note; the main note takes its place
  await tile.getByRole("button", { name: "Tile menu" }).click();
  await page.getByRole("menuitem", { name: "Make it the main note" }).click();
  await expect(page.locator(".mainpane .cm-content")).toContainText("pescatore");
  const swapped = page.locator(".tile[data-path='Lungo A.md']");
  await expect(swapped.locator(".cm-content")).toContainText("guardiano");
  // folded and unfolded
  await swapped.getByRole("button", { name: "Fold" }).click();
  await expect(swapped).toHaveClass(/folded/);
  await swapped.getByRole("button", { name: /Unfold/ }).click();
  await expect(swapped.locator(".cm-content")).toContainText("guardiano");
  // saved as a layout, closed, opened again
  await page.getByRole("button", { name: "Tiles menu" }).click();
  await page.getByRole("menuitem", { name: "Save the tiles as a layout…" }).click();
  await page.getByRole("textbox", { name: "Name of the layout" }).fill("Confronto");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await swapped.getByRole("button", { name: "Close this tile" }).click();
  await expect(page.locator(".tiled.on")).toHaveCount(0);
  await expect(page.locator(".mainpane .tbar")).toHaveCount(0);
  await page.evaluate(() => (window as any).wbCommands.run("view.tilesOpenLayout"));
  await page.getByRole("menuitem", { name: "Confronto" }).click();
  await expect(page.locator(".mainpane .cm-content")).toContainText("pescatore");
  await expect(page.locator(".tile[data-path='Lungo A.md'] .cm-content")).toContainText("guardiano");
  expect(errors).toEqual([]);
});

test("a folder tiled from Files, every note in it beside the main one; a tile closed when its note is deleted", async ({ page }) => {
  const errors = await start(page);
  const r = row(page, "Racconti");
  if ((await r.getAttribute("aria-expanded")) !== "true") await r.click();
  await row(page, "Il faro").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Tile its notes" }).click();
  if (isPhone(page)) await still(page);
  await expect(page.locator(".tile[data-path]")).toHaveCount(2);
  await expect(page.locator(".tile[data-path='Racconti/Il faro/Appunti.md'] .cm-content")).toContainText("troppo calmo");
  await page.evaluate(() => (window as any).wbVault.trash("Racconti/Il faro/Appunti.md"));
  await expect(page.locator(".tile[data-path]")).toHaveCount(1);
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-tiles-folder.png` });
  expect(errors).toEqual([]);
});
