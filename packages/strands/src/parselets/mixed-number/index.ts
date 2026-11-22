import { defineJuxtapositionParselet } from "@math-libraries/parse";
import { mixed, spellRational } from "@math-libraries/structs";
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
      if (!isPlainInteger(left) || left.numerator.startsWith("-")) {
        return undefined;
      }
      if (right.kind !== "rational" || right.style?.grouped !== undefined) {
        return undefined;
      }
      if (right.style?.notation !== "fraction") return undefined;
      // The fraction parselet builds a rational only from integers over a
      // nonzero denominator, and its parts as written come back from its
      // value and scale.
      const written = spellRational(right);
      if (written.notation !== "fraction" || written.negative) return undefined;
      return mixed(left.numerator, written.numerator, written.denominator);
    },
  },
);
