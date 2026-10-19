import {
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
} from "../bead-types.js";
import { defineReader, type BeadReaders } from "../reading.js";
import { defaultReaders } from "../readers.js";
import { defaultRunReaders } from "../run-readers.js";
import type { InputReading } from "../config.js";
import {
  accent,
  longDivision,
  piecewiseOptionalCond,
  prescript,
  tuple,
} from "./bead-types.js";

// Bead readers for the fixtures' bead types, which the Scenarios' expected
// announcements are written with. Names only: beads are read in the generic
// form.

/**
 * Stand-ins for the built-in bead readers `defaultReaders` doesn't have yet.
 * `defaultReaders` is spread over them, so each built-in reader replaces its
 * stand-in once it exists.
 */
const standIns = {
  subsup: defineReader(subsup, {
    name: "script",
    slots: {
      sup: { name: "superscript", short: "sup" },
      sub: { name: "subscript", short: "sub" },
    },
  }),
  radical: defineReader(radical, {
    name: "root",
    slots: { index: { name: "index" }, radicand: { name: "radicand" } },
  }),
  matrix: defineReader(matrix, {
    name: "matrix",
    slots: { entry: { name: "entry" } },
    arrays: { cells: { item: "cell" } },
  }),
  sum: defineReader(sum, {
    name: "sum",
    slots: {
      upper: { name: "upper limit", short: "upper" },
      lower: { name: "lower limit", short: "lower" },
    },
  }),
  integral: defineReader(integral, {
    name: "integral",
    slots: {
      upper: { name: "upper limit", short: "upper" },
      lower: { name: "lower limit", short: "lower" },
    },
  }),
  limit: defineReader(limit, {
    name: "limit",
    slots: {
      upper: { name: "upper limit", short: "upper" },
      lower: { name: "lower limit", short: "lower" },
    },
  }),
  piecewise: defineReader(piecewise, {
    name: "piecewise",
    slots: {
      value: { name: "value" },
      condition: { name: "condition", short: "cond" },
    },
    arrays: { cases: { item: "case" } },
  }),
  system: defineReader(system, {
    name: "system",
    slots: { equation: { name: "equation", short: "eq" } },
    arrays: { equations: { item: "equation" } },
  }),
} satisfies BeadReaders;

/** Bead readers for the bead types the fixtures add to the built-ins. */
export const customReaders = {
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
    arrays: { cases: { item: "case" } },
  }),
  prescript: defineReader(prescript, {
    name: "prescript",
    slots: {
      presup: { name: "presuperscript", short: "presup" },
      presub: { name: "presubscript", short: "presub" },
      base: { name: "base" },
    },
  }),
  tuple: defineReader(tuple, {
    name: "tuple",
    slots: { entry: { name: "entry" } },
    arrays: { entries: { item: "entry" } },
  }),
  longDivision: defineReader(longDivision, {
    name: "long division",
    slots: {
      quotient: { name: "quotient", short: "quot" },
      divisor: { name: "divisor" },
      dividend: { name: "dividend" },
    },
  }),
} satisfies BeadReaders;

/** A bead reader for every built-in and custom bead type in the fixtures. */
export const fixtureReaders: BeadReaders = {
  ...standIns,
  ...defaultReaders,
  ...customReaders,
};

/** What the Scenarios read aloud with: `fixtureReaders` and the default run readers. */
export const fixtureReading: InputReading = {
  readers: fixtureReaders,
  runReaders: defaultRunReaders,
};
