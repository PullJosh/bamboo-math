import { z } from "zod";
import {
  defineBeadType,
  col,
  colArray,
  optional,
  row,
  rowArray,
  slot,
} from "@math-libraries/strands";

// Custom bead types for the playground and tests, mixed with the built-ins
// the way an input author would. They are not a standard bead set.

export const accent = defineBeadType({
  name: "accent",
  properties: z.object({ style: z.enum(["hat", "tilde", "bar"]) }),
  layout: slot("base"),
});

/** A piecewise function whose cases may leave out the condition, as in "otherwise". */
export const piecewiseOptionalCond = defineBeadType({
  name: "piecewiseOptionalCond",
  properties: z.object({
    separator: z.enum([",", ";", "space", "if"]),
  }),
  layout: colArray("cases", row(slot("value"), optional("condition"))),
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

/** The bead types the fixtures add to the built-ins. */
export const customBeadTypes = [
  accent,
  piecewiseOptionalCond,
  prescript,
  tuple,
  longDivision,
];

// `chars` builds only beads, so it lives in the beads package's fixtures.
export { chars } from "@math-libraries/strands/fixtures";
