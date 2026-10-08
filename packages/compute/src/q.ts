import {
  rationalFromBigInts,
  rationalParts,
  type Rational,
} from "@math-libraries/structs";

// Exact rational arithmetic on bigint pairs. Nodes store rationals as strings,
// so values are read with `rationalParts` and written back with
// `rationalFromBigInts` only at the edges.

/** A rational in lowest terms with a positive denominator. */
export interface Q {
  readonly n: bigint;
  readonly d: bigint;
}

const abs = (a: bigint) => (a < 0n ? -a : a);

export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

export const lcm = (a: bigint, b: bigint): bigint =>
  a === 0n || b === 0n ? 0n : abs(a * b) / gcd(a, b);

export function q(n: bigint, d = 1n): Q {
  if (d === 0n) throw new RangeError("Denominator is zero");
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d) || 1n;
  return { n: n / g, d: d / g };
}

export const ZERO = q(0n);
export const ONE = q(1n);

export const qOf = (r: Rational): Q => {
  const { numerator, denominator } = rationalParts(r);
  return q(numerator, denominator);
};

/** The value as an unstyled rational node. */
export const toRational = (a: Q): Rational => rationalFromBigInts(a.n, a.d);

export const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
export const sub = (a: Q, b: Q): Q => q(a.n * b.d - b.n * a.d, a.d * b.d);
export const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
export const div = (a: Q, b: Q): Q => q(a.n * b.d, a.d * b.n);
export const neg = (a: Q): Q => ({ n: -a.n, d: a.d });
export const absQ = (a: Q): Q => ({ n: abs(a.n), d: a.d });
export const eqQ = (a: Q, b: Q): boolean => a.n === b.n && a.d === b.d;
export const isZero = (a: Q): boolean => a.n === 0n;
export const isOne = (a: Q): boolean => a.n === 1n && a.d === 1n;
export const isNegative = (a: Q): boolean => a.n < 0n;
export const isInteger = (a: Q): boolean => a.d === 1n;

export function pow(a: Q, e: number): Q {
  if (e < 0) return pow(div(ONE, a), -e);
  let result = ONE;
  for (let i = 0; i < e; i++) result = mul(result, a);
  return result;
}

/** The exact non-negative integer `k`th root of `a`, if there is one. */
function integerRoot(a: bigint, k: number): bigint | undefined {
  if (a < 0n) return undefined;
  if (a < 2n) return a;
  // Newton's method on bigints, starting above the root.
  let x = 1n << BigInt(Math.ceil(a.toString(2).length / k) + 1);
  const kk = BigInt(k);
  for (;;) {
    const next = ((kk - 1n) * x + a / x ** (kk - 1n)) / kk;
    if (next >= x) break;
    x = next;
  }
  while (x ** kk > a) x--;
  while ((x + 1n) ** kk <= a) x++;
  return x ** kk === a ? x : undefined;
}

/** The exact rational `k`th root of `a`, if there is one. Odd roots keep the sign. */
export function root(a: Q, k: number): Q | undefined {
  const negative = a.n < 0n;
  if (negative && k % 2 === 0) return undefined;
  const n = integerRoot(abs(a.n), k);
  const d = integerRoot(a.d, k);
  if (n === undefined || d === undefined) return undefined;
  return q(negative ? -n : n, d);
}

/** Whether `a` has a terminating decimal expansion. */
export function terminates(a: Q): boolean {
  let d = a.d;
  while (d % 2n === 0n) d /= 2n;
  while (d % 5n === 0n) d /= 5n;
  return d === 1n;
}

/** The shortest decimal digits for a terminating rational, e.g. "-0.75". */
export function decimalDigits(a: Q): string {
  let places = 0;
  let scale = 1n;
  while ((a.n * scale) % a.d !== 0n) {
    places++;
    scale *= 10n;
  }
  const scaled = abs((a.n * scale) / a.d)
    .toString()
    .padStart(places + 1, "0");
  const sign = a.n < 0n ? "-" : "";
  return places === 0
    ? sign + scaled
    : `${sign}${scaled.slice(0, -places)}.${scaled.slice(-places)}`;
}

export const toNumber = (a: Q): number => Number(a.n) / Number(a.d);
