import { defineLeafParselet } from "@math-libraries/parse";
import { closingBrackets, isChar, type StructsParselet } from "../shared.js";

/**
 * A closing bracket at the start of a strand, as in `)1`, has no bracket
 * before it to pair with, so it's an `unmatchedBracket`. Elsewhere where an
 * operand starts, as in `1+)`, the operator's issue is reported instead:
 * after the parse skips the `(` of `(1+)`, its `)` does have a partner.
 */
export const leadingClosingBracketParselet: StructsParselet =
  defineLeafParselet({
    parse(reader) {
      if (reader.gap !== 0) return undefined;
      if (reader.consume(isChar(...closingBrackets)) === undefined) {
        return undefined;
      }
      return reader.decline("unmatchedBracket");
    },
  });
