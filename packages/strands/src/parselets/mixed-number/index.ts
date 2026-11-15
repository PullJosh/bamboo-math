import { defineJuxtapositionParselet } from "@math-libraries/parse";
import { mixed } from "@math-libraries/structs";
import {
  isPlainInteger,
  mixedNumberBindingPower,
  type StructsParselet,
} from "../shared.js";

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
