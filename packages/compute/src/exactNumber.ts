import {
  add,
  constants,
  divide,
  integer,
  multiply,
  negate,
  power,
  sqrt,
  type Node,
} from "@math-libraries/structs";
import * as Q from "./q.js";

// Exact numbers beyond the rationals: sums of terms q · πᵏ · √r, with q
// rational, k an integer and r a square-free positive integer. Structs record
// what was written, so `π/2` and `½π` are two nodes; this is the one value
// they both have, and `exactNode` writes it back in a single spelling.
// Distinct πᵏ√r are linearly independent over the rationals, so a sum with
// any terms left after like ones are merged is never 0. `e` and other roots
// would be more factors in a term; they aren't built yet.

/** One term, q · πᵏ · √r. */
export interface ExactTerm {
  readonly q: Q.Q;
  readonly pi: number;
  readonly r: bigint;
}

/** A sum of terms, in order, like terms merged and none 0. Empty is 0. */
export type ExactNumber = readonly ExactTerm[];

/** The most terms a value may have before working it out is given up. */
export const maxTerms = 64;

/** The largest radicand whose square factors are looked for. */
const maxRadicand = 10n ** 10n;

export const exactOf = (q: Q.Q): ExactNumber =>
  Q.isZero(q) ? [] : [{ q, pi: 0, r: 1n }];

export const PI: ExactNumber = [{ q: Q.ONE, pi: 1, r: 1n }];

/** The rational `a` is times π, if it's exactly that. */
export function piMultipleOf(a: ExactNumber): Q.Q | undefined {
  if (a.length === 0) return Q.ZERO;
  const [t] = a;
  return a.length === 1 && t!.pi === 1 && t!.r === 1n ? t!.q : undefined;
}

/** The rational the value is, if it is one. */
export function rationalOf(a: ExactNumber): Q.Q | undefined {
  if (a.length === 0) return Q.ZERO;
  const [t] = a;
  return a.length === 1 && t!.pi === 0 && t!.r === 1n ? t!.q : undefined;
}

/** Terms with like ones merged, zeros dropped, in order: by π's power, then r. */
function normalized(terms: readonly ExactTerm[]): ExactNumber {
  const merged = new Map<string, ExactTerm>();
  for (const t of terms) {
    const key = `${t.pi} ${t.r}`;
    const like = merged.get(key);
    merged.set(key, like ? { ...t, q: Q.add(like.q, t.q) } : t);
  }
  return [...merged.values()]
    .filter((t) => !Q.isZero(t.q))
    .sort((a, b) => a.pi - b.pi || (a.r < b.r ? -1 : a.r > b.r ? 1 : 0));
}

export const sum = (a: ExactNumber, b: ExactNumber): ExactNumber =>
  normalized([...a, ...b]);

export const neg = (a: ExactNumber): ExactNumber =>
  a.map((t) => ({ ...t, q: Q.neg(t.q) }));

export const sub = (a: ExactNumber, b: ExactNumber): ExactNumber =>
  sum(a, neg(b));

export const equal = (a: ExactNumber, b: ExactNumber): boolean =>
  sub(a, b).length === 0;

/** The product of two terms: √r₁√r₂ is g√(r₁r₂/g²), with g their gcd. */
function termProduct(a: ExactTerm, b: ExactTerm): ExactTerm {
  const g = Q.gcd(a.r, b.r);
  return {
    q: Q.mul(Q.mul(a.q, b.q), Q.q(g)),
    pi: a.pi + b.pi,
    r: (a.r / g) * (b.r / g),
  };
}

/** The product, or nothing when it has too many terms to work out. */
export function product(
  a: ExactNumber,
  b: ExactNumber,
): ExactNumber | undefined {
  if (a.length * b.length > maxTerms * maxTerms) return undefined;
  const result = normalized(a.flatMap((s) => b.map((t) => termProduct(s, t))));
  return result.length > maxTerms ? undefined : result;
}

/** 1 / a, when a is one term: 1/(q πᵏ √r) is √r / (q r πᵏ). */
export function reciprocal(a: ExactNumber): ExactNumber | undefined {
  const [t] = a;
  if (a.length !== 1) return undefined;
  return [{ q: Q.div(Q.ONE, Q.mul(t!.q, Q.q(t!.r))), pi: -t!.pi, r: t!.r }];
}

/** a to a whole power, by repeated squaring, or nothing if too large. */
export function integerPower(
  a: ExactNumber,
  n: bigint,
): ExactNumber | undefined {
  if (n < 0n) {
    const inverse = reciprocal(a);
    return inverse && integerPower(inverse, -n);
  }
  let result: ExactNumber | undefined = exactOf(Q.ONE);
  let base: ExactNumber | undefined = a;
  for (let e = n; e > 0n && result && base; e >>= 1n) {
    if (e & 1n) result = product(result, base);
    if (e > 1n) base = product(base, base);
  }
  return result;
}

/**
 * `n` as a²·s with s square-free, or nothing if it's too large to look for
 * square factors in.
 */
function squareFree(n: bigint): { a: bigint; s: bigint } | undefined {
  if (n > maxRadicand) {
    const whole = Q.root(Q.q(n), 2);
    return whole ? { a: whole.n, s: 1n } : undefined;
  }
  let [a, s] = [1n, n];
  for (let p = 2n; p * p <= s; p++) {
    while (s % (p * p) === 0n) {
      s /= p * p;
      a *= p;
    }
  }
  return { a, s };
}

/**
 * The `n`th root of a one-term value, if it's one term too: the
 * coefficient's root and πᵏ's, and a square root of a rational as a·√s.
 * Nothing for `√2`'s cube root, or `√(1 + √2)`. The value must be
 * non-negative when `n` is even.
 */
export function termRoot(a: ExactNumber, n: number): ExactNumber | undefined {
  if (a.length === 0) return [];
  const [t] = a;
  if (a.length !== 1 || t!.r !== 1n || t!.pi % n !== 0) return undefined;
  const pi = t!.pi / n;
  const whole = Q.root(t!.q, n);
  if (whole) return [{ q: whole, pi, r: 1n }];
  if (n !== 2 || Q.isNegative(t!.q)) return undefined;
  // √(n/d) is √(nd)/d.
  const parts = squareFree(t!.q.n * t!.q.d);
  if (!parts) return undefined;
  return [{ q: Q.q(parts.a, t!.q.d), pi, r: parts.s }];
}

/** The value in floating point. */
export function toNumber(a: ExactNumber): number {
  return a.reduce(
    (total, t) =>
      total + Q.toNumber(t.q) * Math.PI ** t.pi * Math.sqrt(Number(t.r)),
    0,
  );
}

/**
 * -1, 0 or 1 by the value's sign, or nothing when it's too near 0 to tell
 * in floating point. A one-term value has its coefficient's sign.
 */
export function signOf(a: ExactNumber): -1 | 0 | 1 | undefined {
  if (a.length === 0) return 0;
  if (a.length === 1) return Q.isNegative(a[0]!.q) ? -1 : 1;
  const value = toNumber(a);
  const size = a.reduce((total, t) => total + Math.abs(toNumber([t])), 0);
  if (!Number.isFinite(value) || Math.abs(value) <= 1e-9 * size) {
    return undefined;
  }
  return value < 0 ? -1 : 1;
}

/** A term's size, |q| πᵏ √r, written: `2π√3`, `π/2`, `√2/2`, `3/(2π)`. */
function magnitudeNode(t: ExactTerm): Node {
  const n = t.q.n < 0n ? -t.q.n : t.q.n;
  const pi = (k: number) =>
    k === 1 ? constants.pi : power(constants.pi, integer(k));
  const top: Node[] = [];
  const bottom: Node[] = [];
  if (t.pi > 0) top.push(pi(t.pi));
  if (t.r !== 1n) top.push(sqrt(integer(t.r)));
  if (n !== 1n || top.length === 0) top.unshift(integer(n));
  if (t.q.d !== 1n) bottom.push(integer(t.q.d));
  if (t.pi < 0) bottom.push(pi(-t.pi));
  const productOf = (factors: Node[]) =>
    factors.length === 1 ? factors[0]! : multiply(...factors);
  return bottom.length === 0
    ? productOf(top)
    : divide(productOf(top), productOf(bottom));
}

/**
 * The value as a struct, in one spelling for every way it could have been
 * written: a rational as a number, and otherwise its terms in order
 * (rational first, then roots, then π), each with the minus outside a
 * fraction: `−π/2`, `2√2`, `1 + √2`, `π√2/4`.
 */
export function exactNode(a: ExactNumber): Node {
  const rational = rationalOf(a);
  if (rational) return Q.toRational(rational);
  // A negative number among a sum's terms is written as subtraction.
  const terms = a.map((t): Node => {
    if (t.pi === 0 && t.r === 1n) return Q.toRational(t.q);
    return Q.isNegative(t.q) ? negate(magnitudeNode(t)) : magnitudeNode(t);
  });
  return terms.length === 1 ? terms[0]! : add(...terms);
}
