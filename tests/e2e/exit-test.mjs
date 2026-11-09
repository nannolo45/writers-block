// Phase 1 exit test on the real app (PLAN, Phase 1): open a copy of the fixture vault, edit, kill the app while
// typing, reopen, close it normally right after typing; nothing in the vault may change except the edits.
//
// Runs the built app through tauri-driver (WebDriver; WebKitWebDriver on Linux). Linux:
//   cargo install tauri-driver --locked
//   (cd app && npx tauri build --debug --no-bundle)
//   xvfb-run -a node tests/e2e/exit-test.mjs app/src-tauri/target/debug/writers-block
import { spawn, execSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative, resolve } from "node:path";

const app = resolve(process.argv[2] ?? "app/src-tauri/target/debug/writers-block");
const fixture = resolve(new URL("../fixtures/vault", import.meta.url).pathname);
const work = mkdtempSync(join(tmpdir(), "wb-e2e-"));
const vault = join(work, "Vault");
const data = join(work, "data");
cpSync(fixture, vault, { recursive: true });
mkdirSync(data);
writeFileSync(join(data, "settings.json"), JSON.stringify({ vault }));
const NOTE = join(vault, "Racconti/Il faro/Il faro.md");
const before = snapshot(vault);
const original = readFileSync(NOTE, "utf8");

function snapshot(dir) {
  const out = {};
  const walk = (d) => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else out[relative(dir, p)] = readFileSync(p, "utf8");
    }
  };
  walk(dir);
  return out;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok });
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

// ── WebDriver over HTTP ──────────────────────────────────────────────────────────────────────────────────────
const DRIVER = "http://127.0.0.1:4444";
async function wd(method, path, body) {
  const r = await fetch(DRIVER + path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${method} ${path}: ${JSON.stringify(j.value ?? j)}`);
  return j.value;
}
async function session() {
  const v = await wd("POST", "/session", { capabilities: { alwaysMatch: { "tauri:options": { application: app } } } });
  return v.sessionId;
}
const js = (s, script, ...args) => wd("POST", `/session/${s}/execute/sync`, { script, args });
async function until(s, script, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await js(s, script).catch(() => null);
    if (v) return v;
    if (Date.now() > end) throw new Error(`Timed out waiting for: ${script}`);
    await sleep(200);
  }
}
async function typeIn(s, text) {
  const el = await wd("POST", `/session/${s}/element`, { using: "css selector", value: ".cm-content" });
  const id = Object.values(el)[0];
  await wd("POST", `/session/${s}/element/${id}/value`, { text });
}
const CLICK_ROW = `const [name, folder] = arguments;
  const r = [...document.querySelectorAll('.files .item')].find(e => {
    const n = e.querySelector('.name'); return n && n.textContent === name && n.classList.contains('folder') === folder; });
  if (r) r.click(); return !!r;`;
async function openFaro(s) {
  await until(s, "return document.querySelectorAll('.files .item').length > 0");
  for (const [n, f] of [["Racconti", true], ["Il faro", true], ["Il faro", false]]) {
    await until(s, `return [...document.querySelectorAll('.files .item .name')].some(e => e.textContent === ${JSON.stringify(n)})`);
    // Folders may already be open from the last run (they are remembered); open only closed ones.
    const open = await js(s, `return [...document.querySelectorAll('.files .item')].some(e => e.querySelector('.name')?.textContent === arguments[0] && e.getAttribute('aria-expanded') === 'true')`, n);
    if (!(f && open)) await js(s, CLICK_ROW, n, f);
  }
  await until(s, "return !!document.querySelector('.cm-content') && document.querySelector('.title')?.value === 'Il faro'");
  // The cursor to the end of the note.
  await js(s, "document.querySelector('.cm-content').focus()");
  await typeIn(s, ""); // Ctrl+End
}
function appPid() {
  try {
    return execSync("pgrep -x -n writers-block").toString().trim();
  } catch {
    return "";
  }
}

// ── the run ──────────────────────────────────────────────────────────────────────────────────────────────────
const driver = spawn("tauri-driver", [], { env: { ...process.env, WB_DATA_DIR: data }, stdio: "ignore" });
await sleep(1500);
let ok = true;
try {
  // 1. Edit, wait: saved.
  let s = await session();
  await openFaro(s);
  await typeIn(s, "\nIl vento cambia.");
  await sleep(2500);
  check("an edit is saved a moment after typing stops", readFileSync(NOTE, "utf8").includes("Il vento cambia."));

  // 2. Type, then kill the app before the save (the journal has it after ~300 ms; the save comes after 1 s).
  await typeIn(s, " Ultima frase.");
  await sleep(650);
  const pid = appPid();
  execSync(`kill -9 ${pid}`);
  const atKill = readFileSync(NOTE, "utf8");
  check("killed before the save (the note on disk lacks the last words)", !atKill.includes("Ultima frase."), atKill.includes("Ultima frase.") ? "the save came first: inconclusive" : "");
  await wd("DELETE", `/session/${s}`).catch(() => {});
  await sleep(500);

  // 3. Reopen: the words come back, and the app says so.
  s = await session();
  await until(s, "return document.querySelectorAll('.files .item').length > 0");
  await sleep(800);
  check("reopened: the words typed before the kill are back", readFileSync(NOTE, "utf8").includes("Il vento cambia. Ultima frase."));
  const toast = await js(s, "return [...document.querySelectorAll('.toast')].map(t => t.textContent).join(' | ')");
  check("reopened: the app says the text was put back", /was put back/.test(toast), toast);
  const shown = await until(s, "const c = document.querySelector('.cm-content'); return c && c.textContent.includes('Ultima frase.') ? c.textContent : null").catch(() => "");
  check("reopened: the note is open again, with the words", !!shown);

  // 4. Type and close the window at once (as its close button does): the app saves before it closes.
  await openFaro(s);
  await typeIn(s, " Chiusa.");
  await sleep(100);
  execSync(`python3 ${JSON.stringify(new URL("close-window.py", import.meta.url).pathname)}`, { stdio: "inherit" });
  for (let i = 0; i < 40 && appPid(); i++) await sleep(100);
  check("closed right after typing: the last words are saved", readFileSync(NOTE, "utf8").includes("Ultima frase. Chiusa."));
  await wd("DELETE", `/session/${s}`).catch(() => {});

  // 5. Nothing else changed: every other file is as it was, and no file was added. (This device's Recent log,
  // `_organizer/recent/<device>.md`, records that the note was opened and edited, as File Organizer does.)
  const after = snapshot(vault);
  const changed = Object.keys({ ...before, ...after }).filter((p) => before[p] !== after[p] && !/^_organizer\/recent\/[^/]+\.md$/.test(p));
  check("only the edited note changed in the vault", changed.length === 1 && changed[0] === relative(vault, NOTE), changed.join(", "));
  const edited = after[relative(vault, NOTE)] ?? "";
  check("the edited note is the old text plus the edits", [original + "Il vento cambia. Ultima frase. Chiusa.", original + "\nIl vento cambia. Ultima frase. Chiusa."].includes(edited), JSON.stringify(edited.slice(-60)));
} catch (e) {
  console.error(e);
  ok = false;
} finally {
  driver.kill();
  const pid = appPid();
  if (pid) execSync(`kill -9 ${pid}`);
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed} passed, ${failed} failed${ok ? "" : ", stopped by an error"} · vault copy: ${vault}`);
process.exit(failed || !ok ? 1 : 0);
