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
  // 0.47.0: the phone's W menu is short; every other command is in "Every command…" (the command search)
  const every = page.locator(".menu").last().getByRole("menuitem", { name: "Every command…" });
  if (await every.count()) {
    await every.click();
    await page.getByRole("textbox", { name: "Type a command" }).fill(typeof name === "string" ? name.replace(/…$/, "") : name.source.replace(/[\^$\\]/g, ""));
    return page.getByRole("option", { name }).first().click();
  }
  throw new Error(`Not in the menu: ${name}`);
}

/** Opens a part of Settings (open already): since 0.24 five sections, each a page with tabs; "id" is a tab's (its
 *  panel is #set-<id>): look, text, writing, language, goals, versions, tags, files, views, works, links, buttons,
 *  shortcuts, sync, general, screens (0.27: General first; File Organizer under Look). */
const SECTION: Record<string, [string, string]> = {
  general: ["general", "App"], language: ["general", "Language"],
  look: ["look", "Look"], text: ["look", "Look"], tags: ["look", "Tags"], files: ["look", "File Organizer"],
  writing: ["writing", "Editor"], goals: ["writing", "Goals"], versions: ["writing", "Versions"], history: ["writing", "Versions"],
  views: ["works", "Views"], works: ["works", "Works"], links: ["works", "Links"],
  buttons: ["keys", "Buttons"], screens: ["keys", "Screens"], shortcuts: ["keys", "Shortcuts"],
  sync: ["vault", "Sync"], about: ["about", "About"],
};
export async function openSection(page: Page, id: string) {
  const panel = page.locator(`#set-${id === "history" ? "versions" : id}`);
  if ((await panel.count()) && id !== "text" && id !== "look") return;
  const [sec, tab] = SECTION[id];
  if (!(await page.locator(`.seccard[data-id="${sec}"]`).count())) {
    const back = page.getByRole("button", { name: "All settings" });
    if (await back.count()) await back.click();
  }
  if (await page.locator(`.seccard[data-id="${sec}"]`).count()) await page.locator(`.seccard[data-id="${sec}"]`).click();
  const t = page.locator(".stab", { hasText: new RegExp(`^${tab}$`) });
  if (await t.count()) await t.click();
  await panel.waitFor();
  // 0.33.0: Text and size is a folding section of the Look screen
  if (id === "text" && (await panel.getAttribute("open")) === null) await panel.locator("summary").first().click();
  if (id === "look") {
    const colours = page.locator("#set-look details.csec", { has: page.locator("summary", { hasText: /^\s*Colours/ }) });
    if ((await colours.getAttribute("open")) === null) await colours.locator("summary").click();
  }
}

/** Opens a view of Files by name (0.26): on the phone from the big view button's sheet, or All views; on the laptop
 *  from the switcher (Ctrl+G). The first view (Folders, 0.37.0 on both) is not in the laptop's
 *  switcher: its × leaves the view. */
export async function openView(page: Page, name: string) {
  const files = page.locator(".files:visible").first();
  if (await files.locator(".vopen").count()) {
    if (name === "Files" || name === "Library") name = "Folders";
    await files.locator(".vbar .vopen").click();
    const row = page.locator(".vsheet .vrow", { hasText: new RegExp(`^\\s*${name}\\s*$`) });
    if (await row.count()) return row.first().click();
    await page.locator(".vsheet .vallrow").click();
    return page.locator(".allv .vpick", { hasText: new RegExp(`^\\s*${name}\\s*$`) }).first().click();
  }
  if (name === "Library" || name === "Files" || name === "Folders") {
    const out = files.locator(".vout");
    if (await out.count()) await out.click();
    return;
  }
  await files.locator(".vswb").click();
  await page.locator(".vsw-pop .vsw-row", { hasText: new RegExp(`^\\s*${name}`) }).first().click();
}

/** Every view of Files in order (0.26: his order; on the phone the first few are a tap away). */
export async function viewNames(page: Page): Promise<string[]> {
  return ((await page.locator(".files:visible [data-all]").first().getAttribute("data-all")) ?? "").split("|");
}

/** Opens Settings: the laptop's ⚙, or the phone's W menu › Settings (0.47.0). */
export async function openSettingsAnywhere(page: Page) {
  const w = page.locator(".strip .send .appbtn");
  if (await w.isVisible()) {
    await w.click();
    await page.locator(".menu").last().getByRole("menuitem", { name: "Settings" }).click();
  } else await page.getByRole("button", { name: "Settings" }).first().click();
}
