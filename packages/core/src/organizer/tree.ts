/**
 * The vault as a tree, for the organizer: what File Organizer read from Obsidian's `TFolder`/`TFile` (name, path,
 * children, created and modified times), built here from the Platform's file list. The root's path is "/", as the
 * plugin's data calls it; everything else has its vault path.
 */
import { isHidden, nameOf, parentOf, type Entry } from "../platform";

export interface Node {
  path: string;
  name: string;
  folder: boolean;
  children: Node[];
  ctime: number;
  mtime: number;
}

export class Tree {
  readonly root: Node = { path: "/", name: "", folder: true, children: [], ctime: 0, mtime: 0 };
  private byPath = new Map<string, Node>([["/", this.root]]);

  /** `keep` decides what is in the tree; by default the `_` and `.` folders are left out, as in the file list. */
  constructor(entries: Entry[], keep: (path: string) => boolean = (p) => !isHidden(p)) {
    const sorted = [...entries].filter((e) => keep(e.path)).sort((a, b) => a.path.length - b.path.length);
    for (const e of sorted) this.add(e);
  }

  private add(e: Entry): Node {
    const have = this.byPath.get(e.path);
    if (have) return have;
    const dir = parentOf(e.path);
    const parent = dir ? this.byPath.get(dir) ?? this.add({ path: dir, kind: "folder", size: 0, mtime: 0 }) : this.root;
    const n: Node = { path: e.path, name: nameOf(e.path), folder: e.kind === "folder", children: [], ctime: e.ctime ?? e.mtime, mtime: e.mtime };
    parent.children.push(n);
    this.byPath.set(e.path, n);
    return n;
  }

  get(path: string): Node | null {
    return this.byPath.get(path === "" ? "/" : path) ?? null;
  }

  /** Every file (not folder) in the tree. */
  files(): Node[] {
    return [...this.byPath.values()].filter((n) => !n.folder);
  }
}
