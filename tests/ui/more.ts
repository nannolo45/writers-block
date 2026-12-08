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

/** Opens a section of Settings (open already), each its own page since 0.23: from the list, or from another page. */
export async function openSection(page: Page, id: string) {
  const s = page.locator(`#set-${id}`);
  if ((await s.getAttribute("open")) !== null) return;
  const back = page.getByRole("button", { name: "‹ All settings" });
  if (await back.count()) {
    await back.click();
  }
  await page.locator(`.seccard[data-id="${id}"]`).click();
  await page.locator(`#set-${id}[open]`).waitFor();
}
