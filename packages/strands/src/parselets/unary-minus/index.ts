import { definePrefixParselet } from "@math-libraries/parse";
import { negate } from "@math-libraries/structs";
import {
  isChar,
  minusChars,
  unaryMinusBindingPower,
  type StructsParselet,
} from "../shared.js";

// A minus on a number folds into it: structs ADR 0001.
/**
 * AI-GENERATED DESCRIPTION: Reads `−` or `-` at the start of an operand as a
 * negation. It takes scripts but not products: `-2²` is −(2²), and `-2x` is
 * (−2)·x.
 *
 * A minus on a number that isn't negative becomes part of the number, so
 * `-2`, `-[1/2]` and `-(2)` are negative rationals. On anything else, such
 * as `-x` or `--2`, it's a negation. Right after an operand a minus is
 * subtraction, which {@link minusParselet} reads.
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
