// 0.35.0: the Story panel's timeline (his pick, design H) and his flows (Settings › Views and works › Flow), at laptop
// and phone size: "Part … ›" under a part's title opens it; the stages follow the story's flow; a flow of his own,
// made from a ready one, used for every story and written to `_works/_flows.md`; the laptop's keys.
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const heads = (page: Page) => page.locator(".story .tl .nm").allTextContents();

test("the Story panel: the timeline of the story's flow; his own flow, used for every story; the laptop's keys", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".library")).toBeVisible();
  await page.evaluate(() => (window as any).wbWs.openNote("Racconti/La barca.md"));
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: /^Note$/ }).click();
  else await page.locator(".tab", { hasText: "La barca" }).first().click();

  // the note says what it is part of; no "Open its story" chip
  await expect(page.locator(".partof")).toHaveText(/Short story, at Plan/);
  await expect(page.locator(".chip", { hasText: "Open its story" })).toHaveCount(0);
  await page.locator(".partof").click();
  await expect(page.locator(".story")).toBeVisible();
  expect(await heads(page)).toEqual(["Plan", "Write", "Edit", "Submit"]);
  // the stage it is at is open; another opens in its place
  await expect(page.locator(".story .tl.open")).toContainText("Plan");
  await page.locator(".story .tl", { hasText: "Edit" }).click();
  await expect(page.locator(".story .tl.open")).toContainText("Edit");
  await expect(page.locator(".story .tlb")).toContainText("Step 1 of");
  // moved on: Plan is done, Write is where it is
  await page.locator(".story .tl", { hasText: "Plan" }).click();
  await page.getByRole("button", { name: "Done with Plan: on to Write" }).click();
  await expect(page.locator(".story .tl.open")).toContainText("Write");
  await expect(page.locator(".story .tl", { hasText: "Plan" }).locator(".c.done")).toBeVisible();

  // Settings › Flow: Pantser made his own, then used for every story
  await page.getByRole("button", { name: "Your flows…" }).click();
  await expect(page.locator("#set-flow")).toBeVisible();
  await page.locator(".fhead", { hasText: "Pantser" }).click();
  await page.getByRole("button", { name: "Make my own from it" }).click();
  await expect(page.locator(".flow.open .fn")).toContainText("My pantser");
  await page.getByRole("button", { name: "Use for every story" }).click();
  await expect(page.locator(".flow.open .tag", { hasText: "Every story" })).toBeVisible();
  await expect.poll(async () => JSON.parse(/```json\n([\s\S]*?)\n```/.exec((await disk(page, "_works/_flows.md")) ?? "")?.[1] ?? "{}").mine?.[0]?.stages).toEqual(["write", "edit", "submit"]);
  // back to the story: no Plan any more
  // (the laptop shows the Story panel beside Settings: it changed already)
  if (isPhone(page)) {
    for (let i = 0; i < 4 && (await page.locator(".over").count()); i++) {
      await page.evaluate(() => history.back());
      await page.waitForTimeout(250);
    }
    await page.locator(".strip .names .name", { hasText: /^Note$/ }).click();
    await page.locator(".partof").click();
  } else await page.locator(".tab", { hasText: "La barca" }).first().click();
  await expect.poll(() => heads(page)).toEqual(["Write", "Edit", "Submit"]);

  // 0.36.0: revision passes inside Edit; what is kept is tagged with its pass, and a tag shows only those
  if (!(await page.locator(".story .tl.open", { hasText: "Write" }).count())) await page.locator(".story .tl", { hasText: "Write" }).click();
  await page.getByRole("button", { name: "Done with Write: on to Edit" }).click();
  await expect(page.locator(".story .pass")).toHaveCount(1);
  await page.getByRole("button", { name: /Start pass 2/ }).click();
  await page.locator(".story input.pname").fill("Lines");
  await page.keyboard.press("Enter");
  await expect(page.locator(".story .pass.on")).toContainText("Lines");
  await expect(page.locator(".story .ver", { hasText: "End of pass 1" })).toContainText("Pass 1");
  if (isPhone(page)) await page.locator(".pbar .ptab", { hasText: "Versions" }).click();
  else await page.locator(".side .pdtabs").getByRole("tab", { name: "Versions", exact: true }).click();
  await page.locator(".vrow .stag", { hasText: "Pass 1" }).click();
  await expect(page.locator(".tagf .tf.on")).toHaveText("Pass 1");
  await page.locator(".vrow .stag", { hasText: "Pass 1" }).click();
  await expect(page.locator(".vrow")).toHaveCount(1);
  if (isPhone(page)) await page.locator(".pbar .ptab", { hasText: "Story" }).click();
  else await page.locator(".side .pdtabs").getByRole("tab", { name: "Story", exact: true }).click();

  if (!isPhone(page)) {
    // the laptop's keys: in and out, a stage by number, arrows, Esc back to the text
    await page.locator(".cm-content").last().click();
    await page.keyboard.press("Control+Shift+2");
    await expect(page.locator(".story .tl.open")).toContainText("Edit");
    await expect(page.locator(".story .tl.open")).toBeFocused();
    await expect(page.locator(".status .swhere")).toHaveText("Story › Edit");
    await page.keyboard.press("ArrowDown");
    await expect(page.locator(".status .swhere")).toHaveText(/Story › Edit › Step/);
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".story .tl.open")).toBeFocused();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator(".story .tl.open")).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(page.locator(".cm-content").last()).toBeFocused();
    await page.keyboard.press("Control+Shift+S");
    await expect(page.locator(".story [data-tl]:focus")).toHaveCount(1);
    await page.keyboard.press("Control+Shift+S");
    await expect(page.locator(".cm-content").last()).toBeFocused();
    // 0.36.1: right-click on selected words: Comment on them
    await page.keyboard.press("Control+Home");
    await page.keyboard.press("Shift+End");
    await page.locator(".cm-line").first().click({ button: "right" });
    await page.locator(".menu").last().getByRole("menuitem", { name: /Comment on the selection/ }).click();
    await expect(page.locator(".comments textarea, .card.draft textarea").first()).toBeVisible();
  } else {
    // 0.36.1: Comment sits in the toolbar above the keyboard
    await page.locator(".strip .names .name", { hasText: /^Note$/ }).click();
    await page.locator(".cm-content").last().click();
    await expect(page.getByRole("button", { name: "Comment on the selection" })).toBeVisible();
  }
  expect(errors).toEqual([]);
});
