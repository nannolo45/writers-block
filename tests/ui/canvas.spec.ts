// Phase 6B: the Canvas. Obsidian's `.canvas` files opened from Files, a work's binder and the quick switcher; text
// cards, notes shown live, groups and arrows drawn; cards made, written in, dragged, joined by arrows, coloured and
// deleted; undo; everything saved in Obsidian's own layout with the fields the app does not know kept.
import { expect, test, type Page } from "@playwright/test";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const disk = (page: Page, path: string): Promise<string | null> => page.evaluate((p) => (window as any).wbVault.read(p), path);
const json = async (page: Page, path: string) => JSON.parse((await disk(page, path)) ?? "{}");
const row = (page: Page, name: string) => page.locator(".files .item:not(.pinned)").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();
const CANVAS = "Canvas di prova.canvas";

async function start(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto("/");
  await expect(page.locator(".library")).toBeVisible();
  return errors;
}
async function toFiles(page: Page) {
  if (isPhone(page)) {
    await page.locator(".strip .names .name", { hasText: /^Files$/ }).click();
    await still(page);
  }
  await expect(page.locator(".files .item").first()).toBeVisible();
}
async function openCanvas(page: Page) {
  await toFiles(page);
  await row(page, "Canvas di prova").click();
  await expect(page.locator(".canvas-view .cname")).toHaveText("Canvas di prova");
}
const node = (page: Page, text: string | RegExp) => page.locator(".canvas-view .node", { hasText: text }).first();
async function drag(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(from.x + ((to.x - from.x) * i) / 8, from.y + ((to.y - from.y) * i) / 8);
  await page.mouse.up();
}
const mid = async (page: Page, l: ReturnType<typeof node>) => {
  const b = (await l.boundingBox())!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

test("a canvas made in Obsidian opens as it is: cards, the note shown live, the group, the arrow and its label", async ({ page }) => {
  const errors = await start(page);
  await openCanvas(page);
  await expect(node(page, "Una barca, una luce.")).toBeVisible();
  // the note's card shows the note itself, read from the vault
  const barca = node(page, "La barca");
  await expect(barca.locator(".fhead")).toHaveText("La barca");
  await expect(barca).toContainText("Una barca senza luci, a mezzanotte.");
  await expect(barca).toContainText("la lanterna");
  await expect(page.locator(".canvas-view .group .glabel")).toHaveText("Il mare");
  await expect(page.locator(".canvas-view .wire .line")).toHaveCount(1);
  await expect(page.locator(".canvas-view .elabel")).toHaveText("diventa");
  // the note changes in the vault: the card follows
  await page.evaluate(() => (window as any).wbVault.write("Racconti/La barca.md", "# La barca\n\nUn'altra barca, all'alba."));
  await expect(barca).toContainText("Un'altra barca, all'alba.");
  // nothing changed: the file was not written
  expect(await disk(page, CANVAS)).toMatch(/^\{\n\t"nodes":\[\n\t\t\{"id":"g000000000000001"/);
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-canvas.png` });
  expect(errors).toEqual([]);
});

test("cards made, written in, dragged, joined by an arrow, coloured, deleted, undone; saved as Obsidian writes", async ({ page }) => {
  const errors = await start(page);
  await openCanvas(page);
  const surface = page.locator(".canvas-view .surface");
  const sb = (await surface.boundingBox())!;

  // a new card: double-click (double tap) the empty board, write, click away
  await surface.dblclick({ position: { x: 30, y: sb.height - 40 } });
  const edit = page.locator(".canvas-view textarea.edit");
  await expect(edit).toBeFocused();
  await edit.fill("Il guardiano\n\n- la scala\n- la luce");
  await surface.click({ position: { x: sb.width - 20, y: sb.height - 20 } });
  await expect(node(page, "la scala")).toBeVisible();
  await expect.poll(async () => (await json(page, CANVAS)).nodes.length).toBe(4);
  let c = await json(page, CANVAS);
  const made = c.nodes.at(-1);
  expect(Object.keys(made)).toEqual(["id", "type", "text", "x", "y", "width", "height"]);
  expect(made.id).toMatch(/^[0-9a-f]{16}$/);
  expect(made.text).toBe("Il guardiano\n\n- la scala\n- la luce");
  // the fields the app does not know, and the file's layout, are kept
  let text = (await disk(page, CANVAS))!;
  expect(text).toContain('"styleAttributes":{}');
  expect(text.split("\n")[2]).toBe('\t\t{"id":"g000000000000001","type":"group","x":-60,"y":-80,"width":820,"height":520,"label":"Il mare","color":"5"},');
  expect(text.endsWith("\n}")).toBe(true);

  // dragging a card moves it, and it is saved
  const card = node(page, "Una barca, una luce.");
  const at = await mid(page, card);
  await drag(page, at, { x: at.x + 40, y: at.y + 30 });
  await expect.poll(async () => (await json(page, CANVAS)).nodes.find((n: any) => n.id === "a000000000000001").x).toBeGreaterThan(10);

  // an arrow: the card is selected; its bottom dot dragged onto the new card
  await expect(card).toHaveClass(/\bon\b/);
  const dot = page.locator('.canvas-view .dot[data-handle="bottom"]');
  const target = await mid(page, node(page, "la scala"));
  await drag(page, await mid(page, dot as any), target);
  await expect(page.locator(".canvas-view .wire .line")).toHaveCount(2);
  await expect.poll(async () => (await json(page, CANVAS)).edges.length).toBe(2);
  c = await json(page, CANVAS);
  expect(c.edges[1]).toMatchObject({ fromNode: "a000000000000001", fromSide: "bottom", toNode: made.id });

  // undo takes the arrow away again; redo would bring it back
  await page.locator(".canvas-view").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".canvas-view .wire .line")).toHaveCount(1);
  await expect.poll(async () => (await json(page, CANVAS)).edges.length).toBe(1);

  // a colour from the card's menu (right click, a long press on the phone)
  await node(page, "la scala").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Colour…" }).click();
  await page.getByRole("menuitem", { name: "Purple" }).click();
  await expect.poll(async () => (await json(page, CANVAS)).nodes.find((n: any) => n.id === made.id).color).toBe("6");

  // deleting the first card takes its arrow with it
  await node(page, "Una barca, una luce.").click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(node(page, "Una barca, una luce.")).toHaveCount(0);
  await expect(page.locator(".canvas-view .wire .line")).toHaveCount(0);
  await expect.poll(async () => (await json(page, CANVAS)).edges.length).toBe(0);
  text = (await disk(page, CANVAS))!;
  expect(text).toContain('\t"edges":[]\n}');
  await page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-canvas-edit.png` });
  expect(errors).toEqual([]);
});

test("a new canvas from Files; a note added to it; the note opens from its card; the quick switcher finds canvases", async ({ page }) => {
  const errors = await start(page);
  await toFiles(page);
  // Files' own menu: right click the empty part of the list (long press on the phone works the same)
  await row(page, "Corso").click({ button: "right" });
  await page.getByRole("menuitem", { name: "New canvas here" }).click();
  await expect(page.locator(".canvas-view .cname")).toHaveText("Untitled");
  await expect(page.locator(".canvas-view .empty")).toContainText("An empty canvas.");
  expect(await disk(page, "Corso/Untitled.canvas")).toBe('{\n\t"nodes":[],\n\t"edges":[]\n}');

  await page.locator(".canvas-view").getByRole("button", { name: "Add a note" }).click();
  const pick = page.getByRole("dialog", { name: "Add a note to the canvas…" });
  await pick.getByRole("textbox").fill("Lezione 2");
  await pick.getByRole("textbox").press("Enter");
  await page.keyboard.press("Escape");
  const card = node(page, "Lezione 2");
  await expect(card).toContainText("Notes for the second lesson.");
  await expect.poll(async () => (await json(page, "Corso/Untitled.canvas")).nodes[0]).toMatchObject({ type: "file", file: "Corso/Lezione 2.md", width: 400, height: 400 });
  // double-click (double tap) a note's card opens the note
  await card.dblclick();
  await expect(page.locator(".cm-content").first()).toContainText("Notes for the second lesson.");
  if (!isPhone(page)) {
    // the quick switcher opens canvases too
    await page.keyboard.press("Control+o");
    const sw = page.getByRole("dialog").filter({ has: page.getByPlaceholder("Open a note or a canvas…") });
    await sw.getByRole("textbox").fill("Canvas di prova");
    await sw.getByRole("textbox").press("Enter");
    await expect(page.locator(".canvas-view .cname")).toHaveText("Canvas di prova");
  }
  expect(errors).toEqual([]);
});

test("a work's binder lists its canvases under Boards; New canvas makes one in the work's folder", async ({ page }) => {
  const errors = await start(page);
  await page.evaluate(async (f) => {
    for (const [p, t] of Object.entries(f)) await (window as any).wbVault.write(p, t);
  }, {
    "_works/Romanzo.md": 'How Writer’s Block treats “Romanzo”.\n\n```json\n{"path": "Romanzo", "kind": "novel"}\n```\n',
    "Romanzo/Mappa dei personaggi.canvas": '{\n\t"nodes":[\n\t\t{"id":"1111111111111111","type":"text","text":"Annie","x":0,"y":0,"width":250,"height":60}\n\t],\n\t"edges":[]\n}',
  });
  await page.waitForTimeout(300);
  await page.locator(".shelf[data-shelf='novel'] .work", { hasText: "Romanzo" }).click();
  await expect(page.locator(".home h1").first()).toHaveText("Romanzo");
  const boards = page.locator(".screen.here section[aria-label=Boards], .home:visible section[aria-label=Boards]").first();
  await expect(boards.locator(".brow")).toHaveText(["Mappa dei personaggi"]);
  await boards.locator(".brow").click();
  await expect(page.locator(".canvas-view .cname")).toHaveText("Mappa dei personaggi");
  await expect(node(page, "Annie")).toBeVisible();
  if (isPhone(page)) await page.locator(".canvas-view").getByRole("button", { name: "Back" }).click();
  else await page.locator(".tabs-bar .wname").click();
  await boards.getByRole("button", { name: "New canvas" }).click();
  await expect(page.locator(".canvas-view .cname")).toHaveText("Untitled");
  expect(await disk(page, "Romanzo/Untitled.canvas")).not.toBeNull();
  expect(errors).toEqual([]);
});
