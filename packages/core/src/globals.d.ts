// The few globals the core may use. They exist in every webview and in Node, so declaring them here keeps the
// "no DOM" rule checked by the compiler (lib has no "DOM") while allowing them.
declare class TextEncoder {
  encode(input?: string): Uint8Array;
}
declare class TextDecoder {
  constructor(label?: string);
  decode(input?: Uint8Array): string;
}
declare function setTimeout(fn: () => void, ms?: number): number;
declare function clearTimeout(handle?: number): void;
declare function structuredClone<T>(value: T): T;
