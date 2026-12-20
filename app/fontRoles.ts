// 0.38.1 (his note: "none of the fonts really follow the settings closely"): every weight and italic in the app's CSS
// follows the three fonts' settings (Settings › Look › Text and size: Writing, Titles, Menus and lists).
//
// A PostCSS step at build time, so every stylesheet (kit/*.css and each component's <style>) is covered without
// writing the variables by hand, today and for CSS added later. Each rule gets a role from its font:
//   title  – it uses var(--title-font), or styles a heading of the note (.cm-h1–4)
//   write  – it uses var(--editor-font), or styles text inside the editor (.cm-…, .tok-…)
//   ui     – everything else (the Menus and lists font)
// and its weights become variables the app sets only when he picked a weight (App.svelte), so the look's own
// weights stay as they are with "Its own":
//   font-weight: 300–450  →  var(--<role>-wt, N)     the font's weight
//   font-weight: 451–900  →  var(--<role>-wt-b, N)   its stronger step (folders, open items, bold in a note)
//   font-style: italic|normal → var(--<role>-it, …)  italic everywhere for that font when he turned Italic on
// A title rule that sets no weight or style gets a twin rule guarded by :root[data-title-weight] / [data-title-italic].
import postcss from "postcss";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

type Decl = { prop: string; value: string; remove(): void; cloneAfter(o: { prop: string; value: string }): void };
type Rule = {
  selector: string;
  nodes: unknown[];
  walkDecls(cb: (d: Decl) => void): void;
  append(o: { prop: string; value: string }): Rule;
  cloneAfter(o: { selector: string; nodes: unknown[] }): Rule;
  parent?: { type?: string; name?: string };
};
type Root = { walkRules(cb: (r: Rule) => void): void };

const NUM = /^(?:[1-9]00|[1-9][0-9]{2}|bold|normal|bolder|lighter)$/;
const toNum = (w: string) => (w === "bold" ? 700 : w === "normal" ? 400 : Number(w));

function roleOf(r: Rule): "title" | "write" | "ui" {
  let fam = "";
  r.walkDecls((d) => {
    if (d.prop === "font-family" || d.prop === "font") fam += d.value;
  });
  if (fam.includes("--title-font")) return "title";
  if (fam.includes("--editor-font")) return "write";
  if (/\.cm-h[1-6]\b/.test(r.selector) && !/\.cm-(?:content|line)\b(?![^,]*\.cm-h)/.test(r.selector)) return "title";
  if (/\.(?:cm-|tok-)/.test(r.selector)) return "write";
  return "ui";
}
function fontDecls(r: Rule) {
  let fam = "";
  r.walkDecls((d) => {
    if (d.prop === "font-family" || d.prop === "font") fam += d.value;
  });
  return fam;
}
function hasFamily(r: Rule) {
  let fam = false;
  r.walkDecls((d) => {
    if ((d.prop === "font-family" || d.prop === "font") && /--(title|editor)-font/.test(d.value)) fam = true;
  });
  return fam;
}
const weightVar = (role: string, w: string) => {
  if (w === "bolder" || w === "lighter" || w.includes("var(")) return w;
  const n = toNum(w);
  return `var(--${role}-wt${n > 450 ? "-b" : ""}, ${w})`;
};

/** font: [italic] [weight] size[/lh] family, with its style and weight as the role's variables; null if not one. */
function shorthand(value: string, role: string): string | null {
  if (value.includes(`var(--${role}-wt`) || value.includes(`var(--${role}-it`)) return null;
  // style and weight may come in either order before the size
  const m = /^(\s*)((?:(?:italic|normal|[1-9]00|[1-9][0-9]{2}|bold)\s+){0,2})(.*)$/.exec(value);
  if (!m) return null;
  const [, sp, lead, rest] = m;
  const toks = lead.trim().split(/\s+/).filter(Boolean);
  const it = toks.find((t) => t === "italic") ?? (toks.includes("normal") && toks.length === 2 ? "normal" : undefined);
  const w = toks.find((t) => t !== "italic" && !(t === "normal" && it === "normal"));
  const first = rest.split(/\s/)[0] ?? "";
  if (!/^(?:[\d.]|calc\(|min\(|max\(|clamp\()/.test(first) && !(toks.length && /^var\(/.test(first))) return null; // "font: inherit", "font: var(--label)"
  const style = `var(--${role}-it, ${it ?? "normal"})`;
  const weight = w ? weightVar(role, w.trim()) : `var(--${role}-wt, 400)`;
  return `${sp}${style} ${weight} ${rest}`;
}
// 0.45.0 (his note: "see how Obsidian is much more legible… how big the text is, UI and notes as well"): every fixed
// text size follows its font's role factor, `font-size: 13px` → `calc(13px * var(--ui-k, 1))` (title / write the
// same). App.svelte sets the factors: Settings › Look › Text and size › Menu text size, times a lift for fonts drawn
// small on their body (EB Garamond, Courier…), so every font reads about as big as a plain sans at that size.
const PX = /^(\d+(?:\.\d+)?)px(\s*!important)?$/;
function sized(value: string, role: string): string | null {
  const m = PX.exec(value.trim());
  return m ? `calc(${m[1]}px * var(--${role}-k, 1))${m[2] ?? ""}` : null;
}
/** The size inside a font shorthand ("italic 400 13px/1.4 var(--editor-font)"). */
function sizedShorthand(value: string, role: string): string {
  if (value.includes("-k, 1)")) return value;
  return value.replace(/(^|\s)(\d+(?:\.\d+)?)px(?=[\s/])/, (_, sp, n) => `${sp}calc(${n}px * var(--${role}-k, 1))`);
}
const famRole = (v: string) => (v.includes("--title-font") ? "title" : v.includes("--editor-font") ? "write" : "ui");
/** The last two parts of each selector, without Svelte's scoping class: how rules about the same thing find each other. */
const keysOf = (sel: string) =>
  sel.split(/,(?![^(]*\))/).map((x) => x.replace(/\.svelte-[a-z0-9]+/g, "").replace(/::?(?:before|after|hover|focus(?:-visible)?|active)\b/g, "").trim().split(/\s*[ >+~]\s*/).filter((c) => !/^(?::root|html|body)\b/.test(c)).slice(-2).join(" "));

type Named = Map<string, "title" | "write">;
function collect(root: Root, named: Named) {
  root.walkRules((r) => {
    const fr = famRole(fontDecls(r));
    if (fr !== "ui") for (const k of keysOf(r.selector)) if (k.split(" ").length > 1 || /^[.#]|^h[1-4]$/.test(k)) named.set(k, fr);
  });
}
/** Every stylesheet of the screen read once, so a look's override in looks.css knows that a component styles the
 *  same thing in the title font. */
let NAMED: Named = new Map();
function scan(dir: string) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) scan(p);
    else if (/\.(css|svelte)$/.test(f)) {
      const text = readFileSync(p, "utf8");
      const css = f.endsWith(".css") ? text : [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n");
      try {
        collect(postcss.parse(css.replace(/:global\(([^)]*)\)/g, "$1")) as unknown as Root, NAMED);
      } catch {
        /* a sheet that does not parse on its own is skipped */
      }
    }
  }
}

export function fontRoles(src: string) {
  NAMED = new Map();
  scan(src);
  return {
    postcssPlugin: "wb-font-roles",
    OnceExit(root: Root) {
      // Rules that set a title or writing font name what they style; a rule elsewhere in the same sheet that only
      // sets the weight of the same thing (a look's override, a state) takes the same role.
      const named = new Map(NAMED);
      collect(root as unknown as Root, named);
      root.walkRules((r) => {
        if (r.parent?.type === "atrule" && /keyframes/.test(r.parent.name ?? "")) return;
        if (/^:root(\[[^\]]*\])*\s*$/.test(r.selector)) {
          // variables only: a font shorthand kept in a variable (Rivista's --label) follows its font's role
          r.walkDecls((d) => {
            if (d.prop.startsWith("--") && /var\(--(?:font|title-font|editor-font)\)/.test(d.value)) {
              const v = shorthand(d.value, famRole(d.value));
              if (v) d.value = sizedShorthand(v, famRole(d.value));
            }
            // the shared sizes (--fs-small, --fs-ui, --fs-head) are the menus' and lists'
            if (/^--fs-/.test(d.prop)) d.value = sized(d.value, "ui") ?? d.value;
            if (d.prop === "font-size") d.value = sized(d.value, "ui") ?? d.value;
          });
          return;
        }
        if (/\[data-(?:title|write)-(?:weight|italic)\]/.test(r.selector)) return; // a twin made here
        let role = roleOf(r);
        if (role === "ui" && !fontDecls(r)) {
          const ks = keysOf(r.selector).map((k) => named.get(k)).filter(Boolean);
          if (ks.length && ks.length === keysOf(r.selector).length && ks.every((x) => x === ks[0])) role = ks[0]!;
        }
        let hasW = false;
        let hasI = false;
        let viaVar = false;
        r.walkDecls((d) => {
          if (d.prop === "font-size") d.value = sized(d.value, role) ?? d.value;
          else if (d.prop === "font" || (d.prop.startsWith("--fs-") && PX.test(d.value.trim()))) d.value = d.prop === "font" ? sizedShorthand(d.value, role) : (sized(d.value, "ui") ?? d.value);
        });
        r.walkDecls((d) => {
          if (d.value.includes("--" + role + "-wt") || d.value.includes("--" + role + "-it")) {
            hasW = hasW || d.prop !== "font-style";
            return;
          }
          // a row's own choice first (var(--weight, normal)): the fallback follows the font
          const own = /^var\((--[\w-]+),\s*([\w]+)\)(\s*!important)?$/.exec(d.value);
          if (own && (d.prop === "font-weight" || d.prop === "font-style") && !/-(?:wt|it)\b/.test(own[1])) {
            if (d.prop === "font-weight" && NUM.test(own[2])) d.value = `var(${own[1]}, ${weightVar(role, own[2])})${own[3] ?? ""}`;
            if (d.prop === "font-style" && /^(italic|normal)$/.test(own[2])) d.value = `var(${own[1]}, var(--${role}-it, ${own[2]}))${own[3] ?? ""}`;
            if (d.prop === "font-weight") hasW = true;
            else hasI = true;
          } else if (d.prop === "font-weight") {
            hasW = true;
            const v = d.value.replace(/\s*!important$/, "");
            if (NUM.test(v)) d.value = d.value.replace(v, weightVar(role, v));
          } else if (d.prop === "font-style") {
            hasI = true;
            if (/^(italic|normal)(\s*!important)?$/.test(d.value)) d.value = d.value.replace(/^(italic|normal)/, `var(--${role}-it, $1)`);
          } else if (d.prop === "font") {
            const v = shorthand(d.value, role);
            if (v) {
              d.value = v;
              hasW = hasI = true;
            } else if (/var\(--/.test(d.value)) hasW = viaVar = true; // font: var(--label): the variable carries them
          }
        });
        // A rule that puts an element back in the Menus and lists font keeps it there when a title around it (or a
        // title rule matching it too) follows Titles' weight and italic: the same values again, under the same guard.
        if (role === "ui" && /var\(--(?:font|label)\)/.test(fontDecls(r))) {
          let st = "var(--ui-it, normal)";
          let wt = "";
          r.walkDecls((d) => {
            if (d.prop === "font-style") st = d.value;
            if (d.prop === "font-weight") wt = d.value;
            if (d.prop === "font") {
              st = /var\(--ui-it, \w+\)/.exec(d.value)?.[0] ?? st;
              wt = /var\(--ui-wt(?:-b)?, \w+\)/.exec(d.value)?.[0] ?? wt;
            }
          });
          const on = (a: string) => r.selector.split(/,(?![^(]*\))/).map((x) => (/^\s*:root/.test(x) ? x.replace(/^(\s*:root)/, `$1[data-${a}]`) : `:root[data-${a}] ${x.trim()}`)).join(", ");
          r.cloneAfter({ selector: on("title-italic"), nodes: [] }).append({ prop: "font-style", value: st });
          if (wt) r.cloneAfter({ selector: on("title-weight"), nodes: [] }).append({ prop: "font-weight", value: wt });
        }
        // A title (or the note's text) follows his weight and italic even where the rule sets none: a twin rule that
        // only applies once he picked one (so with "Its own" nothing changes, and the cascade is not touched).
        if (role !== "ui" && hasFamily(r)) {
          const attr = role === "title" ? "title" : "write";
          const guard = (a: string) => r.selector.split(/,(?![^(]*\))/).map((x) => (/^\s*:root/.test(x) ? x.replace(/^(\s*:root)/, `$1[data-${a}]`) : `:root[data-${a}] ${x.trim()}`)).join(", ");
          if (!hasW) r.cloneAfter({ selector: guard(`${attr}-weight`), nodes: [] }).append({ prop: "font-weight", value: `var(--${role}-wt)` });
          if (!hasI && !viaVar) r.cloneAfter({ selector: guard(`${attr}-italic`), nodes: [] }).append({ prop: "font-style", value: "italic" });
        }
      });
    },
  };
}
fontRoles.postcss = true;
