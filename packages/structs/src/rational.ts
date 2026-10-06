import type { Rational, RationalStyle } from "./node.js";

/** Something that can stand for an integer. Numbers must be safe integers. */
export type IntegerLike = bigint | number | string;

const integerPattern = /^[+-]?\d+$/;
const decimalPattern = /^([+-]?)(\d*)(?:\.(\d*))?$/;

/** Reads an integer, throwing if it isn't one. */
export function toBigInt(value: IntegerLike): bigint {
  if (typeof value === "bigint") return value;
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`${value} is not a safe integer`);
    }
    return BigInt(value);
  }
  if (!integerPattern.test(value)) {
    throw new SyntaxError(`"${value}" is not an integer`);
  }
  return BigInt(value);
}

function gcd(a: bigint, b: bigint): bigint {
  a = a < 0n ? -a : a;
  b = b < 0n ? -b : b;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/**
 * The rational numerator/denominator in lowest terms, with a positive
 * denominator.
 */
export function rationalFromBigInts(
  numerator: bigint,
  denominator: bigint,
  style?: RationalStyle,
): Rational {
  if (denominator === 0n) throw new RangeError("Denominator is zero");
  if (denominator < 0n) {
    numerator = -numerator;
    denominator = -denominator;
  }
  const divisor = gcd(numerator, denominator) || 1n;
  return {
    kind: "rational",
    numerator: String(numerator / divisor),
    denominator: String(denominator / divisor),
    ...(style && { style }),
  };
}

/** A rational's numerator and denominator as bigints. */
export function rationalParts(rational: Rational): {
  numerator: bigint;
  denominator: bigint;
} {
  return {
    numerator: BigInt(rational.numerator),
    denominator: BigInt(rational.denominator),
  };
}

/** The exact value of a decimal string such as "-0.50" or "3." */
export function parseDecimal(digits: string): {
  numerator: bigint;
  denominator: bigint;
} {
  const match = decimalPattern.exec(digits);
  if (!match || (match[2] === "" && !match[3])) {
    throw new SyntaxError(`"${digits}" is not a decimal`);
  }
  const [, sign, whole, fraction = ""] = match;
  const magnitude = BigInt((whole || "0") + fraction);
  return {
    numerator: sign === "-" ? -magnitude : magnitude,
    denominator: 10n ** BigInt(fraction.length),
  };
}
