// The screen strip (PLAN, section 7, "Swiping between screens"): on the phone Files · Note · Panels sit in a row and
// a swipe moves one screen; drags that belong to the screen, selected text, long presses and the screen edges are
// never taken for a swipe. On the laptop the same three sit side by side and Ctrl/Cmd+Alt+← / → move between them.
// In Chromium the swipes are real touches (the browser's own gesture handling, as in Android's WebView); in WebKit
// they are pointer events sent to the page.
import { expect, test, type Page } from "@playwright/test";
import { moreItem } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  // The phone opens on the Library (Phase 4C); these tests start from Files, one swipe away.
  if ((page.viewportSize()?.width ?? 1000) < 500) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await expect(page.locator(".screen.animate")).toHaveCount(0);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
  return errors;
}

const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
const onScreen = (page: Page) => page.locator(".strip .names .name.on");

/** A finger from (x0, y0) to (x1, y1) in `steps` moves `ms` apart, after holding still for `hold` ms. */
async function finger(page: Page, x0: number, y0: number, x1: number, y1: number, { steps = 8, ms = 16, hold = 0 } = {}) {
  if (test.info().project.name.includes("chromium")) {
    const cdp = await page.context().newCDPSession(page);
    const at = (x: number, y: number) => [{ x: Math.round(x), y: Math.round(y), id: 1 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: at(x0, y0) });
    if (hold) await page.waitForTimeout(hold);
    for (let i = 1; i <= steps; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: at(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps) });
      await page.waitForTimeout(ms);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
  } else {
    const send = (type: string, x: number, y: number) =>
      page.evaluate(
        ([type, x, y]) => {
          const el = document.elementFromPoint(x as number, y as number) ?? document.body;
          el.dispatchEvent(new PointerEvent(type as string, { pointerType: "touch", pointerId: 7, isPrimary: true, clientX: x as number, clientY: y as number, bubbles: true, composed: true }));
        },
        [type, x, y] as const,
      );
    await send("pointerdown", x0, y0);
    if (hold) await page.waitForTimeout(hold);
    for (let i = 1; i <= steps; i++) {
      await send("pointermove", x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
      await page.waitForTimeout(ms);
    }
    await send("pointerup", x1, y1);
  }
  await page.waitForTimeout(350); // the snap
}
const swipeLeft = (page: Page, y = 500) => finger(page, 320, y, 60, y + 6);
const swipeRight = (page: Page, y = 500) => finger(page, 70, y, 330, y + 6);

async function openIdee(page: Page) {
  await page.locator(".files .item").filter({ has: page.locator(".name", { hasText: /^Idee$/ }) }).first().click();
  await expect(page.locator(".cm-content")).toBeVisible();
}

test("phone: swiping moves one screen at a time, and Back walks back along them", async ({ page }) => {
  test.skip(!isPhone(page), "phone only");
  const errors = await start(page);
  await expect(page.locator(".strip .names .name")).toHaveText(["Library", "Files", "Note", "Panels"]);
  await expect(onScreen(page)).toHaveText("Files");
  await shot(page, "strip-files");

  await swipeLeft(page);
  await expect(onScreen(page)).toHaveText("Note");
  await expect(page.locator(".ntab").getByRole("menuitem", { name: "New note" })).toBeVisible(); // 0.45.0: the new tab's choices
  await swipeLeft(page);
  await expect(onScreen(page)).toHaveText("Panels");
  await expect(page.getByRole("tab", { name: "Versions" })).toBeVisible();
  await shot(page, "strip-panels");
  // The last screen: a swipe further only stretches, and comes back.
  await swipeLeft(page);
  await expect(onScreen(page)).toHaveText("Panels");

  await swipeRight(page);
  await expect(onScreen(page)).toHaveText("Note");
  // Back after swiping back: Files, not Panels again.
  await page.goBack();
  await expect(onScreen(page)).toHaveText("Files");
  await expect(page.locator(".files")).toBeVisible();
  expect(errors).toEqual([]);
});

test("phone: tapping a name jumps there; the note keeps its text and cursor", async ({ page }) => {
  test.skip(!isPhone(page), "phone only");
  await start(page);
  await openIdee(page);
  await expect(onScreen(page)).toHaveText("Note");
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" Uno.");
  await page.getByRole("tab", { name: "Panels" }).click();
  await expect(onScreen(page)).toHaveText("Panels");
  await page.getByRole("tab", { name: "Versions" }).click();
  await page.getByText("Every save on this device").click();
  await expect(page.locator(".history")).toContainText("History of “Idee”");
  await page.getByRole("tab", { name: "Files" }).click();
  await expect(page.locator(".files")).toBeVisible();
  await swipeLeft(page);
  await expect(onScreen(page)).toHaveText("Note");
  await page.locator(".cm-content").focus();
  await page.keyboard.type(" Due.");
  await expect(page.locator(".cm-content")).toHaveText("Un'idea al giorno. Uno. Due.");
});

test("phone: what is not a swipe: up and down, the screen edges, a long press, selected text, the title", async ({ page }) => {
  test.skip(!isPhone(page), "phone only");
  await start(page);
  // Mostly down: the list scrolls, the screen stays.
  await finger(page, 200, 600, 150, 300);
  await expect(onScreen(page)).toHaveText("Files");
  // From the edge: Android's back gesture, not the strip.
  await finger(page, 380, 500, 80, 505);
  await expect(onScreen(page)).toHaveText("Files");
  // Held before moving: a long press.
  await finger(page, 320, 500, 60, 505, { hold: 500 });
  await expect(onScreen(page)).toHaveText("Files");
  if (await page.getByRole("menu").isVisible()) await page.keyboard.press("Escape"); // the press may land on a row: its menu

  await openIdee(page);
  const line = (await page.locator(".cm-line").first().boundingBox())!;
  // Selected text: the finger is moving the selection.
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+Home");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press("Shift+ArrowRight");
  await finger(page, 300, line.y + 8, 60, line.y + 12);
  await expect(onScreen(page)).toHaveText("Note");
  // The title is a text field.
  const title = (await page.getByLabel("Note title").boundingBox())!;
  await page.keyboard.press("ArrowRight");
  await finger(page, 300, title.y + title.height / 2, 60, title.y + title.height / 2 + 4);
  await expect(onScreen(page)).toHaveText("Note");
  // Across the text, nothing selected: a swipe.
  await page.locator(".cm-content").blur();
  await page.evaluate(() => document.getSelection()?.removeAllRanges());
  await finger(page, 320, line.y + 60, 60, line.y + 64);
  await expect(onScreen(page)).toHaveText("Panels");
});

test("phone: a drag that belongs to the screen wins over the strip", async ({ page }) => {
  test.skip(!isPhone(page), "phone only");
  await start(page);
  // A canvas-like area (as the Map and the board will be in Phase 7): touch-action none.
  await page.evaluate(() => {
    const files = document.querySelector('[data-screen="files"]')!;
    const pad = document.createElement("div");
    pad.id = "pad";
    pad.style.cssText = "position:absolute;left:40px;right:40px;top:300px;height:200px;touch-action:none;background:#ccc8;z-index:5";
    files.appendChild(pad);
  });
  await finger(page, 320, 400, 60, 405);
  await expect(onScreen(page)).toHaveText("Files");
  // The row of names still swipes.
  const names = (await page.locator(".strip .names").boundingBox())!;
  await finger(page, 320, names.y + names.height / 2, 60, names.y + names.height / 2);
  await expect(onScreen(page)).toHaveText("Note");
});

test("phone: Settings opens over the row and Back returns to the same screen", async ({ page }) => {
  test.skip(!isPhone(page), "phone only");
  await start(page);
  { await page.locator("[data-screen=files] .ftail button[aria-label=More]").click(); await moreItem(page, "Settings"); }
  await expect(page.locator(".over")).toBeVisible();
  await page.goBack();
  await expect(page.locator(".over")).toHaveCount(0);
  await expect(onScreen(page)).toHaveText("Files");
});

test("laptop: Files, the note and the panel side by side; Ctrl+Alt+arrows move between them", async ({ page }) => {
  test.skip(isPhone(page), "laptop only");
  const errors = await start(page);
  await openIdee(page);
  await expect(page.locator(".strip")).toHaveCount(0);
  await page.locator(".cm-content").click();
  await page.keyboard.press("Control+Alt+ArrowRight");
  await expect(page.locator('[data-col="panels"]')).toBeVisible();
  // 0.26: the panel's switcher has the focus; ← / → switch the panel (Versions, Check: Idee has no headings, so no Outline).
  const sw = page.locator(".side .pswb");
  await expect(sw).toBeFocused();
  await expect(sw).toContainText("Versions");
  await page.keyboard.press("ArrowLeft");
  await expect(sw).toContainText("Today and next"); // 0.28.0: the last panel
  await expect(sw).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(sw).toContainText("Versions");
  await expect(page.locator(".cm-content")).toBeVisible(); // the note stays beside it
  await page.getByText("Every save on this device").click();
  await expect(page.locator(".history")).toContainText("History of “Idee”");
  await shot(page, "panel");
  await page.keyboard.press("Control+Alt+ArrowLeft");
  await expect(page.locator(".cm-content")).toBeFocused();
  await page.keyboard.press("Control+Alt+ArrowLeft");
  await expect(page.locator(".files .item.active")).toBeFocused();
  // The file list by keyboard: ↑ ↓ move, ← steps out to the folder, → opens it again, Enter opens a note.
  await page.keyboard.press("ArrowUp");
  await expect(page.locator(".files .item:focus .name")).not.toHaveText("Idee");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".files .item:focus .name")).toHaveText("Idee");
  // Sync is an item of the status line: it opens the sync sheet, Esc closes it.
  await page.locator(".status .syncitem").click();
  await expect(page.getByRole("dialog", { name: "Sync" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog", { name: "Sync" })).toHaveCount(0);
  expect(errors).toEqual([]);
});
