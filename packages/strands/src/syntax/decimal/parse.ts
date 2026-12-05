import { defineLeafParselet } from "@math-libraries/parse";
import { decimal } from "@math-libraries/structs";
import { consumeDigits, isChar, type StructsParselet } from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads digits with one decimal point before,
 * between or after them, such as `.5`, `3.14` or `30.`, as a decimal. The
 * digits are kept as written, so `3.10` keeps its trailing zero. Digits
 * without a point are left to {@link integerParselet}.
 *
 * A decimal ends before a second point, and a point right after another
 * operand doesn't start a new decimal. So `1.2.3` reports its second point
 * as `unexpected`.
 */
export const decimalParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const whole = consumeDigits(reader);
    // A point right after an operand, as in `1.2.3`, doesn't start another
    // decimal, so the point is `unexpected` instead of a factor.
    if (whole === "" && reader.juxtaposed) return undefined;
    if (reader.consume(isChar(".")) === undefined) return undefined;
    const digits = `${whole}.${consumeDigits(reader)}`;
    return digits === "." ? undefined : decimal(digits);
  },
});
