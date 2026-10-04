import { z } from "zod";
import { bead, defineBeadType } from "../bead-type.js";
import {
  col,
  colArray,
  grid,
  optional,
  row,
  rowArray,
  slot,
} from "../layout.js";
import type { Bead } from "../strand.js";

// Example bead types for the playground and tests. They are not a standard
// bead set.

export const char = defineBeadType({
  name: "char",
  properties: z.object({ value: z.string() }),
});

export const fraction = defineBeadType({
  name: "fraction",
  layout: col(slot("numerator"), slot("denominator")),
});

export const subsup = defineBeadType({
  name: "subsup",
  layout: col(optional("sup"), optional("sub")),
});

export const radical = defineBeadType({
  name: "radical",
  layout: row(optional("index"), slot("radicand")),
});

export const matrix = defineBeadType({
  name: "matrix",
  layout: grid("cells", slot("entry")),
});

export const sum = defineBeadType({
  name: "sum",
  layout: col(optional("upper"), optional("lower")),
});

export const integral = defineBeadType({
  name: "integral",
  layout: col(optional("upper"), optional("lower")),
});

export const limit = defineBeadType({
  name: "limit",
  layout: col(optional("upper"), optional("lower")),
});

export const accent = defineBeadType({
  name: "accent",
  properties: z.object({ style: z.enum(["hat", "tilde", "bar"]) }),
  layout: slot("base"),
});

export const piecewise = defineBeadType({
  name: "piecewise",
  properties: z.object({
    separator: z.enum([",", ";", "space", "if"]),
  }),
  layout: colArray("cases", row(slot("value"), slot("condition"))),
});

/** A piecewise function whose cases may leave out the condition, as in "otherwise". */
export const piecewiseOptionalCond = defineBeadType({
  name: "piecewiseOptionalCond",
  properties: z.object({
    separator: z.enum([",", ";", "space", "if"]),
  }),
  layout: colArray("cases", row(slot("value"), optional("condition"))),
});

export const system = defineBeadType({
  name: "system",
  layout: colArray("equations", slot("equation")),
});

/** Scripts before a base, as in ¹⁴₆C. */
export const prescript = defineBeadType({
  name: "prescript",
  layout: row(col(optional("presup"), optional("presub")), slot("base")),
});

/** A parenthesized list, as in (a, b, c). */
export const tuple = defineBeadType({
  name: "tuple",
  layout: rowArray("entries", slot("entry")),
});

/** A quotient written above a divisor and its dividend. */
export const longDivision = defineBeadType({
  name: "longDivision",
  layout: col(slot("quotient"), row(slot("divisor"), slot("dividend"))),
});

export const beadTypes = [
  char,
  fraction,
  subsup,
  radical,
  matrix,
  sum,
  integral,
  limit,
  accent,
  piecewise,
  piecewiseOptionalCond,
  system,
  prescript,
  tuple,
  longDivision,
];

/** One char bead for each character of the text. */
export function chars(text: string): Bead[] {
  return [...text].map((value) => bead(char, { value }));
}
