// Scrivener Importer's nodeIO (src/nodeio.ts) for the tests: reads a project from the real disk with Node.
import fs from "node:fs";
import path from "node:path";
import type { IO } from "../../src/import/scrivener/scrivener";

export const nodeIO: IO = {
  read(p) {
    try {
      return new Uint8Array(fs.readFileSync(p));
    } catch {
      return null;
    }
  },
  list(p) {
    try {
      return fs.readdirSync(p, { withFileTypes: true }).map((d) => {
        let mtime = 0;
        try {
          mtime = fs.statSync(path.join(p, d.name)).mtimeMs;
        } catch {
          /* unreadable: leave 0 */
        }
        return { name: d.name, dir: d.isDirectory(), mtime };
      });
    } catch {
      return null;
    }
  },
  join: (...parts) => path.join(...parts),
  dirname: (p) => path.dirname(p),
  basename: (p) => path.basename(p),
};
