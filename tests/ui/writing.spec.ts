// Writing: focus mode, the places sync could not merge, the laptop's tab bar, and (Phase 3) the writing tools.
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
const row = (page: Page, name: string) => page.locator(".files .item").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".files .item").first()).toBeVisible();
  return errors;
}

/** A new note, its text typed in. */
async function newNote(page: Page, text: string) {
  if (isPhone(page)) {
    await page.getByRole("button", { name: "New note" }).click();
  } else await page.keyboard.press("ControlOrMeta+n");
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
  await page.locator(".cm-content").click();
  await page.keyboard.insertText(text);
}

async function menu(page: Page, item: string) {
  await page.getByRole("button", { name: "More" }).first().click();
  await page.getByRole("menuitem", { name: item }).click();
}

test("places to choose: each device in its colour, Keep replaces the place with that side", async ({ page }) => {
  const errors = await start(page);
  await newNote(page, "La notte era ⟦Laptop: gelida ‖ Phone: tiepida⟧ e lunga.\n\nPoi ⟦Laptop: (deleted) ‖ Phone: piovve⟧.\n\nFine.");
  await page.keyboard.press("ControlOrMeta+End");
  const choices = page.locator(".cm-choice");
  await expect(choices).toHaveCount(2);
  await expect(choices.first().locator(".cm-choice-device")).toHaveText(["Laptop", "Phone"]);
  await expect(choices.nth(1).locator(".cm-choice-text.deleted")).toHaveText("deleted");
  // The two devices get different colours.
  const hues = await choices.first().locator(".cm-choice-side").evaluateAll((els) => els.map((e) => (e as HTMLElement).style.getPropertyValue("--h")));
  expect(hues[0]).not.toBe(hues[1]);
  await expect(isPhone(page) ? page.getByRole("button", { name: "Places to choose" }) : page.locator(".status .choose")).toHaveText("2 to choose");
  await shot(page, "choices");
  await choices.first().getByRole("button", { name: "Keep Phone's text" }).click();
  await expect(page.locator(".cm-content")).toContainText("La notte era tiepida e lunga.");
  await choices.first().getByRole("button", { name: "Keep Laptop's text" }).click();
  await expect(page.locator(".cm-content")).toContainText("Poi .");
  await expect(page.locator(".cm-choice")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("focus mode: only the text; the paragraph being written stands out; Esc or Back leaves", async ({ page }) => {
  await start(page);
  await newNote(page, "Primo paragrafo, lontano.\n\nSecondo paragrafo, quello scritto ora.");
  if (isPhone(page)) await menu(page, "Focus mode");
  else await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(page.locator(".cm-dim").first()).toBeVisible();
  await expect(page.locator(".cm-line").nth(2).locator(".cm-dim")).toHaveCount(0); // the line being written
  await expect(page.getByRole("button", { name: "Leave focus mode" })).toBeVisible();
  if (isPhone(page)) {
    await expect(page.locator(".strip .names")).toHaveCount(0);
    await expect(page.locator('[data-screen="note"] header.bar')).toHaveCount(0);
  } else {
    await expect(page.locator(".tabs-bar")).toBeHidden();
    await expect(page.locator('[data-col="files"]')).toHaveCount(0);
    await expect(page.locator(".status")).toBeHidden();
  }
  await shot(page, "focus");
  if (isPhone(page)) await page.goBack();
  else {
    await page.locator(".cm-content").focus();
    await page.keyboard.press("Escape");
  }
  await expect(page.locator(".cm-dim")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Leave focus mode" })).toHaveCount(0);
  if (isPhone(page)) await expect(page.locator(".strip .names .name.on")).toHaveText("Note");
  else await expect(page.locator('[data-col="files"]')).toBeVisible();
});

test("laptop: many tabs scroll, the open one stays in sight, ⌄ lists them all", async ({ page }) => {
  test.skip(isPhone(page), "laptop tabs");
  await page.setViewportSize({ width: 560, height: 700 });
  await start(page);
  for (const f of ["Romanzo", "Racconti", "Racconti/Il faro"]) await row(page, f.split("/").pop()!).click();
  const note = (n: string) => page.locator(".files .item").filter({ has: page.locator(".name:not(.folder)", { hasText: new RegExp(`^${n}$`) }) }).first();
  for (const n of ["Idee", "Capitolo 1", "Capitolo 2", "Il faro", "Appunti"]) await note(n).click({ modifiers: ["ControlOrMeta"] });
  await expect(page.locator(".tab")).toHaveCount(5);
  const tabs = page.locator(".tabs");
  expect(await tabs.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  const inSight = async (name: string) => {
    const t = (await page.locator(".tab", { hasText: name }).boundingBox())!;
    const b = (await tabs.boundingBox())!;
    return t.x >= b.x - 1 && t.x + t.width <= b.x + b.width + 1;
  };
  await page.locator(".tab", { hasText: "Appunti" }).click();
  expect(await inSight("Appunti")).toBe(true);
  await page.getByRole("button", { name: "All open notes" }).click();
  await page.getByRole("menuitem", { name: "Idee" }).click();
  await expect(page.locator(".tab.on")).toContainText("Idee");
  await expect.poll(() => inSight("Idee")).toBe(true);
  // The wheel scrolls the tabs sideways.
  await tabs.hover();
  const before = await tabs.evaluate((el) => el.scrollLeft);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => tabs.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
  await shot(page, "tabs");
});
