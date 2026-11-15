import { joinOperation } from "../infix-operator/index.js";
import { defineJuxtapositionParselet } from "@math-libraries/parse";
import { multiply } from "@math-libraries/structs";
import {
  implicitProductBindingPower,
  type StructsParselet,
} from "../shared.js";

/**
 * Operands side by side are a product with implicit style: `2x`, `xy`, and
 * `x2` too. Like other products, `2xy` is one product of three factors. It
 * binds tighter than a written product, so `6÷2x` is 6÷(2x) and `2×3x` is
 * 2×(3x).
 */
export const implicitProductParselet: StructsParselet =
  defineJuxtapositionParselet({
    bindingPower: implicitProductBindingPower,
    combine: (left, right, context) =>
      joinOperation(left, right, multiply.implicit, context),
  });
