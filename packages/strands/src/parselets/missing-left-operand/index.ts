import {
  infixOperatorParselets,
  type InfixOperatorParselet,
} from "../infix-operator/index.js";
import { defineLeafParselet } from "@math-libraries/parse";
import { isChar, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Makes a parselet that reports an infix operator
 * with nothing on its left, as in `×3`, as a `missingOperand`. Pass the
 * infix operator parselets whose chars it should look for. Right after an
 * operand it reads nothing. A char that a prefix parselet also reads, such
 * as the `-` of `-3`, is reported only when no parselet can read it.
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

/**
 * AI-GENERATED DESCRIPTION: Reports any built-in infix operator with
 * nothing on its left, as in `×3`, as a `missingOperand`. Made with
 * {@link defineMissingLeftOperandParselet}.
 */
export const missingLeftOperandParselet = defineMissingLeftOperandParselet(
  infixOperatorParselets,
);
