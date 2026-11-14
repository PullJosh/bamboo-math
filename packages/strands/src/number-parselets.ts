import {
  defineJuxtapositionParselet,
  defineLeafParselet,
} from "@math-libraries/parse";
import { decimal, integer, mixed } from "@math-libraries/structs";
import {
  consumeDigits,
  isChar,
  isPlainInteger,
  mixedNumberBindingPower,
  type StructsParselet,
} from "./parselets.js";

/** A run of digits is an integer. */
export const integerParselet: StructsParselet = defineLeafParselet({
  parse(reader) {
    const digits = consumeDigits(reader);
    return digits === "" ? undefined : integer(digits);
  },
});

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

/**
 * Digits followed by a fraction bead whose numerator is a whole number and
 * whose denominator is a natural number, both written only in digits, are a
 * mixed number: 3⅝, or 3 with 0 over 5. Anything else, such as 3 with 4 over
 * 0 or with x over 2, is left to `implicitProductParselet`, and so is a mixed
 * number when this parselet is removed.
 */
export const mixedNumberParselet: StructsParselet = defineJuxtapositionParselet(
  {
    bindingPower: mixedNumberBindingPower,
    combine(left, right) {
      if (!isPlainInteger(left) || !isDigits(left.numerator)) return undefined;
      if (right.kind !== "rational" || right.style?.grouped !== undefined) {
        return undefined;
      }
      if (right.style?.notation !== "fraction") return undefined;
      const { numerator, denominator } = right.style;
      if (!isDigits(numerator) || !isDigits(denominator)) return undefined;
      if (/^0+$/.test(denominator)) return undefined;
      return mixed(left.numerator, numerator, denominator);
    },
  },
);

const isDigits = (text: string) => /^[0-9]+$/.test(text);
