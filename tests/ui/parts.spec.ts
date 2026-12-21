import { openSettingsAnywhere } from "./more";
// 0.37.0 (his ask): Settings › General › Parts names each part of the app on pictures of it, and the app uses those
// names everywhere (kit/parts.ts, docs/NAMES.md).
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;

test("Parts of the app: pictures with numbered parts, a tap marks one, both devices", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbSettings);
  await openSettingsAnywhere(page);
  await page.locator('.seccard[data-id="general"]').click();
  await page.locator(".stab", { hasText: /^Parts$/ }).click();
  const sec = page.locator("#set-parts");
  await expect(sec).toBeVisible();
  // this device's pictures first: the laptop's one, or the phone's three
  await expect(sec.locator(".pic")).toHaveCount(isPhone(page) ? 3 : 1);
  for (const img of await sec.locator(".pic img").all()) await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  // every part in the list has its number on a picture
  const nums = await sec.locator(".names .num").allTextContents();
  const spots = new Set(await sec.locator(".pic .spot").allTextContents());
  expect(nums.length).toBeGreaterThan(9);
  for (const n of nums) expect(spots.has(n)).toBe(true);
  await expect(sec.locator(".names")).toContainText(isPhone(page) ? "Screen row" : "Top bar");
  // a name marks its number
  await sec.locator(".names .name", { hasText: "Status line" }).click();
  const n = (await sec.locator(".names .name.on .num").textContent())!;
  await expect(sec.locator(".pic .spot.on").first()).toHaveText(n);
  // the other device
  await sec.getByRole("button", { name: isPhone(page) ? "Laptop" : "Phone", exact: true }).click();
  await expect(sec.locator(".pic")).toHaveCount(isPhone(page) ? 1 : 3);
  // a picture opens larger, Esc closes it
  await sec.locator(".pic .open").first().click({ position: { x: 8, y: 8 } });
  await expect(page.locator(".bigpic")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".bigpic")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("the app uses the parts' names: no old names in labels and hints", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbSettings);
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
  await expect(page.locator(".files:visible [data-all] .vtn").first()).toHaveText("Folders");
  const words = await page.evaluate(() =>
    [...document.querySelectorAll("[aria-label], [title]")].map((e) => `${e.getAttribute("aria-label") ?? ""} ${e.getAttribute("title") ?? ""}`).join("\n") + document.body.innerText,
  );
  for (const old of [/file list/i, /right column/i, /the panel\b/i, /Note header/, /Above the keyboard/]) expect(words).not.toMatch(old);
  await expect(page.locator("button[title='More menu']:visible, .appbtn:visible").first()).toBeVisible();
});
