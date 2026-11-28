import { definePrefixParselet } from "@math-libraries/parse";
import { plusMinus } from "@math-libraries/structs";
import {
  isChar,
  unaryMinusBindingPower,
  type StructsParselet,
} from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads `±` at the start of an operand as plus or
 * minus that operand, as in `x=±3` or `±√2`. Like a leading minus, it takes
 * scripts but not products, so `±2²` is ±(2²) and `±2x` is (±2)·x. It never
 * becomes part of a number. Right after an operand, `±` is read by
 * {@link plusMinusParselet}, as in `2±3`.
 */
export const unaryPlusMinusParselet: StructsParselet = definePrefixParselet({
  bindingPower: unaryMinusBindingPower,
  parse(reader) {
    if (reader.juxtaposed) return undefined;
    if (reader.consume(isChar("±")) === undefined) return undefined;
    const operand = reader.parseRight();
    if (operand === undefined) return reader.decline("missingOperand");
    return plusMinus(operand);
  },
});
