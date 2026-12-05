import { defineLeafParselet } from "@math-libraries/parse";
import { divide, fraction } from "@math-libraries/structs";
import { fraction as fractionBead } from "../../bead-types.js";
import {
  isBead,
  isPlainInteger,
  parseSlot,
  type StructsParselet,
} from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads a {@link fraction} bead. An integer over a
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
    if (isPlainInteger(numerator) && isPlainInteger(denominator)) {
      return fraction(numerator.numerator, denominator.numerator);
    }
    return divide(numerator, denominator);
  },
});
