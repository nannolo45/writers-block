// Story Planner asked through Obsidian's modals, menus and notices; here the app's own dialog, menu and messages
// take their place, opened from the drawing code with one call each.
import { mount, unmount } from "svelte";
import type { story } from "@wb/core";
import Ask, { type AskSpec } from "./Ask.svelte";
import Menu, { type MenuItem } from "../kit/Menu.svelte";
import { ws, titleOf, isNote } from "../state/workspace.svelte";

function open(component: any, props: Record<string, unknown>) {
  const target = document.createElement("div");
  document.body.appendChild(target);
  let app: ReturnType<typeof mount> | null = null;
  const close = () => {
    if (!app) return;
    const a = app;
    app = null;
    void unmount(a);
    target.remove();
  };
  app = mount(component, { target, props: { ...props, onclose: close } });
  return close;
}

export function textModal(o: Omit<Extract<AskSpec, { kind: "text" }>, "kind" | "done"> & { onDone: (v: string) => void }) {
  const { onDone, ...rest } = o;
  open(Ask, { spec: { kind: "text", ...rest, done: onDone } });
}
export function characterModal(ch: story.Character, isNew: boolean, done: (c: story.Character) => void, remove?: () => void) {
  open(Ask, { spec: { kind: "character", ch, isNew, done, remove } });
}

const hidden = (path: string) => path.split("/").some((p) => p.startsWith("_") || p.startsWith("."));
const where = (path: string) => path.split("/").slice(0, -1).join("/");

/** Choose a note: the story's folder first, then every note (to plan a short story or a poem). */
export function pickNote(folder: string, exclude: Set<string>, done: (path: string) => void) {
  const inside = (p: string) => !!folder && p.startsWith(folder + "/");
  const items = ws.entries
    .filter((e) => e.kind === "file" && isNote(e.path) && !hidden(e.path) && !exclude.has(e.path))
    .map((e) => e.path)
    .sort((a, b) => Number(inside(b)) - Number(inside(a)) || a.localeCompare(b))
    .map((path) => ({ path, name: titleOf(path), where: where(path) }));
  open(Ask, { spec: { kind: "pick", title: "Choose a note", placeholder: "Type the name of a note", items, done } });
}
/** Choose the folder that holds a story. */
export function pickFolder(done: (path: string) => void) {
  const items = ws.entries
    .filter((e) => e.kind === "folder" && !hidden(e.path))
    .map((e) => e.path)
    .sort((a, b) => a.localeCompare(b))
    .map((path) => ({ path, name: path.split("/").pop() ?? path, where: where(path) }));
  open(Ask, { spec: { kind: "pick", title: "Choose a folder", placeholder: "Which folder holds the story?", items, done } });
}

/** A menu beside the pointer (laptop) or a sheet from the bottom (phone). */
export function menuAt(e: MouseEvent, items: MenuItem[], title = "") {
  const r = (e.currentTarget as HTMLElement | null)?.getBoundingClientRect?.();
  open(Menu, { items, title, x: r ? r.left : e.clientX, y: r ? r.bottom + 4 : e.clientY });
}

/** A short message at the bottom (Obsidian's Notice). */
export function notice(text: string) {
  ws.say(text);
}
