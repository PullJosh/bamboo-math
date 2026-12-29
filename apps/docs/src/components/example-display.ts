// What an example on an Examples page shows, as the reference generator
// (scripts/reference/examples.ts) works it out and the `Example` component
// draws it, and the editor's previews too. Math arrives as strands, which a
// read-only math input draws.

import type { Strand } from "@bamboo-math/strands";

/** A value an example's code returned, or part of one. */
export type Display =
  /** A struct, written as math: the strand strands writes for it. */
  | { kind: "math"; strand: Strand }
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
  /** An image from graph, with its alt text, which is shown under it too. */
  | { kind: "image"; svg: string; alt: string; width: number; height: number }
  /** Too big to show here: the JSON panel shows it, open. */
  | { kind: "json" }
  /** The input itself came back: there was nothing to do. */
  | { kind: "same" }
  /**
   * What the code threw, or why it gave nothing: `label` says which, and
   * is "Throws" without it. `name` is the error's, if it has one.
   */
  | { kind: "error"; label?: string; message: string; name: string };

/**
 * Math written by hand in an example's prose: the strand `latex().read` gives
 * from its LaTeX, or KaTeX's HTML where it can't read it, such as notation
 * the input has no way to write.
 */
export type HandWritten = { strand: Strand } | { html: string };

/** The top of an example: its math, and what its code gave. */
export interface Figure {
  /** The example's math, written by hand in its prose. */
  math?: HandWritten[];
  /** The input the code started from, where it declares one. */
  input?: Display;
  /** What the code returned, unless the hand-written math already shows it. */
  result?: Display;
}

/** Every kind strands couldn't write, anywhere in a display. */
export function unwrittenIn(display: Display | undefined): string[] {
  if (!display) return [];
  switch (display.kind) {
    case "text":
      return display.unwritten;
    case "list":
      return display.items.flatMap(unwrittenIn);
    case "record":
      return display.fields.flatMap((field) => unwrittenIn(field.value));
    case "table":
      return display.rows.flat().flatMap(unwrittenIn);
    default:
      return [];
  }
}
