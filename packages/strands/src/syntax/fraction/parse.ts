import { defineLeafParselet } from "@bamboo-math/parse";
import { divide, fraction } from "@bamboo-math/structs";
import { fraction as fractionBead } from "../../bead-types.js";
import {
  isBead,
  isPlainInteger,
  parseSlot,
  type StructsParselet,
} from "../shared.js";

/**
 * Reads a {@link fraction} bead. An integer over a
 * nonzero integer, such as ½, is a rational written as a fraction. Anything
 * else, such as x over 2 or 1 over 0, is a division written as a fraction.
 */
export const fractionParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const taken = reader.consume(isBead(fractionBead));
    if (taken === undefined) return undefined;
    const numerator = parseSlot(reader, taken, { slot: "numerator" });
    const denominator = parseSlot(reader, taken, { slot: "denominator" });
    if (numerator === undefined || denominator === undefined) return undefined;
    // Over 0 it's a division of the parsed nodes, so they keep their beads.
    if (
      isPlainInteger(numerator) &&
      isPlainInteger(denominator) &&
      denominator.numerator !== "0"
    ) {
      return fraction(numerator.numerator, denominator.numerator);
    }
    return divide(numerator, denominator);
  },
});
