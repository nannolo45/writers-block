// Runs the TypeScript core's tests in plain Node: each test/*.test.ts is bundled with esbuild (so the tests always
// run the current src/, never an old build), then run with Node's own test runner.
// Usage: node scripts/test-core.mjs            (from the repository root)
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const pkg = join(root, "packages/core");
const out = join(pkg, ".test-build");
const esbuild = [join(root, "node_modules/.bin/esbuild"), join(pkg, "node_modules/.bin/esbuild"), "/opt/npm-tools/node_modules/.bin/esbuild"].find(existsSync) ?? "esbuild";

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
const tests = readdirSync(join(pkg, "test")).filter((f) => f.endsWith(".test.ts"));
for (const t of tests) {
  execFileSync(esbuild, [join(pkg, "test", t), "--bundle", "--platform=node", "--format=esm", "--log-level=warning", `--outfile=${join(out, t.replace(/\.ts$/, ".mjs"))}`], { stdio: "inherit" });
}
execFileSync(process.execPath, ["--test", ...tests.map((t) => join(out, t.replace(/\.ts$/, ".mjs")))], { stdio: "inherit" });
