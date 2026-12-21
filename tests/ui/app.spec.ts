// Phase 1 screens: the file list, the writing view with live preview, autosave, tabs, rename, the trash, history,
// settings and themes, at laptop and phone size. Runs against the browser's in-memory vault (app/ui/src/host.ts);
// `window.wbVault` is that vault, so the tests can check what was really written.
import { expect, test, type Page } from "@playwright/test";
import { moreItem, openSection } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;

/** Waits until no screen of the phone's strip is still sliding. */
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);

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

/** What the vault holds now (not what the screen shows). */
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);

/** The row of the file list whose name is exactly `name`. */
const row = (page: Page, name: string, kind: ".folder" | ":not(.folder)" | "" = "") =>
  page.locator(".files .item").filter({ has: page.locator(`.name${kind}`, { hasText: new RegExp(`^${name}$`) }) }).first();

/** Opens the folders, then the note (the last name). */
async function openNote(page: Page, ...names: string[]) {
  const note = names.pop()!;
  for (const n of names) await row(page, n, ".folder").click();
  await row(page, note, ":not(.folder)").click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
}

async function shot(page: Page, name: string) {
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
}

test("the file list: folders first, numbers by value, data folders hidden", async ({ page }) => {
  const errors = await start(page);
  const names = await page.locator(".files .item .name").allTextContents();
  expect(names.slice(0, 3)).toEqual(["Corso", "Racconti", "Romanzo"]);
  expect(names).toContain("Idee");
  expect(names.join()).not.toMatch(/_versions|_organizer|_trash/);
  await row(page, "Corso").click();
  const corso = await page.locator(".files .item .name").allTextContents();
  expect(corso.indexOf("Lezione 2")).toBeLessThan(corso.indexOf("Lezione 10"));
  expect(corso).toContain("Esercizio 0 - Why do I write？");
  await shot(page, "files");
  expect(errors).toEqual([]);
});

test("typing is saved a moment after it stops", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, "Idee");
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" E poi un'altra.");
  expect(await disk(page, "Idee.md")).toBe("Un'idea al giorno.");
  await expect.poll(() => disk(page, "Idee.md"), { timeout: 4000 }).toBe("Un'idea al giorno. E poi un’altra."); // the typed ' becomes the apostrophe ’
  if (!isPhone(page)) await expect(page.locator(".status")).toContainText("Saved");
  expect(errors).toEqual([]);
});

test("live preview: Markdown marks and hidden text fold away; Source shows them", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, "Racconti", "Il faro", "Il faro");
  const content = page.locator(".cm-content");
  await expect(content.locator(".cm-chip", { hasText: "La luce" })).toBeVisible();
  await expect(content.locator(".cm-chip-crossed")).toContainText("crossed out");
  await expect(content.locator(".cm-chip", { hasText: "Properties" })).toBeVisible();
  await expect(content).not.toContainText("%% sp:");
  await expect(content).not.toContainText("La radio gracchia");
  await expect(content).not.toContainText("**");
  await expect(content.locator(".cm-line", { hasText: "Il mare è calmo" })).toBeVisible();
  // Reader's count: the crossed-out text and the marks are not counted.
  const words = 45; // 53 with the crossed-out sentence
  if (isPhone(page)) await expect(page.locator(".meta")).toContainText(`${words} words`);
  else await expect(page.locator(".status")).toContainText(`${words} words`);
  await shot(page, "live");

  if (isPhone(page)) {
    await page.locator(".strip .send .appbtn, .tabs-bar button[aria-label=More]").first().click();
    await moreItem(page, /Source/);
  } else await page.locator(".status").getByRole("button", { name: "Live preview" }).click();
  await expect(content).toContainText("%% sp:b1k · La luce %%");
  await expect(content).toContainText("La radio gracchia");
  await expect(content).toContainText("**calmo**");
  await shot(page, "source");
  expect(errors).toEqual([]);
});

test("tapping a story block's mark: what it is and what to do; Show the mark opens it for editing", async ({ page }) => {
  await start(page);
  await openNote(page, "Racconti", "Il faro", "Il faro");
  await page.locator(".cm-chip", { hasText: "La luce" }).click();
  // 0.28.1: a short menu says what it is
  await expect(page.locator(".menu").last()).toContainText("Story block");
  await page.locator(".menu").last().getByRole("menuitem", { name: "Show the mark to edit it" }).click();
  await expect(page.locator(".cm-content")).toContainText("%% sp:b1k · La luce %%");
});

test("headings sized, quotes ruled, bullets drawn; marks come back on the line being edited", async ({ page }) => {
  await start(page);
  await openNote(page, "Racconti", "La barca");
  const content = page.locator(".cm-content");
  // The cursor starts on the first line, where marks show; move it away.
  await content.locator(".cm-line").last().click();
  await expect(content.locator(".cm-h1")).toHaveText("La barca");
  await expect(content.locator(".cm-quote")).toHaveCount(1);
  await expect(content.locator(".cm-bullet")).toHaveCount(3);
  await content.locator(".cm-h1").click();
  await expect(content.locator(".cm-h1")).toHaveText("# La barca");
});

test("renaming by the title renames the file", async ({ page }) => {
  await start(page);
  await openNote(page, "Idee");
  const title = page.getByLabel("Note title");
  await title.fill("Idee per racconti");
  await title.press("Enter");
  await expect.poll(() => disk(page, "Idee per racconti.md")).toBe("Un'idea al giorno.");
  expect(await disk(page, "Idee.md")).toBeNull();
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
  await expect(row(page, "Idee per racconti")).toBeVisible();
});

test("a new note: named by typing its title, then written in", async ({ page }) => {
  await start(page);
  await page.getByRole("button", { name: "New note" }).first().click();
  const title = page.getByLabel("Note title");
  await expect(title).toBeFocused();
  await expect(title).toHaveValue("Untitled");
  await page.keyboard.type("Il porto");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Le barche rientrano.");
  await expect.poll(() => disk(page, "Il porto.md"), { timeout: 4000 }).toBe("Le barche rientrano.");
});

test("moving to the trash, and Undo", async ({ page }) => {
  await start(page);
  const idee = row(page, "Idee");
  if (isPhone(page)) {
    const box = (await idee.boundingBox())!;
    await page.touchscreen.tap(box.x + 40, box.y + 10); // opens it: back to the list
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    // Long-press for the menu.
    await idee.dispatchEvent("pointerdown", { pointerType: "touch", clientX: box.x + 40, clientY: box.y + 10, isPrimary: true });
    await page.waitForTimeout(600);
    await idee.dispatchEvent("pointerup", { pointerType: "touch" });
  } else await idee.click({ button: "right" });
  await moreItem(page, "Move to the trash");
  await expect.poll(() => disk(page, "_trash/Idee.md")).toBe("Un'idea al giorno.");
  await expect(idee).toHaveCount(0);
  await page.locator(".toast").getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => disk(page, "Idee.md")).toBe("Un'idea al giorno.");
});

test("history keeps the text before each save, and puts one back", async ({ page }) => {
  await start(page);
  await openNote(page, "Idee");
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" Due.");
  await expect.poll(() => disk(page, "Idee.md"), { timeout: 4000 }).toBe("Un'idea al giorno. Due.");
  await page.keyboard.type(" Tre.");
  await expect.poll(() => disk(page, "Idee.md"), { timeout: 4000 }).toBe("Un'idea al giorno. Due. Tre.");
  await page.locator(".strip .send .appbtn, .tabs-bar button[aria-label=More]").first().click();
  await moreItem(page, "History of this note");
  const items = page.locator(".history .item");
  await expect(items).toHaveCount(2);
  await shot(page, "history");
  await items.last().click();
  await expect(page.locator(".history .text")).toHaveText("Un'idea al giorno.");
  await page.getByRole("button", { name: "Put this text back" }).click();
  await expect.poll(() => disk(page, "Idee.md")).toBe("Un'idea al giorno.");
  await expect(page.locator(".cm-content")).toHaveText("Un'idea al giorno.");
});

test("a change made outside the app shows at once", async ({ page }) => {
  await start(page);
  await openNote(page, "Idee");
  await page.evaluate(() => (window as any).wbVault.outside("Idee.md", "Cambiata da Obsidian."));
  await expect(page.locator(".cm-content")).toHaveText("Cambiata da Obsidian.");
});

test("tabs keep their own text; the open notes come back after a restart", async ({ page }) => {
  test.skip(isPhone(page), "laptop tabs");
  await start(page);
  await openNote(page, "Idee");
  // A click opens in the same tab; Ctrl+click in a new one.
  await row(page, "Romanzo", ".folder").click();
  await row(page, "Capitolo 1", ":not(.folder)").click();
  await expect(page.locator(".tab")).toHaveCount(1);
  await expect(page.locator(".tab.on")).toContainText("Capitolo 1");
  await row(page, "Idee", ":not(.folder)").click({ modifiers: ["ControlOrMeta"] });
  await expect(page.locator(".tab")).toHaveCount(2);
  await page.locator(".tab", { hasText: "Capitolo 1" }).click();
  await row(page, "Capitolo 2", ":not(.folder)").click({ button: "middle" });
  await expect(page.locator(".tab")).toHaveCount(3);
  await page.locator(".tab", { hasText: "Capitolo 2" }).locator(".x").click();
  await expect(page.locator(".tab")).toHaveCount(2);
  await page.locator(".tab", { hasText: "Idee" }).click();
  await expect(page.locator(".cm-content")).toHaveText("Un'idea al giorno.");
  await page.waitForTimeout(500); // settings are saved a moment after a change
  await page.reload();
  await expect(page.locator(".tab")).toHaveCount(2);
  await expect(page.locator(".tab.on")).toContainText("Idee");
});

test("settings: theme, text size", async ({ page }) => {
  await start(page);
  if (isPhone(page)) { await page.locator(".strip .send .appbtn").click(); await moreItem(page, "Settings"); }
  else {
    await page.locator(".strip .send .appbtn, .tabs-bar button[aria-label=More]").first().click();
    await moreItem(page, "Settings");
  }
  await openSection(page, "look");
  // 0.42.0: Taccuino first; light or dark is the look's own setting
  await page.getByRole("button", { name: "Dark", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "look-dark");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(31, 26, 21)");
  await openSection(page, "text"); // the Look page's Text tab (0.24)
  await page.getByRole("button", { name: "Larger text" }).click();
  await shot(page, "settings");
  const size = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--text-size"));
  // 0.45.0: Literata, drawn a touch small on its body, is lifted 2% (kit/looks.ts fontLift)
  expect(parseFloat(size)).toBeCloseTo((isPhone(page) ? 18 : 19) * 1.02, 1);
  await openSection(page, "look");
  await page.getByRole("button", { name: "Light", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "look-light");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(245, 239, 228)");
  // the fonts are the app's own (bundled), not the device's
  expect(await page.evaluate(() => document.fonts.check("16px 'Figtree Variable'"))).toBe(true);
});

test("phone: the page never scrolls under the status bar; Back goes to the list", async ({ page }) => {
  test.skip(!isPhone(page), "phone only");
  await start(page);
  await openNote(page, "Romanzo", "Capitolo 1");
  await shot(page, "note");
  // Scroll the note: the header stays where it is, and the page itself does not move.
  const header = page.locator('[data-screen="note"] header.bar');
  const before = await header.boundingBox();
  await page.locator(".note .scroll").evaluate((el) => (el.scrollTop = 3000));
  expect(await page.evaluate(() => document.scrollingElement!.scrollTop)).toBe(0);
  expect(await header.boundingBox()).toEqual(before);
  await expect(page.locator(".safe-top")).toHaveCSS("position", "fixed");
  // The toolbar above the keyboard appears while writing.
  await page.locator(".cm-content").click();
  await expect(page.getByRole("button", { name: "Bold" })).toBeVisible();
  await shot(page, "writing");
  await page.goBack();
  await expect(page.locator(".files")).toBeVisible();
});

test("nothing sticks out of the screen", async ({ page }) => {
  await start(page);
  await openNote(page, "Racconti", "Il faro", "Il faro");
  await still(page);
  const wide = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return [...document.querySelectorAll("header *, .status *, .bar *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && !el.closest("[inert]") && (r.right > w + 1 || r.left < -1);
      })
      .map((el) => el.className || el.tagName);
  });
  expect(wide).toEqual([]);
});
