import type { Node } from "@math-libraries/structs";

// The real domain of powers and roots, in one place. `ⁿ√a` is `a^(1/n)`
// except for one rule (structs ADR 0001): an odd root of a negative is real,
// while a power of a negative is real only when its exponent is written as a
// rational with an odd denominator (or is a whole number). Both are described
// here as a `RealExponent`, so evaluation, restrictions and solving read one
// copy of the rules.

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

/**
 * The exponent of `base^exponent`, given the exponent's value: real for a
 * negative base when it's whole, or written as a rational with an odd
 * denominator.
 */
export function powerExponent(exponent: Node, value: number): RealExponent {
  if (
    exponent.kind === "rational" &&
    BigInt(exponent.denominator) % 2n === 1n
  ) {
    const evenNumerator = BigInt(exponent.numerator) % 2n === 0n;
    return { value, oddDenominator: { evenNumerator } };
  }
  if (Number.isInteger(value)) {
    return { value, oddDenominator: { evenNumerator: value % 2 === 0 } };
  }
  return { value };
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
