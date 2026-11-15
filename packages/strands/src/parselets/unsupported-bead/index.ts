import { defineLeafParselet } from "@math-libraries/parse";
import {
  integral as integralBead,
  limit as limitBead,
  piecewise as piecewiseBead,
  sum as sumBead,
} from "../../bead-types.js";
import type { BeadType } from "../../bead-type.js";
import { consumeBead, type StructsParselet } from "../shared.js";

/**
 * Makes a parselet that declines a bead of any of `types` as `unsupported`,
 * for bead types structs has no kind for yet.
 */
export function defineUnsupportedBeadParselet(
  ...types: readonly BeadType[]
): StructsParselet {
  return defineLeafParselet({
    parse(reader) {
      if (!types.some((type) => consumeBead(reader, type))) return undefined;
      return reader.decline("unsupported");
    },
  });
}

/**
 * A `sum`, `integral`, `limit` or `piecewise` bead is `unsupported` until
 * structs has kinds for them.
 */
export const unsupportedBeadParselet: StructsParselet =
  defineUnsupportedBeadParselet(
    sumBead,
    integralBead,
    limitBead,
    piecewiseBead,
  );
