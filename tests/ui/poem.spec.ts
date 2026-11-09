// Phase 7, step 7: poem mode. Line numbers (blank lines and hidden text not counted), syllables per line with the
// rhyme letter, rhyming words in colour; always on for a note of a poem story.
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const row = (page: Page, name: string, kind: ".folder" | ":not(.folder)" | "" = "") =>
  page.locator(".files .item").filter({ has: page.locator(`.name${kind}`, { hasText: new RegExp(`^${name}$`) }) }).first();
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-poem-${name}.png` });
const ed = (page: Page) => (isPhone(page) ? page.locator(".screen:not([aria-hidden=true])") : page.locator("section[data-col=note]"));

const DANTE = `---
language: it
---
Nel mezzo del cammin di nostra vita
mi ritrovai per una selva oscura,
ché la diritta via era smarrita.

Ahi quanto a dir qual era è cosa dura
%% da rivedere %%
Voi ch’ascoltate in rime sparse il suono
di quei sospiri ond’io nudriva ’l core
`;

async function open(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".files .item").first()).toBeVisible();
  await page.evaluate((t) => (window as any).wbVault.write("Poesie/Inferno I.md", t), DANTE);
  await row(page, "Poesie", ".folder").click();
  await row(page, "Inferno I", ":not(.folder)").click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
  return errors;
}
async function menu(page: Page, item: string | RegExp) {
  await page.locator(".screen:not([aria-hidden=true]) button[aria-label=More], .tabs-bar button[aria-label=More]").first().click();
  await page.getByRole("menuitem", { name: item }).click();
  await still(page);
}

test("Poem mode: line numbers, syllables and rhyme letters, rhymes in colour", async ({ page }) => {
  const errors = await open(page);
  await expect(ed(page).locator(".cm-poem-count")).toHaveCount(0);
  await menu(page, "Poem mode");
  const counts = ed(page).locator(".cm-poem-count");
  await expect(counts).toHaveCount(6);
  await expect(counts).toHaveText(["11 A", "11 B", "11 A", "11 B", "11", "11"]);
  await expect(ed(page).locator(".cm-poem-gutter .cm-gutterElement").filter({ hasText: /^\d+$/ })).toHaveText(["1", "2", "3", "4", "5", "6"]);
  await expect(ed(page).locator(".cm-rhyme", { hasText: "vita" })).toBeVisible();
  if (!isPhone(page)) await expect(page.locator(".status .poem-count")).toHaveText("6 lines · 2 stanzas");
  else await expect(ed(page).getByText("6 lines · 2 stanzas")).toBeVisible();
  await shot(page, "1-dante");
  // typing changes the counts at once
  await page.evaluate(() => {
    const h = (window as any).wbHooks();
    const t: string = h.text();
    const at = t.indexOf("vita");
    h.apply([{ from: at, to: at + 4, insert: "strada" }], "input");
  });
  await expect(counts.first()).toHaveText("11");
  // off again
  await menu(page, /Poem mode/);
  await expect(counts).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("A note of a poem story is always in poem mode", async ({ page }) => {
  const errors = await open(page);
  await menu(page, "Plan this story");
  const head = isPhone(page) ? page.locator(".screen:not([aria-hidden=true])") : page.locator("section.story");
  await head.locator(".sp-kind", { hasText: "Poem" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).wbPlanner.store.get("Poesie/Inferno I.md")?.kind)).toBe("poem");
  if (isPhone(page)) {
    await page.locator("[data-strip-names] button", { hasText: /^Manuscript$/ }).dispatchEvent("click");
    await still(page);
  } else await page.locator(".tab:not(.story-tab)", { hasText: "Inferno I" }).click();
  await expect(ed(page).locator(".cm-poem-count")).toHaveCount(6);
  expect(errors).toEqual([]);
});
