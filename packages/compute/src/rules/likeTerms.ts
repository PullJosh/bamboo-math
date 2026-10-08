import { eq, integer, type Node } from "@math-libraries/structs";
import {
  compareMonomials,
  isWholeSum,
  likeKey,
  monomial,
  signedMonomial,
  termsOf,
  type Monomial,
  type Term,
} from "../polynomial.js";
import * as Q from "../q.js";
import { defineRule } from "../rule.js";
import {
  factorNodes,
  keepGrouping,
  monomialTerm,
  product,
  sumOf,
  type SignedTerm,
} from "../output.js";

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

/** The combined term of a group. A zero coefficient is kept as `0x`, for cleanup to remove. */
function combinedTerm(group: Group): SignedTerm {
  const coefficient = group.monomials
    .map((m) => m.coefficient)
    .reduce(Q.add, Q.ZERO);
  const shape = group.monomials[0]!;
  if (Q.isZero(coefficient)) {
    const factors = factorNodes(shape);
    return {
      node: factors.length ? product([integer(0), ...factors]) : integer(0),
      negative: false,
    };
  }
  return monomialTerm(monomial(coefficient, shape.factors), {
    like: group.terms.map((t) => t.node),
  });
}

export const combineLikeTermsRule = defineRule({
  id: "combine.likeTerms",
  validity: "valid",
  match(node, context) {
    if (!isWholeSum(node, context)) return undefined;
    const groups = groupsOf(node).filter((g) => g.terms.length > 1);
    if (groups.length === 0) return undefined;
    return {
      groups: groups.map((g) => ({
        terms: sumOf(g.terms).node,
        combined: sumOf([combinedTerm(g)]).node,
      })),
    };
  },
  rewrite(node) {
    const groups = groupsOf(node);
    // Each group becomes one term, then terms go in descending degree.
    const entries = groups.map((group) => ({
      group,
      term: group.terms.length > 1 ? combinedTerm(group) : group.terms[0]!,
      order: monomial(Q.ONE, group.monomials[0]!.factors),
    }));
    const sorted = entries
      .map((entry, i) => ({ ...entry, i }))
      .sort((a, b) => compareMonomials(a.order, b.order) || a.i - b.i);
    const sum = sumOf(sorted.map((e) => e.term));
    return {
      result: keepGrouping(sum.node, node),
      highlights: sorted.flatMap((entry, i) =>
        entry.group.terms.length > 1
          ? [
              {
                before: entry.group.terms.map((t) => t.path),
                after: [sum.paths[i]!],
                role: "likeTerms",
              },
            ]
          : [],
      ),
    };
  },
  describe: ({ groups }) => [
    "Combine like terms: ",
    ...groups.flatMap((g, i) => [
      ...(i > 0 ? ["; "] : []),
      { math: eq(g.terms, g.combined) },
    ]),
  ],
});
