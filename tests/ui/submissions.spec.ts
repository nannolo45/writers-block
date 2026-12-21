// Phase 7, Submissions: carried over from the plugin, at laptop and phone size. The demo vault holds the plugin's own
// files (`_submissions/`), so these also check that the app reads them as they are and writes them back the same way.
import { expect, test, type Page } from "@playwright/test";
import { moreItem } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const list = (page: Page, folder: string) => page.evaluate(async (f) => ((await (window as any).wbVault.list(f)) as { path: string }[]).map((e) => e.path), folder);
const row = (page: Page, name: string, kind: ".folder" | ":not(.folder)" | "" = "") =>
  page.locator(".files .item").filter({ has: page.locator(`.name${kind}`, { hasText: new RegExp(`^${name}$`) }) }).first();
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });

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
async function openNote(page: Page, ...names: string[]) {
  const note = names.pop()!;
  for (const n of names) await row(page, n, ".folder").click();
  await row(page, note, ":not(.folder)").click();
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
}
async function menu(page: Page, item: string) {
  await page.locator(".strip .send .appbtn, .tabs-bar button[aria-label=More]").first().click();
  await moreItem(page, item);
  await still(page);
}
const panel = (page: Page) => page.locator(".subs");

test("the plugin's submissions show: statuses, waits past the usual, the accepted-elsewhere banner", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, "Idee");
  await menu(page, "Submissions");
  const p = panel(page);
  await expect(p).toBeVisible();
  await expect(p.locator(".item")).toHaveCount(4);
  // Granta's usual wait is 120 days: La barca, sent 4 May, is past it.
  const barca = p.locator(".item", { hasText: "La barca" });
  await expect(barca.locator(".status")).toHaveText("Waiting");
  await expect(barca.locator(".when")).toHaveClass(/late/);
  await expect(barca.locator(".when")).toContainText("past the usual 120");
  // Il faro was accepted by Narrative and still waits at Nuovi Argomenti.
  await expect(p.locator(".banner")).toContainText("“Il faro” was accepted by Narrative and is still waiting at Nuovi Argomenti.");
  // Filters count each status.
  await p.getByRole("button", { name: /^Waiting/ }).click();
  await expect(p.locator(".item")).toHaveCount(2);
  await p.getByRole("button", { name: /^All/ }).click();
  // A row opens in place, with the piece's words against the magazine's limit.
  await barca.locator(".srow").click();
  await expect(barca.locator(".detail")).toContainText("Usual wait");
  await expect(barca.locator(".detail")).toContainText("limit 6,000");
  await shot(page, "submissions");
  // Withdraw it there: the banner goes, the submission is withdrawn in its file.
  await p.locator(".banner").getByRole("button", { name: "Withdraw it there" }).click();
  await expect(p.locator(".banner")).toHaveCount(0);
  await expect.poll(async () => JSON.parse(/```json\n([\s\S]*?)\n```/.exec(await disk(page, "_submissions/demo-0003.md"))![1]).status).toBe("withdrawn");
  expect(await disk(page, "_submissions/demo-0003.md")).toContain("Withdrawn after Narrative accepted it.");
  expect(errors).toEqual([]);
});

test("submit a note from its menu: words against the limit, the text kept as a version, the answer recorded", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, "Racconti", "Il faro", "Il faro");
  await menu(page, "Submit to a magazine…");
  const dlg = page.getByRole("dialog", { name: "New submission" });
  await expect(dlg).toBeVisible();
  await expect(dlg.locator(".pick")).toHaveText("Il faro");
  await dlg.getByPlaceholder("Type or pick a magazine").fill("Nuovi Argomenti");
  // Nuovi Argomenti takes 20 words; the story (what a reader sees, crossed-out text left out) is longer.
  await expect(dlg.locator(".words")).toHaveClass(/over/);
  await expect(dlg.locator(".words")).toContainText("over the limit of 20");
  await dlg.getByPlaceholder("Type or pick a magazine").fill("Ploughshares");
  await expect(dlg.locator(".words")).not.toHaveClass(/over/);
  await expect(dlg.locator(".check .desc")).toContainText("“Sent to Ploughshares, ");
  await shot(page, "submissions-new");
  await dlg.getByRole("button", { name: "Add submission" }).click();
  await expect(dlg).toHaveCount(0);

  const p = panel(page);
  const item = p.locator(".item.open");
  await expect(item).toContainText("Ploughshares");
  await expect(item.locator(".version")).toContainText("Sent to Ploughshares, ");
  // One file of its own, as the plugin writes it; the text as sent in Note Versions' folder for the note.
  const files = (await list(page, "_submissions")).filter((f) => !f.includes("demo-") && !f.endsWith("_magazines.md"));
  expect(files).toHaveLength(1);
  expect(await disk(page, files[0])).toMatch(/^Submission of “Il faro” to Ploughshares\. Kept by the Submissions plugin: change it there\.\n\n```json\n/);
  const versions = await list(page, "_versions/Racconti__Il faro__Il faro.md");
  expect(versions).toHaveLength(1);
  const version = await disk(page, versions[0]);
  expect(version).toMatch(/^# Sent to Ploughshares, /);
  expect(version).toContain("Alle sei il guardiano sale le scale.");

  // The text sent opens read-only.
  await item.getByRole("button", { name: "Open the version sent" }).click();
  await expect(page.getByRole("dialog")).toContainText("Alle sei il guardiano sale le scale.");
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // Record answer: accepted.
  await item.getByRole("button", { name: "Record answer" }).click();
  const ans = page.getByRole("dialog", { name: "Record answer" });
  await ans.getByRole("button", { name: "Accepted", exact: true }).click();
  await ans.getByPlaceholder("Paste their message here").fill("Yes, please!");
  await ans.getByRole("button", { name: "Save answer" }).click();
  await expect(p.locator(".item", { hasText: "Ploughshares" }).locator(".status")).toHaveText("Accepted");
  await expect.poll(async () => await disk(page, files[0])).toContain('"said": "Yes, please!"');
  // Il faro is now accepted twice and still waiting at Nuovi Argomenti: the banner names one of them.
  await expect(p.locator(".banner")).toContainText("is still waiting at Nuovi Argomenti");
  expect(errors).toEqual([]);
});

test("magazines: usual wait, simultaneous and the word limit, kept in the plugin's magazines file", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, "Idee");
  await menu(page, "Submissions");
  const p = panel(page);
  await p.getByRole("tab", { name: "Magazines" }).click();
  await expect(p.locator(".magcard")).toHaveCount(3);
  const granta = p.locator(".magcard", { hasText: "Granta" });
  await expect(granta).toContainText("6,000 words");
  await expect(granta).toContainText("Accepted");
  await shot(page, "submissions-magazines");
  await p.locator(".magcard", { hasText: "Narrative" }).click();
  const dlg = page.getByRole("dialog", { name: "Narrative" });
  await dlg.getByPlaceholder("No limit set").fill("3000");
  await dlg.getByRole("button", { name: "Not accepted" }).click();
  await dlg.getByRole("button", { name: "Save" }).click();
  await expect(p.locator(".magcard", { hasText: "Narrative" })).toContainText("3,000 words");
  await expect(p.locator(".magcard", { hasText: "Narrative" })).toContainText("Not accepted");
  const file = await disk(page, "_submissions/_magazines.md");
  const data = JSON.parse(/```json\n([\s\S]*?)\n```/.exec(file)![1]);
  expect(data.magazines.Narrative).toEqual({ usual: 90, simultaneous: false, words: 3000 });
  expect(data.magazines.Granta).toEqual({ usual: 120, simultaneous: true, words: 6000 });

  // Pieces: one card per piece, its chips open the submission.
  await p.getByRole("tab", { name: "Pieces" }).click();
  const faro = p.locator(".card", { hasText: "Il faro" });
  await expect(faro.locator(".sum")).toHaveText("Accepted by Narrative");
  await faro.getByRole("button", { name: "Nuovi Argomenti · Waiting" }).click();
  await expect(p.locator(".item.open")).toContainText("Nuovi Argomenti");
  expect(errors).toEqual([]);
});

test("submit from the file list's menu; a renamed note keeps its submissions", async ({ page }) => {
  const errors = await start(page);
  await row(page, "Corso", ".folder").click();
  const lezione = row(page, "Lezione 2", ":not(.folder)");
  if (isPhone(page)) {
    const box = (await lezione.boundingBox())!;
    await page.touchscreen.tap(box.x + 40, box.y + box.height / 2); // first, so the long press below is on a shown row
    await page.goBack();
    await still(page);
    await lezione.dispatchEvent("contextmenu");
  } else await lezione.click({ button: "right" });
  await moreItem(page, "Submit to a magazine…");
  const dlg = page.getByRole("dialog", { name: "New submission" });
  await expect(dlg.locator(".pick")).toHaveText("Lezione 2");
  await dlg.getByPlaceholder("Type or pick a magazine").fill("Granta");
  await dlg.getByRole("checkbox").uncheck();
  await dlg.getByRole("button", { name: "Add submission" }).click();
  await expect(panel(page).locator(".item.open")).toContainText("Lezione 2");
  await expect(panel(page).locator(".item.open .detail")).toContainText("Not saved");
  // Renamed in the vault (Obsidian, or the app): the submission follows, in its file too.
  await page.evaluate(() => (window as any).wbVault.rename("Corso/Lezione 2.md", "Corso/Lezione due.md"));
  await expect(panel(page).locator(".item.open .piece")).toHaveText("Lezione due");
  await expect
    .poll(async () => {
      for (const f of await list(page, "_submissions")) if ((await disk(page, f)).includes("Lezione due")) return f;
      return "";
    })
    .not.toBe("");
  expect(errors).toEqual([]);
});
