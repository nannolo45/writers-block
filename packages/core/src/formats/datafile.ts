/**
 * The shape every small data file of the plugins shares (APP_BRIEF, "The data the app must read as it is"):
 * a few lines of text for whoever opens it in Obsidian, then the data as one fenced JSON block. Backticks inside the
 * data are written as ```, so no text in a note can close the block early; story versions, which sit inside a
 * `%%` comment, also write `%` as `%`.
 *
 * Used by Note Versions (`_versions/`), Note Comments (`_comments/`), File Organizer (`_organizer/`), Note Board,
 * Submissions (`_submissions/`) and Story Planner (`_planner/`). Each module's own reader checks the fields; this
 * only finds and decodes the block, and writes one back in the same shape, so Obsidian can still open the files.
 */

/** The first ```json block of a data file, decoded; null when there is none or it does not parse. */
export function readDataBlock(text: string): unknown {
  const m = /```json[ \t]*\r?\n([\s\S]*?)\r?\n```/.exec(text);
  if (!m) return null;
  try {
    return JSON.parse(m[1]);
  } catch {
    return null;
  }
}

/** JSON for inside a data block: backticks escaped, and `%` too when the block lives inside a `%%` comment. */
export function dataJson(data: unknown, opts: { indent?: number; insideComment?: boolean } = {}): string {
  let json = JSON.stringify(data, null, opts.indent ?? 1).replace(/`/g, "\\u0060");
  if (opts.insideComment) json = json.replace(/%/g, "\\u0025");
  return json;
}

/** A whole data file: the intro (a heading and a sentence, say), a blank line, then the block. */
export function writeDataFile(intro: string, data: unknown, opts: { indent?: number } = {}): string {
  return `${intro.replace(/\s+$/, "")}\n\n\`\`\`json\n${dataJson(data, opts)}\n\`\`\`\n`;
}

/** Text kept on one line, as the plugins put names and paths into their intros. */
export const oneLine = (s: string) => s.replace(/\s+/g, " ").trim();
