import {
  defaultReaders,
  defaultRunReaders,
  defineReader,
} from "@math-libraries/input";
import {
  accent,
  longDivision,
  piecewiseOptionalCond,
  prescript,
  tuple,
} from "@math-libraries/input/fixtures";

// Bead readers for the fixtures' custom bead types, shared by every
// framework's Examples page. They give only names, so beads are read in the
// generic form built from them ("Start accent, x, End accent").

/** The playground's bead readers: the built-ins and the fixtures' ones. */
export const readers = {
  ...defaultReaders,
  accent: defineReader(accent, {
    name: "accent",
    slots: { base: { name: "base" } },
  }),
  piecewiseOptionalCond: defineReader(piecewiseOptionalCond, {
    name: "piecewise",
    slots: {
      value: { name: "value" },
      condition: { name: "condition", short: "cond" },
    },
    arrays: { cases: { item: "Case" } },
  }),
  prescript: defineReader(prescript, {
    name: "prescript",
    slots: {
      presup: { name: "pre-superscript", short: "presup" },
      presub: { name: "pre-subscript", short: "presub" },
      base: { name: "base" },
    },
  }),
  tuple: defineReader(tuple, {
    name: "tuple",
    slots: { entry: { name: "entry" } },
    arrays: { entries: { item: "Entry" } },
  }),
  longDivision: defineReader(longDivision, {
    name: "long division",
    slots: {
      quotient: { name: "quotient" },
      divisor: { name: "divisor" },
      dividend: { name: "dividend" },
    },
  }),
};

/** The playground's run readers: the built-ins. */
export const runReaders = defaultRunReaders;
