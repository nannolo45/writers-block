// Carried over from File Organizer 2.30.1 (`src/types.ts`) as it is.
/** How one file or folder looks. Every field is optional; a missing field means "default". */
export interface Look {
  color?: string; // the colour of the name ("none": no colour, whatever the tag says)
  barColor?: string; // the colour of the bar on the left ("none": no bar)
  icon?: string; // an emoji or a short symbol, shown before the name
  cat?: string; // the first tag (drives the colours); kept in step with `tags`
  tags?: string[]; // every tag (category id) this item has, in order
  bg?: string; // the row's own background colour, whatever the tag's colour is
  bgOpacity?: number; // 5-100, default 25
  noRecent?: number | boolean; // taken out of the Recent view when (time); it comes back once it is worked on again. A folder: everything inside it.
  star?: boolean; // starred: shown at the top of the views it belongs to
  bold?: boolean;
  italic?: boolean;
}

export type SortKey = "manual" | "name" | "created" | "modified" | "tags";
/** A folder kept in automatic order instead of your own. */
export interface SortSpec {
  key: SortKey;
  desc: boolean; // name: Z to A; dates: newest first; tags: ignored (grouped in the order of the tag list)
}

/** What is remembered about one folder's children: their order, and how each one looks. */
export interface DirRec {
  path: string; // the folder's path; "/" is the vault root
  order: string[]; // child names, in the order you arranged them
  items: Record<string, Look>; // by child name
  sort?: SortSpec; // unset: follows the default; "manual": your own order; otherwise sorts itself
}

export interface Category {
  id: string;
  name: string;
  color: string; // the main colour: the bar, the border and (unless set below) the text and background. Empty: no colour
  text?: string; // text colour, if different
  colorIcon?: boolean; // colour the note/folder icon too (default yes)
  colorText?: boolean; // colour the text at all (default yes)
  textOpacity?: number; // 0-100, default 100
  bg?: string; // background colour, if different from `color`
  bgOpacity?: number; // 0-100, default 0 (no background)
  bar?: boolean; // a coloured bar on the left (default yes)
  border?: "none" | "title" | "box"; // title: around the item only; box: also around everything inside a folder
  borderWidth?: number; // px
  extend?: "none" | "direct" | "all"; // does it also apply to what is inside a folder?
  parent?: string; // the tag this one sits under (unset: top level). Order within the same parent is the order in the list.
}

/** One button in the row at the top of a list: whether it is shown, and how big. The list's order is the order shown. */
export interface ToolbarItem {
  id: string;
  on: boolean;
  size: "s" | "m" | "l";
  nl?: boolean; // starts a new row (before this button)
  hide?: boolean; // Writer's Block 0.48.0: off the toolbar AND out of the View menu (the View menu's own items)
}

/** What counts as working on a note, for the "last notes" views. `join` ties this rule to the one before it. */
export type RecentKind = "open" | "edit" | "comment" | "version";
export interface RecentRule {
  kind: RecentKind;
  join: "and" | "or";
}

/** A saved filter: which tags (any or all), a piece of text in the path, and a sorting. */
export interface ViewFilter {
  tags: string[]; // tag ids; "__none__" stands for "no tag"
  mode: "any" | "all";
  text: string;
  open?: string[]; // folders left open (when filtering; in a saved view: the folders it opens with)
  sorts?: SortSpec[]; // levels, each one breaks the ties of the one before; unset: each folder's own order
}

/** A view in the left sidebar that shows only some of the top-level folders. */
export interface ViewDef {
  id: string;
  name: string;
  icon: string; // a Lucide icon name
  color?: string; // an accent colour for the tab and the view
  recent?: { count: number; mode?: "edit" | "open"; rules?: RecentRule[] }; // show only the last `count` notes worked on (inside the chosen folders, or anywhere if none are chosen)
  filter?: ViewFilter; // tags, text and sorting applied to what the view shows
  builtin?: "trash" | "recent" | "archive"; // one of the default views: can be deleted and restored from the settings
  roots: string[]; // folder paths (any depth); "/" stands for the files at the top level of the vault
}

/** The order of the tabs in the left sidebar ("main" is the Files list, the rest are view ids) and whether Files is shown. */
export interface Layout {
  order: string[]; // also other tabs of the left sidebar, as "type:<view type>" (Search, Submissions…)
  hideMain: boolean;
  hidden?: string[]; // other tabs taken out of the sidebar ("type:<view type>")
  adopted?: boolean; // the order was once taken from the sidebar as it was, so nothing moved by surprise
  mainFilter?: ViewFilter; // the tags, name filter and sorting the Files list is saved with
}
