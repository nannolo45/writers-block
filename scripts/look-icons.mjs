// 0.27.1: each look draws its icons its own way. Classic keeps Lucide (stroked, like Obsidian's); Fiume, Rivista and
// Studio Pop take Phosphor's regular, light and duotone weights. This script writes app/ui/src/kit/icons/<weight>.ts:
// for every Lucide name the app uses, Phosphor's drawing (the paths inside a 256×256 viewBox). Run it again after
// adding an icon: node scripts/look-icons.mjs. A name with no Phosphor match keeps its Lucide drawing.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { icons } = require("lucide");
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const ph = path.join(root, "node_modules/@phosphor-icons/core/assets");
const MAP = {
  activity: "pulse", "arrow-up-down": "arrows-down-up", badge: "seal", ban: "prohibit", blocks: "squares-four", bold: "text-b",
  "book-open-check": "book-open-text", "book-plus": "book-bookmark", "book-user": "address-book", "bookmark-plus": "bookmark-simple", box: "package",
  candy: "cookie", "chevron-down": "caret-down", "chevron-left": "caret-left", "chevron-right": "caret-right", "chevron-up": "caret-up",
  "chevrons-down-up": "arrows-in-line-vertical", "chevrons-up-down": "caret-up-down", "columns-2": "columns", delete: "backspace", diff: "git-diff",
  edit: "pencil-simple", "file-input": "file-arrow-down", "file-output": "file-arrow-up", "file-question": "file-dashed", "file-search": "file-magnifying-glass",
  filter: "funnel", focus: "crosshair-simple", "folder-tree": "tree-structure", frame: "frame-corners", fullscreen: "arrows-out", goal: "flag",
  grid: "grid-four", grip: "dots-six", "grip-vertical": "dots-six-vertical", group: "stack", heading: "text-h", history: "clock-counter-clockwise",
  home: "house", inbox: "tray", indent: "text-indent", "indent-decrease": "text-outdent", "indent-increase": "text-indent", italic: "text-italic",
  landmark: "bank", "layout-dashboard": "squares-four", "layout-grid": "grid-four", "layout-list": "list-dashes", library: "books",
  "list-ordered": "list-numbers", "list-tree": "tree-view", "locate-fixed": "crosshair", "log-out": "sign-out", map: "map-trifold",
  maximize: "arrows-out-simple", "maximize-2": "arrows-out", menu: "list", "message-square": "chat-centered", "message-square-plus": "chat-centered-dots",
  "messages-square": "chats", minimize: "arrows-in-simple", "more-horizontal": "dots-three", "more-vertical": "dots-three-vertical",
  move: "arrows-out-cardinal", "notebook-pen": "notepad", "panel-left": "sidebar-simple", "panel-right": "sidebar", "pen-line": "pen-nib",
  pin: "push-pin", "pin-off": "push-pin-slash", pointer: "cursor", quote: "quotes", ratio: "frame-corners", redo: "arrow-clockwise",
  "redo-2": "arrow-u-up-right", "refresh-cw": "arrows-clockwise", reply: "arrow-bend-up-left", rose: "flower", "rotate-ccw": "arrow-counter-clockwise",
  "rows-2": "rows", save: "floppy-disk", "scroll-text": "scroll", search: "magnifying-glass", send: "paper-plane-tilt", settings: "gear",
  "settings-2": "gear-six", "share-2": "share-network", sheet: "table", speaker: "speaker-high", "spell-check": "text-aa", split: "split-horizontal",
  "square-mouse-pointer": "cursor-click", stars: "sparkle", "sticky-note": "note", strikethrough: "text-strikethrough", tags: "tag-simple",
  text: "text-t", "text-search": "magnifying-glass", "trash-2": "trash-simple", type: "text-aa", undo: "arrow-counter-clockwise",
  "a-large-small": "text-aa", "git-commit-vertical": "git-commit", route: "path", download: "download-simple", loader: "spinner", keyboard: "keyboard", "undo-2": "arrow-u-up-left", variable: "brackets-curly", summary: "article", "x": "x", "circle-dot": "radio-button", "check": "check", "zoom-in": "magnifying-glass-plus", "zoom-out": "magnifying-glass-minus",
};
const pascal = (n) => n.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
const src = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? src(path.join(d, e.name)) : /\.(ts|svelte)$/.test(e.name) ? [path.join(d, e.name)] : []));
const used = new Set();
for (const f of [...src(path.join(root, "app/ui/src")), ...src(path.join(root, "packages/core/src"))])
  for (const m of fs.readFileSync(f, "utf8").matchAll(/"([a-z][a-z0-9-]+)"/g)) if (icons[pascal(m[1])]) used.add(m[1]);
const missing = [];
for (const [weight, suffix] of [["regular", ""], ["light", "-light"], ["duotone", "-duotone"], ["bold", "-bold"]]) {
  const out = {};
  for (const n of [...used].sort()) {
    const p = MAP[n] ?? n;
    const file = path.join(ph, weight, `${p}${suffix}.svg`);
    if (!fs.existsSync(file)) {
      if (weight === "regular") missing.push(`${n}→${p}`);
      continue;
    }
    const svg = fs.readFileSync(file, "utf8");
    out[n] = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "").replace(/\s+/g, " ").trim();
  }
  fs.mkdirSync(path.join(root, "app/ui/src/kit/icons"), { recursive: true });
  fs.writeFileSync(path.join(root, `app/ui/src/kit/icons/${weight}.ts`), `// Generated by scripts/look-icons.mjs from Phosphor Icons (MIT), ${weight} weight. Do not edit.\nexport default ${JSON.stringify(out)} as Record<string, string>;\n`);
  console.log(weight, Object.keys(out).length, "of", used.size);
}
if (missing.length) console.log("kept as Lucide:", missing.join(" "));
