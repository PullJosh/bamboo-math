import { defineLeafParselet } from "@math-libraries/parse";
import { divide, fraction } from "@math-libraries/structs";
import { fraction as fractionBead } from "../../bead-types.js";
import {
  consumeBead,
  isPlainInteger,
  type StructsParselet,
} from "../shared.js";

/**
 * A fraction bead of two integers is a rational with fraction style, such as
 * ½. Any other fraction bead, such as x over 2, is a division with fraction
 * style.
 */
export const fractionParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const consumed = consumeBead(reader, fractionBead);
    if (consumed === undefined) return undefined;
    const numerator = consumed.parseSlot({ slot: "numerator" });
    const denominator = consumed.parseSlot({ slot: "denominator" });
    if (numerator === undefined || denominator === undefined) return undefined;
    if (
      isPlainInteger(numerator) &&
      isPlainInteger(denominator) &&
      denominator.numerator !== "0"
    ) {
      return fraction(numerator.numerator, denominator.numerator);
    }
    return divide.fraction(numerator, denominator);
  },
});
