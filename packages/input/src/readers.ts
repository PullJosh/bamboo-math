import {
  char,
  fraction,
  integral,
  limit,
  matrix,
  piecewise,
  radical,
  subsup,
  sum,
  system,
} from "@math-libraries/beads";
import {
  charBead,
  fractionBead,
  integralBead,
  limitBead,
  matrixBead,
  piecewiseBead,
  radicalBead,
  subsupBead,
  sumBead,
  systemBead,
} from "./built-in-beads.js";
import { defineReader, type BeadReaders } from "./reading.js";

// The built-in bead readers, each the reading of a built-in bead definition
// (see `built-in-beads.ts`), for inputs given readers by bead type.

export { speakCharacter, symbolNames } from "./built-in-beads.js";

/** Reads a character by its symbol name, with "cap" for capitals. */
export const charReader = defineReader(char, { slots: {}, ...charBead.read });

/** Reads a fraction as MathSpeak does (see `fractionBead`). */
export const fractionReader = defineReader(fraction, fractionBead.read);

/** Reads scripts at their script levels (see `subsupBead`). */
export const subsupReader = defineReader(subsup, subsupBead.read);

/** Reads a root as MathSpeak does (see `radicalBead`). */
export const radicalReader = defineReader(radical, radicalBead.read);

/** Reads a matrix as MathSpeak does (see `matrixBead`). */
export const matrixReader = defineReader(matrix, matrixBead.read);

/** Reads a sum as MathSpeak does (see `sumBead`). */
export const sumReader = defineReader(sum, sumBead.read);

/** Reads a limit as MathSpeak does (see `limitBead`). */
export const limitReader = defineReader(limit, limitBead.read);

/** Reads an integral with its limits as scripts (see `integralBead`). */
export const integralReader = defineReader(integral, integralBead.read);

/** Reads a piecewise function as a layout of cases (see `piecewiseBead`). */
export const piecewiseReader = defineReader(piecewise, piecewiseBead.read);

/** Reads a system of equations as a layout (see `systemBead`). */
export const systemReader = defineReader(system, systemBead.read);

/**
 * The built-in bead readers, one for every built-in bead type, keyed by bead
 * type name. Spread them into the readers an input is given, beside readers
 * for its own bead types.
 */
export const defaultReaders = {
  char: charReader,
  fraction: fractionReader,
  subsup: subsupReader,
  radical: radicalReader,
  matrix: matrixReader,
  sum: sumReader,
  integral: integralReader,
  limit: limitReader,
  piecewise: piecewiseReader,
  system: systemReader,
} satisfies BeadReaders;
