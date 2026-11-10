// The few globals the core may use. They exist in every webview and in Node, so declaring them here keeps the
// "no DOM" rule checked by the compiler (lib has no "DOM") while allowing them.
declare class TextEncoder {
  encode(input?: string): Uint8Array;
}
declare class TextDecoder {
  constructor(label?: string, options?: { fatal?: boolean });
  decode(input?: Uint8Array): string;
}
declare function setTimeout(fn: () => void, ms?: number): number;
declare function clearTimeout(handle?: number): void;
declare function structuredClone<T>(value: T): T;

// Unpacking zip files (Scrivener and Word import): the web's streams, in every webview and in Node 18+.
declare type BlobPart = Uint8Array | ArrayBuffer | string;
declare class Blob {
  constructor(parts: BlobPart[], options?: { type?: string });
  stream(): ReadableStream<Uint8Array>;
}
interface ReadableWritablePair<R, W> {
  readable: ReadableStream<R>;
  writable: W;
}
declare class ReadableStream<T> {
  pipeThrough<U>(pair: ReadableWritablePair<U, T>): ReadableStream<U>;
}
declare class Response {
  constructor(body: ReadableStream<Uint8Array>);
  arrayBuffer(): Promise<ArrayBuffer>;
}
