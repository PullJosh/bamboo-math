import type { Node } from "./node.js";
import { isNegative, oppositeOf } from "./rational.js";

// How a sum's terms are written follows from structs ADR 0001.

/**
 * A `SumTermSpelling` says how to write one term of a sum: which sign goes in
 * front, and what goes after it. For the −2 in `x − 2`, the sign is minus and
 * what follows is 2. You get one from {@link spellSumTerm}.
 */
export interface SumTermSpelling {
  /** The sign to write before the term: `+`, `−` or `±`. */
  readonly joiner: "plus" | "minus" | "plusMinus";
  /**
   * What to write after the sign. After `+` it's the term itself, after `−`
   * it's the opposite of the term, and after `±` it's what the term has inside
   * its `±`.
   */
  readonly term: Node;
}

/**
 * Works out whether to write a plus or a minus before a term of a sum. You only
 * need it if you're writing code to display math yourself. Bamboo's own formats
 * use it too, so they all write sums the same way.
 *
 * It's needed because subtraction is stored as adding a negative. `x − 2` is
 * the sum of `x` and −2, and writing that out directly would give `x + −2`. For
 * the −2, this tells you to write a minus sign and then 2.
 *
 * - The negative of something is subtracted, as in `a − b`. The exception is
 *   one marked `afterPlus` in its style, because it was written as `a + −b`.
 * - A negative number is subtracted too. The exception is a fraction with its
 *   minus sign on top, such as `(−1)/2`, which is added.
 * - A `±` term is written `a ± b`.
 * - A term in brackets is always added, as in `a + (−b)`.
 *
 * @param term - A term of the sum, but not the first one, which has no sign
 * before it.
 *
 * @example
 * ```ts
 * import { negate, spellSumTerm } from "@bamboo-math/structs";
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
