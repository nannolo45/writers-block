// Phase 6, Publish mode: a novel's book. The book page beside the text on the laptop (Binder · Book · Book settings
// on the phone), settings kept in the work's `_works` file, chapter numbers, front matter, a style, and the book made
// as PDF and EPUB. Against the demo vault in memory (host.ts), whose stand-in layout draws one page for each piece of
// front matter and one for each chapter, labelled with what starts there.
import { expect, test, type Page } from "@playwright/test";
import { moreItem } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const data = async (page: Page, path: string) => {
  const t: string | null = await disk(page, path);
  const m = t && /```json\n([\s\S]*?)\n```/.exec(t);
  return m ? JSON.parse(m[1]) : null;
};
const rowNames = (page: Page) => page.locator(".strip .names .name").allTextContents();

test("Publish: the book page beside the text, settings kept with the work, published as PDF and EPUB", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".library")).toBeVisible();
  await page.evaluate(async (f) => {
    for (const [p, t] of Object.entries(f)) await (window as any).wbVault.write(p, t);
  }, {
    "_works/Romanzo.md": 'How Writer’s Block treats “Romanzo”.\n\n```json\n{"path": "Romanzo", "kind": "novel", "author": "Tom Breschi"}\n```\n',
    "Romanzo/Capitolo 3.md": "La sera.\n\n---\n\nLa mattina dopo, il molo era vuoto.\n",
  });
  await page.waitForTimeout(300);
  await page.locator(".shelf[data-shelf='novel'] .work", { hasText: "Romanzo" }).click();
  await expect(page.locator(".home h1").first()).toHaveText("Romanzo");

  const book = page.locator(".book:visible").first();
  if (isPhone(page)) {
    await page.locator(".screen.here .onehead .chip").click();
    await moreItem(page, "Publish");
    expect(await rowNames(page)).toEqual(["Binder", "Book", "Book settings"]);
    await expect(page.locator(".strip .names .name.on")).toHaveText("Book");
  } else {
    await page.locator(".modes [role=tab]", { hasText: "Publish" }).click();
    // the text in the middle, the book page beside it
    await expect(page.locator(".side.wide")).toBeVisible();
    await expect(page.locator(".cm-content")).toBeVisible();
  }
  // title page, contents, three chapters
  await expect(book.locator(".where")).toHaveText(/Page \d+ of 5/);
  await expect(book.locator(".page svg")).toBeVisible();

  // Book settings: chapter numbers in words, a dedication; kept in the work's file
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: "Book settings" }).click();
    await still(page);
  } else await panel(page, "Book settings");
  const bs = page.locator(".bs:visible").first();
  await bs.getByRole("radio", { name: "Chapter One" }).click();
  await expect.poll(async () => (await data(page, "_works/Romanzo.md"))?.book?.numbering).toBe("words");
  await bs.getByRole("textbox", { name: "Dedication" }).fill("A G., che c’era.");
  await bs.getByRole("textbox", { name: "Subtitle" }).fill("Romanzo breve");
  await bs.getByRole("textbox", { name: "Subtitle" }).blur();
  await expect.poll(async () => (await data(page, "_works/Romanzo.md"))?.book?.dedication).toBe("A G., che c’era.");
  await expect.poll(async () => (await data(page, "_works/Romanzo.md"))?.subtitle).toBe("Romanzo breve");
  await bs.getByRole("radio", { name: /^Fleuron$/ }).click();
  await expect.poll(async () => (await data(page, "_works/Romanzo.md"))?.book?.sceneBreak).toBe("fleuron");
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-book-settings.png` });

  // back to the page: a page more for the dedication; the chapters carry their numbers in words
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Book$/ }).click();
    await still(page);
  } else await panel(page, "Book");
  await expect(book.locator(".where")).toHaveText(/of 6/);
  // it shows the open chapter (Capitolo 1, the note last worked on); from the start: title, dedication, contents
  await expect(book.locator(".page svg text").first()).toHaveText(/· Capitolo 1$/);
  await book.locator(".stage").press("Home");
  await expect(book.locator(".where")).toHaveText("Page 1 of 6");
  await book.getByRole("button", { name: "Next page" }).click();
  await book.getByRole("button", { name: "Next page" }).click();
  await book.getByRole("button", { name: "Next page" }).click();
  await expect(book.locator(".page svg text").first()).toHaveText(/^(Capitolo uno|Chapter One) · Capitolo 1$/);
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-book.png` });
  await book.getByRole("button", { name: "Next page" }).click();
  await expect(book.locator(".page svg text").first()).toHaveText(/· Capitolo 2$/);
  // the chapter on the page opens for editing
  await book.getByRole("button", { name: "Edit “Capitolo 2”" }).click();
  await expect(page.locator(".cm-content:visible")).toContainText("Capitolo 2");
  if (isPhone(page)) {
    await page.locator(".screen.here .onehead .chip").click();
    await moreItem(page, "Publish");
    await expect(page.locator(".strip .names .name.on")).toHaveText("Book");
  } else {
    // on the laptop the book page follows the open chapter
    await expect(book.locator(".page svg text").first()).toHaveText(/· Capitolo 2$/);
  }

  // Publish: PDF (the browser's stand-in holds the markup), then EPUB
  await page.locator(".book:visible").first().getByRole("button", { name: "Publish PDF" }).click();
  await expect.poll(() => disk(page, "Exports/Romanzo.pdf")).toContain("A G., che c’era.");
  const pdf: string = await disk(page, "Exports/Romanzo.pdf");
  expect(pdf).toMatch(/#wbchapter\("(Capitolo uno|Chapter One)", \[#"Capitolo 1"\]/);
  expect(pdf).toContain('"❦"');
  expect(pdf).toContain('"Romanzo breve"');
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: "Book settings" }).click();
    await still(page);
  } else await panel(page, "Book settings");
  await page.locator(".bs:visible").first().getByRole("radio", { name: /^EPUB/ }).click();
  await expect.poll(async () => (await data(page, "_works/Romanzo.md"))?.book?.format).toBe("epub");
  await page.locator(".bs:visible").first().getByRole("button", { name: "Publish now" }).click();
  await expect.poll(() => page.evaluate(async () => ((await (window as any).wbVault.readBytes("Exports/Romanzo.epub")) as Uint8Array | null)?.length ?? 0)).toBeGreaterThan(1000);
  await expect(page.locator(".toast", { hasText: "published as EPUB" })).toBeVisible();
  expect(errors).toEqual([]);
});

/** Laptop (0.26): the right column's switcher. */
async function panel(page: Page, name: string) {
  // the panel's tabs side by side (0.30.0): the tab, or under More panels; one at a time: the switcher
  const tab = page.locator(".side .pdtabs").getByRole("tab", { name, exact: true });
  if (await tab.count()) return tab.click();
  if (await page.locator(".side .pdtabs").count()) await page.locator(".side").getByRole("button", { name: "More panels" }).click();
  else await page.locator(".side .pswb").click();
  await page.locator(".menu").last().getByRole("menuitem", { name: new RegExp(`^(✓ )?${name}$`) }).click();
}
