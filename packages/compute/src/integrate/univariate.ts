import { keyOf, type Node, type SymbolNode } from "@math-libraries/structs";
import { pow, scaledBy, sum, zero } from "../building.js";
import { polynomialOf } from "../polynomial.js";
import * as Q from "../q.js";

// Polynomials in one variable with rational coefficients, for partial
// fractions: dense lists of coefficients, lowest degree first, with no
// trailing zeros. The zero polynomial is the empty list.

/** A polynomial's coefficients, lowest degree first, without trailing zeros. */
export type Poly = readonly Q.Q[];

/** `p` without trailing zeros. */
function trimmed(p: readonly Q.Q[]): Q.Q[] {
  const out = [...p];
  while (out.length > 0 && Q.isZero(out[out.length - 1]!)) out.pop();
  return out;
}

/** The degree of `p`, or −1 for zero. */
export const degree = (p: Poly): number => p.length - 1;

/** The leading coefficient of `p`. */
export const leading = (p: Poly): Q.Q => p[p.length - 1] ?? Q.ZERO;

/**
 * `node` as a polynomial in `x` with rational coefficients, or nothing when
 * it has anything else in it, such as another symbol or `sin x`.
 */
export function polyOf(node: Node, x: SymbolNode): Poly | undefined {
  const xKey = keyOf(x);
  const coefficients: Q.Q[] = [];
  for (const m of polynomialOf(node)) {
    let exponent = 0;
    for (const f of m.factors) {
      if (f.key !== xKey || f.exponent < 0) return undefined;
      exponent = f.exponent;
    }
    while (coefficients.length <= exponent) coefficients.push(Q.ZERO);
    coefficients[exponent] = Q.add(coefficients[exponent]!, m.coefficient);
  }
  return trimmed(coefficients);
}

/** `p` written as a node in `x`, highest degree first. */
export function polyNode(p: Poly, x: SymbolNode): Node {
  const terms: Node[] = [];
  for (let k = p.length - 1; k >= 0; k--) {
    const c = p[k]!;
    if (Q.isZero(c)) continue;
    terms.push(
      scaledBy(c, k === 0 ? Q.toRational(Q.ONE) : pow(x, integerNode(k))),
    );
  }
  return terms.length === 0 ? zero() : sum(...terms);
}

const integerNode = (k: number) => Q.toRational(Q.q(BigInt(k)));

export const add = (a: Poly, b: Poly): Poly =>
  trimmed(
    Array.from({ length: Math.max(a.length, b.length) }, (_, i) =>
      Q.add(a[i] ?? Q.ZERO, b[i] ?? Q.ZERO),
    ),
  );

export const scale = (p: Poly, c: Q.Q): Poly =>
  trimmed(p.map((a) => Q.mul(a, c)));

export const sub = (a: Poly, b: Poly): Poly => add(a, scale(b, Q.q(-1n)));

export function mul(a: Poly, b: Poly): Poly {
  if (a.length === 0 || b.length === 0) return [];
  const out = Array.from({ length: a.length + b.length - 1 }, () => Q.ZERO);
  a.forEach((x, i) =>
    b.forEach((y, j) => (out[i + j] = Q.add(out[i + j]!, Q.mul(x, y)))),
  );
  return trimmed(out);
}

export function powPoly(p: Poly, e: number): Poly {
  let out: Poly = [Q.ONE];
  for (let i = 0; i < e; i++) out = mul(out, p);
  return out;
}

/** The quotient and remainder of `a` divided by `b`, which isn't zero. */
export function divmod(a: Poly, b: Poly): [Poly, Poly] {
  let remainder: Q.Q[] = [...a];
  const quotient = Array.from(
    { length: Math.max(0, a.length - b.length + 1) },
    () => Q.ZERO,
  );
  while (remainder.length >= b.length && remainder.length > 0) {
    const shift = remainder.length - b.length;
    const c = Q.div(leading(remainder), leading(b));
    quotient[shift] = c;
    remainder = trimmed(
      remainder.map((r, i) =>
        i >= shift ? Q.sub(r, Q.mul(c, b[i - shift]!)) : r,
      ),
    );
  }
  return [trimmed(quotient), remainder];
}

/** The value of `p` at `x`. */
export const valueAt = (p: Poly, x: Q.Q): Q.Q =>
  p.reduceRight((total, c) => Q.add(Q.mul(total, x), c), Q.ZERO);

/** The positive divisors of `n`, or nothing when there are too many to try. */
function divisors(n: bigint): bigint[] | undefined {
  const a = n < 0n ? -n : n;
  if (a > 1_000_000n) return undefined;
  const out: bigint[] = [];
  for (let d = 1n; d * d <= a; d++) {
    if (a % d === 0n) out.push(d, a / d);
  }
  return out;
}

/**
 * The rational roots of `p`, each once, by the rational root theorem on `p`
 * scaled to whole coefficients.
 */
export function rationalRoots(p: Poly): Q.Q[] {
  if (p.length < 2) return [];
  const lcd = p.reduce((l, c) => Q.lcm(l, c.d), 1n);
  const whole = p.map((c) => (c.n * lcd) / c.d);
  // Roots at 0 first, then the rest from the lowest nonzero coefficient.
  const roots: Q.Q[] = [];
  let low = 0;
  while (whole[low] === 0n) low++;
  if (low > 0) roots.push(Q.ZERO);
  const tops = divisors(whole[low]!);
  const bottoms = divisors(whole[whole.length - 1]!);
  if (!tops || !bottoms) return roots;
  const seen = new Set<string>();
  for (const t of tops) {
    for (const b of bottoms) {
      for (const sign of [1n, -1n]) {
        const r = Q.q(sign * t, b);
        const key = `${r.n}/${r.d}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (Q.isZero(valueAt(p, r))) roots.push(r);
      }
    }
  }
  return roots;
}

/** A factor of a denominator, and how many times it divides it. */
export interface PolyFactor {
  readonly factor: Poly;
  readonly multiplicity: number;
}

/**
 * `p` split into a constant and factors over the rationals: linear factors
 * `x − r` for its rational roots, with their multiplicities, and what's left,
 * which is kept only when it's a quadratic or a power of one. Nothing when
 * what's left is anything else, as `x⁴ + 1` is.
 */
export function factorPoly(
  p: Poly,
): { constant: Q.Q; factors: PolyFactor[] } | undefined {
  let rest = p;
  const factors: PolyFactor[] = [];
  for (const r of rationalRoots(p)) {
    const linear: Poly = [Q.neg(r), Q.ONE];
    let multiplicity = 0;
    for (;;) {
      const [quotient, remainder] = divmod(rest, linear);
      if (remainder.length > 0) break;
      rest = quotient;
      multiplicity++;
    }
    factors.push({ factor: linear, multiplicity });
  }
  const constant = leading(rest);
  rest = scale(rest, Q.div(Q.ONE, constant));
  if (degree(rest) === 0) return { constant, factors };
  // What's left has no rational roots: a quadratic, or a power of one.
  for (let k = 1; 2 * k <= degree(rest); k++) {
    if (2 * k !== degree(rest)) continue;
    const quadratic = squareFreeQuadratic(rest, k);
    if (quadratic) {
      factors.push({ factor: quadratic, multiplicity: k });
      return { constant, factors };
    }
  }
  return undefined;
}

/** The monic quadratic whose `k`th power is `p`, if there is one. */
function squareFreeQuadratic(p: Poly, k: number): Poly | undefined {
  if (k === 1) return p;
  // The quadratic's coefficients from p's top three, as (x² + bx + c)^k
  // expands to x^2k + kb x^(2k−1) + (kc + k(k−1)/2 · b²) x^(2k−2) + ….
  const n = p.length - 1;
  const b = Q.div(p[n - 1]!, Q.q(BigInt(k)));
  const kk = Q.q(BigInt((k * (k - 1)) / 2));
  const c = Q.div(Q.sub(p[n - 2]!, Q.mul(kk, Q.mul(b, b))), Q.q(BigInt(k)));
  const quadratic: Poly = [c, b, Q.ONE];
  const power = powPoly(quadratic, k);
  return power.length === p.length && power.every((x, i) => Q.eqQ(x, p[i]!))
    ? quadratic
    : undefined;
}

/**
 * Solves the square linear system `rows` · unknowns = `rhs` over the
 * rationals, or nothing when it has no single solution.
 */
export function solveLinear(
  rows: readonly (readonly Q.Q[])[],
  rhs: readonly Q.Q[],
): Q.Q[] | undefined {
  const n = rhs.length;
  const m = rows.map((row, i) => [...row, rhs[i]!]);
  for (let col = 0; col < n; col++) {
    const pivot = m.findIndex((row, i) => i >= col && !Q.isZero(row[col]!));
    if (pivot === -1) return undefined;
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    const p = m[col]![col]!;
    m[col] = m[col]!.map((x) => Q.div(x, p));
    for (let i = 0; i < n; i++) {
      if (i === col || Q.isZero(m[i]![col]!)) continue;
      const f = m[i]![col]!;
      m[i] = m[i]!.map((x, j) => Q.sub(x, Q.mul(f, m[col]![j]!)));
    }
  }
  return m.map((row) => row[n]!);
}
