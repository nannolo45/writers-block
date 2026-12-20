// Phase 7, Story Planner 2 in the app (PLAN, Phase 7, steps 2–7): Plan, Map, Edit with the real editor as the
// manuscript, the board, the revision with its time lines, one Versions place, the story's row on the phone.
// These carry over the plugin's 14 headless checks (sp3_test.py) as acceptance tests, at laptop and phone size.
import { expect, test, type Page } from "@playwright/test";
import { MS, MS_TEXT, PLAN_PATH, planNovel, planText } from "./story-fixture";
import { moreItem, openSection } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const disk = (page: Page, path: string) => page.evaluate((p) => (window as any).wbVault.read(p), path);
const list = (page: Page, folder: string) =>
  page.evaluate(async (f) => ((await (window as any).wbVault.list(f, true)) as { path: string; kind: string }[]).filter((e) => e.kind === "file").map((e) => e.path), folder);
const row = (page: Page, name: string, kind: ".folder" | ":not(.folder)" | "" = "") =>
  page.locator(".files .item").filter({ has: page.locator(`.name${kind}`, { hasText: new RegExp(`^${name}$`) }) }).first();
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-story-${name}.png` });
const FARO = "Racconti/Il faro/Il faro.md";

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
async function menu(page: Page, item: string | RegExp) {
  await page.locator(".screen:not([aria-hidden=true]) button[aria-label=More], .tabs-bar button[aria-label=More]").first().click();
  await moreItem(page, item);
  await still(page);
}
/** The screen of the phone's row shown now, or the laptop's story. */
// On the phone the story's versions open over the row (since 0.10), like Settings: then they are what is shown.
const here = (page: Page) => (isPhone(page) ? page.locator(".screen:not([aria-hidden=true]), .frame > .over").last() : page.locator("section.story"));
/** Since 0.10 (Phase 4C) a story is a work: its screens are reached through the work's modes (Plan: Plan and Map;
 *  Edit: the manuscript, the board and the revision), and on the phone each mode has its own row. */
async function mode(page: Page, m: "plan" | "edit") {
  if (isPhone(page)) {
    await page.evaluate((m) => (window as any).wbWorks.setMode(m), m);
    await still(page);
  } else await page.locator(".tabs-bar .modes").first().locator(".mode", { hasText: m === "plan" ? "Plan" : "Edit" }).click();
}
async function go(page: Page, name: "Plan" | "Map" | "Manuscript" | "Board" | "Revision" | "Versions") {
  if (name === "Versions") {
    await here(page).locator(".sp-verbtn").first().click();
    await still(page);
    return;
  }
  if (isPhone(page) && (await page.locator(".frame > .over").count())) {
    await page.locator(".frame > .over").getByRole("button", { name: "‹ Back" }).click();
    await still(page);
  }
  await mode(page, name === "Plan" || name === "Map" ? "plan" : "edit");
  if (isPhone(page)) {
    // A name slid out of the row is tapped as the row brings it in; here it is clicked where it is.
    await page.locator("[data-strip-names] button", { hasText: new RegExp(`^${name === "Revision" ? "Board" : name}$`) }).dispatchEvent("click");
    await still(page);
    if (name === "Board" || name === "Revision") await here(page).locator(".sp-segbtn", { hasText: name }).first().click();
    return;
  }
  if (name === "Plan" || name === "Map") return page.locator(".modes.sub .mode", { hasText: name }).click();
  if (name === "Board" || name === "Revision") await page.locator(".story-body .sp-segbtn", { hasText: name }).click();
}
async function planFaro(page: Page) {
  const errors = await start(page);
  await openNote(page, "Racconti", "Il faro", "Il faro");
  // Il faro sits in Racconti, whose tag means short stories: it is a work already, and opens in Plan
  await menu(page, "Open its story");
  await expect(here(page).locator(".sp-head").first()).toBeVisible();
  return errors;
}

test("Plan this story: the note's blocks become the story; Plan shows the curve or the beats", async ({ page }) => {
  const errors = await planFaro(page);
  // The plan is the plugin's own file, and the note's three marks are its blocks.
  await expect.poll(() => disk(page, "_planner/Racconti__Il faro__Il faro · note.md")).toContain('"title": "La boa"');
  const plan = await disk(page, "_planner/Racconti__Il faro__Il faro · note.md");
  expect(plan).toContain('"manuscript": "Racconti/Il faro/Il faro.md"');
  await shot(page, "1-plan");
  if (isPhone(page)) await expect(here(page).locator(".sp-beatitem").first()).toBeVisible();
  else await expect(here(page).locator(".sp-curvearea .sp-beat").first()).toBeVisible();
  // The premise is saved in the plan.
  const premise = here(page).locator(".sp-premise").first();
  await premise.fill("Un guardiano aspetta una nave che non arriva.");
  await premise.press("Tab");
  await expect.poll(() => disk(page, "_planner/Racconti__Il faro__Il faro · note.md")).toContain("Un guardiano aspetta");
  expect(errors).toEqual([]);
});

// ── the plugin's test story ──────────────────────────────────────────────────────────────────────────────────

const PLAN = () => (window as any).wbPlanner.store.get("Racconti/Il guardiano.md");
const plan = (page: Page) => page.evaluate(PLAN);
const note = (page: Page) => disk(page, MS);

/** Drags with the mouse (laptop) or with a finger (phone: pointer events of a touch, as Android sends them). */
async function drag(page: Page, target: string | ReturnType<Page["locator"]>, dx: number, dy: number, y0 = 14, mover = "") {
  const loc = typeof target === "string" ? here(page).locator(target).first() : target;
  const b = (await loc.boundingBox())!;
  const x = b.x + b.width / 2,
    y = b.y + Math.min(y0, b.height / 2);
  if (!isPhone(page)) {
    await page.mouse.move(x, y);
    await page.mouse.down();
    for (let i = 1; i <= 8; i++) await page.mouse.move(x + (dx * i) / 8, y + (dy * i) / 8);
    await page.mouse.up();
  } else {
    // Moves go to `mover` when the dragged element is drawn again while it moves (the time line).
    await loc.evaluate(
      (e, [x, y, dx, dy, mover]) => {
        const ev = (t: string, cx: number, cy: number) => new PointerEvent(t, { bubbles: true, cancelable: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: cx, clientY: cy });
        const m = (mover ? e.closest(".screen")?.querySelector(mover as string) : null) ?? e;
        e.dispatchEvent(ev("pointerdown", x as number, y as number));
        for (let i = 1; i <= 6; i++) m.dispatchEvent(ev("pointermove", (x as number) + ((dx as number) * i) / 6, (y as number) + ((dy as number) * i) / 6));
        m.dispatchEvent(ev("pointerup", (x as number) + (dx as number), (y as number) + (dy as number)));
      },
      [x, y, dx, dy, mover] as const,
    );
  }
  await page.waitForTimeout(250);
}

async function guardiano(page: Page) {
  const errors = await start(page);
  await page.evaluate(
    async ([ms, text, pp, pt]) => {
      const v = (window as any).wbVault;
      await v.write(pp, pt);
      await v.write(ms, text);
    },
    [MS, MS_TEXT, PLAN_PATH, planText()],
  );
  await expect.poll(() => page.evaluate(() => !!(window as any).wbPlanner.store.get("Racconti/Il guardiano.md"))).toBe(true);
  await openNote(page, "Racconti", "Il guardiano");
  await menu(page, "Open its story");
  await expect(here(page).locator(".sp-head").first()).toBeVisible();
  return errors;
}

test("Map: blocks move, the story bar reorders the note, a branch and a link are drawn out of blocks", async ({ page }) => {
  const errors = await guardiano(page);
  await go(page, "Map");
  const map = here(page);
  await expect(map.locator(".sp-node[data-block='s1']")).toBeVisible();
  // 1. a block moved on the map keeps its new place
  const before = (await plan(page)).blocks.find((b: any) => b.id === "s1").mx;
  await drag(page, ".sp-node[data-block='s1']", 90, 40);
  await expect.poll(async () => (await plan(page)).blocks.find((b: any) => b.id === "s1").mx).toBeGreaterThan(before + 60);
  // the screen did not move on the phone: a drag on the map is the map's
  if (isPhone(page)) await expect(page.locator("[data-strip-names] .name.on")).toHaveText("Map");
  // 2. the story bar under the map reorders the story, and the note follows
  await drag(page, ".sp-barchip[data-block='s1']", 260, 0);
  await expect.poll(async () => (await plan(page)).order[0]).not.toBe("s1");
  await expect.poll(async () => (await note(page)).split("\n")[0]).not.toContain("sp:s1 ");
  // 3. a branch dragged out of a block into empty space
  await map.locator(".sp-tools .sp-segbtn", { hasText: "Branch" }).click();
  const n0 = (await plan(page)).blocks.length;
  await drag(page, ".sp-node[data-block='s5']", 0, isPhone(page) ? 160 : 230);
  await expect.poll(async () => (await plan(page)).blocks.length).toBe(n0 + 1);
  const p1 = await plan(page);
  expect(p1.blocks[p1.blocks.length - 1].branchOf).toBe("s5");
  await expect(map.locator(".sp-ins")).toBeVisible();
  await map.locator(".sp-ins [aria-label=Close]").click();
  // 4. a link from one block to another
  await map.locator(".sp-tools .sp-segbtn", { hasText: "Link" }).click();
  await map.locator(".sp-mapscroll").evaluate((e) => e.scrollTo(0, 0));
  const [a, z] = ["s3", "s1"];
  const ta = (await map.locator(`.sp-node[data-block='${z}']`).boundingBox())!;
  const sa = (await map.locator(`.sp-node[data-block='${a}']`).boundingBox())!;
  await drag(page, `.sp-node[data-block='${a}']`, ta.x - sa.x, ta.y - sa.y);
  await expect.poll(async () => (await plan(page)).links.map((l: any) => l.a + ">" + l.b)).toContain(`${a}>${z}`);
  await shot(page, "2-map");
  expect(errors).toEqual([]);
});

test("Edit: the manuscript is the real editor with block heads; Make block, set aside, cross out", async ({ page }) => {
  const errors = await guardiano(page);
  if (isPhone(page)) await go(page, "Manuscript");
  else await mode(page, "edit");
  // the note is in the editor, each block's mark drawn as its head
  const ed = isPhone(page) ? here(page) : page.locator("section.story .editor-wrap");
  await expect(ed.locator(".cm-head").first()).toBeVisible();
  await expect(ed.locator(".cm-head", { hasText: "La luce" }).locator(".cm-head-n")).toHaveText("1");
  await expect(ed.locator(".cm-head-crossed", { hasText: "Il bollettino" })).toBeVisible();
  await shot(page, "3-manuscript");
  // 5. loose text selected in the editor becomes a block
  await page.evaluate(() => {
    const w = window as any;
    const t: string = w.wbHooks().text();
    const at = t.indexOf("Quell’estate");
    w.wbHooks().select(at, t.indexOf("\n", at));
  });
  if (isPhone(page)) {
    // 0.43.3: the keyboard toolbar comes in pages: go to the one with Make block
    const dots = here(page).getByRole("button", { name: /^Buttons, page / });
    for (let i = 0; i < (await dots.count()) && !(await here(page).getByRole("button", { name: "Make block" }).count()); i++) await dots.nth(i).click();
    await here(page).getByRole("button", { name: "Make block" }).click();
  }
  else await page.locator(".sp-make").click();
  await expect.poll(async () => (await plan(page)).blocks.some((b: any) => b.title.startsWith("Quell’estate"))).toBe(true);
  const made = (await plan(page)).blocks.find((b: any) => b.title.startsWith("Quell’estate"));
  await expect.poll(() => note(page)).toContain(`sp:${made.id} `);
  // 6. a block dragged from the story bar to the table is set aside
  if (isPhone(page)) await go(page, "Board");
  await here(page).locator(".sp-ins [aria-label=Close]").click().catch(() => {});
  const card = (await here(page).locator(".sp-card[data-block='s4']").boundingBox())!;
  const table = (await here(page).locator(".sp-table").boundingBox())!;
  await drag(page, ".sp-card[data-block='s4']", 30, table.y + 60 - card.y);
  await expect.poll(async () => (await plan(page)).order.includes("s4")).toBe(false);
  await expect.poll(() => note(page)).toMatch(/sp:s4 aside/);
  await shot(page, "4-board");
  // 7. the panel: cross out a block; it stays in the note, hidden
  await here(page).locator(".sp-card[data-block='s1']").click();
  const ins = here(page).locator(".sp-ins");
  await expect(ins).toBeVisible();
  const box = (await ins.boundingBox())!;
  const vp = page.viewportSize()!;
  expect(box.x >= 0 && box.x + box.width <= vp.width + 1 && box.y + box.height <= vp.height + 1).toBe(true);
  await ins.locator(".sp-btn.sp-danger").click();
  await expect.poll(() => note(page)).toMatch(/sp:s1 crossed/);
  expect(errors).toEqual([]);
});

test("Revision and versions: Done saves a version, a step left saves another, view v1 read only, restore it", async ({ page }) => {
  const errors = await guardiano(page);
  await go(page, "Revision");
  // 8. Done saves a named version of everything
  await here(page).locator(".sp-stephead2 .sp-btn.mod-cta").click();
  await expect.poll(async () => (await list(page, "_planner/versions")).length).toBe(1);
  const v1 = (await list(page, "_planner/versions"))[0];
  expect(v1).toMatch(/Il guardiano · \d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d .+ · after 2 Protagonist and plot\.md$/);
  await expect.poll(async () => (await plan(page)).revision.step).not.toBe("plot");
  // 9. a change, then another step: saved as "in progress"
  await page.evaluate(() => (window as any).wbPlanner.change((q: any) => ({ ...q, premise: "Cambiata." })));
  await here(page).locator(".sp-stepdot").nth(4).click();
  await expect.poll(async () => (await list(page, "_planner/versions")).length).toBe(2);
  expect((await list(page, "_planner/versions")).some((f: string) => /in progress\.md$/.test(f))).toBe(true);
  // 10. versions: look at v1 (read only), then restore it
  await go(page, "Versions");
  const place = isPhone(page) ? here(page) : page.locator(".sp-drawer");
  await expect(place.locator(".sp-vrow")).toHaveCount(2);
  await shot(page, "5-versions");
  await place.locator(".sp-vrow").last().getByRole("button", { name: "View" }).click();
  await expect(here(page).locator(".sp-bannername").first()).toContainText("Viewing v1");
  await expect(here(page).locator(".sp-bannerdiff").first()).toContainText("From this version to now");
  await go(page, "Map");
  await shot(page, "6-viewing");
  const mx = (await plan(page)).blocks.find((b: any) => b.id === "s6").mx;
  await drag(page, ".sp-node[data-block='s6']", 80, 0);
  expect((await plan(page)).blocks.find((b: any) => b.id === "s6").mx).toBe(mx);
  await here(page).locator(".sp-bannerok").first().click();
  await expect.poll(async () => (await plan(page)).premise).not.toBe("Cambiata.");
  // Nothing changed since v2 was saved, so no "Before restoring" version: only "Restored v1".
  await expect.poll(async () => (await list(page, "_planner/versions")).length).toBe(3);
  expect((await list(page, "_planner/versions")).some((f: string) => /Restored v1/.test(f))).toBe(true);
  expect(errors).toEqual([]);
});

test("The time line: three ways behind a switch; a block dragged to a new time; the versions strip", async ({ page }) => {
  const errors = await guardiano(page);
  await page.evaluate(() => (window as any).wbPlanner.change((q: any) => ({ ...q, revision: { ...q.revision, step: "time" } })));
  await go(page, "Revision");
  const tl = here(page).locator(".sp-tlholder");
  await expect(tl).toBeVisible();
  // 11. drag a block to a new time
  const p0 = (await plan(page)).blocks.find((b: any) => b.id === "s6").when.pos;
  await drag(page, here(page).locator(".sp-tlpin").filter({ hasText: "L’alba" }).first(), -120, 0, 10, ".sp-tlholder");
  await expect.poll(async () => (await plan(page)).blocks.find((b: any) => b.id === "s6").when.pos).toBeLessThan(p0);
  await shot(page, "7-timeline");
  for (const name of ["Tracks", "Told vs happened"]) {
    await here(page).locator(".sp-segbtn", { hasText: name }).click();
    await expect(here(page).locator(".sp-tl")).toBeVisible();
  }
  await expect.poll(() => page.evaluate(() => (window as any).wbSettings.storyUi.tl)).toBe("chart");
  // the strip: the versions along the bottom
  await go(page, "Versions");
  const place = isPhone(page) ? here(page) : page.locator(".sp-drawer");
  await place.locator(".sp-segbtn", { hasText: "Strip" }).click();
  await expect(here(page).locator(".sp-vstrip").first()).toBeVisible();
  await expect(here(page).locator(".sp-vstrip .sp-vdot.is-now").first()).toBeVisible();
  await shot(page, "8-strip");
  expect(errors).toEqual([]);
});

test("The story's rows per mode on the phone (at most four names); Settings › Screens changes a mode's row", async ({ page }) => {
  const errors = await guardiano(page);
  if (isPhone(page)) {
    await expect(page.locator("[data-strip-names] .name")).toHaveText(["Binder", "Plan", "Map", "Panels"]);
    await mode(page, "edit");
    await expect(page.locator("[data-strip-names] .name")).toHaveText(["Binder", "Manuscript", "Board", "Panels"]);
  }
  // Settings › Screens: the Edit row, Board moved left
  if (isPhone(page)) {
    await page.locator("[data-strip-names] .name", { hasText: /^Binder$/ }).dispatchEvent("click");
    await still(page);
    await page.locator("[data-screen=binder] header button[aria-label=More]").click();
    await moreItem(page, "Settings");
  } else {
    await page.locator(".tabs-bar button[aria-label=More]").click();
    await moreItem(page, "Settings");
  }
  await openSection(page, "screens"); // 0.27: Settings › Buttons and keys › Screens, a row each, opened by a tap
  const edit = page.locator("#set-screens");
  await edit.locator('[data-place="edit"]').click();
  await edit.locator(".spick", { hasText: "Board" }).click();
  await edit.getByRole("button", { name: "Move Board earlier" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).wbSettings.modeRows.edit.join())).toBe("binder,pane,manuscript,panels");
  await shot(page, "9-screens");
  if (isPhone(page)) {
    await page.getByRole("button", { name: "‹ Back" }).click();
    await expect(page.locator("[data-strip-names] .name")).toHaveText(["Binder", "Board", "Manuscript", "Panels"]);
  }
  expect(errors).toEqual([]);
});

test("One Versions place: the story's versions and the note's versions together, each labelled", async ({ page }) => {
  const errors = await guardiano(page);
  await go(page, "Versions");
  const place = isPhone(page) ? here(page) : page.locator(".sp-drawer");
  await place.getByRole("button", { name: "Save version" }).click();
  await place.getByRole("button", { name: "Save the note only" }).click();
  await expect(place.locator(".sp-vrow")).toHaveCount(2);
  await expect(place.locator(".sp-vrow .sp-vkind")).toHaveText(["Note", "Story"]);
  const NV = "_versions/Racconti__Il guardiano.md";
  expect((await list(page, NV)).length).toBe(1);
  // a note version, read only, then restored after a change (on the phone the text is typed in the Manuscript,
  // Edit's screen: Plan's row has no editor)
  if (isPhone(page)) await go(page, "Manuscript");
  await page.evaluate(() => {
    const h = (window as any).wbHooks();
    h.apply([{ from: 0, to: 0, insert: "Riga nuova.\n\n" }], "input");
  });
  await expect.poll(() => note(page)).toContain("Riga nuova.");
  await page.evaluate(() => (window as any).wbPlanner.loadNoteVersions());
  if (isPhone(page)) {
    await go(page, "Board"); // the story's head, with its Versions button
    await go(page, "Versions");
  }
  await place.locator(".sp-vrow.is-note").getByRole("button", { name: "View" }).click();
  await expect(here(page).locator(".sp-bannername").first()).toContainText("Viewing “Saved by hand”");
  await here(page).locator(".sp-bannerok").first().click();
  await expect.poll(() => note(page)).not.toContain("Riga nuova.");
  await expect.poll(async () => (await list(page, NV)).length).toBe(2); // the text before restoring is kept
  await place.locator(".sp-chips .sp-pill", { hasText: /^Note$/ }).click();
  await expect(place.locator(".sp-vrow")).toHaveCount(2);
  await shot(page, "10-one-place");
  expect(errors).toEqual([]);
});

test("A novel's chapter cut into sections: Make block in a chapter, § opens it on the board, a section crossed out", async ({ page }) => {
  const errors = await start(page);
  const C1 = "Romanzo/Capitolo 1.md",
    C2 = "Romanzo/Capitolo 2.md";
  await page.evaluate(
    async ([c1, c2, plan]) => {
      const v = (window as any).wbVault;
      await v.write(c2, "# Capitolo 2\n\nAnnie scrive una lettera a Giovanni.\n\nPoi la strappa e la butta nel fiume.\n");
      await v.write("_planner/Romanzo.md", plan);
      void c1;
    },
    [C1, C2, planNovel()],
  );
  await expect.poll(() => page.evaluate(() => !!(window as any).wbPlanner.store.get("Romanzo"))).toBe(true);
  await openNote(page, "Romanzo", "Capitolo 2");
  await menu(page, "Open its story");
  // Make block in the chapter's note: the selection becomes a section of Capitolo 2
  if (isPhone(page)) await go(page, "Manuscript");
  else await mode(page, "edit");
  await page.evaluate(() => {
    const h = (window as any).wbHooks();
    const t: string = h.text();
    const at = t.indexOf("Poi la strappa");
    h.select(at, t.indexOf("\n", at));
  });
  if (isPhone(page)) {
    // 0.43.3: the keyboard toolbar comes in pages: go to the one with Make block
    const dots = here(page).getByRole("button", { name: /^Buttons, page / });
    for (let i = 0; i < (await dots.count()) && !(await here(page).getByRole("button", { name: "Make block" }).count()); i++) await dots.nth(i).click();
    await here(page).getByRole("button", { name: "Make block" }).click();
  }
  else await page.locator(".sp-make").click();
  await expect.poll(async () => (await page.evaluate(() => (window as any).wbPlanner.store.get("Romanzo"))).blocks.find((b: any) => b.title.startsWith("Poi la strappa"))?.parent).toBe("c2");
  await expect.poll(() => disk(page, C2)).toMatch(/%% sp:\w+ · Poi la strappa/);
  const ed = isPhone(page) ? here(page) : page.locator("section.story .editor-wrap");
  await expect(ed.locator(".cm-head", { hasText: "Poi la strappa" }).locator(".cm-head-n")).toHaveText("2.1");
  // the board: § on the chapter opens its sections after it
  if (isPhone(page)) await go(page, "Board");
  const badge = here(page).locator(".sp-card[data-block='c2'] .sp-badge-sec");
  await expect(badge).toHaveText("§ 1");
  await expect(here(page).locator(".sp-card.is-section")).toHaveCount(1);
  await shot(page, "11-sections");
  // the section's panel (open since Make block): cross it out; the chapter's note keeps the text, hidden
  if (!(await here(page).locator(".sp-ins").isVisible())) await here(page).locator(".sp-card.is-section").click();
  await expect(here(page).locator(".sp-ins .sp-insstatus")).toContainText("Section 2.1 · of Capitolo 2");
  await here(page).locator(".sp-ins .sp-btn.sp-danger").click();
  await expect.poll(() => disk(page, C2)).toMatch(/sp:\w+ crossed · Poi la strappa/);
  expect((await disk(page, C2)).startsWith("# Capitolo 2\n\nAnnie scrive")).toBe(true);
  // the chapters are still the story's order
  expect((await page.evaluate(() => (window as any).wbPlanner.store.get("Romanzo"))).order).toEqual(["c1", "c2"]);
  expect(errors).toEqual([]);
});

test("Phase 6B: the Board in columns, by beat and by plotline; a card dragged to another column changes its block", async ({ page }) => {
  const errors = await guardiano(page);
  await go(page, "Board");
  const b = here(page);
  await b.locator(".sp-layout .sp-segbtn", { hasText: "Columns" }).click();
  // by beat (Freytag): each beat a column, the live blocks in story order
  await expect(b.locator(".sp-col").first().locator(".sp-coltitle")).toHaveText("Exposition");
  await expect(b.locator(".sp-colcard[data-block='s2']")).toHaveCount(0); // crossed out
  await expect(b.locator(".sp-colcard[data-block='x1']")).toHaveCount(0); // set aside
  await expect(b.locator(".sp-colcard")).toHaveCount(6);
  // by plotline: Present and Memory, then No plotline
  await b.locator("select.sp-groupby").selectOption("plotline");
  await expect(b.locator(".sp-coltitle")).toHaveText(["Present", "Memory", "No plotline"]);
  const memory = b.locator(".sp-col[data-col='Memory']");
  await expect(memory.locator(".sp-colcard")).toHaveCount(1);
  // Elena (Memory) dragged under La luce in Present: it joins the plotline, and the story's order follows
  const from = (await b.locator(".sp-colcard[data-block='s3']").boundingBox())!;
  const to = (await b.locator(".sp-colcard[data-block='s1']").boundingBox())!;
  await drag(page, ".sp-colcard[data-block='s3']", to.x - from.x, to.y + to.height * 0.8 - from.y - 14);
  await expect.poll(async () => (await plan(page)).blocks.find((x: any) => x.id === "s3").lane).toBe("Present");
  await expect(memory.locator(".sp-colcard")).toHaveCount(0);
  // the choice is kept
  await expect.poll(() => page.evaluate(() => (window as any).wbSettings.storyUi.layout)).toBe("columns");
  await shot(page, "columns");
  // back to the story bar
  await b.locator(".sp-layout .sp-segbtn", { hasText: "Line" }).click();
  await expect(b.locator(".sp-lane")).toBeVisible();
  expect(errors).toEqual([]);
});
