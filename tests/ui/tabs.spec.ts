// 0.44.0 (his ask: several notes open at once, as tabs, like Obsidian or Firefox). Phone: the number of note tabs in
// the note's Header opens the Note tabs list (show, close with × or a swipe, hold and drag, New tab, Close the
// others, Reopen). Laptop: a tab's menu (right click), drag to move, Reopen the closed tab (Ctrl+Alt+Shift+T).
// Both: Settings › General › "Notes open in a new tab".
import { expect, test, type Page } from "@playwright/test";
import { openSection } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const row = (page: Page, name: string, kind: ".folder" | ":not(.folder)" | "" = "") =>
  page.locator(".files .item").filter({ has: page.locator(`.name${kind}`, { hasText: new RegExp(`^${name}$`) }) }).first();
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
const sheet = (page: Page) => page.getByRole("dialog", { name: "Note tabs" });

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
  return errors;
}
async function toFiles(page: Page) {
  if (!isPhone(page)) return;
  await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
  await still(page);
}
async function open(page: Page, ...names: string[]) {
  const note = names.pop()!;
  for (const n of names) if (!(await row(page, note, ":not(.folder)").isVisible())) await row(page, n, ".folder").click();
  await row(page, note, ":not(.folder)").click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
}
/** A new tab (the phone's New tab, the laptop's +): its choices (0.45.0), then Open a note… and the Switcher. */
async function newTab(page: Page, name: string) {
  await page.locator(".ntab").getByRole("menuitem", { name: /Open a note/ }).click();
  const input = page.getByPlaceholder(/Open in a new tab/);
  await input.fill(name);
  await expect(page.locator(".wbres").first()).toContainText(name);
  await input.press("Enter");
  await expect(input).toHaveCount(0);
  await still(page);
}

test("phone: the note tabs, from the number in the Header", async ({ page }) => {
  test.skip(!isPhone(page), "phone");
  const errors = await start(page);
  await open(page, "Idee");
  const count = page.locator(".onehead .tabcount");
  await expect(count).toHaveText("1");
  await count.click();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).locator(".trow")).toHaveCount(1);
  await sheet(page).getByRole("button", { name: "New tab" }).click();
  await newTab(page, "Capitolo 1");
  await expect(count).toHaveText("2");

  // a third from Files, with its menu (long press › Open in a new tab)
  await toFiles(page);
  if (!(await row(page, "Capitolo 2", ":not(.folder)").isVisible())) await row(page, "Romanzo", ".folder").click();
  await row(page, "Capitolo 2", ":not(.folder)").click({ button: "right" });
  await page.locator(".menu").getByRole("menuitem", { name: "Open in a new tab" }).click();
  await still(page);
  await expect(count).toHaveText("3");
  await count.click();
  const rows = sheet(page).locator(".trow");
  await expect(rows).toHaveCount(3);
  await expect(sheet(page).locator(".trow.on")).toContainText("Capitolo 2");
  await shot(page, "tabs-sheet");

  // tap shows it; the sheet closes
  await rows.filter({ hasText: "Idee" }).click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page.locator(".cm-content")).toContainText("Un'idea al giorno.");

  // × closes one; Reopen brings it back
  await count.click();
  await rows.filter({ hasText: "Capitolo 1" }).getByRole("button", { name: /Close/ }).click();
  await expect(rows).toHaveCount(2);
  await sheet(page).getByRole("button", { name: "Reopen" }).click();
  await expect(count).toHaveText("3");

  // a swipe to the left closes one
  await count.click();
  const r = await rows.filter({ hasText: "Capitolo 2" }).boundingBox();
  await page.mouse.move(r!.x + r!.width - 60, r!.y + r!.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(r!.x + r!.width - 60 - i * 30, r!.y + r!.height / 2);
  await page.mouse.up();
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "Capitolo 2" })).toHaveCount(0);

  // the button closes what it opened (his rule)
  await page.keyboard.press("Escape");
  await expect(sheet(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  await page.reload();
  await page.locator(".strip .names .name", { hasText: /^Note$/ }).click();
  await still(page);
  await expect(count).toHaveText("2");
  expect(errors).toEqual([]);
});

test("laptop: a tab's menu, drag to move, reopen the closed tab", async ({ page }) => {
  test.skip(isPhone(page), "laptop");
  const errors = await start(page);
  await open(page, "Idee");
  await row(page, "Romanzo", ".folder").click();
  await row(page, "Capitolo 1", ":not(.folder)").click({ modifiers: ["ControlOrMeta"] });
  await row(page, "Capitolo 2", ":not(.folder)").click({ modifiers: ["ControlOrMeta"] });
  const tabs = page.locator(".tabs .tab");
  await expect(tabs).toHaveText([/Idee/, /Capitolo 1/, /Capitolo 2/]);

  // drag Capitolo 2 before Idee
  const a = await tabs.nth(2).boundingBox();
  const b = await tabs.nth(0).boundingBox();
  await page.mouse.move(a!.x + 30, a!.y + a!.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(a!.x + 30 + ((b!.x + 10 - a!.x - 30) * i) / 10, a!.y + a!.height / 2);
  await page.mouse.up();
  await expect(tabs).toHaveText([/Capitolo 2/, /Idee/, /Capitolo 1/]);

  // right click › Close the other tabs, then Reopen the closed tab (key)
  await tabs.filter({ hasText: "Idee" }).click({ button: "right" });
  await page.locator(".menu").getByRole("menuitem", { name: "Close the other tabs" }).click();
  await expect(tabs).toHaveCount(1);
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+Alt+Shift+T");
  await expect(tabs).toHaveCount(2);

  // All note tabs: the list, also on the laptop
  await tabs.first().click({ button: "right" });
  await page.locator(".menu").getByRole("menuitem", { name: "All note tabs…" }).click();
  await expect(sheet(page).locator(".trow")).toHaveCount(2);
  await shot(page, "tabs-list");
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});

test("Notes open in a new tab (Settings › General)", async ({ page }) => {
  const errors = await start(page);
  await open(page, "Idee");
  await page.getByRole("button", { name: "Settings" }).first().click();
  await openSection(page, "general");
  await page.locator("#set-general").getByText("Notes open in a new tab").click();
  await page.waitForTimeout(300);
  await page.goto("/");
  await toFiles(page);
  await open(page, "Romanzo", "Capitolo 1");
  if (isPhone(page)) await expect(page.locator(".onehead .tabcount")).toHaveText("2");
  else await expect(page.locator(".tabs .tab")).toHaveCount(2);
  expect(errors).toEqual([]);
});

// 0.45.0 (his note: Obsidian's new tab is a screen of choices, and New note simply makes an empty one)
test("a new tab shows its choices; New note makes an empty note at once", async ({ page }) => {
  const errors = await start(page);
  await open(page, "Idee");
  if (isPhone(page)) {
    await page.locator(".onehead .tabcount").click();
    await sheet(page).getByRole("button", { name: "New tab" }).click();
  } else {
    await page.getByRole("button", { name: "New tab", exact: true }).click();
    await expect(page.locator("header.tabs-bar .tab.on .name")).toHaveText("New tab");
  }
  const choices = page.locator(".ntab");
  await expect(choices).toBeVisible();
  await expect(page.locator(".cm-content")).toBeHidden();
  await shot(page, "newtab");
  await choices.getByRole("menuitem", { name: "New note" }).click();
  await expect(choices).toHaveCount(0);
  await expect(page.getByLabel("Note title")).toHaveValue("Untitled");
  if (isPhone(page)) await expect(page.locator(".onehead .tabcount")).toHaveText("2");
  else await expect(page.locator("header.tabs-bar .tab")).toHaveCount(2);
  expect(errors).toEqual([]);
});

test("phone: New note in the Note tabs list, one tap", async ({ page }) => {
  test.skip(!isPhone(page), "phone");
  const errors = await start(page);
  await open(page, "Idee");
  await page.locator(".onehead .tabcount").click();
  await sheet(page).getByRole("button", { name: "New note" }).click();
  await expect(page.getByLabel("Note title")).toHaveValue("Untitled");
  await expect(page.locator(".onehead .tabcount")).toHaveText("2");
  expect(errors).toEqual([]);
});
