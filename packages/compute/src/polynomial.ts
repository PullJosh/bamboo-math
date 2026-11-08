import {
  toDebugString,
  type Apply,
  type Node,
  type Rational,
} from "@math-libraries/structs";
import * as Q from "./q.js";

// The polynomial view: terms, monomials and polynomials read off nodes. A
// node that isn't built from numbers and symbols by `+`, `−`, `·`, whole
// powers and division by a number is an opaque atom, so `3 sin x` is 3 times
// the atom `sin x`. Operations compute in this view and build their output
// nodes with `output.ts`. Not exported from the package.

export const isSum = (node: Node): node is Apply =>
  node.kind === "apply" &&
  (node.operator === "add" || node.operator === "subtract");

export const isRational = (node: Node): node is Rational =>
  node.kind === "rational";

/** A term of a sum: its node and whether it is subtracted. */
export interface Term {
  readonly node: Node;
  readonly negative: boolean;
}

/**
 * The terms of a sum, reading through `add` and `subtract` that aren't
 * written in grouping brackets. A node that isn't a sum is its own one term.
 */
export function termsOf(node: Node): Term[] {
  const walk = (n: Node, negative: boolean, top: boolean): Term[] => {
    if (isSum(n) && (top || !n.style?.grouped)) {
      return n.args.flatMap((arg, i) =>
        walk(
          arg,
          n.operator === "subtract" && i === 1 ? !negative : negative,
          false,
        ),
      );
    }
    return [{ node: n, negative }];
  };
  return walk(node, false, true);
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

/** The nonzero number `node` divides by, if it is a division by one. */
function numericDivisor(node: Apply): Q.Q | undefined {
  const divisor = node.args[1]!;
  if (!isRational(divisor)) return undefined;
  const value = Q.qOf(divisor);
  return Q.isZero(value) ? undefined : value;
}

/**
 * Whether `node` is an operation the polynomial view reads through: a sum,
 * product, negation, whole power, or division by a nonzero number. Anything
 * else is an atom.
 */
export function isPolynomialOperation(node: Node): node is Apply {
  if (node.kind !== "apply") return false;
  switch (node.operator) {
    case "add":
    case "subtract":
    case "multiply":
    case "negate":
      return true;
    case "power":
      return smallExponent(node.args[1]!) !== undefined;
    case "divide":
      return numericDivisor(node) !== undefined;
    default:
      return false;
  }
}

/**
 * `node` read as a monomial, without multiplying out sums: `2(x + 1)` is 2
 * times the atom `x + 1`.
 */
export function monomialOf(node: Node): Monomial {
  if (isRational(node)) return monomial(Q.qOf(node));
  if (node.kind === "symbol") {
    return monomial(Q.ONE, [
      { base: node, exponent: 1, key: keyOf(node), symbol: true },
    ]);
  }
  if (!isPolynomialOperation(node)) return atom(node);
  const [a, b] = node.args as [Node, Node];
  switch (node.operator) {
    case "add":
    case "subtract":
      return atom(node);
    case "negate":
      return scale(monomialOf(a), Q.q(-1n));
    case "multiply":
      return node.args
        .map(monomialOf)
        .reduce(multiplyMonomials, monomial(Q.ONE));
    case "power": {
      const base = monomialOf(a);
      // 0^0 stays an atom rather than becoming 1.
      const e = smallExponent(b)!;
      if (e === 0 && Q.isZero(base.coefficient)) return atom(node);
      return powerOf(base, e);
    }
    default:
      return scale(monomialOf(a), Q.div(Q.ONE, numericDivisor(node)!));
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

/** A sum of monomials. */
export type Polynomial = readonly Monomial[];

/** Like terms combined, zeros dropped, in descending order. */
export function combined(monomials: readonly Monomial[]): Monomial[] {
  const byKey = new Map<string, Monomial>();
  for (const m of monomials) {
    const key = likeKey(m);
    const existing = byKey.get(key);
    byKey.set(
      key,
      existing
        ? {
            ...existing,
            coefficient: Q.add(existing.coefficient, m.coefficient),
          }
        : m,
    );
  }
  return [...byKey.values()]
    .filter((m) => !Q.isZero(m.coefficient))
    .sort(compareMonomials);
}

/** How to multiply out: combining like terms as it goes, or keeping every partial product. */
export interface PolynomialOptions {
  /** Combine like terms and sort in descending order. Defaults to true. */
  readonly combine?: boolean;
}

const tidy = (monomials: Monomial[], options: PolynomialOptions): Monomial[] =>
  options.combine === false
    ? monomials.filter((m) => !Q.isZero(m.coefficient))
    : combined(monomials);

export const times = (
  a: Polynomial,
  b: Polynomial,
  options: PolynomialOptions = {},
): Monomial[] =>
  tidy(
    a.flatMap((m) => b.map((n) => multiplyMonomials(m, n))),
    options,
  );

export const scaled = (
  p: Polynomial,
  c: Q.Q,
  options: PolynomialOptions = {},
): Monomial[] =>
  tidy(
    p.map((m) => scale(m, c)),
    options,
  );

export const minus = (a: Polynomial, b: Polynomial): Monomial[] =>
  combined([...a, ...scaled(b, Q.q(-1n))]);

/**
 * `node` multiplied out as a polynomial, reading through the operations
 * `isPolynomialOperation` names. Anything else, such as `sin x` or `1/x`, is
 * an opaque atom.
 */
export function polynomialOf(
  node: Node,
  options: PolynomialOptions = {},
): Monomial[] {
  if (!isPolynomialOperation(node)) return tidy([monomialOf(node)], options);
  const of = (n: Node) => polynomialOf(n, options);
  const [a, b] = node.args as [Node, Node];
  switch (node.operator) {
    case "add":
    case "subtract":
      return tidy(
        termsOf(node).flatMap((t) =>
          t.negative ? scaled(of(t.node), Q.q(-1n), options) : of(t.node),
        ),
        options,
      );
    case "negate":
      return scaled(of(a), Q.q(-1n), options);
    case "multiply":
      return node.args
        .map(of)
        .reduce<Monomial[]>((p, f) => times(p, f, options), [monomial(Q.ONE)]);
    case "power": {
      const e = smallExponent(b)!;
      const base = of(a);
      // 0^0 stays an atom rather than becoming 1.
      if (base.length === 0 && e === 0) return [monomialOf(node)];
      let p: Monomial[] = [monomial(Q.ONE)];
      for (let i = 0; i < e; i++) p = times(p, base, options);
      return p;
    }
    default:
      return scaled(of(a), Q.div(Q.ONE, numericDivisor(node)!), options);
  }
}
