import { definePrefixParselet } from "@math-libraries/parse";
import { plusMinus } from "@math-libraries/structs";
import {
  isChar,
  unaryMinusBindingPower,
  type StructsParselet,
} from "../shared.js";

/**
 * `±` where an operand starts is plus or minus that operand: `x=±3`, `±√2`.
 * Like unary minus, it takes scripts but not products, so `±2²` is ±(2²) and
 * `±2x` is the product of ±2 and x. Unlike minus, it never makes a number.
 * Right after an operand a `±` is the infix one, as in `2±3`, so this
 * declines there.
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
