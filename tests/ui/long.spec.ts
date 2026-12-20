// Phase 6: comments, versions compared with the note, automatic versions, Export as…. Against the demo vault in
// memory (host.ts), at laptop and phone size.
import { expect, test, type Page } from "@playwright/test";
import { moreItem } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
const row = (page: Page, name: string) => page.locator(".files .item:not(.pinned)").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const SIDE = "_comments/Racconti__Il faro__Appunti.md.md";

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
  for (const folder of ["Racconti", "Il faro"]) {
    const f = row(page, folder);
    if ((await f.getAttribute("aria-expanded")) !== "true") await f.click();
  }
  await row(page, "Appunti").click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
  return errors;
}

async function command(page: Page, name: string | RegExp) {
  if (isPhone(page)) await page.locator(".screen:not([inert]) :is(header, .ftail) button[aria-label=More]").first().click();
  else await page.locator(".tabs-bar button[aria-label=More]").click();
  await moreItem(page, name);
}

async function selectWords(page: Page, words: string) {
  await page.evaluate((w) => {
    const h = (window as any).wbHooks();
    const at = (h.text() as string).indexOf(w);
    h.select(at, at + w.length);
  }, words);
}

test("comments: on the selected words, marked in the text, replied to and resolved; the plugin's file is written", async ({ page }) => {
  const errors = await start(page);
  await selectWords(page, "troppo calmo");
  await command(page, "Comment on the selection");
  const panel = page.locator(".comments");
  await expect(panel.locator(".draft .quote")).toContainText("troppo calmo");
  await panel.locator(".draft textarea").fill("Ripetizione voluta?");
  await panel.locator(".draft .cat", { hasText: "Question" }).click();
  await panel.getByRole("button", { name: "Comment", exact: true }).click();
  const card = panel.locator(".card").filter({ hasText: "Ripetizione voluta?" });
  await expect(card).toBeVisible();
  await expect(card.locator(".cat")).toHaveText("Question");
  await expect.poll(() => disk(page, SIDE)).toContain("Ripetizione voluta?");
  expect(await disk(page, SIDE)).toContain('"quote": "troppo calmo"');
  // a reply
  await card.getByRole("button", { name: "Reply" }).click();
  await card.locator("textarea").fill("Sì, la lascio.");
  await card.getByRole("button", { name: "Reply" }).click();
  await expect(card.locator(".reply")).toContainText("Sì, la lascio.");
  await shot(page, "comments-panel");
  // marked in the text; a tap on the words opens it
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Note$/ }).click();
    await still(page);
  }
  const mark = page.locator(".cm-content .nc-hl");
  await expect(mark).toHaveText("troppo calmo");
  if (!isPhone(page)) await expect(page.locator("footer.status")).toContainText("1 comment");
  await mark.click();
  await still(page);
  await expect(page.locator(".comments .card.focus")).toContainText("Ripetizione voluta?");
  // typing before it keeps it on its words; resolving fades it and hides it from Open
  await page.locator(".comments .card.focus").getByRole("button", { name: "Resolve" }).click();
  await expect.poll(async () => JSON.parse(/```json\n([\s\S]*)\n```/.exec((await disk(page, SIDE)) ?? "")![1]).threads[0].status).toBe("resolved");
  await page.locator(".comments").getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator(".comments .card")).toHaveCount(0);
  await expect(page.locator(".comments")).toContainText("1 resolved");
  expect(errors).toEqual([]);
});

test("comments: a comment written by Obsidian's plugin shows on its words", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const v = (window as any).wbVault;
    const t = { id: "obs1", category: "issue", status: "open", author: "Obsidian", created: "2026-11-01T10:00:00.000Z", text: "Da Obsidian", anchor: { quote: "Vedi", length: 4, prefix: "calmo.\n\n", suffix: " [[Il faro]]", hint: 31 }, replies: [] };
    await v.write("_comments/Racconti__Il faro__Appunti.md.md", "# Comments for Racconti/Il faro/Appunti.md\n\n```json\n" + JSON.stringify({ version: 1, notePath: "Racconti/Il faro/Appunti.md", threads: [t] }, null, 2) + "\n```\n");
  });
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  for (const folder of ["Racconti", "Il faro"]) {
    const f = row(page, folder);
    if ((await f.getAttribute("aria-expanded")) !== "true") await f.click();
  }
  await row(page, "Appunti").click();
  await still(page);
  await expect(page.locator(".cm-content .nc-hl")).toHaveText("Vedi");
});

test("versions: a saved version compared with the note, in the panel and in the text", async ({ page }) => {
  const errors = await start(page);
  await command(page, "Versions of this note");
  await page.locator(".versions").getByRole("button", { name: "Save a version…" }).click();
  await page.locator(".dialog input").fill("Prima");
  await page.locator(".dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".versions .vpick .nm", { hasText: "Prima" })).toBeVisible();
  // change the note
  await page.evaluate(() => {
    const h = (window as any).wbHooks();
    const t: string = h.text();
    h.apply([{ from: t.indexOf("troppo calmo"), to: t.indexOf("troppo calmo") + 12, insert: "fin troppo immobile" }], "input");
  });
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Panels$/ }).click();
    await still(page);
  }
  await page.locator(".versions .vpick", { hasText: "Prima" }).click();
  await expect(page.locator(".versions .diff .ins")).toContainText("fin troppo immobile");
  await expect(page.locator(".versions .diff .ins .x").first()).toHaveText("fin");
  await expect(page.locator(".versions .diff .del .x").first()).toContainText("troppo");
  await shot(page, "versions-changes");
  await page.locator(".versions").getByRole("button", { name: "Show in the note" }).click();
  if (isPhone(page)) await still(page);
  await expect(page.locator(".comparing")).toContainText("Prima");
  await expect(page.locator(".cm-content .nv-m-add").first()).toBeVisible();
  await expect(page.locator(".cm-content .nv-m-del").first()).toContainText("troppo");
  await page.locator(".comparing").getByRole("button", { name: "Stop showing" }).click();
  await expect(page.locator(".cm-content .nv-m-add")).toHaveCount(0);
  // rename from its menu
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Panels$/ }).click();
    await still(page);
  }
  await page.locator(".versions .vrow", { hasText: "Prima" }).locator(".more").click();
  await moreItem(page, "Rename…");
  await page.locator(".dialog input").fill("La prima stesura");
  await page.locator(".dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".versions .vpick .nm", { hasText: "La prima stesura" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("versions: only the last 5 show, the older ones under one tap", async ({ page }) => {
  const errors = await start(page);
  await command(page, "Versions of this note");
  for (let i = 1; i <= 7; i++) {
    await page.locator(".versions").getByRole("button", { name: "Save a version…" }).click();
    await page.locator(".dialog input").fill(`Giro ${i}`);
    await page.locator(".dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.locator(".versions .vpick .nm", { hasText: `Giro ${i}` })).toBeVisible();
  }
  await expect(page.locator(".versions .vrow")).toHaveCount(5);
  await expect(page.locator(".versions .vrow").first()).toContainText("Giro 7");
  await expect(page.locator(".versions .vpick .nm", { hasText: "Giro 1" })).toHaveCount(0);
  const more = page.locator(".versions .vmore");
  await expect(more).toHaveText(/Show \d+ older versions?/);
  await more.click();
  await expect(page.locator(".versions .vpick .nm", { hasText: "Giro 1" })).toBeVisible();
  await shot(page, "versions-older");
  await expect(more).toHaveText("Show only the last 5");
  await more.click();
  await expect(page.locator(".versions .vrow")).toHaveCount(5);
  expect(errors).toEqual([]);
});

test("export as Markdown with comments, and as PDF", async ({ page }) => {
  const errors = await start(page);
  await selectWords(page, "troppo calmo");
  await command(page, "Comment on the selection");
  await page.locator(".comments .draft textarea").fill("Ripetizione?");
  await page.locator(".comments").getByRole("button", { name: "Comment", exact: true }).click();
  await expect(page.locator(".comments .card")).toHaveCount(1);
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Note$/ }).click();
    await still(page);
  }
  await command(page, "Export as…");
  await page.locator(".dialog .fmt", { hasText: "Markdown" }).click();
  await shot(page, "export");
  await page.locator(".dialog").getByRole("button", { name: "Export", exact: true }).click();
  await expect.poll(() => disk(page, "Exports/Appunti.md")).toContain("troppo calmo[^c1]");
  expect(await disk(page, "Exports/Appunti.md")).toContain("Ripetizione?");
  await expect(page.locator(".toast", { hasText: "Exported to Exports/Appunti.md" })).toBeVisible();
  await command(page, "Export as…");
  await page.locator(".dialog .fmt", { hasText: "PDF" }).click();
  await page.locator(".dialog").getByRole("button", { name: "Export", exact: true }).click();
  await expect.poll(() => disk(page, "Exports/Appunti.pdf")).toContain('#"Ripetizione?"');
  expect(await disk(page, "Exports/Appunti.pdf")).toMatch(/^%PDF/);
  await command(page, "Export as…");
  await page.locator(".dialog .fmt", { hasText: "Word" }).click();
  await page.locator(".dialog").getByRole("button", { name: "Export", exact: true }).click();
  await expect.poll(async () => (await page.evaluate(() => (window as any).wbVault.stat("Exports/Appunti.docx")))?.size ?? 0).toBeGreaterThan(1000);
  expect(errors).toEqual([]);
});

test("automatic versions: coming back to a note after a break keeps the text from before", async ({ page }) => {
  await page.goto("/");
  // A break of one second, so the test need not wait a day.
  await page.evaluate(() => ((window as any).wbSettings.autoGapHours = 1 / 3600));
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await row(page, "Idee").click();
  await still(page);
  await page.waitForTimeout(1500);
  await page.locator(".cm-content").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" E un'altra.");
  await expect.poll(async () => (await page.evaluate(() => (window as any).wbVault.list("_versions/Idee.md", false))).length, { timeout: 8000 }).toBe(1);
  const files = await page.evaluate(() => (window as any).wbVault.list("_versions/Idee.md", false));
  const kept = await disk(page, files[0].path);
  expect(kept).toContain("Un'idea al giorno.");
  expect(kept).not.toContain("un'altra");
  expect(kept).toContain("V1");
});

test("import a Word file as a novel, chapter by chapter; a chapter's status and synopsis in the binder", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await page.evaluate(() => (window as any).wbVault.write("Libro.md", "# Uno\n\nLa prima parte, *breve*.\n\n# Due\n\nLa seconda parte.\n"));
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await row(page, "Libro").click();
  await still(page);
  await command(page, "Export as…");
  await page.locator(".dialog .fmt", { hasText: "Word" }).click();
  await page.locator(".dialog").getByRole("button", { name: "Export", exact: true }).click();
  await expect.poll(async () => (await page.evaluate(() => (window as any).wbVault.stat("Exports/Libro.docx")))?.size ?? 0).toBeGreaterThan(1000);
  // Import it back
  await command(page, "Import a Word file or Scrivener project…");
  await page.locator(".dialog .vrow", { hasText: "Exports/Libro.docx" }).click();
  await expect(page.locator(".dialog")).toContainText("2 chapters");
  await expect(page.locator(".dialog [role=radio][aria-checked=true]", { hasText: "A note per chapter" })).toBeVisible();
  await expect(page.locator(".dialog [role=radio][aria-checked=true]", { hasText: "A novel" })).toBeVisible();
  await shot(page, "import");
  await page.locator(".dialog").getByRole("button", { name: "Import", exact: true }).click();
  await expect.poll(() => disk(page, "Exports/Libro/01 Uno.md")).toContain("La prima parte, *breve*.");
  expect(await disk(page, "Exports/Libro/02 Due.md")).toContain("La seconda parte.");
  // the work's binder: a status pill per chapter
  if (isPhone(page)) await still(page);
  const item = page.locator(".binder .bitem", { hasText: "01 Uno" }).first();
  await expect(item).toBeVisible();
  await item.locator(".stpill").click();
  await moreItem(page, "First draft");
  await expect.poll(() => disk(page, "Exports/Libro/01 Uno.md")).toMatch(/^---\nstatus: first draft\n---\n/);
  await expect(item.locator(".stpill")).toHaveText("First draft");
  await item.locator(".stpill").click();
  await moreItem(page, "Write a synopsis…");
  await page.locator(".dialog textarea").fill("Si comincia.");
  await page.locator(".dialog").getByRole("button", { name: "Save" }).click();
  await expect(item.locator(".syn")).toHaveText("Si comincia.");
  expect(await disk(page, "Exports/Libro/01 Uno.md")).toContain("synopsis: Si comincia.");
  await shot(page, "binder-status");
  // Compile… the novel: EPUB, then PDF
  await page.getByRole("button", { name: "Compile…" }).first().click();
  await expect(page.locator(".dialog .item")).toHaveCount(2);
  await expect(page.locator(".dialog .item").first()).toContainText("Uno"); // "01 " left out
  await page.locator(".dialog .fmt", { hasText: "EPUB" }).click();
  await shot(page, "compile");
  await page.locator(".dialog").getByRole("button", { name: "Compile", exact: true }).click();
  await expect.poll(async () => (await page.evaluate(() => (window as any).wbVault.stat("Exports/Libro.epub")))?.size ?? 0).toBeGreaterThan(1000);
  await page.getByRole("button", { name: "Compile…" }).first().click();
  await page.locator(".dialog .fmt", { hasText: "PDF" }).click();
  await page.locator(".dialog").getByRole("button", { name: "Compile", exact: true }).click();
  await expect.poll(() => disk(page, "Exports/Libro.pdf")).toContain("#outline(");
  expect(await disk(page, "Exports/Libro.pdf")).toContain('#wbchapter("", [#"Due"], mark: 1)');
  expect(errors).toEqual([]);
});

test("import a Scrivener project from the vault as a novel", async ({ page }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    const v = (window as any).wbVault;
    const U = (k: string) => `${k.padStart(8, "0")}-0000-4000-8000-000000000000`.toUpperCase();
    const HEAD = String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl\f0\fswiss Helvetica;}\pard\f0\fs24 `;
    await v.write("Mio.scriv/Mio.scrivx", `<?xml version="1.0"?><ScrivenerProject><Binder><BinderItem UUID="${U("a1")}" Type="DraftFolder"><Title>Bozza</Title><Children><BinderItem UUID="${U("a2")}" Type="Text"><Title>Uno</Title></BinderItem></Children></BinderItem></Binder></ScrivenerProject>`);
    await v.write(`Mio.scriv/Files/Data/${U("a2")}/content.rtf`, HEAD + "Il primo capitolo.}");
  });
  await command(page, "Import a Word file or Scrivener project…");
  await page.locator(".dialog [role=radio]", { hasText: "Scrivener project" }).click();
  await page.locator(".dialog .vrow", { hasText: "Mio.scriv" }).click();
  await expect(page.locator(".dialog")).toContainText("1 document in");
  await page.locator(".dialog").getByRole("button", { name: "Import", exact: true }).click();
  await expect.poll(() => disk(page, "Mio/Bozza/Uno.md")).toContain("Il primo capitolo.");
  await expect(page.locator(".toast", { hasText: "Imported “Mio”" })).toBeVisible();
});
