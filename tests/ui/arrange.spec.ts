// 0.48.0 (his pick B): Toolbar and View, one list in three shelves: On the toolbar, In the View menu, Hidden.
import { expect, test, type Page } from "@playwright/test";
import { moreItem } from "./more";

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  if ((page.viewportSize()?.width ?? 1000) < 500) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await expect(page.locator(".screen.animate")).toHaveCount(0);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
  return errors;
}
const tb = (page: Page) => page.locator(".files:visible .tbs");
const dlg = (page: Page) => page.getByRole("dialog", { name: "Toolbar and View" });
const shelf = async (page: Page) => {
  // the rows in order, each tagged with the shelf it sits under
  const out: Record<string, string> = {};
  let z = "";
  for (const r of await dlg(page).locator(".arow").all()) {
    if (await r.evaluate((e) => e.classList.contains("ahead"))) z = (await r.textContent())!.trim();
    else out[(await r.locator(".aname").textContent())!.trim()] = z;
  }
  return out;
};
async function viewMenu(page: Page) {
  await tb(page).locator(".tbtn[data-id=view]").click();
  const items = (await page.locator(".menu").last().getByRole("menuitem").allTextContents()).map((t) => t.trim());
  await page.keyboard.press("Escape");
  return items;
}

async function arrange(page: Page) {
  await tb(page).locator(".tbtn[data-id=view]").click();
  await moreItem(page, "Arrange the toolbar…");
  await expect(dlg(page)).toBeVisible();
}
/** Taps a row until it sits under `want` (a tap moves it one shelf along). */
async function tapTo(page: Page, name: string, want: string) {
  for (let i = 0; i < 4 && (await shelf(page))[name] !== want; i++) await dlg(page).getByRole("button", { name, exact: true }).click();
  expect((await shelf(page))[name]).toBe(want);
}

test("View › Arrange the toolbar…: tap moves along the shelves, the toolbar and the View menu follow", async ({ page }) => {
  const errors = await start(page);
  await arrange(page);
  const s = await shelf(page);
  expect(Object.values(s).filter((z) => z === "On the toolbar").length).toBe(await dlg(page).locator(".aprev .pbtn").count());
  expect(s["View"]).toBe("On the toolbar");
  // Sort: in the View menu, then hidden (gone from both), then on the toolbar (gone from the menu)
  await tapTo(page, "Sort", "In the View menu");
  await page.keyboard.press("Escape");
  await expect(tb(page).locator(".tbtn[data-id=sort]")).toHaveCount(0);
  expect((await viewMenu(page)).some((t) => t.startsWith("Sort…"))).toBe(true);
  await arrange(page);
  await tapTo(page, "Sort", "Hidden");
  await tapTo(page, "Select several items", "In the View menu");
  // the keyboard: Alt+↑ moves Select several up across the heading onto the toolbar
  await dlg(page).getByRole("button", { name: "Select several items" }).focus();
  for (let i = 0; i < 20 && (await shelf(page))["Select several items"] !== "On the toolbar"; i++) await page.keyboard.press("Alt+ArrowUp");
  expect((await shelf(page))["Select several items"]).toBe("On the toolbar");
  await dlg(page).getByRole("button", { name: "Done" }).click();
  await expect(tb(page).locator(".tbtn[data-id=select]")).toBeVisible();
  const items = await viewMenu(page);
  expect(items.some((t) => t.startsWith("Sort"))).toBe(false);
  expect(items.some((t) => t.startsWith("Select several"))).toBe(false);
  expect(items.some((t) => t.startsWith("Arrange the toolbar"))).toBe(true);
  await arrange(page);
  await tapTo(page, "Sort", "On the toolbar");
  await page.keyboard.press("Escape");
  await expect(tb(page).locator(".tbtn[data-id=sort]")).toBeVisible();
  expect(errors).toEqual([]);
});

test("hold the toolbar to arrange it; drag a row by its grip across a heading", async ({ page }) => {
  const errors = await start(page);
  const box = (await tb(page).locator(".tbtn[data-id=note]").boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  await page.mouse.up();
  await expect(dlg(page)).toBeVisible();
  await expect(page.locator(".files .item .name").first()).toBeVisible(); // no new note was made by the hold
  await tapTo(page, "List or grid", "Hidden");
  // drag List or grid up above the View menu heading
  const grip = dlg(page).locator('[data-aid="grid"] .grip');
  const g = (await grip.boundingBox())!;
  const head = (await dlg(page).locator(".ahead", { hasText: "In the View menu" }).boundingBox())!;
  await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(g.x + g.width / 2, g.y + g.height / 2 + ((head.y + 4 - g.y - g.height / 2) * i) / 8);
  await page.mouse.up();
  expect((await shelf(page))["List or grid"]).toBe("On the toolbar");
  await page.keyboard.press("Escape");
  await expect(tb(page).locator(".tbtn[data-id=grid]")).toBeVisible();
  expect(errors).toEqual([]);
});
