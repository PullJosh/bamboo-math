import {
  infixOperatorParselets,
  type InfixOperatorParselet,
} from "../infix-operator/index.js";
import { defineLeafParselet } from "@math-libraries/parse";
import { isChar, type StructsParselet } from "../shared.js";

/**
 * Makes a parselet for the `operators` written with nothing on their left,
 * as in `×3`: a `missingOperand`. Right after an operand an operator isn't
 * missing anything on its left, so it declines there. An operator that's
 * also a prefix, as minus and `±` are, is missing nothing when its prefix
 * parselet takes it: `-3` is a negative number and `±3` is plus or minus 3.
 */
export function defineMissingLeftOperandParselet(
  operators: readonly InfixOperatorParselet[],
): StructsParselet {
  const chars = operators.flatMap((operator) => operator.chars);
  return defineLeafParselet({
    parse(reader) {
      if (reader.juxtaposed) return undefined;
      if (reader.consume(isChar(...chars)) === undefined) return undefined;
      return reader.decline("missingOperand");
    },
  });
}

/** The built-in infix operators, written with nothing on their left. */
export const missingLeftOperandParselet = defineMissingLeftOperandParselet(
  infixOperatorParselets,
);
