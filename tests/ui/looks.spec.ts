// Looks (0.20.0): Classic, Fiume, Rivista and Studio Pop, chosen in Settings › Look, each with its own settings kept
// per look on this device. A look only changes how the app looks: the root's data attributes and the accent.
import { expect, test, type Page } from "@playwright/test";
import { openSection } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const root = (page: Page, attr: string) => page.evaluate((a) => document.documentElement.getAttribute(a), attr);

test("a look from Settings, its own settings kept per look, and back to Classic", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbCommands);
  await page.evaluate(() => (window as any).wbCommands.run("app.settings"));
  await openSection(page, "look");
  const looks = page.getByRole("radiogroup", { name: "Look" });
  await expect(looks.getByRole("radio")).toHaveCount(5);

  await looks.getByRole("radio", { name: /Studio Pop/ }).click();
  expect(await root(page, "data-look")).toBe("pop");
  expect(await root(page, "data-lk-bg")).toBe("lilac");
  await page.locator("details.more > summary", { hasText: /More of/ }).click(); // 0.26.3: a look's rarer settings under More
  await page.getByRole("button", { name: "Mint" }).click();
  await page.locator("details.csec > summary", { hasText: /Colours/ }).click(); // 0.33.0: one section open at a time
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  expect(await root(page, "data-lk-bg")).toBe("mint");
  expect(await root(page, "data-dark")).toBe("");
  await page.getByRole("button", { name: "Accent #00a88f" }).click();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--accent"))).toBe("#00a88f");
  if (isPhone(page)) expect(await root(page, "data-lk-nav")).toBe("top");
  else expect(await root(page, "data-lk-panels")).toBe("float");

  // Another look starts from its own settings; coming back finds Pop's as they were left.
  await looks.getByRole("radio", { name: /Rivista/ }).click();
  expect(await root(page, "data-look")).toBe("rivista");
  expect(await root(page, "data-dark")).toBeNull();
  expect(await root(page, "data-lk-bg")).toBeNull();
  await looks.getByRole("radio", { name: /Studio Pop/ }).click();
  expect(await root(page, "data-lk-bg")).toBe("mint");
  await page.getByRole("button", { name: /Back to Studio Pop's own settings/ }).click();
  expect(await root(page, "data-lk-bg")).toBe("lilac");

  await looks.getByRole("radio", { name: /Classic/ }).click();
  expect(await root(page, "data-look")).toBeNull();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--accent"))).toBe("");
  expect(errors).toEqual([]);
});

test("fonts: three, each saying where it shows, each name in its own font, each changeable in every look", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbCommands);
  await page.evaluate(() => (window as any).wbCommands.run("app.settings"));
  await openSection(page, "text");
  const v = (name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n), name);
  const group = (name: string) => page.getByRole("radiogroup", { name, exact: true });
  // each a row saying where it shows; a tap opens its fonts (0.24)
  const open = (name: string) => page.locator(".fontrow", { hasText: name }).click();
  for (const g of ["Your writing", "Titles and headings", "Menus and lists"]) {
    await open(g);
    await expect(group(g).getByRole("radio")).toHaveCount(12);
  }
  await open("Your writing");
  await expect(group("Your writing").getByRole("radio", { name: "Jost" })).toHaveCSS("font-family", /Jost/);
  // Classic
  await group("Your writing").getByRole("radio", { name: "Jost" }).click();
  expect(await v("--editor-font")).toContain("Jost");
  await expect(page.locator(".settings .sample p")).toHaveCSS("font-family", /Jost/);
  await open("Titles and headings");
  await group("Titles and headings").getByRole("radio", { name: "Playfair Display" }).click();
  expect(await v("--title-font")).toContain("Playfair");
  await open("Menus and lists");
  await group("Menus and lists").getByRole("radio", { name: "DM Sans" }).click();
  expect(await v("--font")).toContain("DM Sans");
  await expect(page.locator("body")).toHaveCSS("font-family", /DM Sans/);
  // Fiume starts on its own (Manrope for all three), and keeps its own choice
  await openSection(page, "look");
  await page.getByRole("radiogroup", { name: "Look" }).getByRole("radio", { name: /Fiume/ }).click();
  expect(await v("--editor-font")).toContain("Manrope");
  await openSection(page, "text");
  await open("Your writing");
  expect(await v("--font")).toContain("Manrope");
  await group("Your writing").getByRole("radio", { name: "Mono" }).click();
  expect(await v("--editor-font")).toContain("monospace");
  await openSection(page, "look");
  await page.getByRole("radiogroup", { name: "Look" }).getByRole("radio", { name: /Classic/ }).click();
  expect(await v("--editor-font")).toContain("Jost");
  expect(await v("--title-font")).toContain("Playfair");
});

test("Settings: six sections (0.27: General first), each its own page with tabs; Back returns to the list", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbCommands);
  await page.evaluate(() => (window as any).wbCommands.run("app.settings"));
  await expect(page.locator(".seccard")).toHaveCount(6);
  await page.locator(".seccard", { hasText: "General" }).click();
  await expect(page.locator("#set-general")).toBeVisible();
  await expect(page.locator(".seccard")).toHaveCount(0);
  // tabs, not one long page
  await page.getByRole("tab", { name: "Language" }).click();
  await expect(page.locator("#set-language")).toBeVisible();
  await expect(page.locator("#set-general")).toHaveCount(0);
  await page.goBack();
  await expect(page.locator(".seccard")).toHaveCount(6);
  await expect(page.locator(".settings")).toBeVisible();
});

test("phone (0.24): the screen names on top in every look, the views of Files in a bar at the bottom", async ({ page }) => {
  test.skip(page.viewportSize()!.width > 500, "phone only");
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbSettings);
  for (const look of ["classic", "fiume", "rivista", "pop", "lettera"]) {
    await page.evaluate((l) => Object.assign((window as any).wbSettings, { look: l, lookPrefs: {} }), look);
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    const names = await page.locator(".strip .names").boundingBox();
    expect(names!.y).toBeLessThan(100); // on top
    const views = page.locator("[data-screen=files] .files .vbar");
    await expect(views).toBeVisible();
    const box = await views.boundingBox();
    expect(box!.y + box!.height).toBeGreaterThan(780); // at the bottom
    await expect(views.locator(".vt.on .vtl")).toHaveText("Folders"); // 0.29.3: the views side by side, the open one marked
  }
});

test("0.29.3: Settings has a search bar; a result opens its page and tab and marks the setting", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbCommands);
  await page.evaluate(() => (window as any).wbCommands.run("app.settings"));
  const find = page.getByRole("searchbox", { name: "Search settings" });
  await find.fill("spell");
  await expect(page.locator(".sfound .sfrow").first()).toContainText("Spelling");
  await expect(page.locator(".sfound .sfrow").first()).toContainText("General › Language");
  await find.fill("bars");
  await page.locator(".sfound .sfrow").filter({ has: page.locator(".wbt", { hasText: /^Bars$/ }) }).click();
  await expect(page.locator("#set-look")).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Bars" })).toBeVisible();
  // 0.29.3: one layout for every bar at the bottom, switched here
  await page.getByRole("radiogroup", { name: "Bars" }).getByRole("radio", { name: "One at a time" }).click();
  expect(await page.evaluate(() => (window as any).wbSettings.barLayout)).toBe("one");
  expect(errors).toEqual([]);
});
