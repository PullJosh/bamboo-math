import type { Rational, RationalNotation, RationalStyle } from "./node.js";

/**
 * AI-GENERATED DESCRIPTION: An integer given as a bigint, a number or a
 * string of digits such as `"-12"`. A number must be a safe integer; use a
 * bigint or a string for anything larger.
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
 * AI-GENERATED DESCRIPTION: The {@link Rational} `numerator / denominator`,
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
 * AI-GENERATED DESCRIPTION: Whether `rational` is below zero. Zero isn't
 * negative.
 */
export function isNegative(rational: Rational): boolean {
  return rational.numerator.startsWith("-");
}

/**
 * AI-GENERATED DESCRIPTION: The rational with the opposite value and the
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
 * AI-GENERATED DESCRIPTION: The numerator and denominator of `rational` as
 * bigints, for arithmetic. The numerator carries the sign.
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
 * AI-GENERATED DESCRIPTION: The parts a printer writes a rational with, as
 * {@link spellRational} works them out. Every string of digits is unsigned,
 * and `negative` says whether the number has a minus sign.
 */
export type RationalSpelling =
  | {
      notation: "integer";
      /** AI-GENERATED DESCRIPTION: Whether a minus sign goes in front. */
      negative: boolean;
      /** AI-GENERATED DESCRIPTION: The integer's digits, such as `"12"`. */
      digits: string;
    }
  | {
      notation: "decimal";
      /** AI-GENERATED DESCRIPTION: Whether a minus sign goes in front. */
      negative: boolean;
      /**
       * AI-GENERATED DESCRIPTION: The digits with their decimal point, such
       * as `"0.50"`, `".5"` or `"30."`.
       */
      digits: string;
    }
  | {
      notation: "fraction";
      /** AI-GENERATED DESCRIPTION: Whether the fraction has a minus sign. */
      negative: boolean;
      /**
       * AI-GENERATED DESCRIPTION: Whether the minus sign goes on the
       * numerator, as in `(−1)/2`, rather than in front of the bar.
       */
      signOnNumerator: boolean;
      /** AI-GENERATED DESCRIPTION: The numerator's digits, as written. */
      numerator: string;
      /** AI-GENERATED DESCRIPTION: The denominator's digits, as written. */
      denominator: string;
    }
  | {
      notation: "mixed";
      /** AI-GENERATED DESCRIPTION: Whether a minus sign goes in front. */
      negative: boolean;
      /** AI-GENERATED DESCRIPTION: The whole part's digits. */
      whole: string;
      /** AI-GENERATED DESCRIPTION: The fraction part's numerator. */
      numerator: string;
      /** AI-GENERATED DESCRIPTION: The fraction part's denominator. */
      denominator: string;
    }
  | {
      notation: "percent";
      /** AI-GENERATED DESCRIPTION: Whether a minus sign goes in front. */
      negative: boolean;
      /**
       * AI-GENERATED DESCRIPTION: The digits before the percent sign, such
       * as `"12.5"`.
       */
      digits: string;
    }
  | {
      notation: "scientific";
      /** AI-GENERATED DESCRIPTION: Whether a minus sign goes in front. */
      negative: boolean;
      /** AI-GENERATED DESCRIPTION: The mantissa's digits, such as `"1.20"`. */
      mantissa: string;
      /** AI-GENERATED DESCRIPTION: The power of ten. */
      exponent: number;
    };

/**
 * AI-GENERATED DESCRIPTION: The notation and digits to write `rational`
 * with, from its value and style. Printers share it so that every output
 * format writes a rational's digits the same way.
 *
 * When the style asks for a notation the value can't be written in, such
 * as a decimal for ⅓, it falls back to an integer or fraction, as for no
 * style.
 *
 * @example
 * ```ts
 * import { decimal, spellRational } from "@math-libraries/structs";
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
