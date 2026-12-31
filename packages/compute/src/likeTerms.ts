import type { Node } from "@bamboo-math/structs";
import { simplifyArithmetic } from "./arithmetic.js";
import { monomialTerm, sumOf } from "./output.js";
import {
  compareMonomials,
  isSum,
  likeKey,
  monomial,
  signedMonomial,
  termsOf,
  type Monomial,
  type Term,
} from "./polynomial.js";
import * as Q from "./q.js";
import { rewriteBottomUp, type OperationOptions } from "./walk.js";

// Combining like terms: `3x + 5 + 2x → 5x + 5`. Terms are like when their
// variable parts match, reading opaque parts such as `sin x` as atoms.

interface Group {
  readonly terms: Term[];
  readonly monomials: Monomial[];
}

/** The terms of a sum, grouped by their variable parts, in order of first appearance. */
function groupsOf(node: Node): Group[] {
  const groups = new Map<string, Group>();
  for (const term of termsOf(node)) {
    const m = signedMonomial(term);
    const key = likeKey(m);
    const group = groups.get(key) ?? { terms: [], monomials: [] };
    group.terms.push(term);
    group.monomials.push(m);
    groups.set(key, group);
  }
  return [...groups.values()];
}

/** A group as one term, or none when its terms cancel. A lone term is kept as written. */
function combinedTerm(group: Group): Term | undefined {
  if (group.terms.length === 1) return group.terms[0];
  const coefficient = group.monomials
    .map((m) => m.coefficient)
    .reduce(Q.add, Q.ZERO);
  if (Q.isZero(coefficient)) return undefined;
  return monomialTerm(monomial(coefficient, group.monomials[0]!.factors), {
    like: group.terms.map((t) => t.node),
  });
}

/** A sum with its like terms combined, in descending degree. */
function combineSum(node: Node): Node {
  if (!isSum(node)) return node;
  const groups = groupsOf(node);
  if (groups.every((g) => g.terms.length === 1)) return node;
  const sorted = groups
    .map((group, i) => ({
      term: combinedTerm(group),
      order: group.monomials[0]!,
      i,
    }))
    .sort((a, b) => compareMonomials(a.order, b.order) || a.i - b.i);
  return sumOf(sorted.flatMap((e) => e.term ?? []));
}

/**
 * Combines the like terms in an expression, so `3x + 5 + 2x` becomes `5x + 5`.
 *
 * Two terms are alike when they differ only in the number in front. `2xy` and
 * `−xy` are alike, and so are `3 sin x` and `sin x`. Terms that cancel out
 * disappear, and a sum where everything cancels becomes `0`.
 *
 * When something in a sum was combined, its terms are also put in order from
 * the highest power to the lowest. A sum with nothing to combine keeps the
 * order it was written in.
 *
 * This doesn't multiply out brackets first, so it finds no like terms in
 * `2(x + 1) + x`. Use {@link expand} for that, which also combines like terms.
 *
 * @param node - The expression, as a struct (an object that describes what math
 *   means). Every sum in it is handled, including those on both sides of an
 *   equation.
 * @param options - Lets you change only one part of the expression. Usually
 *   left out.
 * @returns A new struct, or the same object you passed in if there was nothing
 *   to combine.
 *
 * @example
 * ```ts
 * import { combineLikeTerms } from "@bamboo-math/compute";
 * import { add, multiply } from "@bamboo-math/structs";
 *
 * // 3x + 5 + 2x
 * combineLikeTerms(add(multiply(3, "x"), 5, multiply(2, "x"))); // → 5x + 5
 * ```
 */
export function combineLikeTerms(
  node: Node,
  options: OperationOptions = {},
): Node {
  return rewriteBottomUp(node, combineSum, options.at);
}

/**
 * `node` with its arithmetic done and like terms combined: the tidying a
 * result gets before it's given back.
 */
export const tidied = (node: Node): Node =>
  combineLikeTerms(simplifyArithmetic(node));
