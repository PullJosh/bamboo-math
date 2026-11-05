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
} from "../built-in-beads.js";
import { defineRenderer } from "../renderer.js";

// The built-in bead renderers, each the drawing of a built-in bead definition
// (see `built-in-beads.ts`), for inputs given renderers by bead type. Their
// classes are styled by their plugins' stylesheets, all in `renderers.css`.

/** Draws a character as text. */
export const charRenderer = defineRenderer(char, charBead.render);

/** Draws a numerator over a bar over a denominator (see `fractionBead`). */
export const fractionRenderer = defineRenderer(fraction, fractionBead.render);

/** Draws a superscript over a subscript (see `subsupBead`). */
export const subsupRenderer = defineRenderer(subsup, subsupBead.render);

/** Draws a radical sign beside the radicand (see `radicalBead`). */
export const radicalRenderer = defineRenderer(radical, radicalBead.render);

/** Draws a grid of entries between square brackets. */
export const matrixRenderer = defineRenderer(matrix, matrixBead.render);

/** Draws a summation sign with its limits above and below. */
export const sumRenderer = defineRenderer(sum, sumBead.render);

/** Draws an integral sign with its limits beside it (see `integralBead`). */
export const integralRenderer = defineRenderer(integral, integralBead.render);

/** Draws "lim" with what's above and below it. */
export const limitRenderer = defineRenderer(limit, limitBead.render);

/** Draws a brace before a column of cases (see `piecewiseBead`). */
export const piecewiseRenderer = defineRenderer(
  piecewise,
  piecewiseBead.render,
);

/** Draws a brace before a column of equations. */
export const systemRenderer = defineRenderer(system, systemBead.render);

/** Every built-in bead renderer, keyed by bead type name. */
export const defaultRenderers = {
  char: charRenderer,
  fraction: fractionRenderer,
  subsup: subsupRenderer,
  radical: radicalRenderer,
  matrix: matrixRenderer,
  sum: sumRenderer,
  integral: integralRenderer,
  limit: limitRenderer,
  piecewise: piecewiseRenderer,
  system: systemRenderer,
} as const;
