import type { Node } from "@math-libraries/structs";
import { multiplyMonomials, powerOf, rootOf, scale } from "../../polynomial.js";
import * as Q from "../../q.js";
import type { RuleContext } from "../../rule.js";
import { defineRule } from "../../rule.js";
import { monomialTerm, product } from "../../output.js";
import type { Path } from "../../trace.js";
import { byDegree, groupedSum, nodeOf, polynomialTerms } from "./shared.js";

// Sums and differences of cubes:
// `a³ + b³ → (a + b)(a² - ab + b²)` and `a³ - b³ → (a - b)(a² + ab + b²)`.

function cubesOf(node: Node, context: RuleContext, difference: boolean) {
  const terms = polynomialTerms(node, context);
  if (terms?.length !== 2) return undefined;
  const [first, last] = byDegree(terms);
  if (Q.isNegative(first!.monomial.coefficient)) return undefined;
  if (Q.isNegative(last!.monomial.coefficient) !== difference) return undefined;
  const a = rootOf(first!.monomial, 3);
  const b = rootOf(
    difference ? scale(last!.monomial, Q.q(-1n)) : last!.monomial,
    3,
  );
  return a && b ? { a, b, first: first!, last: last! } : undefined;
}

const at = (prefix: Path, path: Path): Path => [...prefix, ...path];

function cubeRule<Id extends string>(
  id: Id,
  difference: boolean,
  formula: string,
) {
  return defineRule({
    id,
    validity: "valid",
    match(node, context) {
      const found = cubesOf(node, context, difference);
      return found && { a: nodeOf(found.a), b: nodeOf(found.b) };
    },
    rewrite(node, _details, context) {
      const { a, b, first, last } = cubesOf(node, context, difference)!;
      const likeA = { like: [first.term.node] };
      const likeB = { like: [last.term.node] };
      const binomial = groupedSum([
        monomialTerm(a, likeA),
        { ...monomialTerm(b, likeB), negative: difference },
      ]);
      const ab = monomialTerm(multiplyMonomials(a, b));
      const trinomial = groupedSum([
        monomialTerm(powerOf(a, 2), likeA),
        { ...ab, negative: !difference },
        monomialTerm(powerOf(b, 2), likeB),
      ]);
      return {
        result: product([binomial.node, trinomial.node]),
        highlights: [
          {
            before: [first.term.path],
            after: [
              at(["args", 0], binomial.paths[0]!),
              at(["args", 1], trinomial.paths[0]!),
            ],
            role: "a",
          },
          {
            before: [last.term.path],
            after: [
              at(["args", 0], binomial.paths[1]!),
              at(["args", 1], trinomial.paths[2]!),
            ],
            role: "b",
          },
        ],
      };
    },
    describe: ({ a, b }) => [
      `Factor the ${difference ? "difference" : "sum"} of cubes with a = `,
      { math: a },
      " and b = ",
      { math: b },
      `: ${formula}`,
    ],
  });
}

export const sumOfCubes = cubeRule(
  "factor.sumOfCubes",
  false,
  "a³ + b³ = (a + b)(a² − ab + b²)",
);
export const differenceOfCubes = cubeRule(
  "factor.differenceOfCubes",
  true,
  "a³ − b³ = (a − b)(a² + ab + b²)",
);
