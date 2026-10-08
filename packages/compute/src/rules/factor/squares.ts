import { integer, power, type Node } from "@math-libraries/structs";
import {
  multiplyMonomials,
  rootOf,
  sameMonomial,
  scale,
  type Monomial,
} from "../../polynomial.js";
import * as Q from "../../q.js";
import type { RuleContext } from "../../rule.js";
import { defineRule } from "../../rule.js";
import { monomialTerm, product } from "../../output.js";
import {
  byDegree,
  groupedSum,
  nodeOf,
  polynomialTerms,
  type PolyTerm,
} from "./shared.js";
import type { Path } from "../../trace.js";

// Difference of squares, `a² - b² → (a - b)(a + b)`, and perfect-square
// trinomials, `a² ± 2ab + b² → (a ± b)²`.

const at = (prefix: Path, path: Path): Path => [...prefix, ...path];

function differenceOf(node: Node, context: RuleContext) {
  const terms = polynomialTerms(node, context);
  if (terms?.length !== 2) return undefined;
  const positive = terms.find((t) => !Q.isNegative(t.monomial.coefficient));
  const negative = terms.find((t) => Q.isNegative(t.monomial.coefficient));
  if (!positive || !negative) return undefined;
  const a = rootOf(positive.monomial, 2);
  const b = rootOf(scale(negative.monomial, Q.q(-1n)), 2);
  return a && b ? { a, b, positive, negative } : undefined;
}

export const differenceOfSquares = defineRule({
  id: "factor.differenceOfSquares",
  validity: "valid",
  match(node, context) {
    const found = differenceOf(node, context);
    return found && { a: nodeOf(found.a), b: nodeOf(found.b) };
  },
  rewrite(node, _details, context) {
    const { a, b, positive, negative } = differenceOf(node, context)!;
    const like = (t: PolyTerm) => ({ like: [t.term.node] });
    const minus = groupedSum([
      monomialTerm(a, like(positive)),
      { ...monomialTerm(b, like(negative)), negative: true },
    ]);
    const plus = groupedSum([
      monomialTerm(a, like(positive)),
      monomialTerm(b, like(negative)),
    ]);
    return {
      result: product([minus.node, plus.node]),
      highlights: [
        {
          before: [positive.term.path],
          after: [
            at(["args", 0], minus.paths[0]!),
            at(["args", 1], plus.paths[0]!),
          ],
          role: "a",
        },
        {
          before: [negative.term.path],
          after: [
            at(["args", 0], minus.paths[1]!),
            at(["args", 1], plus.paths[1]!),
          ],
          role: "b",
        },
      ],
    };
  },
  describe: ({ a, b }) => [
    "Factor the difference of squares with a = ",
    { math: a },
    " and b = ",
    { math: b },
    ": a² − b² = (a − b)(a + b)",
  ],
});

function perfectSquareOf(node: Node, context: RuleContext) {
  const terms = polynomialTerms(node, context);
  if (terms?.length !== 3) return undefined;
  const sorted = byDegree(terms);
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 3; j++) {
      const [first, last] = [sorted[i]!, sorted[j]!];
      const middle = sorted[3 - i - j]!;
      if (
        Q.isNegative(first.monomial.coefficient) ||
        Q.isNegative(last.monomial.coefficient)
      )
        continue;
      const a = rootOf(first.monomial, 2);
      const b = rootOf(last.monomial, 2);
      if (!a || !b) continue;
      const twoAb: Monomial = scale(multiplyMonomials(a, b), Q.q(2n));
      const minus = sameMonomial(middle.monomial, scale(twoAb, Q.q(-1n)));
      if (minus || sameMonomial(middle.monomial, twoAb)) {
        return { a, b, minus, first, middle, last };
      }
    }
  }
  return undefined;
}

export const perfectSquare = defineRule({
  id: "factor.perfectSquare",
  validity: "valid",
  match(node, context) {
    const found = perfectSquareOf(node, context);
    return (
      found && {
        a: nodeOf(found.a),
        b: nodeOf(found.b),
        sign: found.minus ? ("minus" as const) : ("plus" as const),
      }
    );
  },
  rewrite(node, _details, context) {
    const { a, b, minus, first, last } = perfectSquareOf(node, context)!;
    const base = groupedSum([
      monomialTerm(a, { like: [first.term.node] }),
      { ...monomialTerm(b, { like: [last.term.node] }), negative: minus },
    ]);
    return {
      result: power(base.node, integer(2)),
      highlights: [
        {
          before: [first.term.path],
          after: [at(["args", 0], base.paths[0]!)],
          role: "a",
        },
        {
          before: [last.term.path],
          after: [at(["args", 0], base.paths[1]!)],
          role: "b",
        },
      ],
    };
  },
  describe: ({ a, b, sign }) => [
    "Factor the perfect-square trinomial with a = ",
    { math: a },
    " and b = ",
    { math: b },
    sign === "plus"
      ? ": a² + 2ab + b² = (a + b)²"
      : ": a² − 2ab + b² = (a − b)²",
  ],
});
