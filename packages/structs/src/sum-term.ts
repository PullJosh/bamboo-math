import type { Node } from "./node.js";
import { isNegative, oppositeOf } from "./rational.js";

// How a sum's terms are written follows from structs ADR 0001.

/**
 * AI-GENERATED DESCRIPTION: How a term after the first in a sum is written,
 * as {@link spellSumTerm} works it out: the sign joining it to the terms
 * before, and what's written after that sign.
 */
export interface SumTermSpelling {
  /**
   * AI-GENERATED DESCRIPTION: The sign before the term: `+`, `−` or `±`.
   */
  readonly joiner: "plus" | "minus" | "plusMinus";
  /**
   * AI-GENERATED DESCRIPTION: What to write after the sign: the term itself
   * after `+`, its opposite after `−`, and its argument after `±`.
   */
  readonly term: Node;
}

/**
 * AI-GENERATED DESCRIPTION: How to write `term`, a term after the first in
 * a sum. Printers share it so that every output format writes sums the same
 * way.
 *
 * - A negation is written as subtraction, `a − b`, unless its style has
 *   `afterPlus`, as in `a + −b`.
 * - A negative number is written as subtracting its opposite, so the sum
 *   of `a` and −2 is `a − 2`. A fraction with its minus on the numerator,
 *   such as `(−1)/2`, follows a plus instead.
 * - A `±` term is written `a ± b`.
 * - A grouped term always follows a plus.
 *
 * @example
 * ```ts
 * import { negate, spellSumTerm } from "@math-libraries/structs";
 *
 * spellSumTerm(negate("b"));
 * // → { joiner: "minus", term: { kind: "symbol", name: "b" } }
 * ```
 */
export function spellSumTerm(term: Node): SumTermSpelling {
  if (term.style?.grouped) return { joiner: "plus", term };
  if (term.kind === "apply") {
    if (term.operator === "negate" && !term.style?.afterPlus) {
      return { joiner: "minus", term: term.args[0]! };
    }
    if (term.operator === "plusMinus") {
      return { joiner: "plusMinus", term: term.args[0]! };
    }
  }
  if (
    term.kind === "rational" &&
    isNegative(term) &&
    !(term.style?.notation === "fraction" && term.style.sign === "numerator")
  ) {
    return { joiner: "minus", term: oppositeOf(term) };
  }
  return { joiner: "plus", term };
}
