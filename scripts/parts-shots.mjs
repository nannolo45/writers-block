// Settings › General › Parts of the app: the pictures and where each numbered part sits on them.
// Takes screenshots of the demo vault (the built screen, `vite preview` on port 4173) at laptop and phone size, and
// writes app/ui/src/assets/parts/*.jpg and parts.json (each part's spot, in % of the picture). Rerun it after the
// layout changes:
//   npm run build --workspace app && (cd app && npx vite preview --port 4173 --strictPort &)
//   node scripts/parts-shots.mjs            (CHROME=/path/to/chrome to use an installed Chrome)
// The part names and texts live in app/ui/src/kit/parts.ts; the ids here must match them.
import { chromium } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "app", "ui", "src", "assets", "parts");
const URL = process.env.URL ?? "http://localhost:4173/";
const LOOK = process.env.LOOK ?? "rivista";
const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
const out = {};
const row = (page, scope, name) => page.locator(`${scope} .files .item`).filter({ has: page.locator(".name", { hasText: new RegExp(`^${name}$`) }) }).first();

/** A spot: [selector, x, y], x and y in 0–1 of the element's box (0.5, 0.5 is its middle). */
async function spots(page, list) {
  const vw = page.viewportSize();
  const res = {};
  for (const [id, sel, fx = 0.5, fy = 0.5] of list) {
    const el = page.locator(sel).first();
    const b = (await el.count()) ? await el.boundingBox() : null;
    if (!b) throw new Error(`parts-shots: nothing at ${sel} (${id})`);
    res[id] = [+(((b.x + b.width * fx) / vw.width) * 100).toFixed(1), +(((b.y + b.height * fy) / vw.height) * 100).toFixed(1)];
  }
  return res;
}
async function start(page) {
  await page.goto(URL);
  await page.waitForFunction(() => window.wbSettings);
  await page.evaluate((l) => Object.assign(window.wbSettings, { look: l, lookPrefs: {} }), LOOK);
  await page.waitForTimeout(600);
}
async function shot(page, name, list, w) {
  await page.waitForTimeout(700);
  const s = await spots(page, list);
  await page.screenshot({ path: join(OUT, `${name}.jpg`), type: "jpeg", quality: 74, scale: "device" });
  out[name] = { w: page.viewportSize().width, h: page.viewportSize().height, spots: s, show: w };
}

// ── laptop: a note open, Folders on the left, Panels on the right ──
{
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await start(page);
  await row(page, "", "Idee").click();
  await page.locator(".cm-content").waitFor();
  await page.keyboard.press("Control+Shift+Backslash"); // Panels
  await page.locator("aside[data-col=panels]").waitFor();
  await page.mouse.move(640, 500);
  await shot(page, "laptop", [
    ["topbar", "header.tabs-bar", 0.62, 0.5],
    ["librarytab", ".libtab", 0.88, 0.5],
    ["notetabs", ".tabs .tab.on", 0.5, 0.5],
    ["files", "aside[data-col=files]", 0.5, 0.62],
    ["views", ".vswb", 0.85, 0.5],
    ["folderstb", ".files .head", 0.5, 0.5],
    ["note", "section[data-col=note]", 0.5, 0.55],
    ["panels", "aside[data-col=panels]", 0.5, 0.55],
    ["paneltabs", ".pdtabs", 0.5, 0.5],
    ["status", "footer.status", 0.3, 0.5],
    ["texttools", ".ttbtn", -0.2, 0.5],
    ["settings", "header.tabs-bar .cog", 0.5, 0.5],
    ["more", "header.tabs-bar [title='More menu']", 0.8, 0.5],
  ]);
  await page.close();
}

// ── phone: Files, a note while typing, Panels ──
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: UA, deviceScaleFactor: 2 });
  await start(page);
  const go = async (n) => {
    await page.locator(".strip .names .name", { hasText: new RegExp(`^${n}$`) }).click();
    await page.waitForTimeout(700);
  };
  await go("Files");
  const screen = (id) => `[data-screen=${id}]`;
  await shot(page, "phone-files", [
    ["screenrow", ".strip .names", 0.62, 0.5],
    ["header", `${screen("files")} header.bar`, 0.3, 0.5],
    ["folderstb", `${screen("files")} .files .head`, 0.5, 0.5],
    ["files", `${screen("files")} .files .item`, 0.75, 0.5],
    ["viewsbar", `${screen("files")} .vbar`, 0.5, 0.15],
    ["settings", `${screen("files")} header.bar .cog`, 0.5, 0.5],
    ["more", `${screen("files")} header.bar [title='More menu']`, 0.5, 1.9],
  ]);
  await row(page, screen("files"), "Idee").click();
  await page.waitForTimeout(900);
  await page.locator(".cm-content:visible").first().click({ position: { x: 40, y: 30 } });
  await shot(page, "phone-note", [
    ["screenrow", ".strip .names", 0.62, 0.5],
    ["header", `${screen("note")} header.bar`, 0.3, 0.5],
    ["note", `${screen("note")} .cm-content`, 0.6, 0.5],
    ["status", `${screen("note")} .meta`, 0.85, 0.5],
    ["keyboard", "[role=toolbar][aria-label=Formatting]", 0.5, 0.2],
  ]);
  await page.locator(".cm-content:visible").first().blur();
  await go("Panels");
  await shot(page, "phone-panels", [
    ["screenrow", ".strip .names", 0.62, 0.5],
    ["panels", `${screen("panels")} .pbody`, 0.5, 0.4],
    ["panelbar", `${screen("panels")} .pbar`, 0.5, 0.15],
  ]);
  await page.close();
}

writeFileSync(join(OUT, "parts.json"), JSON.stringify(out).replace(/,"(?=[a-z-]+":{"w")/g, ",\n\"") + "\n");
await browser.close();
console.log(`parts-shots: ${Object.keys(out).length} pictures in ${OUT}`);
