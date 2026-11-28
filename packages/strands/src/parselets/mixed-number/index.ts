import { defineJuxtapositionParselet } from "@math-libraries/parse";
import { mixed, spellRational } from "@math-libraries/structs";
import {
  isPlainInteger,
  mixedNumberBindingPower,
  type StructsParselet,
} from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads digits followed by a fraction bead of
 * digits as a mixed number, such as 3⅝. The numerator may be 0 but the
 * denominator may not. Anything else, such as 3 followed by x over 2, is
 * left to {@link implicitProductParselet}, which also reads 3⅝ as a product
 * when this parselet is left out.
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
