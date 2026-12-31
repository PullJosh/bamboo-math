import type { Rational, RationalNotation, RationalStyle } from "./node.js";

/**
 * This can be a bigint, a number or a string of digits such as `"-12"`. A
 * number must be a safe integer; use a bigint or a string for anything larger.
 */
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

export const abs = (n: bigint): bigint => (n < 0n ? -n : n);

export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

/**
 * The {@link Rational} `numerator / denominator`,
 * reduced to lowest terms with a positive denominator, and with `style` if
 * given. The style isn't checked against the value.
 *
 * @throws {RangeError} If `denominator` is zero. The builder
 * {@link rational} returns a division instead.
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

/**
 * Whether `rational` is below zero. Zero isn't
 * negative.
 */
export function isNegative(rational: Rational): boolean {
  return rational.numerator.startsWith("-");
}

/**
 * The rational with the opposite value and the
 * same style: −½ for ½. Zero comes back as zero.
 */
export function oppositeOf(rational: Rational): Rational {
  const { numerator } = rational;
  return {
    ...rational,
    numerator: isNegative(rational)
      ? numerator.slice(1)
      : numerator === "0"
        ? numerator
        : `-${numerator}`,
  };
}

/**
 * Gets the top and bottom of an exact number as bigints, so that you can
 * calculate with them. A {@link Rational}, which is any exact number, stores
 * them as strings.
 *
 * @param rational - The number, such as `fraction(1, 2)` or `decimal("0.5")`.
 *
 * @returns The `numerator` and `denominator` in lowest terms. The numerator is
 * negative for a negative number, and the denominator is always positive.
 *
 * @example
 * ```ts
 * import { decimal, rationalParts } from "@bamboo-math/structs";
 *
 * const { numerator, denominator } = rationalParts(decimal("-0.50"));
 * // numerator is -1n and denominator is 2n
 * ```
 */
export function rationalParts(rational: Rational): {
  numerator: bigint;
  denominator: bigint;
} {
  return {
    numerator: BigInt(rational.numerator),
    denominator: BigInt(rational.denominator),
  };
}

/**
 * The exact value of a decimal string such as "-0.50" or "3.", with how it
 * was written: its places after the point, whether it had digits before the
 * point, and whether it had a point at all.
 */
export function parseDecimal(digits: string): {
  numerator: bigint;
  denominator: bigint;
  places: number;
  leadingZero: boolean;
  point: boolean;
} {
  // Digits are a string as written; anything else is a mistake in the
  // calling code, like any other malformed literal.
  if (typeof digits !== "string") {
    throw new SyntaxError(`${String(digits)} is not a string of digits`);
  }
  const match = decimalPattern.exec(digits);
  if (!match || (match[2] === "" && !match[3])) {
    throw new SyntaxError(`"${digits}" is not a decimal`);
  }
  const [, sign, whole = "", fraction = ""] = match;
  const magnitude = BigInt((whole || "0") + fraction);
  return {
    numerator: sign === "-" ? -magnitude : magnitude,
    denominator: 10n ** BigInt(fraction.length),
    places: fraction.length,
    leadingZero: whole !== "",
    point: digits.includes("."),
  };
}

const exponentPattern = /^([^eE]*)[eE]([+-]?\d+)$/;

/**
 * A decimal string in exponent form, as JavaScript writes very small and
 * very large numbers ("1e-7", "2.50e3"), split into its mantissa and its
 * power of ten, which is 0 for one with no exponent.
 */
export function splitExponent(text: string): {
  mantissa: string;
  exponent: number;
} {
  const match = exponentPattern.exec(text);
  return match
    ? { mantissa: match[1]!, exponent: Number(match[2]) }
    : { mantissa: text, exponent: 0 };
}

/**
 * A decimal string with its point moved `exponent` places right (left for a
 * negative one), padding with zeros: "1.5" and −8 is "0.000000015".
 */
export function shiftPoint(digits: string, exponent: number): string {
  if (exponent === 0) return digits;
  const match = decimalPattern.exec(digits);
  if (!match) throw new SyntaxError(`"${digits}" is not a decimal`);
  const [, sign = "", whole = "", fraction = ""] = match;
  const all = whole + fraction;
  const point = whole.length + exponent;
  const shifted =
    point <= 0
      ? `0.${"0".repeat(-point)}${all}`
      : point >= all.length
        ? all + "0".repeat(point - all.length)
        : `${all.slice(0, point)}.${all.slice(point)}`;
  return sign + shifted.replace(/^0+(?=\d)/, "");
}

/**
 * The fewest places after the point that write numerator/denominator exactly,
 * or nothing if its decimal never ends.
 */
export function placesNeeded(
  numerator: bigint,
  denominator: bigint,
): number | undefined {
  let d = denominator / (gcd(numerator, denominator) || 1n);
  let twos = 0;
  let fives = 0;
  for (; d % 2n === 0n; d /= 2n) twos++;
  for (; d % 5n === 0n; d /= 5n) fives++;
  return d === 1n ? Math.max(twos, fives) : undefined;
}

/** A notation written with decimal digits. */
export type DecimalNotation = Extract<
  RationalNotation,
  { readonly notation: "decimal" | "percent" | "scientific" }
>;

/**
 * The number whose decimal digits `style` writes for numerator/denominator,
 * as a numerator and denominator: the value itself for a decimal, 100 times
 * it for a percent, and the mantissa for scientific notation.
 */
export function writtenDecimal(
  numerator: bigint,
  denominator: bigint,
  style: DecimalNotation,
): [bigint, bigint] {
  if (style.notation === "decimal") return [numerator, denominator];
  if (style.notation === "percent") return [numerator * 100n, denominator];
  const power = 10n ** BigInt(Math.abs(style.exponent));
  return style.exponent < 0
    ? [numerator * power, denominator]
    : [numerator, denominator * power];
}

/**
 * |numerator/denominator| with `places` places after the point, which must be
 * at least as many as it needs: "0.50" for ½ with 2.
 */
function unsignedDecimal(
  numerator: bigint,
  denominator: bigint,
  places: number,
): string {
  const scaled = (abs(numerator) * 10n ** BigInt(places)) / denominator;
  const text = String(scaled).padStart(places + 1, "0");
  return places === 0
    ? text
    : `${text.slice(0, -places)}.${text.slice(-places)}`;
}

/**
 * A `RationalSpelling` is a number split into the pieces you'd write it with,
 * such as the 2 and the 4 of `2/4`. You get one from {@link spellRational}, if
 * you're writing code to display math yourself.
 *
 * Check `notation` to find out how the number is written and which pieces it
 * has:
 *
 * - `"integer"` and `"decimal"` have `digits`, such as `"12"` or `"0.50"`.
 * - `"percent"` has the `digits` before the percent sign.
 * - `"fraction"` has a `numerator` and `denominator`. When `signOnNumerator` is
 *   `true`, a minus sign goes on top, as in `(−1)/2`, rather than in front.
 * - `"mixed"` has the `whole` number, then its fraction's `numerator` and
 *   `denominator`.
 * - `"scientific"` has the `mantissa`, such as `"1.20"`, and the `exponent`,
 *   which is the power of ten.
 *
 * The digits never include a minus sign. `negative` says whether there is one.
 */
export type RationalSpelling =
  | {
      notation: "integer";
      /** Whether a minus sign goes in front. */
      negative: boolean;
      /** The integer's digits, such as `"12"`. */
      digits: string;
    }
  | {
      notation: "decimal";
      /** Whether a minus sign goes in front. */
      negative: boolean;
      /**
       * The digits with their decimal point, such
       * as `"0.50"`, `".5"` or `"30."`.
       */
      digits: string;
    }
  | {
      notation: "fraction";
      /** Whether the fraction has a minus sign. */
      negative: boolean;
      /**
       * Whether the minus sign goes on the
       * numerator, as in `(−1)/2`, rather than in front of the bar.
       */
      signOnNumerator: boolean;
      /** The numerator's digits, as written. */
      numerator: string;
      /** The denominator's digits, as written. */
      denominator: string;
    }
  | {
      notation: "mixed";
      /** Whether a minus sign goes in front. */
      negative: boolean;
      /** The whole part's digits. */
      whole: string;
      /** The fraction part's numerator. */
      numerator: string;
      /** The fraction part's denominator. */
      denominator: string;
    }
  | {
      notation: "percent";
      /** Whether a minus sign goes in front. */
      negative: boolean;
      /**
       * The digits before the percent sign, such
       * as `"12.5"`.
       */
      digits: string;
    }
  | {
      notation: "scientific";
      /** Whether a minus sign goes in front. */
      negative: boolean;
      /** The mantissa's digits, such as `"1.20"`. */
      mantissa: string;
      /** The power of ten. */
      exponent: number;
    };

/**
 * Works out which digits to write for an exact number, such as `"0.50"`, or
 * `"2"` over `"4"`. You only need it if you're writing code to display math
 * yourself. Bamboo's own formats use it too, so they all write numbers the same
 * way.
 *
 * An exact number (a {@link Rational}) stores its value in lowest terms, and
 * separately how it was written. This puts the two together: ½ written as `2/4`
 * gives you a 2 and a 4.
 *
 * Some numbers can't be written the way their style asks, such as ⅓ as a
 * decimal, which would never end. You get an integer or a fraction for those.
 *
 * @param rational - The number to write.
 *
 * @returns The way to write the number, in `notation`, and the digits for it.
 * See {@link RationalSpelling}.
 *
 * @example
 * ```ts
 * import { decimal, spellRational } from "@bamboo-math/structs";
 *
 * spellRational(decimal("-0.50"));
 * // → { notation: "decimal", negative: true, digits: "0.50" }
 * ```
 */
export function spellRational(rational: Rational): RationalSpelling {
  const { numerator: n, denominator: d } = rationalParts(rational);
  const negative = n < 0n;
  const style = rational.style;
  const scaleOf = (scale: string | undefined) =>
    scale !== undefined && /^[1-9]\d*$/.test(scale) ? BigInt(scale) : 1n;
  /** The digits `notation` writes, with at least its places, or nothing if they never end. */
  const decimalOf = (notation: DecimalNotation) => {
    const [num, den] = writtenDecimal(n, d, notation);
    const needed = placesNeeded(num, den);
    return needed === undefined
      ? undefined
      : unsignedDecimal(num, den, Math.max(notation.places ?? 0, needed));
  };
  const plain = (): RationalSpelling =>
    d === 1n
      ? { notation: "integer", negative, digits: String(abs(n)) }
      : {
          notation: "fraction",
          negative,
          signOnNumerator: false,
          numerator: String(abs(n)),
          denominator: String(d),
        };
  switch (style?.notation) {
    case undefined:
      return plain();
    case "decimal": {
      let digits = decimalOf(style);
      if (digits === undefined) return plain();
      if (style.leadingZero === false && digits.startsWith("0.")) {
        digits = digits.slice(1);
      }
      if (style.trailingPoint && !digits.includes(".")) digits += ".";
      return { notation: "decimal", negative, digits };
    }
    case "fraction": {
      const scale = scaleOf(style.scale);
      return {
        notation: "fraction",
        negative,
        signOnNumerator: negative && style.sign === "numerator",
        numerator: String(abs(n) * scale),
        denominator: String(d * scale),
      };
    }
    case "mixed": {
      const scale = scaleOf(style.scale);
      return {
        notation: "mixed",
        negative,
        whole: String(abs(n) / d),
        numerator: String((abs(n) % d) * scale),
        denominator: String(d * scale),
      };
    }
    case "percent": {
      const digits = decimalOf(style);
      return digits === undefined
        ? plain()
        : { notation: "percent", negative, digits };
    }
    case "scientific": {
      const mantissa = decimalOf(style);
      return mantissa === undefined
        ? plain()
        : {
            notation: "scientific",
            negative,
            mantissa,
            exponent: style.exponent,
          };
    }
  }
}
