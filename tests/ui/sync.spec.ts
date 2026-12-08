// Phase 2 screens: the sync panel and Settings › Sync, at laptop and phone size, against the browser's pretend
// GitHub (app/ui/src/host.ts): set up by taking Obsidian's settings, Sync now, what the run says, the repair list.
import { expect, test, type Page } from "@playwright/test";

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

const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
const syncButton = (page: Page) => page.getByRole("button", { name: /^Sync: / }).first();
/** Opens the sync panel unless it is already showing (beside Settings on the laptop, under it on the phone). */
async function openSync(page: Page) {
  if (!(await page.locator(".panel").isVisible())) await syncButton(page).click();
  await expect(page.locator(".panel")).toBeVisible();
}

test("sync: not set up, then set up from Obsidian's settings, then Sync now", async ({ page }) => {
  const errors = await start(page);
  await syncButton(page).click();
  await expect(page.getByText("Sync keeps this vault the same on your devices")).toBeVisible();
  await page.getByRole("button", { name: "Set up sync" }).click();
  await expect(page.getByText("Simple GitHub Sync is set up in this vault's Obsidian.")).toBeVisible();
  await shot(page, "sync-setup");
  await page.getByRole("button", { name: "Use the settings from Obsidian" }).click();
  await expect(page.getByLabel("Repository")).toHaveValue("tom/notes");
  await expect(page.getByText(/Turn Simple GitHub Sync off on this device/)).toBeVisible();
  await expect(page.getByLabel("Token")).toHaveAttribute("placeholder", /Saved/);
  await page.getByLabel("This device's name").fill("Phone");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Check", exact: true }).click();
  await expect(page.getByText(/Found tom\/notes \(private\)\. This token may send to it\./)).toBeVisible();
  await shot(page, "sync-settings");

  // The panel: Sync now, then what it did.
  if (isPhone(page)) {
    await page.goBack(); // Settings › Sync's page, then the list of sections (0.23)
    await page.goBack();
  }
  await openSync(page);
  await page.getByRole("button", { name: "Sync now" }).click();
  await expect(page.getByText(/^1 received, 1 merged$/)).toBeVisible({ timeout: 5000 });
  // A merge that kept both texts somewhere is said in plain words.
  await expect(page.locator(".toast").filter({ hasText: "was changed here and on Laptop" })).toBeVisible();
  await page.locator(".entry summary").first().click();
  await expect(page.getByText(/Merged with Laptop: Racconti\/Il faro\.md \(1 place marked ⟦…⟧; their whole text is the version “Edit on Laptop, 9 Nov”\)/)).toBeVisible();
  await shot(page, "sync-panel");
  // The note that arrived is in the file list.
  await page.keyboard.press("Escape"); // the sync sheet closes
  if (isPhone(page)) await page.getByRole("tablist", { name: "Screens" }).getByRole("tab", { name: "Files" }).click();
  await expect(page.locator(".files .item .name", { hasText: /^Received from GitHub$/ })).toBeVisible();
  expect(errors).toEqual([]);
});

test("sync: a repair shows its list first and can be cancelled", async ({ page }) => {
  await start(page);
  await syncButton(page).click();
  await page.getByRole("button", { name: "Set up sync" }).click();
  await page.getByRole("button", { name: "Use the settings from Obsidian" }).click();
  if (isPhone(page)) {
    await page.goBack(); // Settings › Sync's page, then the list of sections (0.23)
    await page.goBack();
  }
  await openSync(page);
  await page.locator("summary", { hasText: "Repair" }).click();
  await page.getByRole("button", { name: "Make this device match GitHub" }).click();
  await expect(page.getByText("Deleting here (kept in the trash)")).toBeVisible();
  await expect(page.getByRole("checkbox")).toHaveCount(2);
  await shot(page, "sync-repair");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByText("Deleting here (kept in the trash)")).toHaveCount(0);
});

test("sync: nothing sticks out of the panel", async ({ page }) => {
  await start(page);
  await syncButton(page).click();
  await still(page);
  const wide = await page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    return [...document.querySelectorAll(".panel *, header *")]
      .filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && !el.closest("[inert]") && (r.right > w + 1 || r.left < -1);
      })
      .map((el) => el.className || el.tagName);
  });
  expect(wide).toEqual([]);
});
