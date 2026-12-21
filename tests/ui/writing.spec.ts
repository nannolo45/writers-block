// Writing: focus mode, the places sync could not merge, the laptop's tab bar, and (Phase 3) the writing tools.
import { expect, test, type Page } from "@playwright/test";
import { moreItem, openView } from "./more";

const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 500;
const still = (page: Page) => expect(page.locator(".screen.animate")).toHaveCount(0);
const shot = (page: Page, name: string) => page.screenshot({ path: `tests/ui/shots/${test.info().project.name}-${name}.png` });
const row = (page: Page, name: string) => page.locator(".files .item").filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();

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

/** A new note, its text typed in. */
async function newNote(page: Page, text: string) {
  if (isPhone(page)) {
    await page.getByRole("button", { name: "New note" }).click();
  } else await page.keyboard.press("ControlOrMeta+n");
  await expect(page.locator(".cm-content")).toBeVisible();
  await still(page);
  await page.locator(".cm-content").click();
  await page.keyboard.insertText(text);
}

async function menu(page: Page, item: string) {
  await page.locator(".strip .send .appbtn, .tabs-bar button[aria-label=More]").first().click();
  await moreItem(page, item);
}

test("places to choose: each device in its colour, Keep replaces the place with that side", async ({ page }) => {
  const errors = await start(page);
  await newNote(page, "La notte era ⟦Laptop: gelida ‖ Phone: tiepida⟧ e lunga.\n\nPoi ⟦Laptop: (deleted) ‖ Phone: piovve⟧.\n\nFine.");
  await page.keyboard.press("ControlOrMeta+End");
  const choices = page.locator(".cm-choice");
  await expect(choices).toHaveCount(2);
  await expect(choices.first().locator(".cm-choice-device")).toHaveText(["Laptop", "Phone"]);
  await expect(choices.nth(1).locator(".cm-choice-text.deleted")).toHaveText("deleted");
  // The two devices get different colours.
  const hues = await choices.first().locator(".cm-choice-side").evaluateAll((els) => els.map((e) => (e as HTMLElement).style.getPropertyValue("--h")));
  expect(hues[0]).not.toBe(hues[1]);
  await expect(isPhone(page) ? page.getByRole("button", { name: "Places to choose" }) : page.locator(".status .choose")).toHaveText("2 to choose");
  await shot(page, "choices");
  await choices.first().getByRole("button", { name: "Keep Phone's text" }).click();
  await expect(page.locator(".cm-content")).toContainText("La notte era tiepida e lunga.");
  await choices.first().getByRole("button", { name: "Keep Laptop's text" }).click();
  await expect(page.locator(".cm-content")).toContainText("Poi .");
  await expect(page.locator(".cm-choice")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("focus mode: only the text; the paragraph being written stands out; Esc or Back leaves", async ({ page }) => {
  await start(page);
  await newNote(page, "Primo paragrafo, lontano.\n\nSecondo paragrafo, quello scritto ora.");
  if (isPhone(page)) await menu(page, "Focus mode");
  else await page.keyboard.press("ControlOrMeta+Shift+Enter");
  await expect(page.locator(".cm-dim").first()).toBeVisible();
  await expect(page.locator(".cm-line").nth(2).locator(".cm-dim")).toHaveCount(0); // the line being written
  await expect(page.getByRole("button", { name: "Leave focus mode" })).toBeVisible();
  if (isPhone(page)) {
    await expect(page.locator(".strip .names")).toHaveCount(0);
    await expect(page.locator('[data-screen="note"] header.bar')).toHaveCount(0);
  } else {
    await expect(page.locator(".tabs-bar")).toBeHidden();
    await expect(page.locator('[data-col="files"]')).toHaveCount(0);
    await expect(page.locator(".status")).toBeHidden();
  }
  await shot(page, "focus");
  if (isPhone(page)) await page.goBack();
  else {
    await page.locator(".cm-content").focus();
    await page.keyboard.press("Escape");
  }
  await expect(page.locator(".cm-dim")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Leave focus mode" })).toHaveCount(0);
  if (isPhone(page)) await expect(page.locator(".strip .names .name.on")).toHaveText("Note");
  else await expect(page.locator('[data-col="files"]')).toBeVisible();
});

test("laptop: many tabs scroll, the open one stays in sight, ⌄ lists them all", async ({ page }) => {
  test.skip(isPhone(page), "laptop tabs");
  await page.setViewportSize({ width: 560, height: 700 });
  await start(page);
  for (const f of ["Romanzo", "Racconti", "Racconti/Il faro"]) await row(page, f.split("/").pop()!).click();
  const note = (n: string) => page.locator(".files .item").filter({ has: page.locator(".name:not(.folder)", { hasText: new RegExp(`^${n}$`) }) }).first();
  for (const n of ["Idee", "Capitolo 1", "Capitolo 2", "Il faro", "Appunti"]) await note(n).click({ modifiers: ["ControlOrMeta"] });
  await expect(page.locator(".tab")).toHaveCount(5);
  const tabs = page.locator(".tabs");
  expect(await tabs.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true);
  const inSight = async (name: string) => {
    const t = (await page.locator(".tab", { hasText: name }).boundingBox())!;
    const b = (await tabs.boundingBox())!;
    return t.x >= b.x - 1 && t.x + t.width <= b.x + b.width + 1;
  };
  await page.locator(".tab", { hasText: "Appunti" }).click();
  expect(await inSight("Appunti")).toBe(true);
  await page.getByRole("button", { name: "All open notes" }).click();
  await moreItem(page, "Idee");
  await expect(page.locator(".tab.on")).toContainText("Idee");
  await expect.poll(() => inSight("Idee")).toBe(true);
  // The wheel scrolls the tabs sideways.
  await tabs.hover();
  const before = await tabs.evaluate((el) => el.scrollLeft);
  await page.mouse.wheel(0, 400);
  await expect.poll(() => tabs.evaluate((el) => el.scrollLeft)).toBeGreaterThan(before);
  await shot(page, "tabs");
});

// ── Phase 3: the writing tools ───────────────────────────────────────────────────────────────────────────────
// The browser's pretend speller knows a few slips (host.ts: teh, recieve, perchè, notet); Rust's real one is tested
// in crates/spell.

const vaultText = (page: Page, path: string) => page.evaluate((p) => (window as unknown as { wbVault: { read(p: string): Promise<string | null> } }).wbVault.read(p), path);
const notePath = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem("wb.settings") ?? "{}").active as string);

test("spelling: wrong words get a wavy line; a suggestion replaces; my dictionary keeps a word", async ({ page }) => {
  const errors = await start(page);
  await newNote(page, "I recieve the mail teh other day.\n\nAnd more.");
  await expect(page.locator(".cm-misspelled")).toHaveText(["recieve", "teh"]);
  if (isPhone(page)) {
    await page.locator(".cm-misspelled", { hasText: "teh" }).click();
    await expect(page.locator(".spellbar")).toBeVisible();
    await shot(page, "spellbar");
    await page.locator(".spellbar").getByRole("button", { name: "the", exact: true }).click();
    await page.locator(".cm-misspelled", { hasText: "recieve" }).click();
    await page.locator(".spellbar").getByRole("button", { name: "Add “recieve” to my dictionary" }).click();
  } else {
    await page.locator(".cm-misspelled", { hasText: "teh" }).click({ button: "right" });
    await shot(page, "spellmenu");
    await page.getByRole("menuitem", { name: "the", exact: true }).click();
    await page.locator(".cm-misspelled", { hasText: "recieve" }).click({ button: "right" });
    await moreItem(page, "Add “recieve” to my dictionary");
  }
  await expect(page.locator(".cm-content")).toContainText("I recieve the mail the other day.");
  await expect(page.locator(".cm-misspelled")).toHaveCount(0);
  await expect.poll(() => vaultText(page, "_dictionary/personal.md")).toContain("\nrecieve\n");
  expect(errors).toEqual([]);
});

test("typography: the language's quotes, apostrophes, dashes, ellipsis; Backspace puts back what was typed", async ({ page }) => {
  await start(page);
  await newNote(page, "");
  await page.keyboard.type('Il guardiano disse che "la notte" era l\'ultima... e poi --');
  await expect(page.locator(".cm-content")).toHaveText("Il guardiano disse che «la notte» era l’ultima… e poi —");
  await page.keyboard.press("Backspace");
  await expect(page.locator(".cm-content")).toHaveText("Il guardiano disse che «la notte» era l’ultima… e poi --");
  await page.keyboard.insertText("\n\n");
  await page.keyboard.type('She said "it\'s the light" and left.');
  await expect(page.locator(".cm-line").last()).toHaveText("She said “it’s the light” and left.");
  // Inside code nothing changes.
  await page.keyboard.insertText("\n\n");
  await page.keyboard.type('Code: `a = "b"` ok');
  await page.keyboard.press("ArrowUp"); // leave the line so live preview hides the backticks
  await expect(page.locator(".cm-line").last()).toContainText('a = "b"');
});

test("check my note: repeated words and wrong forms found; Correct my grammar fixes them in one undo step", async ({ page }) => {
  await start(page);
  await newNote(page, "I could of gone to the the market. She don't know.");
  await menu(page, "Check my note");
  await page.getByRole("button", { name: "Check my note" }).click();
  // 0.28.0: one finding at a time by default; Show all gives the old list; More holds the kinds and Fix many at once
  await expect(page.locator(".check .count")).toHaveText("1 of 3");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.locator(".check .count")).toHaveText("2 of 3");
  await page.getByRole("button", { name: "Show all" }).click();
  await expect(page.locator(".check .group")).toHaveText([/Wrong word forms · 2/, /Repeated words · 1/]);
  await shot(page, "check");
  await page.getByRole("button", { name: "One at a time" }).click();
  await page.getByRole("button", { name: "More ›" }).click();
  await page.getByRole("button", { name: "Correct my grammar (3)" }).click();
  if (isPhone(page)) await page.getByRole("tab", { name: "Note" }).click();
  await expect(page.locator(".cm-content")).toHaveText("I could have gone to the market. She doesn't know.");
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.locator(".cm-content")).toHaveText("I could of gone to the the market. She don't know.");
});

test("search all notes: hits in every note; a hit opens its note; Replace all keeps the old text in History", async ({ page }) => {
  const errors = await start(page);
  // Search is a tab of the left side now, beside Files (the phone: on the Files screen).
  if (isPhone(page)) await openView(page, "Search");
  else await page.keyboard.press("ControlOrMeta+Shift+f");
  const input = page.getByRole("searchbox", { name: "Search all notes" });
  // The index: accents and case aside, words at the start of a word.
  await input.fill("NOTTE");
  await expect(page.locator(".find .count")).toContainText(/^\d+ notes?/);
  const files = await page.locator(".find .file .name").count();
  expect(files).toBeGreaterThan(0);
  await shot(page, "find");
  // The exact Find, which Replace needs.
  await input.fill("notte");
  await page.getByRole("button", { name: "Match case" }).click();
  await expect(page.locator(".find .count")).toContainText(/^\d+ in \d+ note/);
  await page.getByRole("button", { name: "Whole word" }).click();
  await page.getByRole("button", { name: "Replace", exact: true }).click();
  await page.getByRole("textbox", { name: "Replace with" }).fill("NOTTE");
  const first = await page.locator(".find .file .name").first().getAttribute("title");
  await page.getByRole("button", { name: /^Replace all/ }).click();
  await expect(page.locator(".find .msg")).toContainText("Replaced");
  expect(await vaultText(page, first!)).toContain("NOTTE");
  expect(await vaultText(page, first!)).not.toMatch(/\bnotte\b/);
  // A hit opens its note.
  await input.fill("NOTTE");
  await page.locator(".find .hit").first().click();
  if (!isPhone(page)) await expect(page.locator(".tab.on")).toBeVisible();
  await expect(page.locator(".cm-content")).toBeVisible();
  expect(errors).toEqual([]);
});

test("find in the note, word goal, paste from Word", async ({ page }) => {
  await start(page);
  await newNote(page, "La notte. La notte era lunga.");
  // Find in this note.
  if (isPhone(page)) await menu(page, "Find in this note");
  else await page.keyboard.press("ControlOrMeta+f");
  await expect(page.locator(".cm-search")).toBeVisible();
  await page.keyboard.type("notte");
  await expect(page.locator(".cm-searchMatch")).toHaveCount(2);
  await page.keyboard.press("Escape");
  // Word goal.
  await menu(page, "Word goal…");
  await page.getByRole("spinbutton", { name: "Words" }).fill("10");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  if (isPhone(page)) await expect(page.locator(".meta")).toContainText("6 of 10 words");
  else await expect(page.locator(".status .goal")).toContainText("60%");
  // Paste from Word: bold and italic kept as Markdown, Word's markup and no-break spaces gone.
  await page.locator(".cm-content").click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.press("Enter");
  await page.locator(".cm-content").evaluate((el) => {
    const dt = new DataTransfer();
    dt.setData("text/html", '<html><head><style>p.MsoNormal{}</style></head><body><p class=MsoNormal><b>Il faro</b> e <i>la barca</i><o:p></o:p></p><p class=MsoNormal>Seconda&nbsp;riga</p></body></html>');
    dt.setData("text/plain", "Il faro e la barca\r\nSeconda riga");
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  // The settings (with the open note) are saved a moment after a change.
  await expect.poll(() => notePath(page)).toMatch(/\.md$/);
  const path = await notePath(page);
  await expect.poll(() => vaultText(page, path), { timeout: 5000 }).toContain("**Il faro** e *la barca*\n\nSeconda riga");
  expect(await vaultText(page, path)).toMatch(/^---\ngoal: 10\n---\n/);
});

test("note zoom: Ctrl+scroll and Ctrl+Alt+=/-/0 on the laptop, two fingers on the phone; the size shows for a moment", async ({ page }) => {
  const errors = await start(page);
  await newNote(page, "Zoom me.");
  const size = () => page.evaluate(() => parseFloat(getComputedStyle(document.querySelector(".cm-scroller")!).fontSize));
  const first = await size();
  const box = (await page.locator(".cm-content").boundingBox())!;
  if (isPhone(page)) {
    // two fingers moving apart over the note
    const cx = box.x + box.width / 2;
    const cy = box.y + 20;
    const fire = (type: string, d: number) =>
      page.evaluate(
        ([type, cx, cy, d]) => {
          const el = document.querySelector(".cm-content")!;
          const mk = (id: number, x: number) => new Touch({ identifier: id, target: el, clientX: x, clientY: cy as number });
          const ts = type === "touchend" ? [] : [mk(1, (cx as number) - (d as number)), mk(2, (cx as number) + (d as number))];
          el.dispatchEvent(new TouchEvent(type as string, { touches: ts, changedTouches: ts, bubbles: true, cancelable: true }));
        },
        [type, cx, cy, d] as const,
      );
    await fire("touchstart", 40);
    await fire("touchmove", 60);
    await fire("touchmove", 80);
    await fire("touchend", 0);
    expect(await size()).toBeCloseTo(first * 2, 0);
    await expect(page.locator(".zoompill")).toContainText("200%");
    await page.locator(".zoompill").getByRole("button", { name: "Back to 100%" }).click();
    expect(await size()).toBeCloseTo(first, 1);
  } else {
    await page.mouse.move(box.x + 40, box.y + 10);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    await expect(page.locator(".zoompill")).toContainText("110%");
    expect(await size()).toBeCloseTo(first * 1.1, 1);
    await page.keyboard.press("Control+Alt+-");
    await page.keyboard.press("Control+Alt+-");
    await expect(page.locator(".zoompill")).toContainText("90%");
    await page.keyboard.press("Control+Alt+0");
    expect(await size()).toBeCloseTo(first, 1);
    // in the commands list (the same list as Settings › Shortcuts), with its keys
    await page.keyboard.press("ControlOrMeta+k");
    await page.keyboard.insertText("zoom in");
    await expect(page.getByText("Zoom in on the note")).toBeVisible();
  }
  expect(errors).toEqual([]);
});
