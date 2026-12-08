<script lang="ts">
  // The Canvas (APP_DESIGN 5.5, Phase 6B): Obsidian's `.canvas` files (JSON Canvas 1.0), read and written as Obsidian
  // does (core/canvas), drawn on kit/board. On it: text cards (Markdown), notes shown live (or the part of a note a card
  // names), pictures, web links, groups, and arrows between them with labels and colours.
  // Laptop: drag the empty board to pan (Shift+drag selects with a box), the wheel scrolls, Ctrl/Cmd+wheel zooms;
  // double-click the board for a new card, a card to write in it or open its note; drag a card's side dot onto another
  // to draw an arrow, its corner to resize it; right-click for its menu. Phone: one finger pans or drags a card, two
  // pinch, a long press opens the menu. Every change is saved a moment later and can be undone (Ctrl/Cmd+Z).
  import { onMount, onDestroy, tick, untrack } from "svelte";
  import { canvas as C, board as B } from "@wb/core";
  import { ws, titleOf, isNote } from "../state/workspace.svelte";
  import { canvases } from "../state/canvas.svelte";
  import { Viewport, boardGestures, type Drag, type Handlers, type Point } from "../kit/board.svelte";
  import { icon } from "../kit/icon";
  import { picture, PICTURE } from "../kit/picture";
  import Menu, { type MenuItem } from "../kit/Menu.svelte";
  import Dialog from "../kit/Dialog.svelte";
  import Switcher from "../kit/Switcher.svelte";
  import { host } from "../host";

  let { path, onopen, onback }: { path: string; onopen: (path: string) => void; onback?: () => void } = $props();
  const phone = document.body.classList.contains("is-mobile");

  let doc = $state<C.Canvas | null>(null);
  let error = $state("");
  /** The file's text as last read or written here, and where it is (it follows renames). */
  let disk = "";
  let docPath = untrack(() => path);
  const vp = new Viewport();
  let surface = $state<HTMLDivElement | undefined>();
  let sel = $state<Set<string>>(new Set());
  let selEdge = $state<string | null>(null);
  let editing = $state<string | null>(null);
  let draft = $state("");
  /** A note's text, for the file cards showing it. */
  let texts = $state<Record<string, string>>({});
  let menu = $state<{ items: MenuItem[]; x: number; y: number; title?: string } | null>(null);
  let picking = $state<{ kind: "note" | "picture"; at: Point } | null>(null);
  let asking: { title: string; label: string; value: string; done: (v: string) => void } | null = $state(null);
  /** An arrow being drawn from a card's side. */
  let wire = $state<{ from: string; side: C.Side; to: Point } | null>(null);
  let box = $state<C.Rect | null>(null);
  let busy = false;
  /** A text that came from outside while a drag or typing was going on: read once it ends. */
  let later: string | null = null;
  let undoList: string[] = [];
  let redoList: string[] = [];
  let snap = "";
  let canUndo = $state(false);
  let canRedo = $state(false);

  const byId = $derived(new Map((doc?.nodes ?? []).map((n) => [n.id, n])));
  const name = $derived(titleOf(path).replace(/\.canvas$/i, ""));

  // ── reading and saving ──────────────────────────────────────────────────────────────────────────────────────
  async function load(first: boolean) {
    const text = await ws.platform!.read(docPath);
    if (text === null) {
      error = "This canvas is not there any more (deleted, or moved outside the app).";
      doc = null;
      return;
    }
    show(text, first);
  }
  function show(text: string, first: boolean) {
    try {
      doc = C.parseCanvas(text);
      error = "";
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
      doc = null;
      return;
    }
    disk = text;
    snap = C.writeCanvas(doc);
    if (first) {
      undoList = [];
      redoList = [];
      canUndo = canRedo = false;
      tick().then(() => fit());
    }
    readNotes();
  }
  function readNotes() {
    for (const n of doc?.nodes ?? []) {
      const f = n.file;
      if (n.type === "file" && typeof f === "string" && isNote(f) && !(f in texts)) {
        texts[f] = "";
        void ws.platform!.read(f).then((t) => (texts[f] = t ?? "\u0000"));
      }
    }
  }

  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  function saveSoon() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(() => void save(), 400);
  }
  async function save() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    if (!doc) return;
    const text = C.writeCanvas(doc);
    if (text === disk) return;
    disk = text;
    try {
      await ws.platform!.write(docPath, text);
      ws.changed();
      ws.worked(docPath, "edit");
    } catch (e) {
      ws.say(`The canvas could not be saved: ${e instanceof Error ? e.message : e}`);
    }
  }
  /** A change is done: it can be undone, and it is saved. */
  function commit() {
    if (!doc) return;
    const now = C.writeCanvas(doc);
    if (now === snap) return;
    undoList.push(snap);
    if (undoList.length > 200) undoList.shift();
    redoList = [];
    snap = now;
    canUndo = true;
    canRedo = false;
    saveSoon();
    readNotes();
  }
  function undo() {
    const t = undoList.pop();
    if (t === undefined || !doc) return;
    redoList.push(snap);
    put(t);
  }
  function redo() {
    const t = redoList.pop();
    if (t === undefined || !doc) return;
    undoList.push(snap);
    put(t);
  }
  function put(t: string) {
    doc = C.parseCanvas(t);
    snap = t;
    sel = new Set([...sel].filter((id) => doc!.nodes.some((n) => n.id === id)));
    selEdge = null;
    canUndo = undoList.length > 0;
    canRedo = redoList.length > 0;
    saveSoon();
  }

  let stop: (() => void) | null = null;
  onMount(() => {
    void load(true);
    const moved = (from: string, to: string) => {
      if (docPath === from) docPath = to;
      else if (docPath.startsWith(from + "/")) docPath = to + docPath.slice(from.length);
      // its own file cards follow a note renamed (the other canvases are rewritten by state/canvas)
      else if (doc && C.renameFile(doc, from, to)) commit();
    };
    ws.pathFollowers.add(moved);
    const unfollow = ws.follow((c) => {
      if (c.type === "renamed") return moved(c.from, c.path);
      if (c.path === docPath) {
        if (c.type === "deleted") {
          error = "This canvas was deleted or moved outside the app.";
          return;
        }
        void ws.platform!.read(docPath).then((t) => {
          if (t === null || t === disk) return;
          if (busy || editing) later = t;
          else show(t, false);
        });
      } else if (c.path in texts) void ws.platform!.read(c.path).then((t) => (texts[c.path] = t ?? "\u0000"));
    });
    stop = () => {
      unfollow();
      ws.pathFollowers.delete(moved);
    };
    const hide = () => document.visibilityState === "hidden" && void save();
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  });
  onDestroy(() => {
    stop?.();
    void save();
  });
  // Another canvas opened in this place: the old one is saved first. The same canvas renamed only changes its path.
  $effect(() => {
    const p = path;
    untrack(() => {
      if (p === docPath) return;
      void save().then(() => {
        docPath = p;
        sel = new Set();
        selEdge = null;
        editing = null;
        texts = {};
        void load(true);
      });
    });
  });
  function settle() {
    busy = false;
    if (later !== null && !editing) {
      const t = later;
      later = null;
      show(t, false);
    }
  }

  // ── the view ────────────────────────────────────────────────────────────────────────────────────────────────
  function fit() {
    vp.fit(C.bounds(doc?.nodes ?? []));
  }
  /** The world point in the middle of the screen, for new cards. */
  function centre(w = 250, h = 60): Point {
    const c = vp.toWorld(vp.width / 2, vp.height / 2);
    const n = doc?.nodes.length ?? 0;
    return { x: c.x - w / 2 + (n % 5) * 20, y: c.y - h / 2 + (n % 5) * 20 };
  }

  // ── making and changing ─────────────────────────────────────────────────────────────────────────────────────
  function add(n: Parameters<typeof C.makeNode>[1]) {
    if (!doc) return null;
    const node = C.makeNode(doc, n);
    C.addNode(doc, node);
    sel = new Set([node.id]);
    selEdge = null;
    commit();
    return doc.nodes.find((x) => x.id === node.id)!;
  }
  function newCard(at?: Point) {
    const p = at ? { x: at.x - 125, y: at.y - 30 } : centre();
    const n = add({ type: "text", text: "", ...p, width: 250, height: 60 });
    if (n) startEdit(n.id);
  }
  function addFiles(paths: string[], at: Point) {
    let k = 0;
    for (const f of paths) {
      const pic = PICTURE.test(f);
      add({ type: "file", file: f, x: at.x + k * 30, y: at.y + k * 30, width: pic ? 400 : 400, height: pic ? 300 : 400 });
      k++;
    }
  }
  function newGroup() {
    if (!doc) return;
    const inside = doc.nodes.filter((n) => sel.has(n.id));
    const b = C.bounds(inside);
    const r = b ? { x: b.x - 20, y: b.y - 20, width: b.width + 40, height: b.height + 40 } : { ...centre(400, 300), width: 400, height: 300 };
    add({ type: "group", label: "Group", ...r });
  }
  function newLink(at?: Point) {
    asking = {
      title: "Add a web page",
      label: "Address",
      value: "https://",
      done: (v) => {
        const url = v.trim();
        if (!url || url === "https://") return;
        const p = at ?? centre(400, 120);
        add({ type: "link", url: /^[a-z]+:/i.test(url) ? url : `https://${url}`, x: p.x, y: p.y, width: 400, height: 120 });
      },
    };
  }
  function remove() {
    if (!doc) return;
    if (selEdge) {
      doc.edges = doc.edges.filter((e) => e.id !== selEdge);
      selEdge = null;
    } else if (sel.size) {
      C.removeNodes(doc, sel);
      sel = new Set();
    } else return;
    commit();
  }
  function setColor(ids: string[], edge: boolean, color: string | undefined) {
    if (!doc) return;
    for (const o of edge ? doc.edges.filter((e) => ids.includes(e.id)) : doc.nodes.filter((n) => ids.includes(n.id))) C.setField(o, "color", color);
    commit();
  }
  function colorMenu(ids: string[], edge: boolean, at: { x: number; y: number }) {
    const cur = edge ? doc?.edges.find((e) => e.id === ids[0])?.color : byId.get(ids[0])?.color;
    menu = {
      title: "Colour",
      ...at,
      items: [
        { label: "None", on: !cur, run: () => setColor(ids, edge, undefined) },
        ...Object.entries(C.PRESETS).map(([k, v]) => ({ label: v.name, on: cur === k, run: () => setColor(ids, edge, k) })),
      ],
    };
  }
  function startEdit(id: string) {
    const n = byId.get(id);
    if (!n || n.type !== "text") return;
    editing = id;
    draft = n.text ?? "";
    sel = new Set([id]);
  }
  function endEdit() {
    const n = editing ? byId.get(editing) : null;
    if (n && (n.text ?? "") !== draft) {
      C.setField(n, "text", draft);
      // Obsidian keeps "text" even when empty
      if (!("text" in n)) n.text = "";
      commit();
    }
    editing = null;
    settle();
  }
  function rename(id: string) {
    const n = byId.get(id);
    if (!n) return;
    asking = { title: "Group's name", label: "Name", value: n.label ?? "", done: (v) => (C.setField(n, "label", v.trim() || undefined), commit()) };
  }
  function labelEdge(id: string) {
    const e = doc?.edges.find((x) => x.id === id);
    if (!e) return;
    asking = { title: "Arrow's label", label: "Label", value: e.label ?? "", done: (v) => (C.setField(e, "label", v.trim() || undefined), commit()) };
  }
  function ends(id: string, from: C.End, to: C.End) {
    const e = doc?.edges.find((x) => x.id === id);
    if (!e) return;
    C.setField(e, "fromEnd", from === "none" ? undefined : from);
    C.setField(e, "toEnd", to === "arrow" ? undefined : to);
    commit();
  }
  function toFront(id: string) {
    if (!doc) return;
    const i = doc.nodes.findIndex((n) => n.id === id);
    if (i < 0 || doc.nodes[i].type === "group") return;
    const [n] = doc.nodes.splice(i, 1);
    doc.nodes.push(n);
    commit();
  }
  function openNode(n: C.CanvasNode) {
    if (n.type === "file" && n.file) {
      if (isNote(n.file)) onopen(n.file);
      else void host.openFile(n.file).catch(() => ws.say("This file could not be opened."));
    } else if (n.type === "link" && n.url) void host.openWeb(n.url);
    else if (n.type === "text") startEdit(n.id);
    else if (n.type === "group") rename(n.id);
  }

  // ── gestures ────────────────────────────────────────────────────────────────────────────────────────────────
  const hitNode = (e: { target: EventTarget | null }) => (e.target instanceof Element ? (e.target.closest("[data-node]")?.getAttribute("data-node") ?? null) : null);
  const hitEdge = (e: { target: EventTarget | null }) => (e.target instanceof Element ? (e.target.closest("[data-edge]")?.getAttribute("data-edge") ?? null) : null);

  const h: Handlers = {
    down(at, e): Drag | null {
      if (!doc) return null;
      if (editing) endEdit();
      const t = e.target instanceof Element ? e.target : null;
      const handle = t?.closest("[data-handle]");
      if (handle) {
        // drawing an arrow from a side
        const id = handle.getAttribute("data-of")!;
        const side = handle.getAttribute("data-handle") as C.Side;
        busy = true;
        wire = { from: id, side, to: at };
        return {
          move: (p) => (wire = wire && { ...wire, to: p }),
          end: (p) => {
            const w = wire;
            wire = null;
            if (!w || !doc) return settle();
            const target = C.nodeAt(doc, p);
            if (target && target.id !== w.from) {
              doc.edges.push(C.makeEdge(doc, { fromNode: w.from, fromSide: w.side, toNode: target.id, toSide: C.sideNear(target, p) }));
              selEdge = null;
              commit();
            } else if (!target) {
              // let go on the empty board: a new card there, joined to this one
              const n = C.makeNode(doc, { type: "text", text: "", x: p.x - 125, y: p.y - 30, width: 250, height: 60 });
              C.addNode(doc, n);
              doc.edges.push(C.makeEdge(doc, { fromNode: w.from, fromSide: w.side, toNode: n.id, toSide: C.sideNear(n, { x: p.x - 125 + (w.side === "left" ? 250 : 0), y: p.y }) }));
              commit();
              startEdit(n.id);
            }
            settle();
          },
          cancel: () => {
            wire = null;
            settle();
          },
        };
      }
      const rs = t?.closest("[data-resize]")?.getAttribute("data-resize");
      if (rs) {
        const n = byId.get(rs)!;
        const w0 = n.width,
          h0 = n.height;
        busy = true;
        return {
          move: (p) => {
            n.width = Math.max(80, Math.round(w0 + p.x - at.x));
            n.height = Math.max(40, Math.round(h0 + p.y - at.y));
          },
          end: () => (commit(), settle()),
          cancel: () => ((n.width = w0), (n.height = h0), settle()),
        };
      }
      const id = hitNode(e);
      if (id) {
        if (!sel.has(id)) sel = e.shiftKey || e.ctrlKey || e.metaKey ? new Set([...sel, id]) : new Set([id]);
        selEdge = null;
        const moving = C.movingWith(doc, sel);
        const start = new Map(doc.nodes.filter((n) => moving.has(n.id)).map((n) => [n.id, { x: n.x, y: n.y }]));
        busy = true;
        return {
          move: (p) => {
            const dx = p.x - at.x,
              dy = p.y - at.y;
            for (const n of doc!.nodes) {
              const s = start.get(n.id);
              if (s) {
                n.x = Math.round(s.x + dx);
                n.y = Math.round(s.y + dy);
              }
            }
          },
          end: () => (commit(), settle()),
          cancel: () => {
            for (const n of doc!.nodes) {
              const s = start.get(n.id);
              if (s) ((n.x = s.x), (n.y = s.y));
            }
            settle();
          },
        };
      }
      if (e.shiftKey && e.pointerType === "mouse") {
        // a box to select with
        box = { x: at.x, y: at.y, width: 0, height: 0 };
        return {
          move: (p) => (box = { x: Math.min(at.x, p.x), y: Math.min(at.y, p.y), width: Math.abs(p.x - at.x), height: Math.abs(p.y - at.y) }),
          end: () => {
            const b = box;
            box = null;
            if (b && doc) sel = new Set([...sel, ...doc.nodes.filter((n) => C.overlaps(b, n) && n.type !== "group").map((n) => n.id)]);
          },
          cancel: () => (box = null),
        };
      }
      return null;
    },
    tap(at, e) {
      const id = hitNode(e);
      const ed = hitEdge(e);
      if (id) {
        sel = e.shiftKey || e.ctrlKey || e.metaKey ? new Set(sel.has(id) ? [...sel].filter((x) => x !== id) : [...sel, id]) : new Set([id]);
        selEdge = null;
      } else if (ed) {
        selEdge = ed;
        sel = new Set();
      } else {
        sel = new Set();
        selEdge = null;
      }
      surface?.focus({ preventScroll: true });
    },
    double(at, e) {
      const id = hitNode(e);
      const ed = hitEdge(e);
      if (id) openNode(byId.get(id)!);
      else if (ed) labelEdge(ed);
      else newCard(at);
    },
    menu(at, e) {
      const id = hitNode(e);
      const ed = hitEdge(e);
      const pos = { x: e.clientX, y: e.clientY };
      if (id) {
        const n = byId.get(id)!;
        if (!sel.has(id)) sel = new Set([id]);
        const many = sel.size > 1;
        const ids = [...sel];
        menu = {
          title: many ? `${sel.size} cards` : n.type === "file" ? titleOf(n.file ?? "") : n.type === "group" ? (n.label ?? "Group") : n.type === "link" ? "Web page" : "Card",
          ...pos,
          items: [
            ...(!many && n.type === "text" ? [{ label: "Edit", run: () => startEdit(id) }] : []),
            ...(!many && n.type === "file" ? [{ label: isNote(n.file ?? "") ? "Open the note" : "Open", run: () => openNode(n) }] : []),
            ...(!many && n.type === "link" ? [{ label: "Open in the browser", run: () => openNode(n) }] : []),
            ...(!many && n.type === "group" ? [{ label: "Rename", run: () => rename(id) }] : []),
            { label: "Colour…", run: () => setTimeout(() => colorMenu(ids, false, pos)) },
            ...(!many && n.type !== "group" ? [{ label: "Bring to front", run: () => toFront(id) }] : []),
            ...(n.type !== "group" ? [{ label: "Put in a group", run: () => newGroup() }] : []),
            { label: many ? "Delete them" : "Delete", danger: true, sep: true, run: () => remove() },
          ],
        };
      } else if (ed) {
        selEdge = ed;
        sel = new Set();
        const x = doc!.edges.find((q) => q.id === ed)!;
        const both = x.fromEnd === "arrow";
        const none = x.toEnd === "none";
        menu = {
          title: x.label || "Arrow",
          ...pos,
          items: [
            { label: x.label ? "Change the label" : "Add a label", run: () => labelEdge(ed) },
            { label: "Colour…", run: () => setTimeout(() => colorMenu([ed], true, pos)) },
            { label: "Arrow at the end", on: !both && !none, sep: true, run: () => ends(ed, "none", "arrow") },
            { label: "Arrows at both ends", on: both && !none, run: () => ends(ed, "arrow", "arrow") },
            { label: "No arrows", on: !both && none, run: () => ends(ed, "none", "none") },
            { label: "Delete", danger: true, sep: true, run: () => remove() },
          ],
        };
      } else {
        menu = {
          ...pos,
          items: [
            { label: "Add a card here", run: () => newCard(at) },
            { label: "Add a note here…", run: () => (picking = { kind: "note", at }) },
            { label: "Add a picture here…", run: () => (picking = { kind: "picture", at }) },
            { label: "Add a web page here…", run: () => newLink(at) },
            { label: "Show everything", sep: true, run: fit },
          ],
        };
      }
    },
  };

  function keys(e: KeyboardEvent) {
    if (editing || e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const mod = e.ctrlKey || e.metaKey;
    if ((e.key === "Delete" || e.key === "Backspace") && (sel.size || selEdge)) remove();
    else if (mod && e.key.toLowerCase() === "z" && !e.shiftKey) undo();
    else if (mod && (e.key.toLowerCase() === "y" || (e.key.toLowerCase() === "z" && e.shiftKey))) redo();
    else if (mod && e.key.toLowerCase() === "a") sel = new Set(doc?.nodes.filter((n) => n.type !== "group").map((n) => n.id));
    else if (e.key === "Escape" && (sel.size || selEdge)) ((sel = new Set()), (selEdge = null));
    else if (e.key === "Enter" && sel.size === 1) openNode(byId.get([...sel][0])!);
    else if (mod && (e.key === "=" || e.key === "+")) vp.zoomAt(1.2);
    else if (mod && e.key === "-") vp.zoomAt(1 / 1.2);
    else if (e.shiftKey && e.key === "!") fit();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }

  // ── drawing ─────────────────────────────────────────────────────────────────────────────────────────────────
  const shapes = $derived(doc ? doc.edges.map((e) => ({ e, s: C.edgeShape(doc!, e, byId) })).filter((x) => !!x.s) : []);
  const wireShape = $derived.by(() => {
    if (!wire) return null;
    const n = byId.get(wire.from);
    if (!n) return null;
    return C.curve(C.anchor(n, wire.side), wire.side, wire.to, null);
  });
  const NORM: Record<C.Side, Point> = { top: { x: 0, y: -1 }, bottom: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  function head(p: Point, side: C.Side): string {
    const n = NORM[side];
    const b = { x: p.x + n.x * 13, y: p.y + n.y * 13 };
    return `${p.x},${p.y} ${b.x - n.y * 6},${b.y + n.x * 6} ${b.x + n.y * 6},${b.y - n.x * 6}`;
  }
  const tint = (c: string | undefined) => C.colorOf(c);
  /** The card's text field takes the keyboard once the press that made it is over. */
  function focusNow(el: HTMLTextAreaElement) {
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    });
  }
  const fileText = (n: C.CanvasNode) => {
    const t = texts[n.file ?? ""];
    if (t === undefined || t === "") return null;
    if (t === "\u0000") return [];
    return B.cardBlocks(C.sectionOf(B.cardText(t, titleOf(n.file ?? "")), n.subpath));
  };
  const one = $derived(sel.size === 1 && !editing ? byId.get([...sel][0]) : null);
  const pct = $derived(Math.round(vp.zoom * 100));
  const handleSize = $derived(Math.max(10, 14 / vp.zoom));
</script>

<div class="canvas-view" class:phone>
  <div class="cbar">
    <div class="ctitle">
      {#if onback}<button class="ghost" onclick={onback} aria-label="Back">‹</button>{/if}
      <span class="cico" use:icon={"layout-dashboard"}></span>
      <strong class="grow cname" title={path}>{name}</strong>
    </div>
    <div class="ctools">
    <button class="ghost icon" onclick={() => newCard()} aria-label="Add a card" title="Add a card (or double-click the board)"><span use:icon={"sticky-note"}></span></button>
    <button class="ghost icon" onclick={() => (picking = { kind: "note", at: centre(400, 400) })} aria-label="Add a note" title="Add a note"><span use:icon={"file-text"}></span></button>
    <button class="ghost icon" onclick={() => (picking = { kind: "picture", at: centre(400, 300) })} aria-label="Add a picture" title="Add a picture"><span use:icon={"image"}></span></button>
    {#if !phone}<button class="ghost icon" onclick={() => newLink()} aria-label="Add a web page" title="Add a web page"><span use:icon={"globe"}></span></button>{/if}
    <button class="ghost icon" onclick={newGroup} aria-label="Add a group" title={sel.size ? "Put the selected cards in a group" : "Add a group"}><span use:icon={"group"}></span></button>
    <span class="sep"></span>
    <button class="ghost icon" onclick={undo} disabled={!canUndo} aria-label="Undo" title="Undo (Ctrl/Cmd+Z)"><span use:icon={"undo-2"}></span></button>
    {#if !phone}<button class="ghost icon" onclick={redo} disabled={!canRedo} aria-label="Redo" title="Redo (Ctrl/Cmd+Shift+Z)"><span use:icon={"redo-2"}></span></button>{/if}
    {#if sel.size || selEdge}<button class="ghost icon" onclick={remove} aria-label="Delete" title="Delete (Del)"><span use:icon={"trash-2"}></span></button>{/if}
    {#if !phone}
      <span class="sep"></span>
      <button class="ghost icon" onclick={() => vp.zoomAt(1 / 1.2)} aria-label="Zoom out" title="Zoom out (Ctrl/Cmd+−)"><span use:icon={"minus"}></span></button>
      <span class="pct" aria-label="Zoom">{pct}%</span>
      <button class="ghost icon" onclick={() => vp.zoomAt(1.2)} aria-label="Zoom in" title="Zoom in (Ctrl/Cmd++)"><span use:icon={"plus"}></span></button>
    {/if}
    <button class="ghost icon" onclick={fit} aria-label="Show everything" title="Show everything (Shift+1)"><span use:icon={"maximize"}></span></button>
    </div>
  </div>

  {#if error}
    <p class="muted cerr">{error}</p>
  {/if}
  <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
  <div class="surface" bind:this={surface} tabindex="0" role="application" aria-label="Canvas {name}" use:boardGestures={{ vp, h }} onkeydown={keys}>
    {#if doc}
      <div class="world" style={vp.transform}>
        {#each doc.nodes as n (n.id)}
          {#if n.type === "group"}
            {@const c = tint(n.color)}
            <div class="group" class:on={sel.has(n.id)} data-node={n.id} style="left:{n.x}px;top:{n.y}px;width:{n.width}px;height:{n.height}px;{c ? `--c:${c}` : ''}">
              <span class="glabel">{n.label ?? ""}</span>
            </div>
          {/if}
        {/each}
        <svg class="wires" width="1" height="1" aria-hidden="true">
          {#each shapes as { e, s } (e.id)}
            {@const col = tint(e.color) ?? "var(--muted)"}
            <g class="wire" class:on={selEdge === e.id} style="--w:{col}">
              <path d={s!.d} class="hit" data-edge={e.id} />
              <path d={s!.d} class="line" />
              {#if (e.toEnd ?? "arrow") === "arrow"}<polygon points={head(s!.to, s!.toSide)} />{/if}
              {#if e.fromEnd === "arrow"}<polygon points={head(s!.from, s!.fromSide)} />{/if}
            </g>
          {/each}
          {#if wireShape}<path d={wireShape.d} class="line drawing" />{/if}
        </svg>
        {#each shapes as { e, s } (e.id)}
          {#if e.label}<span class="elabel" data-edge={e.id} style="left:{s!.mid.x}px;top:{s!.mid.y}px">{e.label}</span>{/if}
        {/each}
        {#each doc.nodes as n (n.id)}
          {#if n.type !== "group"}
            {@const c = tint(n.color)}
            <div class="node {n.type}" class:on={sel.has(n.id)} class:colored={!!c} data-node={n.id} style="left:{n.x}px;top:{n.y}px;width:{n.width}px;height:{n.height}px;{c ? `--c:${c}` : ''}">
              {#if n.type === "text"}
                {#if editing === n.id}
                  <textarea class="edit" bind:value={draft} use:focusNow onblur={endEdit} onkeydown={(e) => e.key === "Escape" && (e.currentTarget as HTMLTextAreaElement).blur()} aria-label="The card's text"></textarea>
                {:else}
                  <div class="body" data-board-scroll={sel.has(n.id) ? "on" : "off"}>
                    {#each B.cardBlocks(n.text ?? "") as b, i (i)}
                      {@render block(b)}
                    {:else}<p class="muted hint">{phone ? "Double tap to write" : "Double-click to write"}</p>{/each}
                  </div>
                {/if}
              {:else if n.type === "file"}
                {@const f = n.file ?? ""}
                {#if PICTURE.test(f)}
                  <img use:picture={f} alt={titleOf(f)} draggable="false" />
                {:else if isNote(f)}
                  {@const bl = fileText(n)}
                  <div class="fhead"><span use:icon={"file-text"}></span><span class="grow">{titleOf(f)}{n.subpath ? ` › ${n.subpath.replace(/^#\^?/, "")}` : ""}</span></div>
                  <div class="body" data-board-scroll={sel.has(n.id) ? "on" : "off"}>
                    {#if bl === null}<p class="muted hint">…</p>
                    {:else if !bl.length && texts[f] === "\u0000"}<p class="muted hint">This note is not in the vault.</p>
                    {:else}{#each bl as b, i (i)}{@render block(b)}{/each}{/if}
                  </div>
                {:else}
                  <div class="fhead"><span use:icon={"file"}></span><span class="grow">{f.split("/").pop()}</span></div>
                {/if}
              {:else if n.type === "link"}
                <div class="fhead"><span use:icon={"globe"}></span><span class="grow">{(n.url ?? "").replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}</span></div>
                <div class="body"><p class="url">{n.url}</p></div>
              {:else}
                <div class="body"><p class="muted hint">{n.type}</p></div>
              {/if}
            </div>
          {/if}
        {/each}
        {#if one}
          {@const n = one}
          {#each ["top", "right", "bottom", "left"] as side (side)}
            {@const p = C.anchor(n, side as C.Side)}
            {@const o = NORM[side as C.Side]}
            <span class="dot" data-handle={side} data-of={n.id} style="left:{p.x + o.x * handleSize}px;top:{p.y + o.y * handleSize}px;width:{handleSize}px;height:{handleSize}px" title="Drag to another card to draw an arrow"></span>
          {/each}
          <span class="resize" data-resize={n.id} style="left:{n.x + n.width}px;top:{n.y + n.height}px;width:{handleSize}px;height:{handleSize}px" title="Drag to resize"></span>
        {/if}
        {#if box}<div class="box" style="left:{box.x}px;top:{box.y}px;width:{box.width}px;height:{box.height}px"></div>{/if}
      </div>
      {#if !doc.nodes.length}
        <div class="empty muted">
          <p>An empty canvas.</p>
          <p>{phone ? "Add a card, a note or a picture with the buttons above; a long press opens the menu." : "Double-click to add a card, or use the buttons above. Right-click for more."}</p>
        </div>
      {/if}
    {/if}
  </div>
</div>

{#snippet block(b: B.CardBlock)}
  {#if b.kind === "h"}<p class="h">{b.text}</p>
  {:else if b.kind === "task"}<p class="li" style="padding-left:{(b.depth ?? 0) * 12}px"><span class="box-c">{b.done ? "☑" : "☐"}</span> <span class:struck={b.done}>{b.text}</span></p>
  {:else if b.kind === "li"}<p class="li" style="padding-left:{(b.depth ?? 0) * 12}px">• {b.text}</p>
  {:else if b.kind === "quote"}<p class="quote">{b.text}</p>
  {:else}<p>{b.text}</p>{/if}
{/snippet}

{#if menu}
  <Menu items={menu.items} x={menu.x} y={menu.y} title={menu.title} onclose={() => (menu = null)} />
{/if}
{#if picking}
  {@const at = picking.at}
  {#if picking.kind === "note"}
    <Switcher placeholder="Add a note to the canvas…" onpick={(p) => addFiles([p], at)} onclose={() => (picking = null)} />
  {:else}
    <Switcher placeholder="Add a picture to the canvas…" only={(x) => PICTURE.test(x.path)} onpick={(p) => addFiles([p], at)} onclose={() => (picking = null)} />
  {/if}
{/if}
{#if asking}
  {@const a = asking}
  <Dialog title={a.title} onclose={() => (asking = null)}>
    <form class="ask" onsubmit={(e) => { e.preventDefault(); a.done(a.value); asking = null; }}>
      <!-- svelte-ignore a11y_autofocus -->
      <input bind:value={a.value} aria-label={a.label} autofocus />
      <div class="row gap"><button class="primary" type="submit">OK</button><button type="button" class="ghost" onclick={() => (asking = null)}>Cancel</button></div>
    </form>
  </Dialog>
{/if}

<style>
  .canvas-view {
    display: flex;
    flex-direction: column;
    height: 100%;
    min-height: 0;
    background: var(--bg);
  }
  .cbar {
    display: flex;
    align-items: center;
    gap: 2px;
    padding: 4px 8px;
    border-bottom: 1px solid var(--line);
    background: var(--bg-2);
    flex-wrap: nowrap;
    overflow-x: auto;
  }
  .ctitle {
    display: flex;
    align-items: center;
    flex: 1;
    min-width: 0;
  }
  .ctools {
    display: flex;
    align-items: center;
    gap: 2px;
    flex: none;
  }
  .phone .cbar {
    flex-direction: column;
    align-items: stretch;
  }
  .phone .ctools {
    justify-content: space-between;
    overflow-x: auto;
  }
  .phone .cname {
    font-size: 18px;
  }
  .cname {
    font-family: var(--title-font);
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    min-width: 60px;
  }
  .cico {
    color: var(--muted);
    margin: 0 6px 0 2px;
    display: inline-flex;
  }
  .sep {
    width: 1px;
    height: 20px;
    background: var(--line);
    margin: 0 4px;
  }
  .pct {
    font-size: 12px;
    color: var(--muted);
    min-width: 38px;
    text-align: center;
    font-variant-numeric: tabular-nums;
  }
  .cerr {
    padding: 12px 16px;
  }
  .surface {
    position: relative;
    flex: 1;
    min-height: 0;
    overflow: hidden;
    outline: none;
    cursor: default;
    background-color: var(--bg);
    background-image: radial-gradient(color-mix(in srgb, var(--line) 90%, transparent) 1px, transparent 1px);
    background-size: 24px 24px;
    user-select: none;
    -webkit-user-select: none;
  }
  .world {
    position: absolute;
    left: 0;
    top: 0;
    transform-origin: 0 0;
    will-change: transform;
  }
  .node,
  .group {
    position: absolute;
    box-sizing: border-box;
  }
  .node {
    display: flex;
    flex-direction: column;
    background: var(--paper);
    border: 2px solid var(--line);
    border-radius: 10px;
    box-shadow: var(--shadow);
    overflow: hidden;
    font-size: 15px;
    line-height: 1.45;
    color: var(--text);
  }
  .node.colored {
    border-color: var(--c);
    background: color-mix(in srgb, var(--c) 10%, var(--paper));
  }
  .node.on {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }
  .node.file:has(img) {
    background: transparent;
    border: none;
    box-shadow: none;
  }
  .node img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    pointer-events: none;
  }
  .fhead {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 6px 10px;
    font-weight: 700;
    font-family: var(--title-font);
    border-bottom: 1px solid var(--line);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .body {
    padding: 8px 12px;
    overflow: hidden;
    flex: 1;
    min-height: 0;
  }
  .body[data-board-scroll="on"] {
    overflow: auto;
  }
  .body p {
    margin: 0 0 6px;
  }
  .body .h {
    font-weight: 700;
    font-family: var(--title-font);
    font-size: 1.1em;
  }
  .body .quote {
    border-left: 3px solid var(--line);
    padding-left: 8px;
    color: var(--muted);
  }
  .struck {
    text-decoration: line-through;
    color: var(--muted);
  }
  .hint {
    font-style: italic;
  }
  .url {
    color: var(--accent-ink);
    word-break: break-all;
  }
  .edit {
    flex: 1;
    width: 100%;
    border: none;
    resize: none;
    background: transparent;
    font: inherit;
    padding: 8px 12px;
    color: inherit;
    outline: none;
  }
  .group {
    border: 2px solid color-mix(in srgb, var(--c, var(--muted)) 60%, transparent);
    background: color-mix(in srgb, var(--c, var(--muted)) 8%, transparent);
    border-radius: 14px;
  }
  .group.on {
    outline: 3px solid var(--accent);
    outline-offset: 2px;
  }
  .glabel {
    position: absolute;
    left: 4px;
    bottom: 100%;
    margin-bottom: 4px;
    font-size: 20px;
    font-weight: 700;
    font-family: var(--title-font);
    white-space: nowrap;
    color: var(--c, var(--text));
  }
  .wires {
    position: absolute;
    left: 0;
    top: 0;
    overflow: visible;
  }
  .wire .line,
  .line.drawing {
    fill: none;
    stroke: var(--w, var(--accent));
    stroke-width: 2.5;
  }
  .line.drawing {
    stroke-dasharray: 6 5;
  }
  .wire polygon {
    fill: var(--w);
  }
  .wire .hit {
    fill: none;
    stroke: transparent;
    stroke-width: 18;
    pointer-events: stroke;
    cursor: pointer;
  }
  .wire.on .line {
    stroke-width: 4;
  }
  .wire.on {
    filter: drop-shadow(0 0 3px var(--accent));
  }
  .elabel {
    position: absolute;
    transform: translate(-50%, -50%);
    background: var(--bg);
    padding: 2px 8px;
    border-radius: 6px;
    font-size: 14px;
    white-space: nowrap;
    color: var(--text);
    border: 1px solid var(--line);
  }
  .dot {
    position: absolute;
    transform: translate(-50%, -50%);
    border-radius: 50%;
    background: var(--paper);
    border: 2px solid var(--accent);
    cursor: crosshair;
    box-sizing: border-box;
  }
  .resize {
    position: absolute;
    transform: translate(-60%, -60%);
    background: var(--accent);
    border-radius: 3px;
    cursor: nwse-resize;
  }
  .box {
    position: absolute;
    border: 1px dashed var(--accent);
    background: color-mix(in srgb, var(--accent) 10%, transparent);
  }
  .empty {
    position: absolute;
    inset: 0;
    display: grid;
    place-content: center;
    text-align: center;
    pointer-events: none;
    padding: 24px;
  }
  .ask {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .ask input {
    width: 100%;
  }
  .cbar .ghost {
    border: 0;
    background: transparent;
    height: var(--btn);
    min-width: var(--btn);
    padding: 0 8px;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border-radius: 8px;
    color: var(--text);
    flex: none;
  }
  .cbar .ghost:hover:not(:disabled) {
    background: var(--line);
  }
  .cbar .ghost:disabled {
    opacity: 0.35;
  }
  .phone .cbar {
    padding: 2px 4px;
  }
</style>
