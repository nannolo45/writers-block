// Looks (0.20.0): Classic, Fiume, Rivista and Studio Pop, chosen in Settings › Look, each with its own settings kept
// per look on this device. A look only changes how the app looks: the root's data attributes and the accent.
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const root = (page: Page, attr: string) => page.evaluate((a) => document.documentElement.getAttribute(a), attr);

test("a look from Settings, its own settings kept per look, and back to Classic", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbCommands);
  await page.evaluate(() => (window as any).wbCommands.run("app.settings"));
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

test("fonts: one list in Settings › Look › Text, each name in its own font, the choice used for notes", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbCommands);
  await page.evaluate(() => (window as any).wbCommands.run("app.settings"));
  const fonts = page.getByRole("radiogroup", { name: "Writing font" });
  const editorFont = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--editor-font"));
  // Classic: Literata first, the same ten fonts as every look
  await expect(fonts.getByRole("radio")).toHaveCount(10);
  await expect(fonts.getByRole("radio", { name: "Jost" })).toHaveCSS("font-family", /Jost/);
  await fonts.getByRole("radio", { name: "Jost" }).click();
  expect(await editorFont()).toContain("Jost");
  await expect(page.locator(".settings .sample p")).toHaveCSS("font-family", /Jost/);
  // Fiume starts on its own (Manrope), and keeps its own choice
  await page.getByRole("radiogroup", { name: "Look" }).getByRole("radio", { name: /Fiume/ }).click();
  expect(await editorFont()).toContain("Manrope");
  await fonts.getByRole("radio", { name: "Mono" }).click();
  expect(await editorFont()).toContain("monospace");
  await page.getByRole("radiogroup", { name: "Look" }).getByRole("radio", { name: /Classic/ }).click();
  expect(await editorFont()).toContain("Jost");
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
