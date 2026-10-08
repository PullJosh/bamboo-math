import { grouped, negate, type Node } from "@math-libraries/structs";
import {
  commonCoefficient,
  commonFactors,
  compareMonomials,
  distinctMonomials,
  isWholeSum,
  monomial,
  signedMonomial,
  termsOf,
  type Monomial,
  type Term,
} from "../../polynomial.js";
import * as Q from "../../q.js";
import type { RuleContext } from "../../rule.js";
import type { Path } from "../../trace.js";
import {
  coefficientsIn,
  factorNodes,
  monomialNode,
  monomialTerm,
  product,
  styledRational,
  sumOf,
  type SignedTerm,
} from "../../output.js";

/** A term of a polynomial with its monomial. */
export interface PolyTerm {
  readonly term: Term;
  readonly monomial: Monomial;
}

/**
 * The terms of a whole sum as monomials, in written order, when no two are
 * like terms. Factoring methods recognize patterns from these.
 */
export function polynomialTerms(
  node: Node,
  context: RuleContext,
): PolyTerm[] | undefined {
  if (!isWholeSum(node, context)) return undefined;
  const view = distinctMonomials(node);
  return view?.terms.map((term, i) => ({ term, monomial: view.monomials[i]! }));
}

/**
 * The terms of a whole sum as monomials, in written order, like terms
 * included: grouping works on the terms as written, as after the AC method
 * splits a middle term.
 */
export function writtenTerms(
  node: Node,
  context: RuleContext,
): PolyTerm[] | undefined {
  if (!isWholeSum(node, context)) return undefined;
  return termsOf(node).map((term) => ({
    term,
    monomial: signedMonomial(term),
  }));
}

/** The terms in descending degree, ties alphabetical. */
export const byDegree = (terms: readonly PolyTerm[]): PolyTerm[] =>
  [...terms].sort((a, b) => compareMonomials(a.monomial, b.monomial));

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

/** A sum of monomials, each written like the term it came from. */
export function sumOfMonomials(
  monomials: readonly Monomial[],
  like: readonly (Node | undefined)[] = [],
): { node: Node; paths: Path[] } {
  return sumOf(
    monomials.map((m, i) =>
      monomialTerm(m, { like: like[i] ? [like[i]] : [] }),
    ),
  );
}

/** A binomial or other sum of terms, in round brackets. */
export const groupedSum = (
  terms: readonly SignedTerm[],
): { node: Node; paths: Path[] } => {
  const sum = sumOf(terms);
  return {
    node: sum.node.kind === "apply" ? grouped(sum.node) : sum.node,
    paths: sum.paths,
  };
};

export interface FactoredOut {
  readonly node: Node;
  /** Paths of the GCF's parts in `node`. */
  readonly gcfPaths: Path[];
  /** Path of `inner` in `node`. */
  readonly innerPath: Path;
}

/**
 * `gcf` times `inner`: `3x²(2x + 3)`. A GCF of 1 or -1 is left out or written
 * as a minus sign, unless `keepOne`, as when grouping writes `1(x + 3)`.
 */
export function factoredOut(
  gcf: Monomial,
  inner: Node,
  options: { keepOne?: boolean; like?: readonly Node[] } = {},
): FactoredOut {
  const c = gcf.coefficient;
  const parts = factorNodes(gcf);
  const unit = Q.isOne(Q.absQ(c)) && (!options.keepOne || parts.length > 0);
  const coefficient = unit
    ? []
    : [styledRational(c, (options.like ?? []).flatMap(coefficientsIn))];
  // A GCF of -x is written `-x(…)`, the minus on its first part, so the GCF
  // is one set of factors that a highlight can point at.
  const negativeUnit = unit && Q.isNegative(c) && parts.length > 0;
  const signed = negativeUnit ? [negate(parts[0]!), ...parts.slice(1)] : parts;
  const factors = [...coefficient, ...signed, inner];
  const node = product(factors);
  const paths = factors.map((_, i): Path =>
    factors.length === 1 ? [] : ["args", i],
  );
  const result = {
    node,
    gcfPaths: paths.slice(0, -1),
    innerPath: paths.at(-1)!,
  };
  if (!unit || !Q.isNegative(c) || negativeUnit) return result;
  return {
    node: negate(node),
    gcfPaths: result.gcfPaths.map((p) => ["args", 0, ...p]),
    innerPath: ["args", 0, ...result.innerPath],
  };
}

/** A monomial node, for details and descriptions. */
export const nodeOf = (m: Monomial): Node => monomialNode(m);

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

/** The settings factoring rules read, with their defaults. */
export function factorSettings(context: RuleContext) {
  return {
    negativeGcf: context.settings?.negativeGcf ?? true,
    rationalGcf: context.settings?.rationalGcf ?? true,
  };
}
