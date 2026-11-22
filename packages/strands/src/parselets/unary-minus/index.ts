import { definePrefixParselet } from "@math-libraries/parse";
import { negate } from "@math-libraries/structs";
import {
  isChar,
  minusChars,
  unaryMinusBindingPower,
  type StructsParselet,
} from "../shared.js";

/**
 * `−` or `-` where an operand starts is unary minus, which takes scripts but
 * not products: `-x` negates x, `-2²` negates 2², and `-2x` is the product of
 * −2 and x. A minus on a number that isn't negative folds into the number
 * (structs ADR 0001), so `-2`, `-[1/2]` and `-(2)` are negative rationals,
 * the last still in its brackets; on anything else, such as `--2`, it's a
 * negation. Right after an operand a minus is subtraction, never the start of
 * a factor, so this declines there.
 */
export const unaryMinusParselet: StructsParselet = definePrefixParselet({
  bindingPower: unaryMinusBindingPower,
  parse(reader) {
    if (reader.juxtaposed) return undefined;
    if (reader.consume(isChar(...minusChars)) === undefined) return undefined;
    const operand = reader.parseRight();
    if (operand === undefined) return reader.decline("missingOperand");
    return negate(operand);
  },
});
