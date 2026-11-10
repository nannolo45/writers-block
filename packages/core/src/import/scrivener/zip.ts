// Carried over from Scrivener Importer 1.0.0 (src/zip.ts); only type-only imports changed.
import type { MemFile } from "./memio";

const MAX_ENTRY = 100 * 1024 * 1024;

async function inflate(data: Uint8Array): Promise<Uint8Array> {
  const DS = (globalThis as unknown as { DecompressionStream?: new (f: string) => unknown }).DecompressionStream;
  if (!DS) throw new Error("This device cannot unpack zip files. Copy the .scriv folder into the vault instead.");
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DS("deflate-raw") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function dosTime(date: number, time: number): number {
  return new Date(((date >> 9) & 127) + 1980, ((date >> 5) & 15) - 1, date & 31, (time >> 11) & 31, (time >> 5) & 63, (time & 31) * 2).getTime();
}

/** Unpack a .zip (stored or deflated entries; not zip64) into memory. */
export async function readZip(buf: ArrayBuffer, progress?: (done: number, total: number) => void): Promise<Map<string, MemFile>> {
  const b = new Uint8Array(buf);
  const v = new DataView(buf);
  let eocd = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 22 - 65535); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This does not look like a zip file.");
  const count = v.getUint16(eocd + 10, true);
  let at = v.getUint32(eocd + 16, true);
  if (count === 0xffff || at === 0xffffffff) throw new Error("This zip is too large a format (zip64). Zip the .scriv folder again with a normal zip, or copy the folder into the vault.");
  const utf8 = new TextDecoder("utf-8");
  const out = new Map<string, MemFile>();
  for (let n = 0; n < count; n++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error("The zip file is damaged.");
    const method = v.getUint16(at + 10, true);
    const mtime = dosTime(v.getUint16(at + 14, true), v.getUint16(at + 12, true));
    const csize = v.getUint32(at + 20, true);
    const size = v.getUint32(at + 24, true);
    const nameLen = v.getUint16(at + 28, true);
    const extraLen = v.getUint16(at + 30, true);
    const commentLen = v.getUint16(at + 32, true);
    const local = v.getUint32(at + 42, true);
    const name = utf8.decode(b.subarray(at + 46, at + 46 + nameLen));
    at += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/") || name.startsWith("__MACOSX/") || /(^|\/)\.DS_Store$/.test(name)) continue;
    if (size > MAX_ENTRY) continue;
    if (v.getUint32(local, true) !== 0x04034b50) throw new Error("The zip file is damaged.");
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const raw = b.subarray(start, start + csize);
    let data: Uint8Array;
    if (method === 0) data = raw.slice();
    else if (method === 8) data = await inflate(raw);
    else continue; // another method: skipped
    out.set(name.replace(/\\/g, "/"), { data, mtime });
    if (progress && n % 25 === 0) {
      progress(n, count);
      await new Promise((r) => setTimeout(r, 0));
    }
  }
  return out;
}
