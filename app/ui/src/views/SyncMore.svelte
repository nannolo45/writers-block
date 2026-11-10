<script lang="ts">
  // Settings › Sync and backup, the rest of Simple GitHub Sync's settings (Phase 2 left them for later):
  // - Backup: a copy of everything that is synced, in `_sync-backup/` on GitHub, which the normal sync never touches.
  //   "Back up now", and "Restore from the last backup", which lists what it would put back before doing it.
  // - When a sync waits for your OK: never (the usual), always, or when rules say so. The rules are the plugin's
  //   (deleting, sending or receiving new files, more than … files, a folder, a tag, edited within …), taken over
  //   from Obsidian with the rest of its settings. Files a rule holds back wait in the sync panel with a tick box.
  import { host, type BackupInfo, type RestoreItem, type AskMode, type SyncSettings } from "../host";
  import { sync } from "../state/sync.svelte";
  import { organizer } from "../state/organizer.svelte";
  import { ws } from "../state/workspace.svelte";
  import { org } from "@wb/core";

  type Kind = "send" | "receive" | "delete" | "count" | "folder" | "tag" | "recent";
  interface AskRule {
    id: string;
    on: boolean;
    kind: Kind;
    not: boolean;
    dir: "any" | "send" | "receive";
    value: string;
    values: string[];
  }
  const KIND_LABEL: Record<Kind, string> = { send: "Sending new files", receive: "Receiving new files", delete: "Deleting", count: "More than … files", folder: "A folder", tag: "A tag", recent: "Edited lately" };
  const NOT_LABEL: Record<"folder" | "tag" | "recent", [string, string]> = { folder: ["is in", "is not in"], tag: ["has", "doesn't have"], recent: ["within the last", "not within the last"] };

  // ── backup ────────────────────────────────────────────────────────────────────────────────────────────────
  let last: BackupInfo | null = $state(null);
  let lastRead = $state(false);
  let busy = $state(false);
  let msg = $state("");
  let bad = $state(false);
  let restoring: { items: RestoreItem[]; off: Set<string> } | null = $state(null);
  const err = (e: unknown) => String(e instanceof Error ? e.message : e).replace(/^Error: /, "");
  const say = (t: string, b = false) => ((msg = t), (bad = b));

  async function readLast() {
    if (!sync.configured) return;
    try {
      last = await host.backupInfo();
    } catch {
      last = null;
    }
    lastRead = true;
  }
  $effect(() => {
    if (sync.configured && !lastRead) void readLast();
  });
  async function backupNow() {
    busy = true;
    say("Making a backup…");
    try {
      await ws.flushAll();
      const d = await host.backupNow();
      if (d.skipped) say(d.skipped, true);
      else say(`Backup made: ${d.files.toLocaleString()} files${d.updated ? `, ${d.updated} updated` : ""}${d.removed ? `, ${d.removed} no longer here removed from it` : ""}.`);
      await readLast();
    } catch (e) {
      say(`Backup failed: ${err(e)}`, true);
    } finally {
      busy = false;
    }
  }
  async function lookRestore() {
    busy = true;
    say("");
    try {
      const items = await host.backupRestorePlan();
      if (!items.length) say("This device already matches the last backup.");
      else restoring = { items, off: new Set() };
    } catch (e) {
      say(err(e), true);
    } finally {
      busy = false;
    }
  }
  async function restoreNow() {
    if (!restoring) return;
    const paths = restoring.items.map((i) => i.path).filter((p) => !restoring!.off.has(p));
    busy = true;
    try {
      const r = await host.backupRestore(paths);
      restoring = null;
      say(`Restored ${r.restored} file${r.restored === 1 ? "" : "s"} from the backup${r.failed.length ? `; ${r.failed.length} could not be (${r.failed[0][0]}: ${r.failed[0][1]})` : ""}. Your texts of changed files are in the trash. The next sync sends them to GitHub.`, r.failed.length > 0);
      void ws.refresh();
      sync.soon(2000);
    } catch (e) {
      say(`Restore failed: ${err(e)}`, true);
    } finally {
      busy = false;
    }
  }
  const when = (ms: number) => new Date(ms).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

  // ── ask rules ─────────────────────────────────────────────────────────────────────────────────────────────
  const s = $derived(sync.info?.settings);
  const rules = $derived((s?.ask_rules ?? []) as AskRule[]);
  async function save(patch: Partial<SyncSettings>) {
    if (!s) return;
    try {
      await sync.save({ ...s, ...patch });
    } catch (e) {
      say(err(e), true);
    }
  }
  const setRule = (i: number, p: Partial<AskRule>) => save({ ask_rules: rules.map((r, j) => (j === i ? { ...r, ...p } : r)) });
  function addRule(kind: Kind) {
    const r: AskRule = { id: Math.random().toString(36).slice(2, 8), on: true, kind, not: false, dir: "any", value: kind === "recent" ? "24h" : kind === "count" ? "25" : "", values: [] };
    void save({ ask_rules: [...rules, r] });
  }
  const folders = $derived.by(() => {
    void organizer.rev;
    const out: string[] = [];
    const walk = (n: org.Node) => n.children.forEach((c) => c.folder && (out.push(c.path), walk(c)));
    walk(organizer.tree().root);
    return out;
  });
  const tags = $derived.by(() => {
    void organizer.rev;
    return organizer.store?.tagTree() ?? [];
  });
  const MODES: [AskMode, string, string][] = [
    ["never", "Never", "Every sync goes ahead by itself. Deleted files go to the trash, here and on GitHub, so nothing is lost."],
    ["rules", "When rules say so", "A sync holds back only what the rules below point at; the rest goes ahead. What is held waits in the sync panel with a tick box for each file."],
    ["always", "Always", "Every change waits in the sync panel for your OK."],
  ];
</script>

<p class="label-small">Backup</p>
<p class="muted">A copy of everything that is synced, kept in the folder “_sync-backup” on GitHub. The normal sync never touches it; each backup replaces the one before.</p>
{#if !sync.configured}
  <p class="muted">Set up sync above first.</p>
{:else}
  <p class="muted">{last ? `Last backup: ${when(last.at)}, from ${last.device}, ${last.files.toLocaleString()} files.` : lastRead ? "No backup yet." : "Looking for the last backup…"}</p>
  <div class="row gap">
    <button onclick={backupNow} disabled={busy || sync.running}>Back up now</button>
    <button onclick={lookRestore} disabled={busy || sync.running || (lastRead && !last)}>Restore from the last backup…</button>
  </div>
  {#if restoring}
    <div class="restore">
      <p>Restoring puts back these files as the backup has them. Your text of a changed file goes to the trash first. Nothing else is touched.</p>
      <div class="list">
        {#each restoring.items as it (it.path)}
          <label class="check"><input type="checkbox" checked={!restoring.off.has(it.path)} onchange={(e) => { const n = new Set(restoring!.off); if (e.currentTarget.checked) n.delete(it.path); else n.add(it.path); restoring!.off = n; }} /> <span class="grow">{it.path}</span> <span class="muted small">{it.kind === "new" ? "missing here" : "different here"}</span></label>
        {/each}
      </div>
      <div class="row gap">
        <button class="primary" onclick={restoreNow} disabled={busy || restoring.off.size === restoring.items.length}>Restore {restoring.items.length - restoring.off.size} file{restoring.items.length - restoring.off.size === 1 ? "" : "s"}</button>
        <button onclick={() => (restoring = null)}>Cancel</button>
      </div>
    </div>
  {/if}
{/if}
{#if msg}<p class:bad role="status">{msg}</p>{/if}

<p class="label-small">When a sync waits for your OK</p>
{#if s}
  <div class="row gap">
    {#each MODES as [m, label] (m)}<button class="pill" aria-pressed={s.ask_mode === m} onclick={() => save({ ask_mode: m })}>{label}</button>{/each}
  </div>
  <p class="muted">{MODES.find(([m]) => m === s.ask_mode)?.[2]}</p>
  {#if s.ask_mode === "rules"}
    <div class="row gap">
      <span class="muted small">Hold back a file when</span>
      <button class="pill" aria-pressed={s.ask_match === "any"} onclick={() => save({ ask_match: "any" })}>any rule matches</button>
      <button class="pill" aria-pressed={s.ask_match === "all"} onclick={() => save({ ask_match: "all" })}>all rules match</button>
    </div>
    <div class="rules">
      {#each rules as r, i (r.id)}
        <div class="rule" class:off={!r.on}>
          <div class="row gap">
            <input type="checkbox" checked={r.on} onchange={(e) => setRule(i, { on: e.currentTarget.checked })} aria-label="Rule on" />
            <strong class="grow">{KIND_LABEL[r.kind]}</strong>
            <button class="x" onclick={() => save({ ask_rules: rules.filter((_, j) => j !== i) })} aria-label="Remove this rule">×</button>
          </div>
          {#if r.kind === "delete"}
            <div class="row gap"><span class="muted small">where</span>
              <select value={r.dir} onchange={(e) => setRule(i, { dir: e.currentTarget.value as AskRule["dir"] })}><option value="any">here or on GitHub</option><option value="send">on GitHub</option><option value="receive">here</option></select>
            </div>
          {:else if r.kind === "count"}
            <div class="row gap"><span class="muted small">more than</span><input type="number" min="1" value={r.value} onchange={(e) => setRule(i, { value: e.currentTarget.value })} aria-label="Files" /><span class="muted small">files in one sync</span></div>
          {:else if r.kind === "folder" || r.kind === "tag" || r.kind === "recent"}
            <div class="row gap">
              <span class="muted small">the file</span>
              <select value={r.not ? "not" : "is"} onchange={(e) => setRule(i, { not: e.currentTarget.value === "not" })}><option value="is">{NOT_LABEL[r.kind][0]}</option><option value="not">{NOT_LABEL[r.kind][1]}</option></select>
              {#if r.kind === "recent"}<input type="text" class="span" value={r.value} onchange={(e) => setRule(i, { value: e.currentTarget.value.trim() })} placeholder="24h or 7d" aria-label="How long" />{/if}
            </div>
            {#if r.kind !== "recent"}
              <div class="pick">
                {#if r.kind === "folder"}
                  {#each folders as f (f)}<label class="check"><input type="checkbox" checked={r.values.includes(f)} onchange={(e) => setRule(i, { values: e.currentTarget.checked ? [...r.values, f] : r.values.filter((x) => x !== f) })} /> {f}</label>{/each}
                {:else}
                  {#each tags as t (t.cat.id)}<label class="check" style="padding-left:{t.depth * 14}px"><input type="checkbox" checked={r.values.includes(t.cat.id)} onchange={(e) => setRule(i, { values: e.currentTarget.checked ? [...r.values, t.cat.id] : r.values.filter((x) => x !== t.cat.id) })} /> <span class="dot" style="background:{t.cat.color || 'transparent'}"></span>{t.cat.name}</label>{:else}<p class="muted small">No tags yet (Settings › Files and tags).</p>{/each}
                {/if}
              </div>
            {/if}
          {/if}
        </div>
      {:else}
        <p class="muted small">No rules: nothing is held back.</p>
      {/each}
    </div>
    <select class="add" value="" onchange={(e) => { if (e.currentTarget.value) addRule(e.currentTarget.value as Kind); e.currentTarget.value = ""; }} aria-label="Add a rule">
      <option value="">+ Add a rule…</option>
      {#each Object.entries(KIND_LABEL) as [k, label] (k)}<option value={k}>{label}</option>{/each}
    </select>
  {/if}
{/if}

<style>
  .label-small {
    margin: 16px 0 4px;
    font-size: 12px;
    font-weight: 600;
    color: var(--muted);
  }
  .gap {
    gap: 6px;
    flex-wrap: wrap;
  }
  .grow {
    flex: 1;
    min-width: 0;
  }
  .small {
    font-size: 12px;
  }
  .bad {
    color: var(--bad);
  }
  .restore {
    margin-top: 8px;
    padding: 10px;
    background: var(--bg-2);
    border-radius: 10px;
  }
  .list,
  .pick {
    max-height: 220px;
    overflow-y: auto;
    margin: 6px 0;
  }
  .check {
    display: flex;
    align-items: center;
    gap: 6px;
    min-height: 30px;
    font-size: 13.5px;
  }
  .rules {
    display: flex;
    flex-direction: column;
    gap: 6px;
    margin: 6px 0;
  }
  .rule {
    border: 1px solid var(--line);
    border-radius: 10px;
    padding: 6px 10px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .rule.off {
    opacity: 0.55;
  }
  select,
  input[type="number"],
  .span {
    height: 30px;
    font: inherit;
    font-size: 13px;
    border: 1px solid var(--line);
    border-radius: 6px;
    background: var(--paper);
    color: var(--text);
    padding: 0 6px;
  }
  input[type="number"] {
    width: 80px;
  }
  .span {
    width: 90px;
  }
  select.add {
    width: 100%;
    height: 34px;
  }
  .x {
    min-width: 30px;
    height: 28px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--muted);
  }
  .dot {
    width: 9px;
    height: 9px;
    border-radius: 50%;
    border: 1px solid var(--line);
  }
</style>
