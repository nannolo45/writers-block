// Bundles one TypeScript file with esbuild and runs it in Node: node scripts/run-spike.mjs <file.ts> [args…]
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join, basename } from "node:path";
const root = new URL("..", import.meta.url).pathname;
const [file, ...args] = process.argv.slice(2);
const esbuild = [join(root, "node_modules/.bin/esbuild"), join(root, "packages/core/node_modules/.bin/esbuild"), "/opt/npm-tools/node_modules/.bin/esbuild"].find(existsSync) ?? "esbuild";
mkdirSync(join(root, ".spike-build"), { recursive: true });
const out = join(root, ".spike-build", basename(file).replace(/\.ts$/, ".mjs"));
execFileSync(esbuild, [file, "--bundle", "--platform=node", "--format=esm", "--log-level=warning", `--outfile=${out}`], { stdio: "inherit", env: { ...process.env, NODE_PATH: [join(root, "node_modules"), join(root, "packages/core/node_modules"), "/opt/npm-tools/node_modules"].join(":") } });
execFileSync(process.execPath, [out, ...args], { stdio: "inherit" });
