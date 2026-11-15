import { defineLeafParselet } from "@math-libraries/parse";
import { decimal } from "@math-libraries/structs";
import { consumeDigits, isChar, type StructsParselet } from "../shared.js";

/**
 * Digits with one decimal point before, between or after them, such as `.5`,
 * `3.14` or `30.`, are a decimal, with its digits kept as written. Digits with
 * no point are left to `integerParselet`. A decimal ends before a second
 * point, and one starting with a point doesn't come right after another
 * operand, so in `1.2.3` the parse gets stuck on the second point and it's
 * `unexpected`.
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
