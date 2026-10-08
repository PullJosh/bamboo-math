import type { Node } from "@math-libraries/structs";
import { applyRule } from "../../engine.js";
import {
  likeKey,
  monomial,
  multiplyMonomials,
  rootOf,
  type Monomial,
} from "../../polynomial.js";
import * as Q from "../../q.js";
import type { RuleContext } from "../../rule.js";
import { defineRule } from "../../rule.js";
import { monomialTerm, product, styledRational, sumOf } from "../../output.js";
import type { Path } from "../../trace.js";
import { grouping } from "./grouping.js";
import {
  byDegree,
  groupedSum,
  integerPair,
  polynomialTerms,
  type PolyTerm,
} from "./shared.js";

// Trinomials `ax² + bx + c` over the integers. With a = 1, find two numbers
// that multiply to c and add to b. The AC method works for any a: split the
// middle term using two numbers that multiply to ac and add to b, then factor
// by grouping. "x" may be any monomial, so `x² + 5xy + 6y²` and `x⁴ + 5x² + 6`
// are trinomials too.

interface Quadratic {
  readonly a: bigint;
  readonly b: bigint;
  readonly c: bigint;
  /** The trinomial is `aP² + bPQ + cQ²`. */
  readonly p: Monomial;
  readonly q: Monomial;
  /** The terms in descending degree. */
  readonly terms: readonly [PolyTerm, PolyTerm, PolyTerm];
}

function quadraticOf(node: Node, context: RuleContext): Quadratic | undefined {
  const all = polynomialTerms(node, context);
  if (all?.length !== 3) return undefined;
  const terms = byDegree(all) as [PolyTerm, PolyTerm, PolyTerm];
  const [first, middle, last] = terms.map((t) => t.monomial) as [
    Monomial,
    Monomial,
    Monomial,
  ];
  if (![first, middle, last].every((m) => Q.isInteger(m.coefficient)))
    return undefined;
  const p = rootOf(monomial(Q.ONE, first.factors), 2);
  const q = rootOf(monomial(Q.ONE, last.factors), 2);
  if (!p || !q || p.factors.length === 0) return undefined;
  if (likeKey(multiplyMonomials(p, q)) !== likeKey(middle)) return undefined;
  return {
    a: first.coefficient.n,
    b: middle.coefficient.n,
    c: last.coefficient.n,
    p,
    q,
    terms,
  };
}

const coefficient = (value: bigint) => styledRational(Q.q(value));
const times = (value: bigint, m: Monomial): Monomial =>
  monomial(Q.mul(Q.q(value), m.coefficient), m.factors);

function trinomialOf(node: Node, context: RuleContext) {
  const quadratic = quadraticOf(node, context);
  if (!quadratic || quadratic.a !== 1n) return undefined;
  const pair = integerPair(quadratic.c, quadratic.b);
  return pair && { ...quadratic, pair };
}

export const trinomial = defineRule({
  id: "factor.trinomial",
  validity: "valid",
  match(node, context) {
    const found = trinomialOf(node, context);
    return (
      found && {
        b: coefficient(found.b),
        c: coefficient(found.c),
        r: coefficient(found.pair[0]),
        s: coefficient(found.pair[1]),
      }
    );
  },
  rewrite(node, _details, context) {
    const { p, q, pair, terms } = trinomialOf(node, context)!;
    const factors = pair.map((r) =>
      groupedSum([
        monomialTerm(p, { like: [terms[0].term.node] }),
        monomialTerm(times(r, q)),
      ]),
    );
    const at = (i: number, path: Path): Path => ["args", i, ...path];
    return {
      result: product(factors.map((f) => f.node)),
      highlights: [
        {
          before: [terms[0].term.path],
          after: factors.map((f, i) => at(i, f.paths[0]!)),
        },
        {
          before: [terms[2].term.path],
          after: factors.map((f, i) => at(i, f.paths[1]!)),
          role: "c",
        },
      ],
    };
  },
  describe: ({ b, c, r, s }) => [
    "Find two numbers that multiply to ",
    { math: c },
    " and add to ",
    { math: b },
    ": ",
    { math: r },
    " and ",
    { math: s },
  ],
});

function splitOf(node: Node, context: RuleContext) {
  const quadratic = quadraticOf(node, context);
  if (!quadratic) return undefined;
  const ac = quadratic.a * quadratic.c;
  const pair = integerPair(ac, quadratic.b);
  if (!pair) return undefined;
  // Smaller magnitude first: `2x² - x - 6x + 3`.
  const abs = (v: bigint) => (v < 0n ? -v : v);
  const [m, n] = abs(pair[0]) <= abs(pair[1]) ? pair : [pair[1], pair[0]];
  return { ...quadratic, ac, split: [m, n] as const };
}

export const splitMiddle = defineRule({
  id: "factor.splitMiddle",
  validity: "valid",
  match(node, context) {
    const found = splitOf(node, context);
    return (
      found && {
        a: coefficient(found.a),
        b: coefficient(found.b),
        c: coefficient(found.c),
        ac: coefficient(found.ac),
        m: coefficient(found.split[0]),
        n: coefficient(found.split[1]),
      }
    );
  },
  rewrite(node, _details, context) {
    const { p, q, split, terms } = splitOf(node, context)!;
    const pq = multiplyMonomials(p, q);
    const [first, middle, last] = terms;
    const sum = sumOf([
      first.term,
      monomialTerm(times(split[0], pq), { like: [middle.term.node] }),
      monomialTerm(times(split[1], pq), { like: [middle.term.node] }),
      last.term,
    ]);
    return {
      result: sum.node,
      highlights: [
        {
          before: [middle.term.path],
          after: [sum.paths[1]!, sum.paths[2]!],
          role: "b",
        },
        { before: [first.term.path], after: [sum.paths[0]!] },
        { before: [last.term.path], after: [sum.paths[3]!] },
      ],
    };
  },
  describe: ({ ac, b, m, n }) => [
    "Find two numbers that multiply to ac = ",
    { math: ac },
    " and add to b = ",
    { math: b },
    ": ",
    { math: m },
    " and ",
    { math: n },
    ". Split the middle term into two terms with these coefficients",
  ],
});

export const ac = defineRule({
  id: "factor.ac",
  validity: "valid",
  match(node, context) {
    const found = splitOf(node, context);
    if (!found) return undefined;
    const split = splitMiddle.rewrite(
      node,
      splitMiddle.match(node, context)!,
      context,
    );
    if (grouping.match(split.result, {}) === undefined) return undefined;
    return {
      a: coefficient(found.a),
      b: coefficient(found.b),
      c: coefficient(found.c),
    };
  },
  rewrite(node, _details, context) {
    const split = applyRule(node, splitMiddle, { at: [], context });
    const grouped = applyRule(split.result, grouping, { at: [], context });
    const step = grouped.steps[0]!;
    return {
      result: grouped.result,
      substeps: [...split.steps, ...(step.substeps ?? [step])],
    };
  },
  describe: ({ a, b, c }) => [
    "Factor by the AC method, with a = ",
    { math: a },
    ", b = ",
    { math: b },
    ", and c = ",
    { math: c },
  ],
});
