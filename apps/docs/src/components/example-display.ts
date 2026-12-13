// What an example on an Examples page shows, as the reference generator
// (scripts/reference/examples.ts) works it out and the `Example` component
// draws it. Math arrives as KaTeX's HTML, rendered when the page is built.

/** A value an example's code returned, or part of one. */
export type Display =
  /** A struct, written as math. */
  | { kind: "math"; html: string }
  /**
   * A struct that strands can't write as math yet, as `toDebugString` writes
   * it. `unwritten` names the kinds strands has no writer for.
   */
  | { kind: "text"; text: string; unwritten: string[] }
  /** Any other value, as JavaScript would write it. */
  | { kind: "value"; text: string }
  /** A list with structs in it. */
  | { kind: "list"; items: Display[] }
  /** An object, field by field. */
  | { kind: "record"; fields: { name: string; value: Display }[] }
  /** A list of objects or tuples, as a table. `columns` is empty for tuples. */
  | { kind: "table"; columns: string[]; rows: Display[][] }
  /** Too big to show here: the JSON panel shows it, open. */
  | { kind: "json" }
  /** The input itself came back: there was nothing to do. */
  | { kind: "same" }
  /** What the code threw. */
  | { kind: "error"; name: string; message: string };

/** The top of an example: its math, and what its code gave. */
export interface Figure {
  /** The example's math, written by hand in its prose, as KaTeX's HTML. */
  math?: string[];
  /** The input the code started from, where it declares one. */
  input?: Display;
  /** What the code returned, unless the hand-written math already shows it. */
  result?: Display;
}
