// Phase 8, the phone: the toolbar above the keyboard (formatting, Make block only in a story, his own choice in
// Settings › Buttons), the sync dot in place of the sync button, and the Library's Inbox (a quick note; text shared
// from another app, as Android's share sheet hands it over). Most of it is phone-only; the Inbox and the formatting
// shortcuts run at laptop size too.
import { expect, test, type Page } from "@playwright/test";
import { moreItem, openSection } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const data = async (page: Page, path: string) => {
  const t: string | null = await disk(page, path);
  const m = t && /```json\n([\s\S]*?)\n```/.exec(t);
  return m ? JSON.parse(m[1]) : null;
};
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const text = (page: Page) => page.evaluate(() => (window as any).wbHooks().text() as string);
const kb = (page: Page) => page.getByRole("toolbar", { name: "Formatting" });
/** 0.43.3: the keyboard toolbar comes in pages; go through them (by the dots) until the button shows. */
async function kbFind(page: Page, name: string) {
  const bar = kb(page);
  const dots = bar.getByRole("button", { name: /^Buttons, page / });
  for (let i = 0; i < (await dots.count()) && !(await bar.getByRole("button", { name, exact: true }).count()); i++) await dots.nth(i).click();
  return bar.getByRole("button", { name, exact: true });
}

async function start(page: Page, onFiles = true) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  if (isPhone(page) && onFiles) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  if (onFiles) await expect(page.locator(".files .item").first()).toBeVisible();
  return errors;
}
async function newNote(page: Page, body: string) {
  if (isPhone(page)) await page.getByRole("button", { name: "New note" }).click();
  else await page.keyboard.press("ControlOrMeta+n");
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
  await page.locator(".cm-content").click();
  await page.keyboard.insertText(body);
}
const select = (page: Page, word: string) =>
  page.evaluate((w) => {
    const h = (window as any).wbHooks();
    const at = (h.text() as string).indexOf(w);
    h.select(at, at + w.length);
  }, word);

test("the toolbar above the keyboard: bold, italic, list, link, undo; Make block only in a story; hide keyboard", async ({ page }) => {
  test.skip(!isPhone(page), "the phone's keyboard toolbar");
  const errors = await start(page);
  await newNote(page, "La notte era gelida.\nUna riga");
  const bar = kb(page);
  await expect(bar).toBeVisible();
  // 0.43.3 (his ask): the buttons come in pages; a swipe moves one page and snaps, dots show where you are
  for (const b of ["Bold", "Italic", "Heading", "Bulleted list", "Link to a note", "Undo", "Redo"]) await expect(await kbFind(page, b)).toBeVisible();
  const dots = bar.getByRole("button", { name: /^Buttons, page / });
  if ((await dots.count()) > 1) {
    await dots.first().click();
    await expect(bar.getByRole("button", { name: "Bold" })).toBeVisible();
    const box = (await bar.locator(".kb").boundingBox())!;
    const y = box.y + box.height / 2;
    await page.mouse.move(box.x + box.width * 0.8, y);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.5, y, { steps: 5 });
    await page.mouse.move(box.x + box.width * 0.2, y, { steps: 5 });
    await page.mouse.up();
    await expect(bar.getByRole("button", { name: "Buttons, page 2 of " + (await dots.count()) })).toHaveAttribute("aria-current", "true");
    await expect(bar.getByRole("button", { name: "Bold" })).toHaveCount(0);
    // it snaps: the pages sit exactly one bar's width apart, never half way, and the swipe pressed nothing
    await expect.poll(() => bar.locator(".track").evaluate((el) => Math.round(new DOMMatrix(getComputedStyle(el).transform).m41 + el.parentElement!.clientWidth))).toBe(0);
    expect(await text(page)).toBe("La notte era gelida.\nUna riga");
    await dots.first().click();
  }
  // still no free sideways scrolling: the bar itself never scrolls
  expect(await bar.locator(".kb").evaluate((el) => el.scrollLeft)).toBe(0);
  // a plain note is not part of a story: no Make block
  await expect(bar.getByRole("button", { name: "Make block" })).toHaveCount(0);
  // the header keeps few buttons: no formatting there
  await expect(page.locator(".screen:not([inert]) header").getByRole("button", { name: "Bold" })).toHaveCount(0);
  await select(page, "gelida");
  await (await kbFind(page, "Bold")).click();
  await expect.poll(() => text(page)).toContain("era **gelida**.");
  // the same words again: the marks go
  await (await kbFind(page, "Bold")).click();
  await expect.poll(() => text(page)).toContain("era gelida.");
  await (await kbFind(page, "Italic")).click();
  await expect.poll(() => text(page)).toContain("era *gelida*.");
  // the line of the cursor becomes a list item, a heading
  await select(page, "Una riga");
  await (await kbFind(page, "Bulleted list")).click();
  await expect.poll(() => text(page)).toContain("\n- Una riga");
  await (await kbFind(page, "Undo")).click();
  await expect.poll(() => text(page)).toContain("\nUna riga");
  await (await kbFind(page, "Redo")).click();
  await expect.poll(() => text(page)).toContain("\n- Una riga");
  // the editor keeps the cursor: typing goes on where it was
  await expect(page.locator(".cm-content")).toBeFocused();
  await shot(page, "keyboard-toolbar");
  // 0.28.3: no Hide keyboard button (his ask); leaving the text takes the toolbar away
  await expect(bar.getByRole("button", { name: "Hide keyboard" })).toHaveCount(0);
  await page.locator(".cm-content").evaluate((el) => (el as HTMLElement).blur());
  await expect(kb(page)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Settings › Buttons: the keyboard toolbar is his to arrange, and follows him in _app/interface.md", async ({ page }) => {
  const errors = await start(page);
  if (isPhone(page)) {
    await page.getByRole("tablist", { name: "Screens" }).getByRole("tab", { name: "Files" }).click();
    await still(page);
    await page.locator(".strip .send .appbtn").first().click();
  } else await page.locator(".tabs-bar button[aria-label=More]").click();
  await moreItem(page, "Settings");
  const s = page.locator("#set-buttons");
  await openSection(page, "buttons");
  await s.locator('[data-place="keyboard"]').click();
  await s.locator(".spick", { hasText: "Heading" }).click();
  await s.getByRole("button", { name: "Remove Heading" }).click();
  await s.getByRole("button", { name: "Add a button to the keyboard toolbar" }).click();
  await page.locator(".menu").last().getByRole("menuitem", { name: "Note ›" }).click();
  await page.locator(".menu").last().getByRole("menuitem", { name: "Quote" }).click();
  await expect.poll(async () => (await data(page, "_app/interface.md"))?.keyboard).toEqual(["view.text", "format.bold", "format.italic", "note.comment", "format.list", "format.link", "work.makeBlock", "edit.undo", "edit.redo", "format.quote"]);
  await s.locator(".spick", { hasText: "Quote" }).click();
  await s.getByRole("button", { name: "Move Quote earlier" }).click();
  await expect.poll(async () => (await data(page, "_app/interface.md"))?.keyboard?.slice(-2)).toEqual(["format.quote", "edit.redo"]);
  await shot(page, "keyboard-settings");
  if (isPhone(page)) {
    await page.goBack(); // the section's page, then the list of sections (0.23)
    await page.goBack();
    await still(page);
    await newNote(page, "Una citazione");
    await expect(await kbFind(page, "Quote")).toBeVisible(); // 0.43.3: in pages
    await expect(kb(page).locator("[aria-label=Heading]")).toHaveCount(0);
    await kb(page).getByRole("button", { name: "Quote" }).click();
    await expect.poll(() => text(page)).toBe("> Una citazione");
  } else {
    await s.getByRole("button", { name: "Back to the usual keyboard toolbar" }).click();
    await expect.poll(async () => (await data(page, "_app/interface.md"))?.keyboard).toContain("format.heading");
  }
  expect(errors).toEqual([]);
});

test("Ctrl/Cmd+B and I make bold and italic", async ({ page }) => {
  test.skip(isPhone(page), "a laptop's keyboard");
  const errors = await start(page);
  await newNote(page, "Una parola");
  await select(page, "parola");
  await page.keyboard.press("ControlOrMeta+b");
  await expect.poll(() => text(page)).toBe("Una **parola**");
  await page.keyboard.press("ControlOrMeta+i");
  await expect.poll(() => text(page)).toBe("Una ***parola***");
  expect(errors).toEqual([]);
});

test("the sync dot: on the W button at the end of the Screen row (0.47.0), and with its word under the note's title", async ({ page }) => {
  test.skip(!isPhone(page), "the phone's headers");
  const errors = await start(page, false);
  await expect(page.locator(".strip .send .appbtn")).toHaveAttribute("aria-label", /Sync: /);
  await expect(page.locator(".strip .send .appbtn .adot")).toBeVisible();
  await expect(page.locator(".strip .send")).not.toContainText("⟳");
  await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
  await still(page);
  await newNote(page, "Testo");
  await expect(page.locator(".note .meta").getByRole("button", { name: /^Sync: / })).toBeVisible();
  await page.locator(".note .meta").getByRole("button", { name: /^Sync: / }).click();
  await expect(page.getByText("Sync keeps this vault the same on your devices")).toBeVisible();
  await shot(page, "sync-dot");
  expect(errors).toEqual([]);
});

test("the Inbox: a quick note from the Library; text and a web page shared from another app land there", async ({ page }) => {
  const errors = await start(page, false);
  if (!isPhone(page)) await page.locator(".libtab").click();
  const inbox = page.locator("section.inbox");
  await expect(inbox.getByRole("heading", { name: /Inbox/ })).toBeVisible();
  await expect(inbox).toContainText("Quick notes land here");
  // a quick note: an empty note in Inbox, named by the time, the cursor in it
  await inbox.getByRole("button", { name: "Quick note" }).click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await expect(page.locator(".cm-content")).toBeFocused();
  await page.keyboard.insertText("Un’idea per il racconto");
  const quick = await page.evaluate(() => (window as any).wbSettings.active as string);
  expect(quick).toMatch(/^Inbox\/Quick note \d{4}-\d\d-\d\d \d\d\.\d\d\.md$/);
  await expect.poll(() => disk(page, quick)).toBe("Un’idea per il racconto");
  // shared from another app while the app was away: taken when it comes back
  await page.evaluate(() => {
    const w = window as any;
    w.wbShare({ subject: "Il faro di Capo Testa", text: "https://example.com/faro" });
    w.wbShare({ text: "Una frase sentita sul treno, da usare.\nSeconda riga." });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => disk(page, "Inbox/Il faro di Capo Testa.md")).toBe("[Il faro di Capo Testa](https://example.com/faro)\n");
  await expect.poll(() => disk(page, "Inbox/Una frase sentita sul treno, da usare.md")).toBe("Una frase sentita sul treno, da usare.\nSeconda riga.\n");
  // the last one shared is the note shown
  await expect.poll(() => page.evaluate(() => (window as any).wbSettings.active)).toBe("Inbox/Una frase sentita sul treno, da usare.md");
  await expect(page.getByText("2 shared notes saved in Inbox.")).toBeVisible();
  // the Library lists them, newest first
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Library$/ }).click();
    await still(page);
  } else await page.locator(".libtab").click();
  await expect(inbox.locator(".card strong")).toHaveCount(3);
  await expect(inbox.getByRole("heading", { name: /Inbox/ })).toContainText("3");
  await shot(page, "inbox");
  expect(errors).toEqual([]);
});
