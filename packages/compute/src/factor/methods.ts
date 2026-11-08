import { integer, power, type Node } from "@math-libraries/structs";
import { groupedSum, monomialTerm, product } from "../output.js";
import {
  likeKey,
  monomial,
  multiplyMonomials,
  powerOf,
  rootOf,
  sameMonomial,
  scale,
  type Monomial,
} from "../polynomial.js";
import * as Q from "../q.js";
import {
  byDegree,
  factoredOut,
  gcfOf,
  integerPair,
  isTrivial,
  polynomialTerms,
  quotient,
  writtenTerms,
  type FactoringMethod,
  type FactoringSettings,
  type PolyTerm,
} from "./shared.js";

// The built-in factoring methods. Each factors one polynomial, at the root of
// the node it is given, and returns undefined when it doesn't apply.

/** Write a monomial like the term it came from. */
const like = (t: PolyTerm) => ({ like: [t.term.node] });

/** Factors out the greatest common factor: `6x³ + 9x² → 3x²(2x + 3)`. */
export function factorGcf(
  polynomial: Node,
  settings: FactoringSettings = {},
): Node | undefined {
  const terms = polynomialTerms(polynomial);
  if (!terms) return undefined;
  const common = gcfOf(
    terms.map((t) => t.monomial),
    {
      negative: settings.negativeGcf ?? true,
      rational: settings.rationalGcf ?? true,
    },
  );
  if (isTrivial(common)) return undefined;
  const inner = groupedSum(
    terms.map((t) => monomialTerm(quotient(t.monomial, common), like(t))),
  );
  return factoredOut(
    common,
    inner,
    terms.map((t) => t.term.node),
  );
}

/** `x² - 9 → (x - 3)(x + 3)` */
export function factorDifferenceOfSquares(polynomial: Node): Node | undefined {
  const terms = polynomialTerms(polynomial);
  if (terms?.length !== 2) return undefined;
  const positive = terms.find((t) => !Q.isNegative(t.monomial.coefficient));
  const negative = terms.find((t) => Q.isNegative(t.monomial.coefficient));
  if (!positive || !negative) return undefined;
  const a = rootOf(positive.monomial, 2);
  const b = rootOf(scale(negative.monomial, Q.q(-1n)), 2);
  if (!a || !b) return undefined;
  const [ta, tb] = [
    monomialTerm(a, like(positive)),
    monomialTerm(b, like(negative)),
  ];
  return product([
    groupedSum([ta, { ...tb, negative: true }]),
    groupedSum([ta, tb]),
  ]);
}

/** `x² + 6x + 9 → (x + 3)²` */
export function factorPerfectSquare(polynomial: Node): Node | undefined {
  const terms = polynomialTerms(polynomial);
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
      const twoAb = scale(multiplyMonomials(a, b), Q.q(2n));
      const minus = sameMonomial(middle.monomial, scale(twoAb, Q.q(-1n)));
      if (!minus && !sameMonomial(middle.monomial, twoAb)) continue;
      const base = groupedSum([
        monomialTerm(a, like(first)),
        { ...monomialTerm(b, like(last)), negative: minus },
      ]);
      return power(base, integer(2));
    }
  }
  return undefined;
}

/** `a³ ± b³`: the sum or difference of cubes, if `difference` matches. */
function cubes(polynomial: Node, difference: boolean): Node | undefined {
  const terms = polynomialTerms(polynomial);
  if (terms?.length !== 2) return undefined;
  const [first, last] = byDegree(terms) as [PolyTerm, PolyTerm];
  if (Q.isNegative(first.monomial.coefficient)) return undefined;
  if (Q.isNegative(last.monomial.coefficient) !== difference) return undefined;
  const a = rootOf(first.monomial, 3);
  const b = rootOf(
    difference ? scale(last.monomial, Q.q(-1n)) : last.monomial,
    3,
  );
  if (!a || !b) return undefined;
  return product([
    groupedSum([
      monomialTerm(a, like(first)),
      { ...monomialTerm(b, like(last)), negative: difference },
    ]),
    groupedSum([
      monomialTerm(powerOf(a, 2), like(first)),
      { ...monomialTerm(multiplyMonomials(a, b)), negative: !difference },
      monomialTerm(powerOf(b, 2), like(last)),
    ]),
  ]);
}

/** `x³ + 8 → (x + 2)(x² - 2x + 4)` */
export const factorSumOfCubes = (polynomial: Node): Node | undefined =>
  cubes(polynomial, false);

/** `x³ - 8 → (x - 2)(x² + 2x + 4)` */
export const factorDifferenceOfCubes = (polynomial: Node): Node | undefined =>
  cubes(polynomial, true);

// Trinomials `ax² + bx + c` over the integers, where "x" may be any monomial,
// so `x² + 5xy + 6y²` and `x⁴ + 5x² + 6` are trinomials too.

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

function quadraticOf(polynomial: Node): Quadratic | undefined {
  const all = polynomialTerms(polynomial);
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

const times = (value: bigint, m: Monomial): Monomial =>
  monomial(Q.mul(Q.q(value), m.coefficient), m.factors);

/**
 * `x² + 5x + 6 → (x + 2)(x + 3)` and `2x² - 7x + 3 → (x - 3)(2x - 1)`. With
 * two numbers m ≤ n that multiply to ac and add to b,
 * `ax² + bx + c = (ax + m)(ax + n) / a`, and a divides out between the two
 * factors: gcd(a, m) from the first and the rest of a from the second.
 */
export function factorTrinomial(polynomial: Node): Node | undefined {
  const quadratic = quadraticOf(polynomial);
  if (!quadratic) return undefined;
  const { a, b, c, p, q, terms } = quadratic;
  const pair = integerPair(a * c, b);
  if (!pair) return undefined;
  const g = Q.gcd(a, pair[0]);
  // The first factor's leading coefficient is positive; the sign of a goes
  // to the second.
  const first = a < 0n ? -g : g;
  return product(
    [first, a / first].map((d, i) =>
      groupedSum([
        monomialTerm(times(a / d, p), like(terms[0])),
        monomialTerm(times(pair[i]! / d, q)),
      ]),
    ),
  );
}

/**
 * `x³ + 2x² + 3x + 6 → (x + 2)(x² + 3)`: the first two terms and the last two,
 * as written, each have their GCF factored out, leaving the same binomial.
 */
export function factorByGrouping(
  polynomial: Node,
  settings: FactoringSettings = {},
): Node | undefined {
  const terms = writtenTerms(polynomial);
  if (terms?.length !== 4) return undefined;
  if (terms.some((t) => Q.isZero(t.monomial.coefficient))) return undefined;
  const pairs = [terms.slice(0, 2), terms.slice(2)].map((pair) => {
    // Each pair takes the sign of its first term, so the binomials can match.
    const gcf = gcfOf(
      pair.map((t) => t.monomial),
      { negative: true, rational: settings.rationalGcf ?? true },
    );
    const rest = pair.map((t) => quotient(t.monomial, gcf));
    return { pair, gcf, rest };
  }) as [
    { pair: PolyTerm[]; gcf: Monomial; rest: Monomial[] },
    { pair: PolyTerm[]; gcf: Monomial; rest: Monomial[] },
  ];
  const [first, second] = pairs;
  if (!first.rest.every((m, i) => sameMonomial(m, second.rest[i]!))) {
    return undefined;
  }
  const binomial = groupedSum(
    first.rest.map((m, i) => monomialTerm(m, like(first.pair[i]!))),
  );
  const gcfs = groupedSum(
    pairs.map((p) =>
      monomialTerm(p.gcf, { like: p.pair.map((t) => t.term.node) }),
    ),
  );
  return product([binomial, gcfs]);
}

/** The built-in factoring methods in textbook order: the greatest common factor first, then two-term patterns, then trinomials, then grouping. */
export const factoringMethods: readonly FactoringMethod[] = [
  factorGcf,
  factorDifferenceOfSquares,
  factorSumOfCubes,
  factorDifferenceOfCubes,
  factorPerfectSquare,
  factorTrinomial,
  factorByGrouping,
];
