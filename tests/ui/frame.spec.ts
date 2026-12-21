// Phase 4B, the frame (APP_DESIGN, sections 5–7), at laptop and phone size: one list of commands behind the ⋯ menu,
// the palette and the shortcuts; Settings › Shortcuts; back and forward; the right panel (Versions with History in
// it, Outline); Settings › Buttons (the toolbar editor, the note header in `_app/interface.md`, the slim toolbar
// with its View menu); Settings › Files and tags; Empty the trash; backup and restore; the ask rules.
import { expect, test, type Page } from "@playwright/test";
import { moreItem, openSection, openView } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const data = async (page: Page, path: string) => {
  const t: string | null = await disk(page, path);
  const m = t && /```json\n([\s\S]*?)\n```/.exec(t);
  return m ? JSON.parse(m[1]) : null;
};
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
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
const row = (page: Page, name: string) => page.locator(".files .item:not(.pinned)").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();
async function openNote(page: Page, folder: string | null, name: string) {
  if (folder) {
    const f = row(page, folder);
    if ((await f.getAttribute("aria-expanded")) !== "true") await f.click();
  }
  await row(page, name).click();
  await expect(page.locator(".cm-content")).toBeVisible();
}
/** ⋯ on the laptop, ⋮ on the phone (on the screen shown). */
async function more(page: Page) {
  if (isPhone(page)) await page.locator(".strip .send .appbtn").first().click();
  else await page.locator(".tabs-bar button[aria-label=More]").click();
  await expect(page.getByRole("menu")).toBeVisible();
}
async function openSettings(page: Page, section: string) {
  if (isPhone(page)) {
    await page.getByRole("tablist", { name: "Screens" }).getByRole("tab", { name: "Files" }).click();
    await still(page);
  }
  await more(page);
  await moreItem(page, "Settings");
  const s = page.locator(`#set-${section}`);
  await openSection(page, section);
  return s;
}

test("commands: the ⋯ menu in groups with shortcuts; the palette finds and runs a command", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, null, "Idee");
  await more(page);
  const menu = page.getByRole("menu");
  if (isPhone(page)) {
    // 0.47.0 (his pick): the phone's W menu is short; every other command is one search away
    await expect(menu.getByRole("menuitem", { name: "Settings" })).toBeVisible();
    await expect(menu.getByRole("menuitem", { name: "This note ›" })).toHaveCount(0);
    await shot(page, "menu-groups");
    await menu.getByRole("menuitem", { name: "Every command…" }).click();
  }
  else {
  // since 0.22: a few items, then the rest in groups, each a submenu with Back
  await expect(menu.getByRole("menuitem", { name: "This note ›" })).toBeVisible();
  await expect(menu.locator("[role=separator]").first()).toBeAttached();
  await shot(page, "menu-groups");
  await menu.getByRole("menuitem", { name: "Tools ›" }).click();
  await expect(menu.getByRole("menuitem", { name: /Search all notes/ })).toBeVisible();
  if (!isPhone(page)) await expect(menu.getByRole("menuitem", { name: /Search all notes/ })).toContainText("Ctrl+Shift+F");
  await menu.getByRole("menuitem", { name: "‹ Back" }).click();
  await expect(menu.getByRole("menuitem", { name: /Search commands/ })).toBeVisible();
  // the palette: Ctrl+K
    await page.keyboard.press("Escape");
    await page.keyboard.press("ControlOrMeta+k");
  }
  const pal = page.getByRole("dialog", { name: "Commands" });
  await expect(pal).toBeVisible();
  await page.keyboard.type("typew");
  await expect(pal.getByRole("option").first()).toContainText("Typewriter mode");
  await shot(page, "palette");
  await page.keyboard.press("Enter");
  await expect(pal).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).wbSettings.typewriter)).toBe(true);
  expect(errors).toEqual([]);
});

test("Settings › Shortcuts: groups are cards that fold; finding a command opens its group", async ({ page }) => {
  const errors = await start(page);
  const s = await openSettings(page, "shortcuts");
  const note = s.getByRole("button", { name: /^Note\b/ });
  await expect(note).toHaveAttribute("aria-expanded", "false");
  await expect(s.getByRole("button", { name: "Change the shortcut of New note" })).toHaveCount(0);
  await note.click();
  await expect(note).toHaveAttribute("aria-expanded", "true");
  await expect(s.getByRole("button", { name: "Change the shortcut of New note" })).toBeVisible();
  await note.click();
  await expect(s.getByRole("button", { name: "Change the shortcut of New note" })).toHaveCount(0);
  await s.getByRole("textbox", { name: "Find a command" }).fill("search all");
  await expect(s.getByRole("button", { name: "Change the shortcut of Search all notes" })).toBeVisible();
  await s.getByRole("textbox", { name: "Find a command" }).fill("");
  await s.getByRole("button", { name: "Open all", exact: true }).click();
  await expect(s.locator(".ghead[aria-expanded=false]")).toHaveCount(0);
  await s.getByRole("button", { name: "Close all", exact: true }).click();
  await expect(s.locator(".ghead[aria-expanded=true]")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("Settings › Shortcuts: press new keys; a taken one moves, and the usual comes back", async ({ page }) => {
  test.skip(isPhone(page), "keyboard shortcuts: laptop");
  const errors = await start(page);
  const s = await openSettings(page, "shortcuts");
  await s.getByRole("button", { name: "Open all", exact: true }).click();
  await s.getByRole("button", { name: "Change the shortcut of Search all notes" }).click();
  await page.keyboard.press("Control+Alt+g");
  await expect(s.getByRole("status")).toContainText("“Search all notes”: Ctrl+Alt+G");
  // a shortcut another command has: it moves here, and says so
  await s.getByRole("button", { name: "Change the shortcut of Full screen" }).click();
  await page.keyboard.press("Control+Alt+g");
  await expect(s.getByRole("status")).toContainText("was “Search all notes”'s");
  await s.getByRole("button", { name: "Change the shortcut of Search all notes" }).click();
  await page.keyboard.press("Control+Alt+h");
  await page.getByRole("button", { name: "Close", exact: true }).click();
  await openNote(page, null, "Idee");
  await page.locator(".files").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Control+Alt+h");
  await expect(page.locator(".files:visible [data-all] .vtn").first()).toHaveText("Search");
  // back to the usual
  const again = await openSettings(page, "shortcuts");
  await again.getByRole("button", { name: "Back to the usual shortcuts" }).click();
  expect(await page.evaluate(() => (window as any).wbSettings.shortcuts)).toEqual({});
  expect(errors).toEqual([]);
});

test("back and forward along the notes opened", async ({ page }) => {
  test.skip(isPhone(page), "the phone goes back along its screens");
  await start(page);
  await openNote(page, null, "Idee");
  await openNote(page, "Romanzo", "Capitolo 1");
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.locator(".tab.on")).toContainText("Idee");
  await page.getByRole("button", { name: "Forward", exact: true }).click();
  await expect(page.locator(".tab.on")).toContainText("Capitolo 1");
  await page.locator(".files").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("ControlOrMeta+BracketLeft");
  await expect(page.locator(".tab.on")).toContainText("Idee");
});

test("the right panel: Versions (save one, read it, put it back; every save at the end) and Outline", async ({ page }) => {
  const errors = await start(page);
  await openNote(page, "Racconti", "La barca");
  await more(page);
  await moreItem(page, "Versions of this note");
  // the note has headings (0.26, the laptop: the panel's switcher lists them)
  // 0.35.0: the Story tab comes first in a story, so Outline may be under More
  if (isPhone(page)) await expect(page.getByRole("tab", { name: "Outline" }).or(page.getByRole("button", { name: "More panels" }))).toBeVisible();
  await page.getByRole("button", { name: "Save a version…" }).click();
  await page.getByRole("dialog", { name: "Save a version" }).locator("input").fill("Prima");
  await page.getByRole("dialog", { name: "Save a version" }).getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".versions .vpick", { hasText: "Prima" })).toBeVisible();
  const files = await page.evaluate(async () => (await (window as any).wbVault.list("_versions/Racconti__La barca.md", false)).map((e: any) => e.path));
  expect(files.length).toBe(1);
  // change the note, then put the version back: the text before is kept as a version too
  await page.evaluate(() => (window as any).wbHooks().apply([{ from: 0, to: 0, insert: "NUOVO " }], "input"));
  await page.locator(".versions .vpick", { hasText: "Prima" }).click();
  await page.getByRole("button", { name: "Put this version back" }).click();
  await expect.poll(() => disk(page, "Racconti/La barca.md")).not.toContain("NUOVO");
  await expect(page.locator(".versions .vpick", { hasText: "Before restoring Prima" })).toBeVisible();
  await shot(page, "versions");
  // Outline: the headings, a tap goes there
  // 0.30.0: the laptop's panels side by side too (Bars: side by side), as on the phone
  if (await page.getByRole("tab", { name: "Outline" }).count()) await page.getByRole("tab", { name: "Outline" }).click();
  else {
    await page.getByRole("button", { name: "More panels" }).first().click();
    await page.locator(".menu").last().getByRole("menuitem", { name: /Outline$/ }).click();
  }
  await expect(page.locator(".outline button")).toHaveText(["La barca"]);
  expect(errors).toEqual([]);
});

test("Settings › Buttons: the toolbar editor and its preview; the slim toolbar and View; a note header button synced", async ({ page }) => {
  const errors = await start(page);
  const s = await openSettings(page, "buttons");
  // 0.27: a place opens on a tap; a button's settings open on a tap of its row
  await s.locator('[data-place="toolbar"]').click();
  // 0.46.0: a picture of the screen with the toolbar lit, the button being changed ringed
  await expect(s.locator(".mock .tbar.lit")).toBeVisible();
  // Filter by name: from Big to Small
  await s.locator(".spick", { hasText: "Filter by name" }).click();
  await expect(s.locator(".mock .mi.hl")).toHaveCount(1);
  await s.getByRole("radiogroup", { name: "Size of Filter by name" }).getByRole("radio", { name: "Small" }).click();
  await expect.poll(async () => (await data(page, "_organizer/_categories.md"))?.toolbars?.main?.find((x: any) => x.id === "search")?.size).toBe("s");
  // a header button
  await s.locator('[data-place="laptop"]').click();
  await expect(s.locator(".mock .lbar.lit")).toBeVisible();
  // 0.30.0: the app's own picker (groups open one at a time) in place of the system's list
  const addTypewriter = async (w: string) => {
    await s.getByRole("button", { name: w === "laptop" ? "Add a button to the laptop’s top bar" : "Add a button to the phone’s header" }).click(); // 0.37.0: the parts' names
    await page.locator(".menu").last().getByRole("menuitem", { name: "View ›" }).click();
    await page.locator(".menu").last().getByRole("menuitem", { name: "Typewriter mode" }).click();
  };
  await addTypewriter("laptop");
  if (isPhone(page)) {
    await s.locator('[data-place="phone"]').click();
    await addTypewriter("phone");
  }
  await expect.poll(async () => (await data(page, "_app/interface.md"))?.header?.laptop).toEqual(["view.typewriter"]);
  await shot(page, "buttons");
  // the usual toolbar (0.45.3: one toolbar, no switch): New note, New folder, List or grid, View, and the filter box
  await s.locator('[data-place="toolbar"]').click();
  await s.getByRole("button", { name: "Back to the usual toolbar" }).click();
  if (isPhone(page)) {
    await page.goBack(); // the section's page, then the list of sections (0.23)
    await page.goBack();
  }
  else await page.getByRole("button", { name: "Close", exact: true }).click();
  if (!isPhone(page)) await expect(page.locator(".tabs-bar button[aria-label='Typewriter mode']")).toBeVisible();
  await expect(page.locator(".files .tbtn[data-id=view]")).toBeVisible();
  await page.locator(".files .sfind input").fill("Lezione");
  await expect(page.locator(".files .item .name", { hasText: "Lezione 2" })).toBeVisible();
  await page.locator(".files .sfind input").fill("");
  await page.getByRole("button", { name: "View", exact: true }).click();
  await moreItem(page, "Sort…");
  await expect(page.locator(".files .panel")).toBeVisible();
  await shot(page, "slim");
  expect(errors).toEqual([]);
});

test("Settings › Files and tags: rename a tag, its colour, a view; what a row shows", async ({ page }) => {
  const errors = await start(page);
  let s = await openSettings(page, "tags");
  // 0.24: each tag a row with its preview; a tap opens its editor
  await s.locator(".tagrow", { hasText: "In progress" }).click();
  const name = s.getByLabel("Name of the tag");
  await expect(name).toHaveValue("In progress");
  await name.fill("Writing");
  await name.press("Enter");
  await expect.poll(async () => (await data(page, "_organizer/_categories.md"))?.categories?.find((c: any) => c.id === "active")?.name).toBe("Writing");
  await openSection(page, "views");
  s = page.locator("#set-views");
  await s.getByRole("button", { name: "+ New view" }).click();
  await expect.poll(async () => (await data(page, "_organizer/_categories.md"))?.views?.length).toBe(1);
  await openSection(page, "files");
  s = page.locator("#set-files");
  await s.getByRole("switch", { name: "Tag pills" }).click({ force: true });
  expect(await page.evaluate(() => (window as any).wbSettings.fo.rowInfo.tags)).toBe(false);
  await shot(page, "files-settings");
  expect(errors).toEqual([]);
});

test("Empty the trash: asks first, then only the trash is gone", async ({ page }) => {
  const errors = await start(page);
  await openView(page, "Trash");
  await expect(page.locator(".files .item .name", { hasText: "Vecchia nota" })).toBeVisible();
  await page.getByRole("button", { name: "Empty the trash…" }).click();
  const d = page.getByRole("dialog", { name: "Empty the trash?" });
  await expect(d).toContainText("deleted for good");
  await d.getByRole("button", { name: "Empty the trash" }).click();
  await expect.poll(() => disk(page, "_trash/Vecchia nota.md")).toBe(null);
  expect(await disk(page, "Idee.md")).toBe("Un'idea al giorno.");
  expect(errors).toEqual([]);
});

test("backup and restore; the ask rules with a tag", async ({ page }) => {
  const errors = await start(page);
  let s = await openSettings(page, "sync");
  await s.getByRole("button", { name: "Use the settings from Obsidian" }).click();
  await s.getByRole("button", { name: "Back up now" }).click();
  await expect(s.getByRole("status")).toContainText(/Backup made: \d+ files/);
  await expect(s.getByText(/Last backup: /)).toBeVisible();
  await page.evaluate(() => (window as any).wbVault.write("Idee.md", "Changed after the backup."));
  await s.getByRole("button", { name: "Restore from the last backup…" }).click();
  await expect(s.locator(".restore")).toContainText("Idee.md");
  await s.getByRole("button", { name: /^Restore \d+ file/ }).click();
  await expect.poll(() => disk(page, "Idee.md")).toBe("Un'idea al giorno.");
  expect(await disk(page, "_trash/Idee.md")).toBe("Changed after the backup.");
  // the ask rules: when rules say so, a tag
  await s.getByRole("button", { name: "When rules say so" }).click();
  await s.getByRole("button", { name: "Add a rule" }).click();
  await page.locator(".menu").last().getByRole("menuitem", { name: "A tag" }).click();
  await s.locator(".rule").last().getByText("In progress").click();
  await expect.poll(() => page.evaluate(() => (window as any).wbSync.info.settings.ask_rules.some((r: any) => r.kind === "tag" && r.values.includes("active")))).toBe(true);
  await shot(page, "sync-more");
  expect(errors).toEqual([]);
});
