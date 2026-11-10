// @ts-nocheck: Scrivener Importer 1.0.0's test/mem.test.mjs, case for case, on the app's core.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { readProject, plan, walk, importProject, DEFAULT_OPTIONS, nodeKey } from "../src/import/scrivener/scrivener";
import { memoryIO } from "../src/import/scrivener/memio";
import { readZip } from "../src/import/scrivener/zip";

const t = (name, fn) => test("scrivener in memory: " + name, fn);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "mem-"));
const root = path.join(tmp, "Mio.scriv");
const HEAD = String.raw`{\rtf1\ansi\ansicpg1252{\fonttbl\f0\fswiss Helvetica;}\pard\f0\fs24 `;
const U = (k) => `${k.padStart(8, "0")}-0000-4000-8000-000000000000`.toUpperCase();
fs.mkdirSync(path.join(root, "Files", "Data"), { recursive: true });
fs.writeFileSync(path.join(root, "Mio.scrivx"), `<?xml version="1.0"?><ScrivenerProject><Binder>
 <BinderItem UUID="${U("a1")}" Type="DraftFolder"><Title>Bozza</Title><Children>
  <BinderItem UUID="${U("a2")}" Type="Text"><Title>Uno</Title></BinderItem>
  <BinderItem UUID="${U("a3")}" Type="Folder"><Title>Parte</Title><Children>
   <BinderItem UUID="${U("a4")}" Type="Text"><Title>Due</Title></BinderItem>
   <BinderItem UUID="${U("a5")}" Type="Text"><Title>Tre</Title></BinderItem>
  </Children></BinderItem></Children></BinderItem></Binder></ScrivenerProject>`);
for (const [k, txt] of [["a2", "Uno."], ["a4", "Due."], ["a5", "Tre."]]) {
  const d = path.join(root, "Files", "Data", U(k)); fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, "content.rtf"), HEAD + txt + "}");
}
const zipPath = path.join(tmp, "Mio.zip");
execFileSync("zip", ["-qr", zipPath, "Mio.scriv"], { cwd: tmp });
const buf = fs.readFileSync(zipPath);
const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);

const sink = () => { const files = new Map(); return { files, exists: (p) => files.has(p), async write(p, s) { files.set(p, s); }, async writeBinary(p, d) { files.set(p, d); } }; };
const imp = async (io, rootPath, o) => { const s = sink(); const p = readProject(io, rootPath); await importProject(io, s, p, { ...DEFAULT_OPTIONS, snapshots: "skip", ...o }, () => {}); return [...s.files.keys()].sort(); };

await t("a zip is read into memory and imports like the folder", async () => {
  const files = await readZip(ab);
  assert.ok(files.has("Mio.scriv/Mio.scrivx"));
  const io = memoryIO(files);
  const p = readProject(io, "Mio.scriv");
  assert.equal(p.name, "Mio");
  const out = await imp(io, "Mio.scriv", {});
  assert.deepEqual(out, ["Scrivener/Mio/Bozza/Parte/Due.md", "Scrivener/Mio/Bozza/Parte/Tre.md", "Scrivener/Mio/Bozza/Uno.md"]);
  assert.match(files.get("Mio.scriv/Files/Data/" + U("a4") + "/content.rtf") ? "ok" : "", /ok/);
});
await t("unticked items are left out, folders with them", async () => {
  const io = memoryIO(await readZip(ab));
  const out = await imp(io, "Mio.scriv", { skip: new Set([U("a5")]) });
  assert.equal(out.length, 2);
  const out2 = await imp(io, "Mio.scriv", { skip: new Set([U("a3"), U("a4"), U("a5")]) });
  assert.deepEqual(out2, ["Scrivener/Mio/Bozza/Uno.md"]);
});
await t("into an existing folder, without a folder named after the project", async () => {
  const io = memoryIO(await readZip(ab));
  assert.deepEqual((await imp(io, "Mio.scriv", { targetFolder: "Racconti", intoFolder: true, skip: new Set([U("a3"), U("a4"), U("a5")]) })), ["Racconti/Bozza/Uno.md"]);
  assert.deepEqual((await imp(io, "Mio.scriv", { targetFolder: "", intoFolder: true, skip: new Set([U("a3"), U("a4"), U("a5")]) })), ["Bozza/Uno.md"]);
});
await t("a project at the top of the zip works too", async () => {
  const z2 = path.join(tmp, "flat.zip");
  execFileSync("zip", ["-qr", z2, "Mio.scrivx", "Files"], { cwd: root });
  const b = fs.readFileSync(z2);
  const io = memoryIO(await readZip(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)));
  assert.equal(readProject(io, "").name, "Mio");
});
await t("ticking one document imports only it, without its folders", async () => {
  const io = memoryIO(await readZip(ab));
  const out = await imp(io, "Mio.scriv", { skip: new Set([U("a1"), U("a2"), U("a3"), U("a5")]) });
  assert.deepEqual(out, ["Scrivener/Mio/Due.md"]);
  const out2 = await imp(io, "Mio.scriv", { targetFolder: "Dest", intoFolder: true, skip: new Set([U("a1"), U("a2"), U("a3"), U("a5")]) });
  assert.deepEqual(out2, ["Dest/Due.md"]);
});
