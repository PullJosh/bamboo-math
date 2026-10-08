import {
  toDebugString,
  type Apply,
  type Node,
  type Rational,
} from "@math-libraries/structs";
import * as Q from "./q.js";
import type { RuleContext } from "./rule.js";
import type { Path } from "./trace.js";

// The polynomial view: monomials read off nodes, used only to recognize
// patterns and choose factors. It never produces output nodes; rules build
// those from the tree (see `output.ts`). Not exported from the package.

export const isSum = (node: Node): node is Apply =>
  node.kind === "apply" &&
  (node.operator === "add" || node.operator === "subtract");

export const isRational = (node: Node): node is Rational =>
  node.kind === "rational";

/** A term of a sum: its node, whether it is subtracted, and its path. */
export interface Term {
  readonly node: Node;
  readonly negative: boolean;
  readonly path: Path;
}

/**
 * The terms of a sum, reading through `add` and `subtract` that aren't
 * written in grouping brackets. A node that isn't a sum is its own one term.
 */
export function termsOf(node: Node): Term[] {
  const walk = (
    n: Node,
    negative: boolean,
    path: Path,
    top: boolean,
  ): Term[] => {
    if (isSum(n) && (top || !n.style?.grouped)) {
      return n.args.flatMap((arg, i) =>
        walk(
          arg,
          n.operator === "subtract" && i === 1 ? !negative : negative,
          [...path, "args", i],
          false,
        ),
      );
    }
    return [{ node: n, negative, path }];
  };
  return walk(node, false, [], true);
}

/**
 * Whether `node` is a whole sum, not one piece of a longer one: `x + 2` in
 * `x + 2 - 3` is a piece. Sum rules match only whole sums, so a pass rewrites
 * each sum once.
 */
export function isWholeSum(node: Node, context: RuleContext): node is Apply {
  if (!isSum(node)) return false;
  return (
    node.style?.grouped !== undefined ||
    !context.parent ||
    !isSum(context.parent)
  );
}

/** A base in a monomial: a symbol, or an opaque atom such as `sin x`. */
export interface Factor {
  readonly base: Node;
  readonly exponent: number;
  /** Identity of the base, ignoring style. */
  readonly key: string;
  /** Whether the base is a symbol rather than an opaque atom. */
  readonly symbol: boolean;
}

/** A coefficient times powers of bases, kept sorted by base. */
export interface Monomial {
  readonly coefficient: Q.Q;
  readonly factors: readonly Factor[];
}

const withoutStyle = (node: Node): unknown =>
  JSON.parse(
    JSON.stringify(node, (key, value: unknown) =>
      key === "style" ? undefined : value,
    ),
  );

export const keyOf = (node: Node): string => JSON.stringify(withoutStyle(node));

/** Symbols first, alphabetically, then atoms. */
function compareBases(a: Factor, b: Factor): number {
  if (a.symbol !== b.symbol) return a.symbol ? -1 : 1;
  const [x, y] = [toDebugString(a.base), toDebugString(b.base)];
  return x < y ? -1 : x > y ? 1 : a.key < b.key ? -1 : a.key > b.key ? 1 : 0;
}

export function monomial(
  coefficient: Q.Q,
  factors: readonly Factor[] = [],
): Monomial {
  const merged = new Map<string, Factor>();
  for (const f of factors) {
    const existing = merged.get(f.key);
    const exponent = (existing?.exponent ?? 0) + f.exponent;
    merged.set(f.key, { ...f, exponent });
  }
  const sorted = [...merged.values()]
    .filter((f) => f.exponent !== 0)
    .sort(compareBases);
  return { coefficient, factors: Q.isZero(coefficient) ? [] : sorted };
}

const atom = (node: Node): Monomial =>
  monomial(Q.ONE, [
    { base: node, exponent: 1, key: keyOf(node), symbol: false },
  ]);

export const multiplyMonomials = (a: Monomial, b: Monomial): Monomial =>
  monomial(Q.mul(a.coefficient, b.coefficient), [...a.factors, ...b.factors]);

export const powerOf = (m: Monomial, e: number): Monomial =>
  monomial(
    Q.pow(m.coefficient, e),
    m.factors.map((f) => ({ ...f, exponent: f.exponent * e })),
  );

export const scale = (m: Monomial, c: Q.Q): Monomial =>
  monomial(Q.mul(m.coefficient, c), m.factors);

/** A small non-negative integer exponent, if `node` is one. */
export function smallExponent(node: Node): number | undefined {
  if (!isRational(node)) return undefined;
  const value = Q.qOf(node);
  if (!Q.isInteger(value) || value.n < 0n || value.n > 64n) return undefined;
  return Number(value.n);
}

/**
 * `node` read as a monomial. Anything that isn't a product, power, or quotient
 * of numbers and symbols becomes an opaque atom, so `3 sin x` is 3 times the
 * atom `sin x` and `2(x + 1)` is 2 times the atom `x + 1`.
 */
export function monomialOf(node: Node): Monomial {
  switch (node.kind) {
    case "rational":
      return monomial(Q.qOf(node));
    case "symbol":
      return monomial(Q.ONE, [
        { base: node, exponent: 1, key: keyOf(node), symbol: true },
      ]);
    case "apply": {
      const [a, b] = node.args;
      switch (node.operator) {
        case "negate":
          return scale(monomialOf(a!), Q.q(-1n));
        case "multiply":
          return node.args
            .map(monomialOf)
            .reduce(multiplyMonomials, monomial(Q.ONE));
        case "power": {
          const e = smallExponent(b!);
          if (e === undefined) return atom(node);
          const base = monomialOf(a!);
          // 0^0 stays an atom rather than becoming 1.
          if (e === 0 && Q.isZero(base.coefficient)) return atom(node);
          return powerOf(base, e);
        }
        case "divide":
          if (isRational(b!) && !Q.isZero(Q.qOf(b))) {
            return scale(monomialOf(a!), Q.div(Q.ONE, Q.qOf(b)));
          }
          return atom(node);
        default:
          return atom(node);
      }
    }
    default:
      return atom(node);
  }
}

/** The monomial of a term, with its sign. */
export const signedMonomial = (term: Term): Monomial => {
  const m = monomialOf(term.node);
  return term.negative ? scale(m, Q.q(-1n)) : m;
};

/** Identity of a monomial's bases and exponents, ignoring its coefficient. */
export const likeKey = (m: Monomial): string =>
  m.factors.map((f) => `${f.key}^${f.exponent}`).join("*");

export const degree = (m: Monomial): number =>
  m.factors.reduce((sum, f) => sum + f.exponent, 0);

/**
 * Descending degree, with ties in alphabetical order: `x²`, `xy`, `y²`, `x`,
 * then constants. Negative when `a` comes first.
 */
export function compareMonomials(a: Monomial, b: Monomial): number {
  const byDegree = degree(b) - degree(a);
  if (byDegree !== 0) return byDegree;
  const bases = [...a.factors, ...b.factors].sort(compareBases);
  for (const base of bases) {
    const ea = a.factors.find((f) => f.key === base.key)?.exponent ?? 0;
    const eb = b.factors.find((f) => f.key === base.key)?.exponent ?? 0;
    if (ea !== eb) return eb - ea;
  }
  return 0;
}

/** The terms of a whole sum as monomials, if no two are like terms. */
export function distinctMonomials(
  node: Node,
): { terms: Term[]; monomials: Monomial[] } | undefined {
  const terms = termsOf(node);
  const monomials = terms.map(signedMonomial);
  const keys = new Set(monomials.map(likeKey));
  if (keys.size !== monomials.length) return undefined;
  if (monomials.some((m) => Q.isZero(m.coefficient))) return undefined;
  return { terms, monomials };
}

/** `a / b`, if every base of `b` divides `a`. */
export function divideMonomials(
  a: Monomial,
  b: Monomial,
): Monomial | undefined {
  const factors: Factor[] = [...a.factors];
  for (const f of b.factors) {
    const i = factors.findIndex((g) => g.key === f.key);
    if (i < 0 || factors[i]!.exponent < f.exponent) return undefined;
    factors[i] = {
      ...factors[i]!,
      exponent: factors[i]!.exponent - f.exponent,
    };
  }
  return monomial(Q.div(a.coefficient, b.coefficient), factors);
}

/** The square, cube, or other root of a monomial, if it has an exact one. */
export function rootOf(m: Monomial, k: number): Monomial | undefined {
  const c = Q.root(m.coefficient, k);
  if (!c || m.factors.some((f) => f.exponent % k !== 0)) return undefined;
  return monomial(
    c,
    m.factors.map((f) => ({ ...f, exponent: f.exponent / k })),
  );
}

export const sameMonomial = (a: Monomial, b: Monomial): boolean =>
  likeKey(a) === likeKey(b) && Q.eqQ(a.coefficient, b.coefficient);

/** The greatest common factor of the variable parts: each base to its least power. */
export function commonFactors(monomials: readonly Monomial[]): Factor[] {
  const [first, ...rest] = monomials;
  if (!first) return [];
  return first.factors.flatMap((f) => {
    let exponent = f.exponent;
    for (const m of rest) {
      const g = m.factors.find((x) => x.key === f.key);
      exponent = Math.min(exponent, g?.exponent ?? 0);
    }
    return exponent > 0 ? [{ ...f, exponent }] : [];
  });
}

/**
 * The greatest common numeric factor of some coefficients. For integers it is
 * their gcd. With `rational`, it is the gcd of the numerators over the lcm of
 * the denominators; without, non-integers give 1.
 */
export function commonCoefficient(
  coefficients: readonly Q.Q[],
  rational: boolean,
): Q.Q {
  const integers = coefficients.every(Q.isInteger);
  if (!integers && !rational) return Q.ONE;
  const n = coefficients.reduce((g, c) => Q.gcd(g, c.n), 0n);
  const d = coefficients.reduce((l, c) => Q.lcm(l, c.d), 1n);
  return n === 0n ? Q.ONE : Q.q(n, d);
}
