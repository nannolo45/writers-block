import type { Page } from "@playwright/test";

/** Chooses an item of the menu that is open: at its top, or (the ⋮ menu since 0.22) in one of its submenus,
 *  "This note ›", "View ›" and so on, each with "‹ Back" to the top. */
export async function moreItem(page: Page, name: string | RegExp) {
  const menu = page.locator(".menu").last();
  await menu.waitFor();
  const it = () => menu.getByRole("menuitem", { name });
  if (await it().count()) return it().first().click();
  const groups = (await menu.getByRole("menuitem", { name: / ›$/ }).allTextContents()).map((g) => g.trim());
  for (const g of groups) {
    await menu.getByRole("menuitem", { name: g, exact: true }).click();
    const back = page.locator(".menu").last().getByRole("menuitem", { name: "‹ Back" });
    await back.waitFor();
    if (await it().count()) return it().first().click();
    await back.click();
    await page.locator(".menu").last().getByRole("menuitem", { name: g, exact: true }).waitFor();
  }
  throw new Error(`Not in the menu: ${name}`);
}
