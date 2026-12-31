import type { Node } from "@bamboo-math/structs";
import { exactlyKnown } from "./exact.js";
import { rationalOf, type ExactNumber } from "./exactNumber.js";
import { evaluateFloat } from "./float.js";
import * as Q from "./q.js";
import type { Scope } from "./scope.js";

// The real domain of powers and roots, in one place. `ⁿ√a` is `a^(1/n)`
// except for one rule (structs ADR 0001): an odd root of a negative is real,
// while a power of a negative is real only when its exponent is a rational
// with an odd denominator (or is a whole number). That goes by the exponent's
// exact value, not how it's written: 1 ÷ 3, and 1/n where n is 3, are both ⅓.
// Both are described here as a `RealExponent`, so evaluation, restrictions and
// solving read one copy of the rules.

/** An exponent, as far as which bases have a real power. */
export interface RealExponent {
  /** Its value. NaN for a zeroth root, which has no value. */
  readonly value: number;
  /**
   * Set when the exponent is p/q in lowest terms with q odd, so a negative
   * base has a real power, positive when p is even and negative when it's
   * odd.
   */
  readonly oddDenominator?: { readonly evenNumerator: boolean };
}

/** An exponent that's exactly `q`, which is in lowest terms. */
export function rationalExponent(q: Q.Q): RealExponent {
  const value = Q.toNumber(q);
  if (q.d % 2n === 0n) return { value };
  return { value, oddDenominator: { evenNumerator: q.n % 2n === 0n } };
}

/** An exponent known exactly, or nothing if it isn't rational. */
export function knownExponent(exact: ExactNumber): RealExponent | undefined {
  const q = rationalOf(exact);
  return q && rationalExponent(q);
}

/**
 * An exponent known only in floating point, as one that isn't rational or has
 * a compiled variable in it is: real for a negative base when it's whole.
 */
export function floatExponent(value: number): RealExponent {
  return Number.isInteger(value)
    ? { value, oddDenominator: { evenNumerator: value % 2 === 0 } }
    : { value };
}

/**
 * The exponent of `base^exponent`, with symbols valued by `scope`: by its exact
 * value if it has one, or else by `value`, its value in floating point.
 */
export function powerExponent(
  exponent: Node,
  scope: Scope,
  value?: number,
): RealExponent {
  const exact = exactlyKnown(exponent, scope);
  return (
    (exact && knownExponent(exact)) ??
    floatExponent(value ?? evaluateFloat(exponent, scope))
  );
}

/**
 * The exponent `1/index` of a root: an odd whole index is real for a
 * negative radicand, and there is no zeroth root.
 */
export function rootExponent(index: number): RealExponent {
  if (index === 0) return { value: NaN };
  const odd = Number.isInteger(index) && Math.abs(index) % 2 === 1;
  return odd
    ? { value: 1 / index, oddDenominator: { evenNumerator: false } }
    : { value: 1 / index };
}

/** `base` to the power `exponent`, or NaN where it has no real value. */
export function realPower(base: number, exponent: RealExponent): number {
  const { value, oddDenominator } = exponent;
  if (base >= 0) return base ** value;
  // Not `base ** value`, which is real for a negative base whenever `value`
  // is whole in floating point: the root with index −0.0001 is not.
  if (oddDenominator === undefined) return NaN;
  const magnitude = (-base) ** value;
  return oddDenominator.evenNumerator ? magnitude : -magnitude;
}

/**
 * The real `index`th root of `radicand`: odd roots of negatives are negative,
 * other roots of negatives have no value, and there is no zeroth root.
 */
export function realRoot(radicand: number, index: number): number {
  return realPower(radicand, rootExponent(index));
}

/** What a power's base must be for `realPower` to have a value. */
export type BaseNeeds = "anything" | "nonzero" | "nonnegative" | "positive";

/**
 * What a base needs to have a real power: a negative exponent rules out 0,
 * and an exponent without an odd denominator rules out negatives. A base with
 * the variable in its exponent needs to be positive, which `restrictions`
 * says without asking this.
 */
export function baseNeeds(exponent: RealExponent): BaseNeeds {
  const negative = exponent.value < 0;
  if (exponent.oddDenominator) return negative ? "nonzero" : "anything";
  return negative ? "positive" : "nonnegative";
}
