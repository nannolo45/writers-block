// 0.41.0 (his ask): the first setup (look, vault, ready) and the tour of the app after it (views/Setup.svelte,
// kit/Tour.svelte). `?setup` shows the first setup in the browser, over the demo vault.
import { expect, test } from "@playwright/test";

test("First setup: a look, the vault, then the tour walks every stop and ends", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/?setup");
  await expect(page.locator(".setup h1")).toHaveText("Writer’s Block");
  // 1. the look changes at once
  await page.locator(".lookrow", { hasText: "Pagina" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-look", "pagina");
  await page.locator(".shades button", { hasText: "Dark" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  // 2. the vault
  await expect(page.locator(".setup h2")).toHaveText("Where your writing lives");
  await page.locator(".opt").first().click();
  // 3. ready: the tour
  await expect(page.locator(".setup h2")).toHaveText("You are ready");
  await page.getByRole("button", { name: /Show me around/ }).click();
  const card = page.locator(".tcard");
  await expect(card).toBeVisible();
  const total = Number((await card.locator(".tcount").textContent())!.split(" of ")[1]);
  expect(total).toBeGreaterThan(8);
  for (let i = 1; i < total; i++) {
    await expect(card.locator(".tcount")).toHaveText(`${i} of ${total}`);
    if (i > 1) await expect(page.locator(".thole")).toBeVisible(); // each part is lit
    await card.locator(".tnext").click();
  }
  await expect(card.locator(".tnext")).toHaveText(/^Done/);
  await card.locator(".tnext").click();
  await expect(card).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).wbSettings.tourSeen)).toBe(true);
  expect(errors).toEqual([]);
});

test("The tour again from the More menu; its buttons stay put; → ← and Esc", async ({ page }) => {
  await page.goto("/");
  await page.waitForFunction(() => (window as any).wbSettings);
  await page.evaluate(() => (window as any).wbCommands.run("app.tour"));
  const card = page.locator(".tcard");
  await expect(card).toBeVisible();
  const at = async () => (await card.locator(".tnext").boundingBox())!;
  const first = await at();
  // 0.44.1 (his note): the keys, and Next in the same place on every stop
  for (let i = 2; i <= 5; i++) {
    await page.keyboard.press("ArrowRight");
    await expect(card.locator(".tcount")).toHaveText(new RegExp(`^${i} of`));
    await page.waitForTimeout(450);
    const b = await at();
    expect(Math.abs(b.x - first.x) + Math.abs(b.y - first.y)).toBeLessThan(1);
  }
  await page.keyboard.press("ArrowLeft");
  await expect(card.locator(".tcount")).toHaveText(/^4 of/);
  await page.keyboard.press("Escape");
  await expect(page.locator(".tcard")).toHaveCount(0);
});
