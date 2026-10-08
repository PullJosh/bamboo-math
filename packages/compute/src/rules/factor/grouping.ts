import { equals, type Node } from "@math-libraries/structs";
import { applyRule } from "../../engine.js";
import {
  isSum,
  isWholeSum,
  sameMonomial,
  termsOf,
  type Monomial,
} from "../../polynomial.js";
import * as Q from "../../q.js";
import type { RuleContext } from "../../rule.js";
import { defineRule } from "../../rule.js";
import { monomialTerm, product, sumOf } from "../../output.js";
import type { Path } from "../../trace.js";
import {
  factoredOut,
  factorSettings,
  gcfOf,
  groupedSum,
  writtenTerms,
  quotient,
  type PolyTerm,
} from "./shared.js";

// Factoring by grouping: `x³ + 2x² + 3x + 6 → x²(x + 2) + 3(x + 2) → (x + 2)(x² + 3)`.
// The first two terms and the last two are grouped as written.

interface Pair {
  readonly terms: readonly PolyTerm[];
  readonly gcf: Monomial;
  readonly rest: readonly Monomial[];
}

function pairsOf(node: Node, context: RuleContext): [Pair, Pair] | undefined {
  const terms = writtenTerms(node, context);
  if (terms?.length !== 4) return undefined;
  if (terms.some((t) => Q.isZero(t.monomial.coefficient))) return undefined;
  const { rationalGcf } = factorSettings(context);
  const pair = (ts: readonly PolyTerm[]): Pair => {
    // Each pair takes the sign of its first term, so the binomials can match.
    const gcf = gcfOf(
      ts.map((t) => t.monomial),
      { negative: true, rational: rationalGcf },
    );
    return { terms: ts, gcf, rest: ts.map((t) => quotient(t.monomial, gcf)) };
  };
  const first = pair(terms.slice(0, 2));
  const second = pair(terms.slice(2));
  const same = first.rest.every((m, i) => sameMonomial(m, second.rest[i]!));
  return same ? [first, second] : undefined;
}

export const groupPairs = defineRule({
  id: "factor.groupPairs",
  validity: "valid",
  match(node, context) {
    const pairs = pairsOf(node, context);
    return (
      pairs && { common: sumOf(pairs[0].rest.map((m) => monomialTerm(m))).node }
    );
  },
  rewrite(node, _details, context) {
    const pairs = pairsOf(node, context)!;
    const factored = pairs.map((p) => {
      const binomial = groupedSum(
        p.rest.map((m, i) =>
          monomialTerm(m, { like: [p.terms[i]!.term.node] }),
        ),
      );
      const negative = Q.isNegative(p.gcf.coefficient);
      const magnitude = negative
        ? { ...p.gcf, coefficient: Q.neg(p.gcf.coefficient) }
        : p.gcf;
      const out = factoredOut(magnitude, binomial.node, {
        keepOne: true,
        like: p.terms.map((t) => t.term.node),
      });
      return { out, negative };
    });
    const sum = sumOf(
      factored.map((f) => ({ node: f.out.node, negative: f.negative })),
    );
    return {
      result: sum.node,
      highlights: pairs.map((p, i) => ({
        before: p.terms.map((t) => t.term.path),
        after: [sum.paths[i]!],
      })),
    };
  },
  describe: () => [
    "Group the terms in pairs and factor the GCF out of each pair",
  ],
});

/** The two terms of a sum, each a product ending in the same sum in brackets. */
function sharedBinomial(node: Node, context: RuleContext) {
  if (!isWholeSum(node, context)) return undefined;
  const terms = termsOf(node);
  if (terms.length !== 2) return undefined;
  const parts = terms.map((t) => {
    if (t.node.kind !== "apply" || t.node.operator !== "multiply")
      return undefined;
    const last = t.node.args.at(-1)!;
    if (!isSum(last)) return undefined;
    const rest = t.node.args.slice(0, -1);
    return {
      term: t,
      common: last,
      rest: product(rest, t.node.style?.multiplication),
      commonPath: [...t.path, "args", t.node.args.length - 1] as Path,
    };
  });
  const [a, b] = parts;
  if (!a || !b || !equals(a.common, b.common)) return undefined;
  return { a, b };
}

export const commonBinomial = defineRule({
  id: "factor.commonBinomial",
  validity: "valid",
  match(node, context) {
    const found = sharedBinomial(node, context);
    return found && { common: found.a.common };
  },
  rewrite(node, _details, context) {
    const { a, b } = sharedBinomial(node, context)!;
    const other = groupedSum([
      { node: a.rest, negative: a.term.negative },
      { node: b.rest, negative: b.term.negative },
    ]);
    return {
      result: product([a.common, other.node]),
      highlights: [
        {
          before: [a.commonPath, b.commonPath],
          after: [["args", 0]],
          role: "common",
        },
        { before: [a.term.path, b.term.path], after: [["args", 1]] },
      ],
    };
  },
  describe: ({ common }) => [
    "Factor out the common binomial, ",
    { math: common },
  ],
});

export const grouping = defineRule({
  id: "factor.grouping",
  validity: "valid",
  match(node, context) {
    const pairs = pairsOf(node, context);
    return (
      pairs && { common: sumOf(pairs[0].rest.map((m) => monomialTerm(m))).node }
    );
  },
  rewrite(node, _details, context) {
    const grouped = applyRule(node, groupPairs, { at: [], context });
    const factored = applyRule(grouped.result, commonBinomial, {
      at: [],
      context,
    });
    // Each pair's GCF ends up as a term of the second factor.
    const pairs = pairsOf(node, context)!;
    return {
      result: factored.result,
      highlights: [
        { before: [], after: [["args", 0]], role: "common" },
        ...pairs.map((p, i) => ({
          before: p.terms.map((t) => t.term.path),
          after: [["args", 1, "args", i]],
        })),
      ],
      substeps: [...grouped.steps, ...factored.steps],
    };
  },
  describe: ({ common }) => [
    "Factor by grouping, with common binomial ",
    { math: common },
  ],
});
