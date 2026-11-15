import { definePostfixParselet } from "@math-libraries/parse";
import { closingBrackets, isChar, type StructsParselet } from "../shared.js";

/**
 * A closing bracket after an operand that no bracket before it pairs with, as
 * in `1)`, is an `unmatchedBracket`. It's tried after any operand, whatever
 * binds it, and the bracket that pairs with a closing bracket takes it first.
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
