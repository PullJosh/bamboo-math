import type { Node } from "./node.js";
import { isNegative, oppositeOf } from "./rational.js";

/**
 * How a term after the first in a sum is written (structs ADR 0001): the
 * sign joining it to what's before, and the term written after that sign.
 */
export interface SumTermSpelling {
  /** `+`, `−` or `±`. */
  readonly joiner: "plus" | "minus" | "plusMinus";
  /**
   * What's written after the joiner: the term itself after a plus, its
   * opposite after a minus, and its argument after a `±`.
   */
  readonly term: Node;
}

/**
 * How `term`, a term after the first in a sum, is written, for printers to
 * share. A negation is written as subtracting its argument unless its
 * `afterPlus` style says it's written after a plus, as in `a + −b`. A
 * negative number written with its minus in front is written as subtracting
 * its opposite, so `a + (−2)` is `a − 2`, but one with its minus on the
 * numerator, `(−1)/2`, follows a plus. A `±` term is written as `a ± b`. A
 * grouped term is always written after a plus.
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
