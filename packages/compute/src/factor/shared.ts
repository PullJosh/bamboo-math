import type { Node } from "@math-libraries/structs";
import {
  coefficientsIn,
  factorNodes,
  negated,
  product,
  styledRational,
} from "../output.js";
import {
  commonCoefficient,
  commonFactors,
  compareMonomials,
  isSum,
  likeKey,
  monomial,
  signedMonomial,
  termsOf,
  type Monomial,
  type Term,
} from "../polynomial.js";
import * as Q from "../q.js";

/**
 * AI-GENERATED DESCRIPTION: Choices about how a greatest common factor is
 * taken out, passed to every {@link FactoringMethod}. The built-in methods
 * that take out a common factor read them, and a custom method may ignore
 * them.
 */
export interface FactoringSettings {
  /**
   * AI-GENERATED DESCRIPTION: Whether a polynomial whose first term is
   * negative has the minus taken out with the common factor, so
   * `−2x − 4 → −2(x + 2)` rather than `2(−x − 2)`. "First" is the first term
   * as written.
   *
   * @defaultValue `true`
   */
  readonly negativeGcf?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Whether a common factor can be a fraction when
   * the coefficients are. It is the greatest common divisor of the
   * numerators over the least common multiple of the denominators, so
   * `½x + ¼ → ¼(2x + 1)`. When false, coefficients that aren't all whole
   * numbers have no common numeric factor.
   *
   * @defaultValue `true`
   */
  readonly rationalGcf?: boolean;
}

/**
 * AI-GENERATED DESCRIPTION: One way to factor a polynomial, such as taking
 * out the greatest common factor or factoring a trinomial. It returns the
 * factored form of `polynomial`, or `undefined` when it doesn't apply.
 *
 * {@link factor} tries its methods in order on each sum and stops at the
 * first that applies, then factors each sum in that result the same way. A
 * method only needs to take one step: it doesn't need to factor its own
 * factors. Pass custom methods to {@link factor} in
 * {@link FactorOptions.methods}, alongside {@link factoringMethods} or in
 * place of them.
 *
 * @param polynomial - A sum. A method may be called with any sum, including
 *   ones that aren't polynomials, and returns `undefined` for what it doesn't
 *   recognize.
 */
export type FactoringMethod = (
  polynomial: Node,
  settings: FactoringSettings,
) => Node | undefined;

/** A term of a polynomial with its monomial. */
export interface PolyTerm {
  readonly term: Term;
  readonly monomial: Monomial;
}

/**
 * The terms of a sum as monomials, in written order, like terms included:
 * grouping works on the terms as written.
 */
export function writtenTerms(node: Node): PolyTerm[] | undefined {
  if (!isSum(node)) return undefined;
  return termsOf(node).map((term) => ({
    term,
    monomial: signedMonomial(term),
  }));
}

/**
 * The terms of a sum as monomials, in written order, when no two are like
 * terms and none is zero. Most methods recognize patterns from these.
 */
export function polynomialTerms(node: Node): PolyTerm[] | undefined {
  const terms = writtenTerms(node);
  if (!terms) return undefined;
  const keys = new Set(terms.map((t) => likeKey(t.monomial)));
  if (keys.size !== terms.length) return undefined;
  if (terms.some((t) => Q.isZero(t.monomial.coefficient))) return undefined;
  return terms;
}

/** The terms in descending degree, ties alphabetical. */
export const byDegree = (terms: readonly PolyTerm[]): PolyTerm[] =>
  [...terms].sort((a, b) => compareMonomials(a.monomial, b.monomial));

/** How the greatest common factor of some terms is chosen. */
export interface GcfOptions {
  /** Make the GCF negative when the first term is. */
  readonly negative: boolean;
  readonly rational: boolean;
}

/** The greatest common factor of some monomials. */
export function gcfOf(
  monomials: readonly Monomial[],
  options: GcfOptions,
): Monomial {
  let coefficient = commonCoefficient(
    monomials.map((m) => m.coefficient),
    options.rational,
  );
  if (options.negative && Q.isNegative(monomials[0]!.coefficient)) {
    coefficient = Q.neg(coefficient);
  }
  return monomial(coefficient, commonFactors(monomials));
}

export const isTrivial = (m: Monomial): boolean =>
  Q.isOne(m.coefficient) && m.factors.length === 0;

/** Divides `m` by `d`, which must divide it. */
export function quotient(m: Monomial, d: Monomial): Monomial {
  const factors = m.factors.flatMap((f) => {
    const exponent =
      f.exponent - (d.factors.find((g) => g.key === f.key)?.exponent ?? 0);
    return exponent > 0 ? [{ ...f, exponent }] : [];
  });
  return monomial(Q.div(m.coefficient, d.coefficient), factors);
}

/**
 * `gcf` times `inner`: `3x²(2x + 3)`. A GCF of 1 is left out, and a negative
 * one is written with a leading minus: `-2x(x + 2)`, `-(x + 2)`.
 */
export function factoredOut(
  gcf: Monomial,
  inner: Node,
  like: readonly Node[],
): Node {
  const magnitude = Q.absQ(gcf.coefficient);
  const coefficient = Q.isOne(magnitude)
    ? []
    : [styledRational(magnitude, like.flatMap(coefficientsIn))];
  const node = product([...coefficient, ...factorNodes(gcf), inner]);
  return Q.isNegative(gcf.coefficient) ? negated(node) : node;
}

/**
 * The integers `[r, s]` with `r ≤ s`, `r·s = product` and `r + s = sum`, if
 * there are any. They are the roots of `t² - sum·t + product`, so they exist
 * exactly when its discriminant is a perfect square. This takes the same time
 * however large the numbers are, unlike searching for factors of `product`.
 */
export function integerPair(
  productValue: bigint,
  sumValue: bigint,
): [bigint, bigint] | undefined {
  if (productValue === 0n) return undefined;
  const discriminant = sumValue * sumValue - 4n * productValue;
  const root = Q.root(Q.q(discriminant), 2);
  if (!root || !Q.isInteger(root)) return undefined;
  const [r, s] = [sumValue - root.n, sumValue + root.n];
  if (r % 2n !== 0n) return undefined;
  return [r / 2n, s / 2n];
}
