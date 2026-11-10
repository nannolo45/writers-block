// Carried over from Scrivener Importer 1.0.0 (src/scrivener.ts); only type-only imports changed.
import { child, childText, findAll, parseXml, type El } from "./xml";
import { rtfToMarkdown } from "./rtf";

// ---------- what the importer needs from the outside world ----------

export interface DirEntry {
  name: string;
  dir: boolean;
  mtime: number; // ms
}
/** Reads the Scrivener project from disk. */
export interface IO {
  read(path: string): Uint8Array | null;
  list(path: string): DirEntry[] | null;
  join(...parts: string[]): string;
  dirname(path: string): string;
  basename(path: string): string;
}
/** Writes into the vault. Paths are vault paths, with "/" separators. */
export interface Sink {
  exists(path: string): boolean;
  write(path: string, text: string): Promise<void>;
  writeBinary(path: string, data: Uint8Array): Promise<void>;
}

export type SnapshotMode = "versions" | "notes" | "skip";

export interface Options {
  targetFolder: string; // vault folder that will hold the project
  includeResearch: boolean;
  includeTrash: boolean;
  frontmatter: boolean; // properties: dates, label, status, keywords (and the synopsis). Off: no front matter at all
  synopsis: boolean; // index-card synopsis, in the front matter (needs properties on)
  mergeDuplicates: boolean; // documents duplicated inside Scrivener become versions of the original
  duplicateWords: string; // comma-separated words that mark a copy in its title: "Chapter 1 Copy"
  mergeNumbered: boolean; // "doc-1", "doc-2" are copies of "doc" (when "doc" exists next to them)
  mergeSameTitle: boolean; // also merge documents whose titles are exactly the same
  notes: boolean; // document notes, under a "Notes" heading
  snapshots: SnapshotMode;
  versionsFolder: string; // where the Note Versions plugin keeps its files
  numberFiles: boolean; // prefix names with their binder position
  copyMedia: boolean; // images and PDFs
  overwrite: boolean;
  author: string; // recorded on imported versions
  intoFolder: boolean; // put the project's items straight into targetFolder, not in a folder named after the project
  skip?: Set<string>; // binder items (see nodeKey) left out. A skipped folder is not created, but its items that are not skipped are imported at its level. Not saved.
}

export const DEFAULT_OPTIONS: Options = {
  targetFolder: "Scrivener",
  includeResearch: true,
  includeTrash: false,
  frontmatter: true,
  synopsis: true,
  mergeDuplicates: true,
  duplicateWords: "copy, copia, copie, kopie, duplicate, duplicato",
  mergeNumbered: true,
  mergeSameTitle: false,
  notes: true,
  snapshots: "notes",
  versionsFolder: "_versions",
  numberFiles: false,
  copyMedia: false,
  overwrite: false,
  author: "Scrivener import",
  intoFolder: false,
};

// ---------- reading the project ----------

export interface Node {
  uuid: string;
  id: string; // numeric id (older projects)
  type: string;
  title: string;
  created: string;
  modified: string;
  labelId: string;
  statusId: string;
  keywordIds: string[];
  children: Node[];
}

export interface Project {
  root: string; // the .scriv folder
  name: string;
  layout: "current" | "legacy";
  binder: Node[];
  labels: Map<string, string>;
  statuses: Map<string, string>;
  keywords: Map<string, string>;
}

export function decodeBytes(b: Uint8Array): string {
  let high = false;
  for (let i = 0; i < b.length && !high; i++) if (b[i] >= 0x80) high = true;
  if (!high) return new TextDecoder("latin1").decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("latin1").decode(b);
  }
}

function idMap(root: El, group: string, item: string): Map<string, string> {
  const m = new Map<string, string>();
  for (const g of findAll(root, group)) {
    for (const it of findAll(g, item)) {
      const id = it.attrs.ID ?? it.attrs.Id ?? childText(it, "ID");
      const label = childText(it, "Title") || it.text.trim();
      if (id && label) m.set(id, label);
    }
  }
  return m;
}

function toNode(el: El): Node {
  const meta = child(el, "MetaData");
  const kids = child(el, "Children");
  const kw: string[] = [];
  for (const k of findAll(meta ?? el, "KeywordID")) if (k.text.trim()) kw.push(k.text.trim());
  return {
    uuid: el.attrs.UUID ?? "",
    id: el.attrs.ID ?? "",
    type: el.attrs.Type ?? "Text",
    title: childText(el, "Title"),
    created: el.attrs.Created ?? "",
    modified: el.attrs.Modified ?? "",
    labelId: childText(meta ?? el, "LabelID"),
    statusId: childText(meta ?? el, "StatusID"),
    keywordIds: kw,
    children: (kids?.children ?? []).filter((c) => c.name === "BinderItem").map(toNode),
  };
}

/** Find the .scrivx file for a path that is the .scriv folder, the .scrivx itself, or a folder containing a .scriv. */
export function locateProject(io: IO, given: string): { root: string; scrivx: string } | null {
  let p = given.replace(/^"+|"+$/g, "").trim();
  if (/\.scrivx$/i.test(p)) return { root: io.dirname(p), scrivx: p };
  const entries = io.list(p);
  if (!entries) return null;
  const x = entries.find((e) => !e.dir && /\.scrivx$/i.test(e.name));
  if (x) return { root: p, scrivx: io.join(p, x.name) };
  const sub = entries.filter((e) => e.dir && /\.scriv$/i.test(e.name));
  if (sub.length === 1) return locateProject(io, io.join(p, sub[0].name));
  return null;
}

export function readProject(io: IO, given: string): Project {
  const loc = locateProject(io, given);
  if (!loc) throw new Error("No Scrivener project found there. Choose the folder that ends in .scriv.");
  const bytes = io.read(loc.scrivx);
  if (!bytes) throw new Error("Could not read the project file (.scrivx).");
  const xml = parseXml(decodeBytes(bytes));
  const binder = findAll(xml, "Binder")[0];
  if (!binder) throw new Error("This does not look like a Scrivener project file: it has no binder.");
  const hasData = !!io.list(io.join(loc.root, "Files", "Data"));
  return {
    root: loc.root,
    name: io.basename(loc.scrivx).replace(/\.scrivx$/i, ""),
    layout: hasData ? "current" : "legacy",
    binder: binder.children.filter((c) => c.name === "BinderItem").map(toNode),
    labels: idMap(xml, "LabelSettings", "Label"),
    statuses: idMap(xml, "StatusSettings", "Status"),
    keywords: idMap(xml, "Keywords", "Keyword"),
  };
}

export interface Contents {
  rtf: string | null;
  notes: string | null;
  synopsis: string | null;
  media: { file: string; ext: string } | null;
}

export function readContents(io: IO, p: Project, n: Node): Contents {
  const get = (path: string) => {
    const b = io.read(path);
    return b ? decodeBytes(b) : null;
  };
  if (p.layout === "current") {
    const dir = io.join(p.root, "Files", "Data", n.uuid);
    const entries = io.list(dir);
    if (!entries) return { rtf: null, notes: null, synopsis: null, media: null };
    const media = entries.find((e) => !e.dir && /^content\.(?!rtf$|styles$|comments$)/i.test(e.name));
    return {
      rtf: get(io.join(dir, "content.rtf")),
      notes: get(io.join(dir, "notes.rtf")),
      synopsis: get(io.join(dir, "synopsis.txt")),
      media: media ? { file: io.join(dir, media.name), ext: media.name.split(".").pop()!.toLowerCase() } : null,
    };
  }
  const docs = io.join(p.root, "Files", "Docs");
  return {
    rtf: get(io.join(docs, `${n.id}.rtf`)),
    notes: get(io.join(docs, `${n.id}_notes.rtf`)),
    synopsis: get(io.join(docs, `${n.id}_synopsis.txt`)),
    media: null,
  };
}

// ---------- snapshots ----------

export interface Snapshot {
  title: string;
  date: number; // ms
  rtf: string;
  plain: boolean; // the file was plain text, not RTF
}

/** Scrivener dates look like "2023-05-09 14:23:11 +0200"; ISO dates and file names with dashes also work. */
export function parseDate(s: string | undefined): number | undefined {
  if (!s) return undefined;
  let m = /(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?\s*(Z|[+-]\d{2}:?\d{2})?/.exec(s);
  if (!m) m = /(\d{4})-(\d{2})-(\d{2})-(\d{2})-(\d{2})-(\d{2})()/.exec(s);
  if (!m) return undefined;
  let off = m[7] ?? "";
  if (/^[+-]\d{4}$/.test(off)) off = off.slice(0, 3) + ":" + off.slice(3);
  const t = Date.parse(`${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${off}`);
  return isNaN(t) ? undefined : t;
}

interface IndexEntry {
  title?: string;
  date?: string;
  file?: string;
}

function indexEntries(xml: El): IndexEntry[] {
  const out: IndexEntry[] = [];
  const visit = (el: El) => {
    const attrs: Record<string, string> = {};
    for (const [k, v] of Object.entries(el.attrs)) attrs[k.toLowerCase()] = v;
    for (const c of el.children) if (c.children.length === 0 && c.text.trim()) attrs[c.name.toLowerCase()] ??= c.text.trim();
    if (attrs.date || attrs.title || attrs.file) out.push({ title: attrs.title, date: attrs.date, file: attrs.file });
    el.children.forEach(visit);
  };
  visit(xml);
  return out;
}

/** The snapshots of a document, oldest first. Looks where Scrivener keeps them and copes with unfamiliar naming. */
export function readSnapshots(io: IO, p: Project, n: Node, diag?: string[]): Snapshot[] {
  const dirs: string[] = [];
  if (p.layout === "current") {
    const dataDir = io.join(p.root, "Files", "Data", n.uuid);
    const inside = io.list(dataDir)?.find((e) => e.dir && e.name.toLowerCase() === "snapshots");
    if (inside) dirs.push(io.join(dataDir, inside.name));
  }
  for (const key of [n.uuid, n.id]) {
    if (!key) continue;
    const top = io.list(p.root)?.find((e) => e.dir && e.name.toLowerCase() === "snapshots");
    if (top) {
      const legacy = io.list(io.join(p.root, top.name))?.find((e) => e.dir && e.name.toLowerCase() === `${key}.snapshots`.toLowerCase());
      if (legacy) dirs.push(io.join(p.root, top.name, legacy.name));
    }
  }
  const out: Snapshot[] = [];
  for (const dir of dirs) {
    const entries = io.list(dir) ?? [];
    const idx = entries.find((e) => !e.dir && /\.xml$/i.test(e.name));
    let meta: IndexEntry[] = [];
    if (idx) {
      const b = io.read(io.join(dir, idx.name));
      if (b) meta = indexEntries(parseXml(decodeBytes(b)));
    }
    const files = entries.filter((e) => !e.dir && /\.(rtf|txt)$/i.test(e.name));
    if (!files.length && entries.length) diag?.push(`${n.title}: snapshots folder has ${entries.map((e) => e.name).join(", ")} but no text I recognise`);
    for (const f of files) {
      const stem = f.name.replace(/\.[^.]+$/, "").toLowerCase();
      const m = meta.find((e) => e.file && e.file.toLowerCase().replace(/\.[^.]+$/, "") === stem) ?? meta.find((e) => !e.file && stem.includes((e.date ?? "").slice(0, 10)));
      const b = io.read(io.join(dir, f.name));
      if (!b) continue;
      out.push({
        title: m?.title ?? "",
        date: parseDate(m?.date) ?? parseDate(f.name) ?? f.mtime,
        rtf: decodeBytes(b),
        plain: /\.txt$/i.test(f.name),
      });
    }
  }
  return out.sort((a, b) => a.date - b.date);
}

// ---------- planning where everything goes ----------

export interface Planned {
  node: Node;
  path: string; // vault path of the note (docs and file groups) or of the folder
  dir: string | null; // folder path, for containers
  note: string; // path of this item's own note: "<dir>/<name>.md" for containers, the file itself for documents
  parent: string; // folder this item lives in
  name: string;
  children: Planned[];
  duplicates: Node[]; // copies made inside Scrivener, to become versions of this document
  skipped?: string;
}

export function cleanName(title: string): string {
  let s = title.replace(/[\\/:*?"<>|#^\[\]]/g, "-").replace(/[\u0000-\u001f]/g, "").replace(/\s+/g, " ").trim();
  s = s.replace(/[. ]+$/, "");
  if (s.length > 100) s = s.slice(0, 100).trim();
  return s || "Untitled";
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "Chapter 1 Copy" -> "Chapter 1"; "Copy of Chapter 1" -> "Chapter 1"; anything else -> null. */
export function duplicateBase(title: string, wordsCsv: string): string | null {
  const words = wordsCsv.split(",").map((w) => w.trim()).filter(Boolean).map(escapeRe);
  if (!words.length) return null;
  const w = words.join("|");
  const t = title.trim();
  const suffix = new RegExp(`^(.*?)[\\s\\-–—_]*[\\(\\[]?\\s*(?:${w})\\s*\\d*\\s*[\\)\\]]?$`, "i").exec(t);
  if (suffix && suffix[1].trim()) return suffix[1].trim();
  const prefix = new RegExp(`^(?:${w})\\s+(?:of|di|de|von|van)\\s+(.+)$`, "i").exec(t);
  if (prefix && prefix[1].trim()) return prefix[1].trim();
  return null;
}

const isLeafDoc = (n: Node) => n.children.length === 0 && !/Folder$/.test(n.type);

export interface DupGroup {
  main: Node;
  copies: Node[];
}

/** Which of these siblings are copies of another one? Only plain documents are merged, never folders. */
export function findDuplicates(nodes: Node[], o: Pick<Options, "duplicateWords" | "mergeSameTitle" | "mergeNumbered">): DupGroup[] {
  const titles = new Set(nodes.filter(isLeafDoc).map((n) => n.title.trim().toLowerCase()));
  const byKey = new Map<string, { n: Node; copyTitle: boolean }[]>();
  for (const n of nodes) {
    if (!isLeafDoc(n)) continue;
    let base = duplicateBase(n.title, o.duplicateWords);
    if (base === null && o.mergeNumbered) {
      // "doc-1", "doc-2": copies of "doc", but only if a document called "doc" is right there
      const m = /^(.*\S)\s*-\s*\d+$/.exec(n.title.trim());
      if (m && titles.has(m[1].trim().toLowerCase())) base = m[1].trim();
    }
    const key = (base ?? n.title).trim().toLowerCase();
    if (!key) continue;
    const l = byKey.get(key) ?? [];
    l.push({ n, copyTitle: base !== null });
    byKey.set(key, l);
  }
  const out: DupGroup[] = [];
  for (const l of byKey.values()) {
    if (l.length < 2) continue;
    const main = (l.find((x) => !x.copyTitle) ?? l[0]).n;
    const copies = l.filter((x) => x.n !== main && (x.copyTitle || o.mergeSameTitle)).map((x) => x.n);
    if (copies.length) out.push({ main, copies });
  }
  return out;
}

/** A stable id for a binder item (the UUID, or the numeric id of older projects). */
export const nodeKey = (n: Node) => n.uuid || `id:${n.id}`;

/** Binder items the options leave out whatever you tick: the Trash, templates, and Research when it is off. */
export const leftOut = (n: Node, o: Pick<Options, "includeTrash" | "includeResearch">) =>
  (n.type === "TrashFolder" && !o.includeTrash) || (n.type === "TemplateFolder" && !o.includeTrash) || (n.type === "ResearchFolder" && !o.includeResearch);

const isContainer = (n: Node) => n.children.length > 0 || /Folder$/.test(n.type);

export function plan(p: Project, o: Options): Planned[] {
  const target = o.targetFolder.replace(/^\/+|\/+$/g, "");
  const base = o.intoFolder ? target : `${target}/${cleanName(p.name)}`.replace(/^\//, "");
  const pad = (i: number, n: number) => String(i + 1).padStart(String(n).length, "0");

  const build = (nodes: Node[], parent: string): Planned[] => {
    const used = new Set<string>();
    // An unticked folder is not created, but what is ticked inside it is imported here, at its level.
    const lift = (list: Node[]): Node[] => list.flatMap((n) => (leftOut(n, o) ? [] : o.skip?.has(nodeKey(n)) ? lift(n.children) : [n]));
    const kept = lift(nodes);
    const dups = new Map<Node, Node[]>();
    let list = kept;
    if (o.mergeDuplicates) {
      const m = findDuplicates(kept, o);
      for (const g of m) dups.set(g.main, g.copies);
      const gone = new Set(m.flatMap((g) => g.copies));
      list = kept.filter((n) => !gone.has(n));
    }
    return list.map((n, idx) => {
      let name = cleanName(n.title);
      if (o.numberFiles) name = `${pad(idx, list.length)} ${name}`;
      let unique = name;
      for (let k = 2; used.has(unique.toLowerCase()); k++) unique = `${name} (${k})`;
      used.add(unique.toLowerCase());
      const container = isContainer(n);
      const path = parent ? `${parent}/${unique}` : unique;
      const it: Planned = {
        node: n,
        path,
        dir: container ? path : null,
        note: container ? `${path}/${unique}.md` : `${path}.md`,
        parent,
        name: unique,
        children: [],
        duplicates: dups.get(n) ?? [],
      };
      if (container) it.children = build(n.children, path);
      return it;
    });
  };
  return build(p.binder, base);
}

export function walk(items: Planned[], fn: (p: Planned) => void) {
  for (const it of items) {
    fn(it);
    walk(it.children, fn);
  }
}

// ---------- scanning ----------

export interface Scan {
  project: string;
  layout: "current" | "legacy";
  folders: number;
  documents: number;
  media: number;
  snapshots: number;
  documentsWithSnapshots: number;
  merged: { main: string; copies: string[] }[];
  warnings: string[];
}

export function scan(io: IO, p: Project, o: Options): Scan {
  const s: Scan = { project: p.name, layout: p.layout, folders: 0, documents: 0, media: 0, snapshots: 0, documentsWithSnapshots: 0, merged: [], warnings: [] };
  if (p.layout === "legacy") s.warnings.push("This looks like an older Scrivener project (before version 3). Text and notes are read, but snapshots and media may be missed.");
  walk(plan(p, o), (it) => {
    const c = readContents(io, p, it.node);
    if (it.duplicates.length) s.merged.push({ main: it.node.title, copies: it.duplicates.map((d) => d.title) });
    if (it.dir) s.folders++;
    if (c.rtf !== null && (!it.dir || convert(c.rtf, p, it, new Map()).length)) s.documents++;
    else if (c.media) s.media++;
    if (o.snapshots !== "skip") {
      const snaps = readSnapshots(io, p, it.node, s.warnings);
      if (snaps.length) {
        s.snapshots += snaps.length;
        s.documentsWithSnapshots++;
      }
    }
  });
  return s;
}

// ---------- converting ----------

function convert(rtf: string, p: Project, it: Planned, links: Map<string, string>): string {
  return rtfToMarkdown(rtf, {
    internalLink: (url) => {
      const m = /[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{4}){3}-[0-9A-Fa-f]{12}/.exec(url);
      return m ? (links.get(m[0].toUpperCase()) ?? null) : null;
    },
  });
}

function scrivDate(s: string): string | undefined {
  const t = parseDate(s);
  return t === undefined ? undefined : new Date(t).toISOString();
}

function yamlBlock(key: string, value: string): string {
  return `${key}: |\n${value.split(/\r?\n/).map((l) => "  " + l).join("\n")}`;
}

function frontmatter(p: Project, n: Node, c: Contents, o: Options): string {
  if (!o.frontmatter) return ""; // properties are off: nothing goes above the text
  const lines: string[] = [];
  {
    const cr = scrivDate(n.created);
    const mo = scrivDate(n.modified);
    if (cr) lines.push(`created: ${cr}`);
    if (mo) lines.push(`modified: ${mo}`);
    const label = p.labels.get(n.labelId);
    const status = p.statuses.get(n.statusId);
    if (label && n.labelId !== "-1") lines.push(`label: ${JSON.stringify(label)}`);
    if (status && n.statusId !== "-1") lines.push(`status: ${JSON.stringify(status)}`);
    const tags = n.keywordIds.map((k) => p.keywords.get(k)).filter((x): x is string => !!x).map((x) => x.replace(/[\s#]+/g, "-"));
    if (tags.length) lines.push(`tags: [${tags.map((t) => JSON.stringify(t)).join(", ")}]`);
  }
  if (o.synopsis && c.synopsis?.trim()) lines.push(yamlBlock("synopsis", c.synopsis.trim()));
  return lines.length ? `---\n${lines.join("\n")}\n---\n\n` : "";
}

export function composeNote(front: string, body: string, notes: string): string {
  let text = front + body;
  if (notes) text += `${body ? "\n\n" : ""}## Notes\n\n${notes}`;
  return text.replace(/\s+$/, "") + "\n";
}

// ---------- Note Versions files ----------

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/** Same file format the Note Versions plugin uses, so imported snapshots appear in its panel. */
export function versionFile(notePath: string, v: { id: string; name: string; note: string; author: string; created: string; order: number; content: string }): string {
  const json = JSON.stringify({ format: 1, notePath, ...v, modified: v.created, folder: "" }, null, 1).replace(/`/g, "\\u0060");
  const title = v.name.replace(/\s+/g, " ").trim() || "Version";
  return `# ${title}\n\nA saved version of "${notePath.replace(/\s+/g, " ")}". Managed by the Note Versions plugin: edit it from the panel, not by hand.\n\n\`\`\`json\n${json}\n\`\`\`\n`;
}

// ---------- importing ----------

export interface Report {
  notes: number;
  folders: number;
  snapshots: number;
  merged: number; // duplicates merged into versions
  media: number;
  skipped: number;
  empty: number;
  warnings: string[];
}

const tick = () => new Promise<void>((r) => setTimeout(r, 0));

const pad2 = (n: number) => String(n).padStart(2, "0");
function stamp(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}-${pad2(d.getMinutes())}`;
}

export async function importProject(
  io: IO,
  sink: Sink,
  p: Project,
  o: Options,
  progress: (done: number, total: number, label: string) => void,
): Promise<Report> {
  const items = plan(p, o);
  const r: Report = { notes: 0, folders: 0, snapshots: 0, merged: 0, media: 0, skipped: 0, empty: 0, warnings: [] };
  const links = new Map<string, string>();
  let total = 0;
  walk(items, (it) => {
    total++;
    const target = it.note.replace(/\.md$/, "");
    links.set(it.node.uuid.toUpperCase(), target);
    for (const d of it.duplicates) links.set(d.uuid.toUpperCase(), target);
  });
  const versions = o.versionsFolder.replace(/^\/+|\/+$/g, "");

  const put = async (path: string, text: string): Promise<boolean> => {
    if (sink.exists(path) && !o.overwrite) {
      r.skipped++;
      return false;
    }
    await sink.write(path, text);
    return true;
  };

  let done = 0;
  const visit = async (list: Planned[]) => {
    for (const it of list) {
      done++;
      if (done % 15 === 0) {
        progress(done, total, it.node.title);
        await tick();
      }
      const n = it.node;
      const c = readContents(io, p, n);
      if (it.dir) r.folders++;

      const body = c.rtf !== null ? convert(c.rtf, p, it, links) : "";
      const notes = o.notes && c.notes ? convert(c.notes, p, it, links) : "";
      const front = frontmatter(p, n, c, o);

      if (c.media && c.rtf === null) {
        if (o.copyMedia) {
          const data = io.read(c.media.file);
          const path = it.parent ? `${it.parent}/${it.name}.${c.media.ext}` : `${it.name}.${c.media.ext}`;
          if (data && (!sink.exists(path) || o.overwrite)) {
            await sink.writeBinary(path, data);
            r.media++;
          }
        } else r.media++;
      } else if (c.rtf !== null || notes || (!it.dir && !c.media)) {
        const hasContent = body || notes;
        // a folder only gets a note if it has text of its own
        if (!it.dir || hasContent) {
          const text = composeNote(front, body, notes);
          if (!hasContent) r.empty++;
          if (await put(it.note, text)) {
            r.notes++;
            // versions are only added together with a freshly written note, so running the import again doesn't repeat them
            if (o.snapshots !== "skip") await snapshots(it, front, notes, it.node, "");
            for (const d of it.duplicates) await mergeCopy(it, d);
          }
        }
      }
      if (it.children.length) await visit(it.children);
    }
  };

  const addVersion = async (it: Planned, name: string, note: string, date: number, text: string) => {
    const id = uid();
    const key = it.note.replace(/\//g, "__");
    const path = `${versions}/${key}/${id}.md`;
    await sink.write(path, versionFile(it.note, { id, name, note, author: o.author, created: new Date(date).toISOString(), order: date, content: text }));
  };

  /** The snapshots of `src` (the document itself, or a copy that was merged into it). */
  const snapshots = async (it: Planned, front: string, notes: string, src: Node, prefix: string) => {
    const snaps = readSnapshots(io, p, src, r.warnings);
    for (const s of snaps) {
      const body = s.plain ? s.rtf.trim() : convert(s.rtf, p, it, links);
      const text = composeNote(front, body, notes);
      const name = prefix + (s.title || `Snapshot, ${new Date(s.date).toLocaleDateString()}`);
      if (o.snapshots === "versions") {
        await addVersion(it, name, "Imported from a Scrivener snapshot.", s.date, text);
        r.snapshots++;
      } else {
        const at = it.dir ?? it.parent;
        const dir = at ? `${at}/${it.name} (snapshots)` : `${it.name} (snapshots)`;
        const path = `${dir}/${stamp(s.date)}${s.title ? " " + cleanName(prefix + s.title) : ""}.md`;
        if (await put(path, text)) r.snapshots++;
      }
    }
  };

  /** A document that was duplicated inside Scrivener becomes a version of the original. */
  const mergeCopy = async (it: Planned, d: Node) => {
    const c = readContents(io, p, d);
    if (c.rtf === null) {
      r.warnings.push(`“${d.title}” looks like a copy of “${it.node.title}” but has no text, so it was left out.`);
      return;
    }
    const body = convert(c.rtf, p, it, links);
    const notes = o.notes && c.notes ? convert(c.notes, p, it, links) : "";
    const front = frontmatter(p, d, c, o);
    const date = parseDate(d.modified) ?? parseDate(d.created) ?? Date.now();
    await addVersion(it, d.title, "Imported from a duplicate made in Scrivener.", date, composeNote(front, body, notes));
    r.merged++;
    if (o.snapshots !== "skip") await snapshots(it, front, notes, d, `${d.title}: `);
  };

  await visit(items);
  progress(total, total, "");
  return r;
}
