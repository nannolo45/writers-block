// Carried over unchanged from Note Export 1.1.0 (src/model.ts).
/** What the exporters work with: the note as blocks of inline pieces, each remembering where it came from in the note's text. */

export type Inline =
  | { t: "text"; s: string; from: number; b?: boolean; i?: boolean; st?: boolean; code?: boolean; hl?: boolean; href?: string }
  | { t: "br"; at?: number }
  | { t: "img"; src: string; alt: string; from: number; width?: number }
  | { t: "mark"; kind: "start" | "end" | "point"; id: string };

export interface Holder {
  inl: Inline[];
  from: number; // where this block's text starts in the note
  to: number;
}

export type Block =
  | ({ k: "p" } & Holder)
  | ({ k: "h"; level: number } & Holder)
  | ({ k: "li"; ordered: boolean; n: number; depth: number; task: null | boolean; first: boolean } & Holder)
  | ({ k: "quote"; depth: number; title?: boolean } & Holder)
  | ({ k: "code"; lang: string } & Holder)
  | { k: "hr" }
  | { k: "table"; rows: Holder[][]; header: boolean };

export type Format = "docx" | "pdf" | "md";

export interface Reply {
  author: string;
  created: string;
  text: string;
}

/** One comment, ready to be written out. */
export interface Remark {
  id: string;
  n: number; // 1, 2, 3 in reading order
  category: string;
  color: string;
  status: string;
  closed: boolean;
  author: string;
  created: string;
  text: string;
  replies: Reply[];
  quote: string; // the commented text ("" for a comment at a point)
  from: number;
  to: number;
  found: boolean; // false: its text is gone from the note
}

export interface Images {
  /** Returns the picture's bytes and type, or null if it can't be used. */
  get(src: string): Promise<{ bytes: Uint8Array; type: "png" | "jpg"; w: number; h: number } | null>;
}

export interface Prepared {
  title: string;
  doc: string; // the note's text as read
  blocks: Block[];
  remarks: Remark[];
  images: Images;
}

export const fmtDate = (iso: string): string => {
  const d = new Date(iso);
  if (isNaN(+d)) return iso.slice(0, 10);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};
