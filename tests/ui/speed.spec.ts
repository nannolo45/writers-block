// The speed pass (Phase 8, PLAN section 9): the screen's own work with a vault the size of his (2,900 notes, a
// novel of 60 chapters; `?big=2900`, app/ui/src/demo.ts), in Chromium at phone size with the processor slowed
// four times (Chrome's CPU throttling, roughly a mid-range Android phone against this machine). The browser's
// vault is in memory, so this measures the screen (the file list, the Library, the editor, search in the index's
// stand-in), not Rust's disk work, which the Rust benches and his phone measure.
//
// Each step prints its time; the test fails only past a generous ceiling (three times the phone's target), so it
// catches a step that got much slower without failing on a busy machine. Run alone:
//   npx playwright test tests/ui/speed.spec.ts --project=phone-chromium
import { expect, test, type Page } from "@playwright/test";

const SLOW = 4;
const results: [string, number, number][] = [];

/** Times a step. `target` is the phone's (PLAN 9); 0: printed only (the browser's stand-in, not the app's work). */
async function timed(name: string, target: number, fn: () => Promise<unknown>) {
  const t = Date.now();
  await fn();
  const ms = Date.now() - t;
  results.push([name, ms, target]);
  console.log(`${name.padEnd(52)} ${String(ms).padStart(6)} ms   ${target ? `(phone target ${target} ms)` : "(browser stand-in)"}`);
  if (target) expect(ms, `${name}: ${ms} ms`).toBeLessThan(target * 3);
}

const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);

test("speed with a large vault, processor slowed 4×", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium" || (page.viewportSize()?.width ?? 1000) > 500, "phone size, Chromium (CPU throttling)");
  test.setTimeout(180_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: SLOW });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));

  await timed("Opening the app on the Library (2,900 notes)", 2000, async () => {
    await page.goto("/?big=2900");
    await expect(page.locator(".library h1")).toBeVisible({ timeout: 30_000 });
  });
  expect(await page.evaluate(() => (window as any).wbVault.list().then((l: unknown[]) => l.length))).toBeGreaterThan(2900);

  await timed("The Files screen with the list drawn", 1500, async () => {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
    await expect(page.locator(".files .item").first()).toBeVisible();
  });

  await timed("A folder of 97 notes unfolded", 300, async () => {
    await page.locator(".files .item").filter({ has: page.locator(".name", { hasText: /^Cartella 0$/ }) }).first().click();
    await expect(page.locator(".files .item .name", { hasText: /^Nota 0$/ })).toBeVisible();
  });

  const box = page.locator(".files .slim input, .files input[type=search]").first();
  if (await box.count()) {
    await timed("Filtering the file list by name (Nota 123)", 150 * 2, async () => {
      await box.fill("Nota 123");
      await expect(page.locator(".files .item .name", { hasText: /^Nota 1230$/ })).toBeVisible();
    });
    await box.fill("");
  }

  await timed("Opening a chapter of the novel from Files", 2000, async () => {
    await page.locator(".files .item").filter({ has: page.locator(".name", { hasText: /^Grande romanzo$/ }) }).first().click();
    await page.locator(".files .item .name", { hasText: /^Capitolo 01$/ }).click();
    await expect(page.locator(".cm-content")).toContainText("guardiano", { timeout: 10_000 });
  });
  await still(page);

  // typing: the time from a key to the next frame drawn, measured in the page
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.evaluate(() => {
    const w = window as any;
    w.__keys = [];
    document.addEventListener(
      "keydown",
      () => {
        const t = performance.now();
        requestAnimationFrame(() => setTimeout(() => w.__keys.push(performance.now() - t), 0));
      },
      true,
    );
  });
  await page.keyboard.type(" e la notte scende piano sul porto", { delay: 60 });
  const keys: number[] = await page.evaluate(() => (window as any).__keys);
  keys.sort((a, b) => a - b);
  const median = Math.round(keys[Math.floor(keys.length / 2)]);
  const worst = Math.round(keys[keys.length - 1]);
  results.push(["A key to the letter on screen (median)", median, 16]);
  console.log(`${"A key to the letter on screen (median / worst)".padEnd(52)} ${String(median).padStart(6)} ms / ${worst} ms (target: not noticeable)`);
  expect(median).toBeLessThan(100);

  // in the app this is Rust's index (crates/index, its own benches); here the core's MemoryIndex stands in
  await timed("Search all notes (guardiano, every note matches)", 0, async () => {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
    await page.evaluate(() => (window as any).wbCommands.run("tools.findAll"));
    const input = page.locator(".find input").first();
    await input.fill("guardiano");
    await input.press("Enter");
    await expect(page.locator(".find").getByText(/Nota \d+/).first()).toBeVisible({ timeout: 20_000 });
  });

  await timed("Back to the Library", 1000, async () => {
    await page.locator(".strip .names .name", { hasText: /^Library$/ }).click();
    await still(page);
    await expect(page.locator(".library h1")).toBeVisible();
  });

  console.log("\n" + results.map(([n, ms, t]) => `| ${n} | ${ms} ms | ${t} ms |`).join("\n"));
  expect(errors).toEqual([]);
});
