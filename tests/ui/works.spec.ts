// Phase 4C, the Library and works (APP_DESIGN sections 3–5; decision 13, B: his tags mean kinds), at laptop and phone
// size: the Library's shelves from his genre tags; a work's home and its modes; the phone's rows per mode, at most
// four names, with the chip under the title; "This is a novel…" and "Make it a story…" writing `_works`; the Plan tab;
// words per day kept in `_stats/<device>.md`. What the vault holds afterwards is checked in the files.
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const data = async (page: Page, path: string) => {
  const t: string | null = await disk(page, path);
  const m = t && /```json\n([\s\S]*?)\n```/.exec(t);
  return m ? JSON.parse(m[1]) : null;
};
const rowNames = (page: Page) => page.locator(".strip .names .name").allTextContents();

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".library")).toBeVisible();
  return errors;
}
async function toLibrary(page: Page) {
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: "Library" }).click();
  else await page.getByRole("button", { name: "Library" }).first().click();
  await expect(page.locator(".library")).toBeVisible();
}

test("the Library: shelves from his tags, pick up where you left off, out in the world, this week", async ({ page }) => {
  const errors = await start(page);
  // the folder Racconti carries his tag "Racconti", which means short stories: what is right inside it is on the shelf
  const shelf = page.locator(".shelf[data-shelf='short']");
  await expect(shelf.locator("h2")).toContainText("Short stories");
  await expect(shelf.locator(".work strong")).toHaveText(["Il faro", "La barca", "Una storia dal titolo molto lungo che non entra in una sola riga"]);
  await expect(shelf.locator(".work").first()).toContainText("genre Racconti");
  await expect(page.locator(".library .pick").first()).toContainText("Capitolo 1");
  await expect(page.locator(".library")).toContainText("waiting");
  await expect(page.locator(".library .bars .col")).toHaveCount(7);
  if (isPhone(page)) expect(await rowNames(page)).toEqual(["Library", "Files", "Note", "Panels"]);
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-library.png` });
  expect(errors).toEqual([]);
});

test("a short story from the shelf: its home, then Plan, Write and Edit; rows per mode on the phone, with the chip", async ({ page }) => {
  const errors = await start(page);
  await page.locator(".shelf[data-shelf='short'] .work", { hasText: "La barca" }).click();
  await expect(page.locator(".home h1")).toHaveText("La barca");
  if (isPhone(page)) {
    expect(await rowNames(page)).toEqual(["Binder", "Note", "Panels"]);
    await expect(page.locator(".screen.here .onehead .chip")).toContainText("Short story");
    await page.locator(".screen.here .onehead .chip").click();
    await page.getByRole("menuitem", { name: "Plan" }).click();
    expect(await rowNames(page)).toEqual(["Binder", "Plan", "Map", "Panels"]);
    await expect(page.locator(".strip .names .name.on")).toHaveText("Plan");
    await page.locator(".strip .names .name", { hasText: "Binder" }).click();
    await page.locator(".screen.here .onehead .chip").click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    expect(await rowNames(page)).toEqual(["Binder", "Manuscript", "Board", "Panels"]);
    await page.locator(".strip .names .name", { hasText: "Board" }).click();
    await expect(page.locator(".story-pane .sp-seg").first()).toContainText("Revision");
    await page.locator(".strip .names .name", { hasText: "Binder" }).click();
    await page.locator(".screen.here .onehead .chip").click();
    await page.getByRole("menuitem", { name: "Write" }).click();
    expect(await rowNames(page)).toEqual(["Binder", "Note", "Panels"]);
    await expect(page.locator(".screen.here .onehead .tct")).toHaveText("La barca");
    // every name of every row in sight at 390 px
    for (const n of await page.locator(".strip .names .name").all()) {
      const b = (await n.boundingBox())!;
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(390);
    }
  } else {
    const modes = page.locator(".tabs-bar .modes").first().locator(".mode");
    await expect(modes).toHaveText(["Plan", "Write", "Edit", "Submit"]);
    await modes.filter({ hasText: "Plan" }).click();
    await expect(page.locator(".story-body .sp-main")).toBeVisible();
    // Story Planner's own header gives way to the modes: no kinds, no Plan ⇄ Map ⇄ Edit
    await expect(page.locator(".story-top .sp-kinds")).toHaveCount(0);
    await expect(page.locator(".story-top .sp-views")).toHaveCount(0);
    await page.locator(".modes.sub .mode", { hasText: "Map" }).click();
    await expect.poll(() => page.evaluate(() => (window as any).wbPlanner.shownView)).toBe("map");
    await modes.filter({ hasText: "Write" }).click();
    await expect(page.locator(".editor-wrap:not(.gone) .cm-content")).toContainText("Una barca senza luci");
    await modes.filter({ hasText: "Edit" }).click();
    await expect(page.locator("section.with-editor")).toBeVisible();
    // the left side's first tab is the work's binder
    await expect(page.locator(".vtab").first()).toHaveAttribute("aria-label", "Work");
  }
  // a story planned for the first time gets its plan (Story Planner in Obsidian opens it too); the kind came from the tag,
  // and nothing was written in _works
  await expect.poll(() => data(page, "_planner/Racconti__La barca · note.md")).toMatchObject({ folder: "Racconti/La barca.md", kind: "short" });
  expect(await disk(page, "_works/Racconti__La barca · note.md")).toBeNull();
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-work-modes.png` });
  expect(errors).toEqual([]);
});

test("This is a novel… from the file list writes _works; the Library puts it on the Novels shelf; New work makes one", async ({ page }) => {
  const errors = await start(page);
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: "Files" }).click();
  const row = page.locator(".files .item").filter({ has: page.locator(".name", { hasText: /^Romanzo$/ }) }).first();
  if (isPhone(page)) {
    const b = (await row.boundingBox())!;
    await row.dispatchEvent("pointerdown", { pointerType: "touch", pointerId: 3, button: 0, clientX: b.x + 60, clientY: b.y + b.height / 2, isPrimary: true });
    await page.waitForTimeout(600);
    await row.dispatchEvent("pointerup", { pointerType: "touch", pointerId: 3 });
  } else await row.click({ button: "right" });
  await page.getByRole("menuitem", { name: "This is a work…" }).click();
  await page.getByRole("menuitem", { name: "This is a novel" }).click();
  await expect.poll(() => data(page, "_works/Romanzo.md")).toMatchObject({ path: "Romanzo", kind: "novel" });
  await toLibrary(page);
  await expect(page.locator(".shelf[data-shelf='novel'] .work")).toHaveText(/Romanzo/);
  // New work…: a novel is a folder with a first chapter and a Bible
  await page.getByRole("button", { name: "New work…" }).click();
  await page.getByRole("radio", { name: "Novel" }).click();
  await page.getByRole("textbox", { name: "Name" }).fill("Il mare");
  await page.getByRole("button", { name: "Make it" }).click();
  await expect(page.locator(".home h1")).toHaveText("Il mare");
  await expect.poll(() => data(page, "_works/Il mare.md")).toMatchObject({ kind: "novel" });
  expect(await disk(page, "Il mare/Chapter 1.md")).toContain("# Chapter 1");
  await expect(page.locator(".home section[aria-label=Binder]")).toContainText("Chapter 1");
  expect(errors).toEqual([]);
});

test("a novel's binder: the manuscript, then its Bible by group; on the phone, Plan's row shows the Bible", async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(async (f) => {
    for (const [p, t] of Object.entries(f)) await (window as any).wbVault.write(p, t);
  }, {
    "_works/Romanzo.md": 'How Writer’s Block treats “Romanzo”.\n\n```json\n{"path": "Romanzo", "kind": "novel"}\n```\n',
    "Romanzo/Bible/People/Annie.md": "---\naliases: [Anna]\n---\n# Annie\n",
    "Romanzo/Bible/Places/Il molo.md": "# Il molo\n",
  });
  await page.waitForTimeout(300);
  await page.locator(".shelf[data-shelf='novel'] .work", { hasText: "Romanzo" }).click();
  await expect(page.locator(".home h1")).toHaveText("Romanzo");
  const bible = page.locator(".screen.here section[aria-label=Bible], .home:visible section[aria-label=Bible]").first();
  await expect(bible).toContainText("People");
  await expect(bible.locator(".brow")).toHaveText(["Annie", "Il molo"]);
  await expect(page.locator(".home:visible section[aria-label=Binder]").first()).not.toContainText("Annie");
  if (isPhone(page)) {
    await page.locator(".screen.here .onehead .chip").click();
    await page.getByRole("menuitem", { name: "Plan" }).click();
    expect(await rowNames(page)).toEqual(["Binder", "Plan", "Map", "Bible"]);
    await page.locator(".strip .names .name", { hasText: "Bible" }).click();
    await page.locator(".screen.here .bible").getByRole("button", { name: /Everyone else/ }).click();
    await expect(page.locator(".screen.here .bible")).toContainText("Annie");
  } else {
    await bible.locator(".brow", { hasText: "Annie" }).click();
    await expect(page.locator(".cm-content")).toContainText("Annie");
  }
  expect(errors).toEqual([]);
});

test("a cover and the Archived shelf; a poem opened from its collection has the collection's modes", async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(async (f) => {
    const b64 = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    await (window as any).wbVault.writeBytes("Raccolta/copertina.png", Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));
    for (const [p, t] of Object.entries(f)) await (window as any).wbVault.write(p, t);
  }, {
    "_works/Raccolta.md": 'x\n\n```json\n{"path": "Raccolta", "kind": "collection"}\n```\n',
    "_works/Raccolta__Mare · note.md": 'x\n\n```json\n{"path": "Raccolta/Mare.md", "kind": "poem"}\n```\n',
    "Raccolta/Mare.md": "Il mare, la sera.\n",
  });
  await page.waitForTimeout(300);
  await page.locator(".shelf[data-shelf='collection'] .work", { hasText: "Raccolta" }).click();
  const home = page.locator(".home:visible", { has: page.locator("h1") }).first();
  await expect(home.locator("h1")).toHaveText("Raccolta");
  // the cover: one of the vault's pictures, kept in the work's file
  await home.getByRole("button", { name: "Add a cover…" }).click();
  await page.getByRole("button", { name: "Cover: copertina" }).click();
  await expect.poll(async () => (await data(page, "_works/Raccolta.md"))?.cover).toBe("Raccolta/copertina.png");
  await expect(home.locator(".cover img")).toBeVisible();
  // archived: off its shelf, onto the folded Archived one
  await home.getByRole("button", { name: "Archive", exact: true }).click();
  await expect.poll(async () => (await data(page, "_works/Raccolta.md"))?.archived).toBe(true);
  // a poem that is a work of its own, opened from the collection: the collection's modes
  await page.locator(".home:visible section[aria-label=Binder] .brow", { hasText: "Mare" }).first().click();
  if (isPhone(page)) await expect(page.locator(".screen.here .onehead .chip")).toContainText("Collection");
  else await expect(page.locator(".modes[aria-label=Modes]")).toHaveText(/Order\s*Write/);
  if (isPhone(page)) await page.locator(".screen.here .onehead .back").click();
  await toLibrary(page);
  await expect(page.locator(".shelf[data-shelf='collection']")).toHaveCount(0);
  const arch = page.locator(".shelf[data-shelf='archived']");
  await expect(arch.locator(".work")).toHaveCount(0);
  await arch.getByRole("button", { name: /Archived/ }).click();
  await expect(arch.locator(".work")).toHaveText(/Raccolta/);
  await expect(arch.locator(".work img.wcover")).toBeVisible();
  expect(errors).toEqual([]);
});

test("a plain note: the chip says Just a note · Make it a story…; the Plan tab lists planned works and plans a story", async ({ page }) => {
  const errors = await start(page);
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: "Files" }).click();
  await page.locator(".files .item").filter({ has: page.locator(".name", { hasText: /^Idee$/ }) }).first().click();
  if (isPhone(page)) {
    await expect(page.locator(".screen.here .onehead .chip")).toHaveText(/Just a note.*Make it a story…/);
    await expect(page.locator(".screen.here .onehead .back")).toHaveCount(0); // ‹ only inside a work
    await page.locator(".screen.here .onehead .chip").click();
    await page.getByRole("menuitem", { name: "Short story" }).click();
    // a short story opens in its first mode, Plan
    await expect.poll(() => rowNames(page)).toEqual(["Binder", "Plan", "Map", "Panels"]);
    await expect.poll(() => data(page, "_works/Idee · note.md")).toMatchObject({ path: "Idee.md", kind: "short" });
    await page.locator(".strip .names .name", { hasText: "Binder" }).click();
    await expect(page.locator(".screen.here .onehead .chip").last()).toContainText("Short story");
    await page.locator(".screen.here .onehead .back").click();
    await page.locator(".files .vtab[aria-label='Plan']").click();
  } else {
    await page.locator(".files .vtab[aria-label='Plan']").click();
    await page.getByRole("button", { name: "Plan a story" }).click();
    await page.getByRole("menuitem", { name: "This note" }).click();
    await page.getByRole("menuitem", { name: "Short story" }).click();
    await expect.poll(() => data(page, "_works/Idee · note.md")).toMatchObject({ path: "Idee.md", kind: "short" });
    await expect(page.locator(".tabs-bar .modes").first().locator(".mode")).toHaveText(["Plan", "Write", "Edit", "Submit"]);
    await expect(page.locator(".story-body .sp-main")).toBeVisible();
    await page.locator(".files .vtab[aria-label='Plan']").click();
  }
  // Plan sits beside Submissions; it lists what can be planned, Idee among them
  const labels = await page.locator(".files .vtab").evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  expect(labels.indexOf("Plan")).toBe(labels.indexOf("Submissions") + 1);
  await expect(page.locator(".plantab .prow strong")).toContainText(["Idee"]);
  expect(errors).toEqual([]);
});

test("words written today are kept per device in _stats, and the Library's week shows them", async ({ page }) => {
  await start(page);
  if (isPhone(page)) await page.locator(".strip .names .name", { hasText: "Files" }).click();
  await page.locator(".files .item").filter({ has: page.locator(".name", { hasText: /^Idee$/ }) }).first().click();
  await page.locator(".cm-content").click();
  await page.keyboard.press("End");
  await page.keyboard.type(" uno due tre quattro cinque", { delay: 10 });
  const device = await page.evaluate(() => (window as any).wbVault.device ?? "browser");
  await expect.poll(async () => (await data(page, `_stats/${device}.md`))?.device, { timeout: 15000 }).toBe(device);
  const s = await data(page, `_stats/${device}.md`);
  expect(Object.values(s.days as Record<string, number>).reduce((a, b) => a + b, 0)).toBeGreaterThanOrEqual(5);
});

test("Settings › Works: only genre tags change the screens; Racconti starts as one; Just a tag makes it plain again", async ({ page }) => {
  const errors = await start(page);
  if (isPhone(page)) {
    await page.locator("[data-screen=library] header button[aria-label=More]").click();
    await page.getByRole("menuitem", { name: "Settings" }).click();
  } else {
    await page.locator(".tabs-bar button[aria-label=More]").click();
    await page.getByRole("menuitem", { name: "Settings" }).click();
  }
  await page.locator("#set-works > summary").click();
  // genre tags: only Racconti (guessed from its name); the other tags are plain and not listed as genres
  await expect(page.locator(".tk .grow")).toHaveText(["Racconti"]);
  await expect(page.getByRole("combobox", { name: "What “Racconti” holds" })).toHaveValue("short");
  await expect(page.getByRole("combobox", { name: "Make a tag a genre tag" }).locator("option")).toContainText(["Important", "In progress"]);
  // Just a tag: Racconti is a plain tag, saved in the vault; the Library has no short stories any more
  await page.getByRole("button", { name: "Make “Racconti” a plain tag" }).click();
  await expect.poll(async () => (await data(page, "_works/_tags.md"))?.tags?.racconti).toBe("none");
  await expect(page.locator(".tk")).toHaveCount(0);
  if (isPhone(page)) await page.getByRole("button", { name: "‹ Back" }).click();
  else await page.getByRole("button", { name: "Close" }).click();
  await toLibrary(page);
  await expect(page.locator(".shelf[data-shelf='short']")).toHaveCount(0);
  expect(errors).toEqual([]);
});
