// Phase 5: links and search. The Links panel (both ways, and names without a link), `[[` autocomplete, a tap on a
// link to a note not written yet, renames that update links, the quick switcher, search without accents, pictures
// pasted into a note. Against the demo vault in memory (host.ts), at laptop and phone size.
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
const row = (page: Page, name: string) => page.locator(".files .item:not(.pinned)").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
  return errors;
}

async function openNote(page: Page, folders: string[], name: string) {
  for (const folder of folders) {
    const f = row(page, folder);
    if ((await f.getAttribute("aria-expanded")) !== "true") await f.click();
  }
  await row(page, name).click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
}

async function more(page: Page) {
  if (isPhone(page)) await page.locator(".screen:not([inert]) header button[aria-label=More]").first().click();
  else await page.locator(".tabs-bar button[aria-label=More]").click();
  await expect(page.getByRole("menu")).toBeVisible();
}

async function linksPanel(page: Page) {
  await more(page);
  await page.getByRole("menuitem", { name: "Links of this note" }).click();
  await expect(page.locator(".links")).toBeVisible();
}

test("the Links panel: links to, linked from, named without a link; a tap opens the note there", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, ["Racconti", "Il faro"], "Appunti");
  await linksPanel(page);
  const out = page.locator(".links .row .name");
  await expect(out.filter({ hasText: "Il faro" })).toBeVisible();
  await expect(out.filter({ hasText: "Capitolo 1" })).toBeVisible();
  await shot(page, "links-out");
  // Capitolo 1 is linked from Appunti, with the line
  await out.filter({ hasText: "Capitolo 1" }).click();
  await expect(page.locator(".cm-content")).toContainText("Capitolo 1");
  if (isPhone(page)) await linksPanel(page);
  await expect(page.locator(".links .file .row .name", { hasText: "Appunti" })).toBeVisible();
  await expect(page.locator(".links .line").first()).toContainText("primo capitolo");
  await page.locator(".links .line").first().click();
  await expect(page.locator(".cm-content")).toContainText("Il mare è calmo");
  expect(errors).toEqual([]);
});

test("Link it: a note named without a link gets the link, from the Links panel", async ({ page }) => {
  const errors = await start(page);
  await put(page, { "Diario.md": "Oggi ho riletto Appunti, e poi ancora appunti.\n" });
  await page.waitForTimeout(300);
  await openNote(page, ["Racconti", "Il faro"], "Appunti");
  await linksPanel(page);
  const file = page.locator(".links .file", { has: page.locator(".row .name", { hasText: "Diario" }) });
  await expect(file).toBeVisible();
  await file.getByRole("button", { name: /^Link it/ }).click();
  await expect.poll(() => disk(page, "Diario.md")).toBe("Oggi ho riletto [[Appunti]], e poi ancora [[Appunti|appunti]].\n");
  // now among the notes linking here, and no longer named without a link
  await expect(page.locator(".links .head", { hasText: "Named without a link" })).toContainText("0");
  expect(errors).toEqual([]);
});

test("[[ suggests notes as you type; a link to a note not written yet makes it", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, [], "Idee");
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" Vedi [[lez 1");
  const pop = page.locator(".cm-tooltip-autocomplete");
  await expect(pop).toBeVisible();
  await expect(pop.locator("li").first()).toContainText("Lezione 10");
  await shot(page, "autocomplete");
  // the list can be drawn again as the answer for the last letter arrives: Enter only once it has settled
  await expect(pop.locator("li[aria-selected=true]")).toContainText("Lezione 10");
  await page.waitForTimeout(200);
  await page.keyboard.press("Enter");
  await expect.poll(() => disk(page, "Idee.md")).toContain("Vedi [[Lezione 10]]");
  // A new name: the link is kept as typed; a tap on it (away from the cursor) makes the note.
  await page.keyboard.type(" e [[Nuova idea");
  // the list first (it comes a moment later in WebKit), then Escape closes it
  await expect(pop.locator("li", { hasText: "new note" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(pop).toHaveCount(0);
  // the rest added as text (keyboards differ between engines), then the cursor moved off the link's line
  await page.evaluate(() => {
    const h = (window as any).wbHooks();
    const end = h.text().length;
    h.apply([{ from: end, to: end, insert: "]]\n\nFine." }], "input");
  });
  await page.keyboard.press("ControlOrMeta+End");
  await page.locator(".cm-wikilink", { hasText: "Nuova idea" }).click();
  await expect.poll(() => disk(page, "Nuova idea.md")).toBe("");
  expect(errors).toEqual([]);
});

test("renaming a note updates the links to it in other notes", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, ["Romanzo"], "Capitolo 1");
  const title = page.getByLabel("Note title");
  await title.fill("Primo capitolo");
  await title.press("Enter");
  await expect.poll(() => disk(page, "Racconti/Il faro/Appunti.md")).toContain("[[Romanzo/Primo capitolo|primo capitolo]]");
  await expect(page.locator(".toast", { hasText: /Updated 1 link/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("the quick switcher opens a note by part of its name, accents aside; or makes it", async ({ page }) => {
  const errors = await start(page);
  if (isPhone(page)) {
    await page.getByRole("button", { name: "More" }).first().click();
    await page.getByRole("menuitem", { name: "Open a note…" }).click();
  } else await page.keyboard.press("ControlOrMeta+o");
  const box = page.getByRole("dialog", { name: "Open a note" });
  await expect(box).toBeVisible();
  await page.keyboard.type("lez 10");
  await expect(box.getByRole("option").first()).toContainText("Lezione 10");
  await shot(page, "switcher");
  await page.keyboard.press("Enter");
  await expect(page.locator(".cm-content")).toContainText("Numbers sort by value");
  expect(errors).toEqual([]);
});

test("search finds words without their accents, names first", async ({ page }) => {
  const errors = await start(page);
  if (isPhone(page)) await page.locator(".vtab[aria-label=Search]").click();
  else await page.keyboard.press("ControlOrMeta+Shift+f");
  await page.getByRole("searchbox", { name: "Search all notes" }).fill("calmo E");
  await expect(page.locator(".find .file .name").first()).toContainText("Appunti");
  await expect(page.locator(".find .hit mark").first()).toHaveText(/calmo|è/);
  await page.getByRole("searchbox", { name: "Search all notes" }).fill("lezione");
  await expect(page.locator(".find .file .name mark").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("a picture pasted into a note is saved in Attachments and shown", async ({ page }) => {
  test.skip(isPhone(page), "pasting files: laptop");
  const errors = await start(page);
  await openNote(page, [], "Idee");
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  // A 1×1 PNG, pasted.
  await page.evaluate(async () => {
    const b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "image.png", { type: "image/png" }));
    const ev = new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true });
    document.querySelector(".cm-content")!.dispatchEvent(ev);
  });
  await expect.poll(() => disk(page, "Idee.md")).toMatch(/!\[\[Pasted image \d{14}\.png\]\]/);
  const files = await page.evaluate(async () => (await (window as any).wbVault.list("Attachments", false)).map((e: any) => e.path));
  expect(files).toHaveLength(1);
  // shown when the cursor is elsewhere
  await page.keyboard.press("ControlOrMeta+Home");
  await expect(page.locator(".cm-picture img")).toBeVisible();
  expect(errors).toEqual([]);
});

async function put(page: Page, files: Record<string, string>) {
  await page.evaluate(async (f) => {
    for (const [p, t] of Object.entries(f)) await (window as any).wbVault.write(p, t);
  }, files);
}

test("pictures at their size, in Markdown form too; Markdown links and web addresses open on a tap", async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(async () => {
    const b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    await (window as any).wbVault.writeBytes("Attachments/dot.png", Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
  });
  await put(page, {
    "Figure.md": "# Figure\n\n![[dot.png|120]]\n\n![Il punto|80x40](Attachments/dot.png)\n\nVedi [gli appunti](Racconti/Il%20faro/Appunti.md) e https://example.com/faro.\n",
  });
  await page.waitForTimeout(300);
  await openNote(page, [], "Figure");
  const imgs = page.locator(".cm-picture img");
  await expect(imgs).toHaveCount(2);
  await expect(imgs.first()).toHaveCSS("width", "120px");
  await expect(imgs.nth(1)).toHaveCSS("height", "40px");
  await expect(page.locator(".cm-mdlink")).toHaveCount(2);
  await page.locator(".cm-mdlink", { hasText: "example.com" }).click();
  expect(await page.evaluate(() => (window as any).__opened)).toEqual(["https://example.com/faro"]);
  await page.locator(".cm-mdlink", { hasText: "gli appunti" }).click();
  await expect(page.locator(".cm-content")).toContainText("Il mare è calmo");
  expect(errors).toEqual([]);
});

test("the story bible: who is named in this chapter, where else; names marked in the text", async ({ page }) => {
  const errors = await start(page);
  await put(page, {
    "_works/Romanzo.md": 'How Writer’s Block treats “Romanzo”.\n\n```json\n{"path": "Romanzo", "kind": "novel"}\n```\n',
    "Romanzo/Bible/People/Annie.md": "---\naliases: [Anna, la sorella]\n---\n# Annie\n",
    "Romanzo/Bible/Places/Il molo.md": "# Il molo\n",
    "Romanzo/Capitolo 2.md": "# Capitolo 2\n\nAnna guarda il mare. Annie ride, e Annalisa no.\n",
  });
  await page.waitForTimeout(300);
  await openNote(page, ["Romanzo"], "Capitolo 2");
  await more(page);
  await page.getByRole("menuitem", { name: "The story bible" }).click();
  const card = page.locator(".bible .card", { hasText: "Annie" });
  await expect(card).toContainText("2 here");
  await expect(page.locator(".bible .card", { hasText: "Il molo" })).toHaveCount(0); // not named here: under "Everyone else"
  await card.locator(".top").click();
  await expect(card).toContainText("Capitolo 2");
  await shot(page, "bible");
  // Names marked in the text (Settings › Works), not Annalisa.
  await page.evaluate(() => ((window as any).wbSettings.markNames = true));
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: /^Note$/ }).click();
  await expect(page.locator(".cm-bible-name")).toHaveCount(2);
  await expect(page.locator(".cm-bible-name").first()).toHaveAttribute("title", "Annie · Anna · la sorella");
  // Link it here: the first name without a link becomes a link to the entry, what was written kept as shown
  await more(page);
  await page.getByRole("menuitem", { name: "The story bible" }).click();
  const annie = page.locator(".bible .card", { hasText: "Annie" });
  if (!(await annie.getByRole("button", { name: "Link it here" }).isVisible())) await annie.locator(".top").click();
  await annie.getByRole("button", { name: "Link it here" }).click();
  await expect.poll(() => disk(page, "Romanzo/Capitolo 2.md")).toContain("[[Annie|Anna]] guarda il mare. Annie ride");
  expect(errors).toEqual([]);
});

test("Turn #tags into tags: a preview, then tags in the file list and the #tags out of the text", async ({ page }) => {
  const errors = await start(page);
  await put(page, { "Idee.md": "Un'idea al giorno. #ispirazione\n#mare/notte\nFine." });
  await page.waitForTimeout(300);
  await more(page);
  await page.getByRole("menuitem", { name: "Turn #tags into tags…" }).click();
  const d = page.getByRole("dialog", { name: "Turn #tags into tags" });
  await expect(d.locator(".tags li")).toHaveCount(2);
  await expect(d).toContainText("#mare/notte");
  await expect(d).toContainText("a new tag");
  await expect(d.locator(".diff .now").first()).toHaveText("Un'idea al giorno.");
  await shot(page, "tagmove");
  await d.getByRole("button", { name: "Move 2 tags" }).click();
  await expect(d).toContainText("2 tags put on 1 note");
  expect(await disk(page, "Idee.md")).toBe("Un'idea al giorno.\n\nFine.");
  await expect.poll(async () => (await disk(page, "_organizer/_categories.md")) ?? "").toContain("ispirazione");
  expect(errors).toEqual([]);
});
