// The few DOM helpers Story Planner's drawing code was written with (Obsidian's `createDiv`, `createSpan`,
// `createEl`, `empty`, `addClass`, `toggleClass`, and `setIcon`), so its screens are carried over line for line
// instead of rewritten (PLAN, section 6: "Rebuild, keeping the behaviour"). They are added to HTMLElement once, under
// these exact names; nothing else in the app uses them and no browser API has them.
import { createElement, type IconNode } from "lucide";
import { iconNode } from "../kit/icon";
import { Activity, Book, BookOpen, ChevronDown, Feather, FileText, Folder, GitBranch, History, Link, List, Map as MapIcon, Maximize2, Move, Pencil, RotateCcw, Scissors, Share2, StickyNote, Strikethrough, X } from "lucide";

// Only the icons the story screens use, so the rest of Lucide stays out of the app.
const ICONS: Record<string, IconNode> = {
  activity: Activity, book: Book, "book-open": BookOpen, "chevron-down": ChevronDown, feather: Feather, "file-text": FileText, folder: Folder,
  "git-branch": GitBranch, history: History, link: Link, list: List, map: MapIcon, "maximize-2": Maximize2, move: Move, pencil: Pencil,
  "rotate-ccw": RotateCcw, scissors: Scissors, "share-2": Share2, "sticky-note": StickyNote, strikethrough: Strikethrough, x: X,
};

interface Opts {
  cls?: string;
  text?: string;
  type?: string;
  attr?: Record<string, string | number | boolean>;
}

declare global {
  interface HTMLElement {
    createEl<K extends keyof HTMLElementTagNameMap>(tag: K, o?: Opts | string): HTMLElementTagNameMap[K];
    createDiv(o?: Opts | string): HTMLDivElement;
    createSpan(o?: Opts | string): HTMLSpanElement;
    empty(): void;
    addClass(...c: string[]): void;
    removeClass(...c: string[]): void;
    toggleClass(c: string, on: boolean): void;
  }
}

function make<K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, o?: Opts | string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  const opts: Opts = typeof o === "string" ? { cls: o } : (o ?? {});
  if (opts.cls) e.className = opts.cls.trim().replace(/\s+/g, " ");
  if (opts.text !== undefined) e.textContent = opts.text;
  if (opts.type) e.setAttribute("type", opts.type);
  for (const [k, v] of Object.entries(opts.attr ?? {})) e.setAttribute(k, String(v));
  parent.appendChild(e);
  return e;
}

let installed = false;
export function installDom() {
  if (installed) return;
  installed = true;
  const P = HTMLElement.prototype;
  P.createEl = function (tag, o) {
    return make(this, tag, o);
  };
  P.createDiv = function (o) {
    return make(this, "div", o);
  };
  P.createSpan = function (o) {
    return make(this, "span", o);
  };
  P.empty = function () {
    this.replaceChildren();
  };
  P.addClass = function (...c) {
    this.classList.add(...c.filter(Boolean));
  };
  P.removeClass = function (...c) {
    this.classList.remove(...c.filter(Boolean));
  };
  P.toggleClass = function (c, on) {
    this.classList.toggle(c, on);
  };
}
installDom();

/** An icon by its Lucide name (the set Obsidian uses), drawn in the current text colour. */
export function setIcon(parent: HTMLElement, name: string) {
  parent.empty();
  // 0.27.1: the look's own drawing when it has one (kit/icon.ts), else Lucide's
  const svg = iconNode(name, 16) ?? (ICONS[name] ? createElement(ICONS[name]) : null);
  if (!svg) return;
  svg.setAttribute("width", "16");
  svg.setAttribute("height", "16");
  svg.setAttribute("aria-hidden", "true");
  svg.classList.add("sp-svgicon");
  parent.appendChild(svg);
}
