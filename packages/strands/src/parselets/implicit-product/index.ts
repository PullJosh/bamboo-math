import { joinOperation } from "../infix-operator/index.js";
import { defineJuxtapositionParselet } from "@math-libraries/parse";
import { multiply } from "@math-libraries/structs";
import {
  implicitProductBindingPower,
  type StructsParselet,
} from "../shared.js";

/**
 * AI-GENERATED DESCRIPTION: Reads operands written side by side as a
 * product with implicit style, as in `2x`, `xy` and `x2`. `2xy` is one
 * product of three factors rather than a product inside a product. It binds
 * tighter than a written product, so `6÷2x` is 6÷(2x) and `2×3x` is 2×(3x).
 *
 * The default grammar marks it as a fallback, so every other parselet gets
 * the chance to read two operands side by side first.
 */
export const implicitProductParselet: StructsParselet =
  defineJuxtapositionParselet({
    bindingPower: implicitProductBindingPower,
    combine: (left, right, context) =>
      joinOperation(left, right, multiply.implicit, context),
  });
