import { defineLeafParselet } from "@math-libraries/parse";
import { closingBrackets, isChar, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reports a closing bracket at the very start of a
 * strand, as in `)1`, as an `unmatchedBracket`. Where an operand is expected
 * later in the strand, as in `1+)`, the operator's `missingOperand` is
 * reported instead, because the bracket may still have a partner earlier
 * on.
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
