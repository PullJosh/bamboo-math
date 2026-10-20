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
  ...defaultReaders,
  ...customReaders,
};

/** What the Scenarios read aloud with: `fixtureReaders` and the default run readers. */
export const fixtureReading: InputReading = {
  readers: fixtureReaders,
  runReaders: defaultRunReaders,
};
