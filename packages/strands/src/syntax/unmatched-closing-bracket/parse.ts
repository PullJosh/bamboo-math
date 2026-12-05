import { definePostfixParselet } from "@math-libraries/parse";
import { closingBrackets, isChar, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reports a closing bracket after an operand that
 * no earlier bracket pairs with, as in `1)`, as an `unmatchedBracket`. When
 * an opening bracket does pair with it, the bracket parselet takes it
 * first.
 */
export const unmatchedClosingBracketParselet: StructsParselet =
  definePostfixParselet({
    bindingPower: Infinity,
    parse(reader) {
      if (reader.consume(isChar(...closingBrackets)) === undefined) {
        return undefined;
      }
      return reader.decline("unmatchedBracket");
    },
  });
