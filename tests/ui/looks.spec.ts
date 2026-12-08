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
  await expect(looks.getByRole("radio")).toHaveCount(4);

  await looks.getByRole("radio", { name: /Studio Pop/ }).click();
  expect(await root(page, "data-look")).toBe("pop");
  expect(await root(page, "data-lk-bg")).toBe("lilac");
  await page.getByRole("button", { name: "Mint" }).click();
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  expect(await root(page, "data-lk-bg")).toBe("mint");
  expect(await root(page, "data-dark")).toBe("");
  await page.getByRole("button", { name: "Accent #00a88f" }).click();
  expect(await page.evaluate(() => document.documentElement.style.getPropertyValue("--accent"))).toBe("#00a88f");
  if (isPhone(page)) expect(await root(page, "data-lk-nav")).toBe("icons");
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
  await openSection(page, "look");
  const v = (name: string) => page.evaluate((n) => getComputedStyle(document.documentElement).getPropertyValue(n), name);
  const group = (name: string) => page.getByRole("radiogroup", { name });
  for (const g of ["Your writing", "Titles and headings", "Menus and lists"]) await expect(group(g).getByRole("radio")).toHaveCount(10);
  await expect(group("Your writing").getByRole("radio", { name: "Jost" })).toHaveCSS("font-family", /Jost/);
  // Classic
  await group("Your writing").getByRole("radio", { name: "Jost" }).click();
  expect(await v("--editor-font")).toContain("Jost");
  await expect(page.locator(".settings .sample p")).toHaveCSS("font-family", /Jost/);
  await group("Titles and headings").getByRole("radio", { name: "Playfair Display" }).click();
  expect(await v("--title-font")).toContain("Playfair");
  await group("Menus and lists").getByRole("radio", { name: "DM Sans" }).click();
  expect(await v("--font")).toContain("DM Sans");
  await expect(page.locator("body")).toHaveCSS("font-family", /DM Sans/);
  // Fiume starts on its own (Manrope for all three), and keeps its own choice
  await page.getByRole("radiogroup", { name: "Look" }).getByRole("radio", { name: /Fiume/ }).click();
  expect(await v("--editor-font")).toContain("Manrope");
  expect(await v("--font")).toContain("Manrope");
  await group("Your writing").getByRole("radio", { name: "Mono" }).click();
  expect(await v("--editor-font")).toContain("monospace");
  await page.getByRole("radiogroup", { name: "Look" }).getByRole("radio", { name: /Classic/ }).click();
  expect(await v("--editor-font")).toContain("Jost");
  expect(await v("--title-font")).toContain("Playfair");
});

test("Settings: a card per section, each opening as its own page; Back returns to the list", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbCommands);
  await page.evaluate(() => (window as any).wbCommands.run("app.settings"));
  await expect(page.locator(".seccard")).toHaveCount(11);
  await expect(page.locator("details.section[open]")).toHaveCount(0);
  await page.locator(".seccard", { hasText: "Writing" }).click();
  await expect(page.locator("#set-writing")).toBeVisible();
  await expect(page.locator(".seccard")).toHaveCount(0);
  await page.goBack();
  await expect(page.locator(".seccard")).toHaveCount(11);
  await expect(page.locator(".settings")).toBeVisible();
});

test("the phone's screen names at the bottom step aside while typing", async ({ page }) => {
  test.skip(page.viewportSize()!.width > 500, "phone only");
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbSettings);
  await page.evaluate(() => Object.assign((window as any).wbSettings, { look: "pop", lookPrefs: {} }));
  const names = page.locator(".strip .names");
  await expect(names).toBeVisible();
  const bar = await names.boundingBox();
  expect(bar!.y).toBeGreaterThan(600); // at the bottom
  await expect(page.locator(".strip .nico svg").first()).toBeVisible();
  // the keyboard: an editable thing has focus and the screen gets shorter
  await page.locator(".strip .names .name", { hasText: /^Note$/ }).click();
  await page.evaluate(() => {
    const el = document.createElement("textarea");
    document.body.appendChild(el);
    el.focus();
  });
  await page.setViewportSize({ width: 390, height: 500 });
  await expect(page.locator(".strip.typing")).toHaveCount(1);
  await expect(names).toBeHidden();
});
