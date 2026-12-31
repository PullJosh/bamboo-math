import type {
  Apply,
  DivideStyle,
  MultiplyStyle,
  Approximate,
  Binding,
  Call,
  ConstantOf,
  ConstantName,
  Derivative,
  FunctionDerivative,
  FiniteSet,
  Bracket,
  Interval,
  Lambda,
  Integral,
  Summation,
  Product,
  Condition,
  Piecewise,
  PiecewiseStyle,
  Limit,
  Matrix,
  MatrixStyle,
  Node,
  Rational,
  Relation,
  RelationOperator,
  SetBuilder,
  SymbolNode,
  System,
  Tuple,
  Vector,
  VectorStyle,
} from "./node.js";
import { foldsMinus, isUngroupedSum } from "./canonical.js";
import { constantNames } from "./known-constants.js";
import {
  abs as absoluteValue,
  oppositeOf,
  parseDecimal,
  placesNeeded,
  rationalFromBigInts,
  shiftPoint,
  splitExponent,
  toBigInt,
  type IntegerLike,
} from "./rational.js";

/**
 * Lets you write numbers and names directly when you build math, as in
 * `add("x", 1)`. Wherever a function here asks for a `NodeLike`, you can pass:
 *
 * - a string, which is a symbol with that name: `"x"` or `"speed"`
 * - a number or bigint, which is that exact number: `1` or `0.5`
 * - a {@link Node}, which is any piece of math you've already built
 *
 * A string is always a name, and is never parsed. `"2"` is a symbol called 2,
 * not the number, and `"x + 1"` is a symbol with an odd name.
 *
 * To do the same conversion in a function of your own, use {@link toNode}.
 */
export type NodeLike = Node | number | bigint | string;

/** A symbol, given as itself or by its name. */
const toSymbol = (s: string | SymbolNode): SymbolNode =>
  typeof s === "string" ? symbol(s) : s;

/**
 * Turns a number, bigint or string into a node, which is one piece of math. The
 * functions that build math, such as {@link add}, already do this to what you
 * give them, so you need it only for a value that stands alone or for functions
 * of your own that accept a {@link NodeLike}.
 *
 * A string becomes a symbol with that name, even if it looks like a number or a
 * formula. A number becomes an exact {@link Rational}, so `toNode(0.1)` is
 * exactly 1/10. A node comes back unchanged.
 *
 * @param value - The number, name or node to convert.
 *
 * @example
 * ```ts
 * import { toNode } from "@bamboo-math/structs";
 *
 * toNode("x"); // the symbol x
 * toNode(0.1); // the exact number 1/10
 * ```
 *
 * @throws {RangeError} If `value` is `NaN` or infinite.
 */
export function toNode(value: NodeLike): Node {
  if (typeof value === "string") return symbol(value);
  if (typeof value === "bigint") return rationalFromBigInts(value, 1n);
  if (typeof value === "number") {
    if (Number.isInteger(value)) return integer(value);
    if (!Number.isFinite(value)) {
      throw new RangeError(`${value} is not a finite number`);
    }
    const { mantissa, exponent } = splitExponent(String(value));
    const { numerator, denominator } = parseDecimal(
      shiftPoint(mantissa, exponent),
    );
    return rationalFromBigInts(numerator, denominator);
  }
  return value;
}

/**
 * Changes how some math is written without changing what it means. For example,
 * it can turn `d/dx y` into `dy/dx`, or `arcsin` into `sin⁻¹`. It returns a
 * copy, and leaves the original alone.
 *
 * Many common styles have a shorter way: `multiply.times(3, 4)` is `3 × 4`, for
 * example, and {@link grouped} adds brackets.
 *
 * The new style replaces the old one completely, including any brackets around
 * the math. To keep the old style, spread it in:
 * `withStyle(node, { ...node.style, notation: "fraction" })`.
 *
 * @param node - The math to restyle.
 * @param style - The new style. What it can contain depends on the kind of
 * math, and is listed under `style` on that kind's page, such as
 * {@link Derivative}.
 * @typeParam N - The type of `node`, which is also the type you get back.
 *
 * @example
 * ```ts
 * import { derivative, withStyle } from "@bamboo-math/structs";
 *
 * withStyle(derivative("y", "x"), { notation: "fraction" }); // dy/dx
 * ```
 */
export function withStyle<N extends Node & { style?: unknown }>(
  node: N,
  style: NonNullable<N["style"]>,
): N {
  return { ...node, style };
}

// Numbers

// Over zero the result is the division, since builders never throw on math
// (structs ADR 0003).

/**
 * Makes an exact number from an integer, or from the top and bottom of a
 * fraction. `rational(5)` is 5, and `rational(2, 4)` is ½.
 *
 * The fraction is reduced to lowest terms, and nothing records that you wrote
 * it as 2/4. Use this when only the value matters. To keep a fraction as
 * written, use {@link fraction}. For an integer, {@link integer} does the same
 * thing.
 *
 * @param numerator - The integer.
 *
 * @throws {RangeError} If either part is a number that isn't a safe integer,
 * such as `2 ** 60`. Pass a bigint or a string instead.
 * @throws {SyntaxError} If either part is a string that isn't an integer.
 */
export function rational(numerator: IntegerLike): Rational;
/**
 * Makes the exact number `numerator / denominator`, in lowest terms.
 *
 * When `denominator` is zero there's no such number, so you get the division
 * `numerator / 0` instead, as an {@link Apply} (an operation on other math).
 *
 * @param numerator - The top of the fraction.
 * @param denominator - The bottom of the fraction.
 *
 * @throws {RangeError} If either part is a number that isn't a safe integer,
 * such as `2 ** 60`. Pass a bigint or a string instead.
 * @throws {SyntaxError} If either part is a string that isn't an integer.
 */
export function rational(
  numerator: IntegerLike,
  denominator: IntegerLike,
): Rational | Apply<"divide">;
export function rational(
  numerator: IntegerLike,
  denominator: IntegerLike = 1n,
): Rational | Apply<"divide"> {
  const n = toBigInt(numerator);
  const d = toBigInt(denominator);
  if (d === 0n) return overZero(n);
  return rationalFromBigInts(n, d);
}

/** `n / 0`, which is what a rational over zero was written as. */
const overZero = (n: bigint): Apply<"divide"> => apply("divide", [n, 0n]);

/**
 * Makes an exact integer, such as `integer(42)` or `integer(-3)`.
 *
 * You often don't need it, since functions such as {@link add} also take plain
 * numbers: `add("x", 42)`. It's for when the integer is the whole expression,
 * or when it's too large for a JavaScript number to hold exactly.
 *
 * @param value - The integer.
 *
 * @example
 * ```ts
 * import { integer } from "@bamboo-math/structs";
 *
 * integer(42);
 * integer("123456789012345678901234567890"); // every digit is kept
 * ```
 *
 * @throws {RangeError} If `value` is a number that isn't a safe integer, such
 * as `2 ** 60`. Pass a bigint or a string for larger integers.
 * @throws {SyntaxError} If `value` is a string that isn't an integer.
 */
export function integer(value: IntegerLike): Rational {
  return rationalFromBigInts(toBigInt(value), 1n);
}

/**
 * The places to record when `written` were written for a value that needs
 * `needed`: nothing when they're the same.
 */
const extraPlaces = (written: number, needed: number | undefined) =>
  needed !== undefined && written > needed ? { places: written } : {};

/**
 * Makes an exact number from a decimal, and remembers how you wrote it. So
 * `"0.50"` is exactly ½, and is still written `0.50`.
 *
 * The number is a string because a JavaScript number can't tell `0.50` from
 * `0.5`. If that doesn't matter, you can pass a plain number such as `0.5` to
 * the functions that build math, and it's just as exact.
 *
 * @param digits - The decimal, such as `"0.50"`, `"-3.2"`, `".5"` or `"30."`.
 * Extra zeros at the end, a missing zero at the start and a point at the end
 * are all kept.
 *
 * @example
 * ```ts
 * import { decimal, equals, fraction } from "@bamboo-math/structs";
 *
 * decimal("0.50"); // ½, written 0.50
 * equals(decimal("0.50"), fraction(1, 2)); // → true
 * ```
 *
 * @throws {SyntaxError} If `digits` isn't a plain decimal. Exponents such as
 * `"1e3"` aren't accepted; use {@link scientific}.
 */
export function decimal(digits: string): Rational {
  const { numerator, denominator, places, leadingZero, point } =
    parseDecimal(digits);
  return rationalFromBigInts(numerator, denominator, {
    notation: "decimal",
    ...extraPlaces(places, placesNeeded(numerator, denominator)),
    ...(!leadingZero && { leadingZero: false }),
    ...(point && places === 0 && { trailingPoint: true }),
  });
}

/**
 * How many times the parts of a fraction written over `denominator` are
 * those of `value`, which is in lowest terms: nothing for 1.
 */
function scaleOf(value: Rational, denominator: bigint) {
  const scale = absoluteValue(denominator) / BigInt(value.denominator);
  return scale === 1n ? {} : { scale: String(scale) };
}

/**
 * Makes a fraction of two integers, and remembers how you wrote it.
 * `fraction(2, 4)` is the number ½, and is still written `2/4`.
 *
 * A fraction with anything else in it, such as `x/2`, is a division: use
 * {@link divide}. If you only want the value, {@link rational} gives ½ with no
 * record of the 2 and the 4.
 *
 * A minus sign stays where you put it, unless you put it on the bottom:
 * `fraction(-1, 2)` is written `(−1)/2`, and `fraction(1, -2)` has its minus in
 * front, `−1/2`.
 *
 * When `denominator` is zero there's no such number, so you get the division
 * `numerator / 0` instead.
 *
 * @param numerator - The top of the fraction.
 * @param denominator - The bottom of the fraction.
 *
 * @throws {RangeError} If either part is a number that isn't a safe integer.
 * @throws {SyntaxError} If either part is a string that isn't an integer.
 */
export function fraction(
  numerator: IntegerLike,
  denominator: IntegerLike,
): Rational | Apply<"divide"> {
  const n = toBigInt(numerator);
  const d = toBigInt(denominator);
  if (d === 0n) return overZero(n);
  const value = rationalFromBigInts(n, d);
  return withStyle(value, {
    notation: "fraction",
    ...scaleOf(value, d),
    ...(n < 0n && d > 0n && { sign: "numerator" as const }),
  });
}

/**
 * Makes a mixed number, which is a whole number and a fraction together.
 * `mixed(1, 1, 2)` is 1½, an exact number with the value 3/2.
 *
 * For a negative number, make `whole` negative: `mixed(-1, 1, 2)` is −1½, not
 * −½.
 *
 * When `denominator` is zero there's no such number, so you get the sum it
 * stands for instead: `mixed(1, 2, 0)` is `1 + 2/0`.
 *
 * @param whole - The whole number in front. Its sign is the sign of the result.
 * @param numerator - The top of the fraction. It shouldn't be negative.
 * @param denominator - The bottom of the fraction. It shouldn't be negative.
 *
 * @throws {RangeError} If any part is a number that isn't a safe integer.
 * @throws {SyntaxError} If any part is a string that isn't an integer.
 */
export function mixed(
  whole: IntegerLike,
  numerator: IntegerLike,
  denominator: IntegerLike,
): Rational | Apply<"add"> | Apply<"negate"> {
  const w = toBigInt(whole);
  const n = toBigInt(numerator);
  const d = toBigInt(denominator);
  if (d === 0n) {
    const sum = add(absoluteValue(w), overZero(n));
    return w < 0n ? negate(sum) : sum;
  }
  const magnitude = absoluteValue(w) * d + n;
  const value = rationalFromBigInts(w < 0n ? -magnitude : magnitude, d);
  return withStyle(value, { notation: "mixed", ...scaleOf(value, d) });
}

/**
 * Makes a percentage, such as `percent("12.5")` for 12.5%. It's stored as an
 * exact number, 1/8 here, along with the fact that it's written as a
 * percentage.
 *
 * @param digits - The number before the percent sign, such as `"12.5"`. It's a
 * string so that zeros at the end are kept, as in `"12.50"`.
 *
 * @throws {SyntaxError} If `digits` isn't a plain decimal.
 */
export function percent(digits: string): Rational {
  const { numerator, denominator, places } = parseDecimal(digits);
  return rationalFromBigInts(numerator, denominator * 100n, {
    notation: "percent",
    ...extraPlaces(places, placesNeeded(numerator, denominator)),
  });
}

/**
 * Makes an exact number written in scientific notation. `scientific("1.20", 3)`
 * is `1.20 × 10³`, whose value is 1200.
 *
 * @param mantissa - The number before the `×`, such as `"1.20"`. It's a string
 * so that zeros at the end are kept.
 * @param exponent - The power of ten, which can be negative.
 *
 * @throws {SyntaxError} If `mantissa` isn't a plain decimal, or `exponent` is a
 * string that isn't an integer.
 * @throws {RangeError} If `exponent` is a number that isn't a safe integer.
 */
export function scientific(mantissa: string, exponent: IntegerLike): Rational {
  const { numerator, denominator, places } = parseDecimal(mantissa);
  const power = toBigInt(exponent);
  const scale = 10n ** absoluteValue(power);
  return rationalFromBigInts(
    power < 0n ? numerator : numerator * scale,
    power < 0n ? denominator * scale : denominator,
    {
      notation: "scientific",
      exponent: Number(power),
      ...extraPlaces(places, placesNeeded(numerator, denominator)),
    },
  );
}

/**
 * Makes a number that's only known to some of its digits, such as 3.14159 for
 * π. Bamboo never treats it as exact. For a number that is exact, such as a
 * price of 0.50, use {@link decimal} instead.
 *
 * @param value - The number, or its digits as a string. Exponents are fine:
 * `"2.50e3"` is stored as `"2500"`, and `1e-7` as `"0.0000001"`.
 * @param significantDigits - How many of the digits can be relied on. By
 * default it's all the ones in `value`, not counting zeros at the start or an
 * exponent, so `"2.50e3"` has 3.
 *
 * @example
 * ```ts
 * import { approximate } from "@bamboo-math/structs";
 *
 * approximate(3.14159); // 6 significant digits
 * approximate(3.14159, 3); // only the first 3 can be relied on
 * ```
 *
 * @throws {RangeError} If `value` is `NaN` or infinite.
 * @throws {SyntaxError} If `value` is a string that isn't a decimal.
 */
export function approximate(
  value: string | number,
  significantDigits?: number,
): Approximate {
  if (typeof value === "number" && !Number.isFinite(value)) {
    throw new RangeError(`${value} is not a finite number`);
  }
  const { mantissa, exponent } = splitExponent(String(value));
  parseDecimal(mantissa);
  return {
    kind: "approximate",
    value: shiftPoint(mantissa, exponent),
    significantDigits:
      significantDigits ??
      mantissa.replace(/^[+-]?[0.]*/, "").replace(".", "").length,
  };
}

// Names

/**
 * Makes a letter or name to use in math, such as `x`, `θ` or `x₁`.
 *
 * Functions such as {@link add} also take a plain string, so you usually write
 * `add("x", 1)` and skip this. You need it for a name with a subscript, or for
 * a symbol that stands alone.
 *
 * Names with a fixed meaning, such as `π` and `sin`, are in {@link constants}.
 * `symbol("pi")` is only a symbol called "pi".
 *
 * @param name - The name, which can be any text.
 * @param subscript - What to write below and after the name, if anything. It
 * can be a number, a name or any other math.
 *
 * @example
 * ```ts
 * import { add, symbol } from "@bamboo-math/structs";
 *
 * symbol("x", 1); // x₁
 * symbol("x", add("n", 1)); // x with the subscript n + 1
 * ```
 */
export function symbol(name: string, subscript?: NodeLike): SymbolNode {
  return subscript === undefined
    ? { kind: "symbol", name }
    : { kind: "symbol", name, subscript: toNode(subscript) };
}

/**
 * Holds the numbers, sets and functions whose names have a fixed meaning. Use
 * `constants.pi` for π, `constants.reals` for the set of real numbers ℝ, or
 * `constants.sin` for the sine function. {@link ConstantName} lists them all.
 *
 * Use these rather than strings: `"pi"` and `"sin"` would be ordinary symbols
 * with those names, with no meaning attached.
 *
 * To write an inverse trig function as `sin⁻¹` rather than `arcsin`, use
 * `withStyle(constants.arcsin, { notation: "inverse" })`.
 *
 * @example
 * ```ts
 * import { call, constants, multiply } from "@bamboo-math/structs";
 *
 * multiply.implicit(2, constants.pi); // 2π
 * call(constants.sin, "x"); // sin(x)
 * ```
 */
export const constants: { readonly [N in ConstantName]: ConstantOf<N> } =
  Object.fromEntries(
    constantNames.map((name) => [name, { kind: "constant", name }]),
  ) as {
    readonly [N in ConstantName]: ConstantOf<N>;
  };

// Operations

/**
 * Makes an operation from its name, such as `apply("add", ["x", 1])` for
 * `x + 1`. It's mostly for operators that you've defined yourself, in a
 * {@link Context}. For the ones that come with Bamboo, functions such as
 * {@link add} and {@link multiply} are shorter and safer.
 *
 * They're safer because `apply` does no tidying. Bamboo expects a sum inside a
 * sum to be merged into it, and `add` does that, but
 * `apply("add", [1, add(2, 3)])` keeps them separate. You can fix the result
 * with {@link canonicalShape}.
 *
 * @param operator - The operation's name, such as `"add"` (see
 * {@link BuiltinOperator}), or the name of one you've defined.
 * @param args - What the operation works on, in order.
 * @param style - How the operation is written, such as `{ sign: "dot" }` for a
 * product. TypeScript only allows the styles that this operator has. See
 * {@link Apply} for what they are.
 * @typeParam O - The operator's name.
 *
 * @example
 * ```ts
 * import { apply } from "@bamboo-math/structs";
 *
 * apply("mod", [17, 5]); // an operator of your own
 * apply("multiply", [2, "x"], { sign: "implicit" }); // 2x
 * ```
 */
export function apply<O extends string>(
  operator: O,
  args: readonly NodeLike[],
  style?: Apply<O>["style"],
): Apply<O> {
  return {
    kind: "apply",
    operator,
    args: args.map(toNode),
    ...(style && { style }),
  } as unknown as Apply<O>;
}

// Sums flatten unless grouped (structs ADR 0001).

/**
 * Adds two or more things together: `add("x", 1)` is `x + 1`. It builds the sum
 * without working it out, so `add(1, 2)` stays `1 + 2`.
 *
 * A sum inside a sum becomes part of it. `add("a", add("b", "c"))` is
 * `a + b + c`, one sum with three terms. To keep the inner one separate, as in
 * `a + (b + c)`, put it in brackets with {@link grouped}.
 *
 * @param terms - What to add, in order. Each can be a number, a name or any
 * other math.
 */
export const add = (...terms: NodeLike[]): Apply<"add"> =>
  apply("add", terms.map(toNode).flatMap(termsOf));

/** The terms `node` stands for in a sum: its own, if it's a sum not in brackets. */
const termsOf = (node: Node): readonly Node[] =>
  isUngroupedSum(node) ? node.args : [node];

// A difference is a sum with a negated term (structs ADR 0001).

/**
 * Subtracts `b` from `a`: `subtract("x", "y")` is `x − y`.
 *
 * The result is a sum, because there's no separate kind of math for
 * subtraction. `x − y` is stored as `x` plus the negative of `y`, and `x − 2`
 * as `x` plus −2. It's still written with a minus sign.
 *
 * @param a - What to subtract from.
 * @param b - What to subtract.
 */
export const subtract = (a: NodeLike, b: NodeLike): Apply<"add"> =>
  add(a, negate(b));
// `±` is unary only, so `a ± b` has the same shape as subtraction (structs
// ADR 0001).

/**
 * Writes a plus-or-minus sign: `plusMinus(3)` is `±3`, and `plusMinus("x", 1)`
 * is `x ± 1`.
 *
 * @param a - What to put after the sign.
 */
export function plusMinus(a: NodeLike): Apply<"plusMinus">;
/**
 * Makes `a ± b`. The result is a sum, whose terms are `a` and `±b`. Subtraction
 * works the same way.
 *
 * @param a - What to put before the sign.
 * @param b - What to put after the sign.
 */
export function plusMinus(a: NodeLike, b: NodeLike): Apply<"add">;
/**
 * Makes `±a`, or `a ± b` if there's a `b`. This is for when your code doesn't
 * know ahead of time whether there is one.
 *
 * @param a - What to put after the sign, or before it if there's a `b`.
 * @param b - What to put after the sign, if there's something before it.
 */
export function plusMinus(
  a: NodeLike,
  b?: NodeLike,
): Apply<"plusMinus"> | Apply<"add">;
export function plusMinus(
  a: NodeLike,
  b?: NodeLike,
): Apply<"plusMinus"> | Apply<"add"> {
  return b === undefined
    ? apply("plusMinus", [a])
    : add(a, apply("plusMinus", [b]));
}
// A minus on a rational that isn't negative folds into it (structs ADR 0001).

/**
 * Puts a minus sign in front of some math: `negate("x")` is `−x`. A number just
 * becomes negative, so `negate(2)` is the number −2.
 *
 * For the opposite of a condition, "not", use {@link not}.
 *
 * @param a - The name or operation to negate.
 */
export function negate(a: string | SymbolNode | Apply): Apply<"negate">;
/**
 * When `a` is an exact number that isn't already negative, you get the negative
 * number, written the same way: `negate(decimal("0.5"))` is the decimal −0.5. A
 * negative number gets a second minus sign instead, so `negate(-2)` is `−(−2)`.
 *
 * @param a - The math to negate.
 */
export function negate(a: NodeLike): Apply<"negate"> | Rational;
export function negate(a: NodeLike): Apply<"negate"> | Rational {
  const node = toNode(a);
  return foldsMinus(node) ? oppositeOf(node) : apply("negate", [node]);
}

/**
 * Tidies an operation that you built or changed by hand, so that it's stored
 * the way the rest of Bamboo expects. You don't need it for math made with
 * functions such as {@link add} and {@link negate}, which already do this.
 *
 * The same math can be put together in more than one way, and Bamboo picks one
 * of them. There are two rules: a sum directly inside a sum is merged into it,
 * unless it's in brackets, and a minus sign in front of a positive number or
 * zero becomes part of the number. Breaking them makes {@link equals} say that
 * two copies of the same math are different.
 *
 * It only fixes `node` itself, not the math inside it. If nothing needs fixing,
 * you get the same object back. It doesn't simplify: `x + 0` stays as it is.
 *
 * @param node - The operation to tidy. Any other kind of math comes back
 * unchanged.
 *
 * @example
 * ```ts
 * import { add, canonicalShape } from "@bamboo-math/structs";
 *
 * const sum = add("a", "b");
 * const changed = { ...sum, args: [add("x", "y"), sum.args[1]!] };
 * canonicalShape(changed); // x + y + b, one sum with three terms
 * ```
 */
export function canonicalShape(node: Node): Node {
  if (node.kind !== "apply") return node;
  if (node.operator === "add" && node.args.some(isUngroupedSum)) {
    return { ...node, args: node.args.flatMap(termsOf) };
  }
  if (node.operator === "negate" && node.args.length === 1) {
    const [operand] = node.args;
    if (foldsMinus(operand!)) return oppositeOf(operand);
  }
  return node;
}
const multiplyWritten =
  (sign: NonNullable<MultiplyStyle["sign"]>) =>
  (...factors: NodeLike[]): Apply<"multiply"> =>
    apply("multiply", factors, { sign });

/**
 * Multiplies two or more things together: `multiply(2, "x")` is 2 times x. It
 * builds the product without working it out.
 *
 * To choose the sign that's written, call one of its variants:
 * `multiply.implicit(2, "x")` is `2x`, `multiply.times(3, 4)` is `3 × 4` and
 * `multiply.dot(3, 4)` is `3 · 4`. Plain `multiply` leaves the choice to
 * whatever displays the math. The sign doesn't affect the meaning, so
 * {@link equals} says they're all the same.
 *
 * A product inside a product stays separate: `multiply(2, multiply(3, 4))` has
 * two factors. This is different from {@link add}, which merges a sum inside a
 * sum.
 */
export const multiply = Object.assign(
  (...factors: NodeLike[]): Apply<"multiply"> => apply("multiply", factors),
  {
    /** Makes a product written with no sign, as `2x`. */
    implicit: multiplyWritten("implicit"),
    /** Makes a product written with `×`, as `3 × 4`. */
    times: multiplyWritten("times"),
    /** Makes a product written with `·`, as `3 · 4`. */
    dot: multiplyWritten("dot"),
  },
);
const divideWritten =
  (notation: NonNullable<DivideStyle["notation"]>) =>
  (a: NodeLike, b: NodeLike): Apply<"divide"> =>
    apply("divide", [a, b], { notation });

const quotient = (a: NodeLike, b: NodeLike): Apply<"divide"> =>
  apply("divide", [a, b]);
/**
 * Divides one thing by another: `divide("x", 2)` is x/2, written as a fraction
 * with a bar. The first argument goes on top.
 *
 * To write it another way, call `divide.slash("x", 2)` for `x/2` on one line,
 * or `divide.obelus(6, 3)` for `6 ÷ 3`.
 *
 * It doesn't work anything out, so `divide(2, 4)` is a division of 2 by 4, and
 * isn't the number ½. To make a fraction that is a number, use {@link fraction}
 * or {@link rational}.
 */
export const divide = Object.assign(quotient, {
  /** Makes a division written with a slash, as `6/3`. */
  slash: divideWritten("slash"),
  /** Makes a division written with `÷`, as `6 ÷ 3`. */
  obelus: divideWritten("obelus"),
});
/**
 * Raises one thing to the power of another: `power("x", 2)` is `x²`. The first
 * argument is the base, and the second is the exponent.
 *
 * When the base is a function call, `power.onFunction` writes the exponent on
 * the function's name. `power.onFunction(call(constants.sin, "x"), 2)` is
 * written `sin²(x)`, and means the same as `(sin(x))²`.
 */
export const power = Object.assign(
  (base: NodeLike, exponent: NodeLike): Apply<"power"> =>
    apply("power", [base, exponent]),
  {
    /**
     * Makes the power of a function call with the exponent written on the
     * function's name, as `sin²x` for `(sin x)²`.
     */
    onFunction: (base: Call, exponent: NodeLike): Apply<"power"> =>
      apply("power", [base, exponent], { onFunction: true }),
  },
);
/**
 * Makes a root, such as `root("x", 3)` for the cube root `∛x`. For a square
 * root, {@link sqrt} is shorter.
 *
 * @param radicand - What's under the root sign. It comes first.
 * @param index - Which root to take: 3 for a cube root.
 */
export const root = (radicand: NodeLike, index: NodeLike): Apply<"root"> =>
  apply("root", [radicand, index]);
/**
 * Makes a square root: `sqrt("x")` is `√x`. It takes one argument, what's under
 * the root sign.
 *
 * The result is the same as `root("x", 2)`, so code that handles {@link root}
 * handles square roots too. The 2 isn't written. To write it, as in `²√x`, call
 * `sqrt.showIndex("x")`.
 */
export const sqrt = Object.assign(
  (radicand: NodeLike): Apply<"root"> => root(radicand, integer(2)),
  {
    /** Makes a square root with its 2 written, `²√x`. */
    showIndex: (radicand: NodeLike): Apply<"root"> =>
      withStyle(sqrt(radicand), { showIndex: true }),
  },
);
/**
 * Makes an absolute value: `abs("x")` is `|x|`. To write it as a function,
 * `abs(x)`, call `abs.function("x")`. Both mean the same.
 */
export const abs = Object.assign(
  (a: NodeLike): Apply<"abs"> => apply("abs", [a]),
  {
    /** Makes an absolute value written `abs(a)`. */
    function: (a: NodeLike): Apply<"abs"> =>
      apply("abs", [a], { notation: "function" }),
  },
);
/**
 * Makes the sign function, written `sgn x`. Its value is −1 when `x` is
 * negative, 0 when it's zero and 1 when it's positive. To make `x` negative,
 * use {@link negate}.
 *
 * @param a - The number whose sign to take.
 */
export const sign = (a: NodeLike): Apply<"sign"> => apply("sign", [a]);
/**
 * Makes a factorial: `factorial("n")` is `n!`.
 *
 * @param a - What goes before the exclamation mark.
 */
export const factorial = (a: NodeLike): Apply<"factorial"> =>
  apply("factorial", [a]);
/**
 * Combines conditions that must all be true. `and(gt("x", 0), lt("x", 5))`
 * means that `x` is greater than 0 and less than 5.
 *
 * It's written with the logic symbol `∧`. To write the word "and" instead, use
 * `withStyle(and(…), { notation: "words" })`. For a range such as `0 < x < 5`,
 * {@link chain} makes one relation of it.
 *
 * @param args - The conditions, such as equations and inequalities. Each should
 * be a {@link Condition}.
 */
export const and = (...args: NodeLike[]): Apply<"and"> => apply("and", args);
/**
 * Combines conditions when any one of them is enough.
 * `or(eq("x", 2), eq("x", -2))` means that `x` is 2 or −2.
 *
 * It's written with the logic symbol `∨`. To write the word "or" instead, use
 * `withStyle(or(…), { notation: "words" })`.
 *
 * @param args - The conditions, such as equations and inequalities. Each should
 * be a {@link Condition}.
 */
export const or = (...args: NodeLike[]): Apply<"or"> => apply("or", args);
/**
 * Reverses a condition: `not(gt("x", 0))` means that `x` isn't greater than 0.
 * It's written with the logic symbol `¬`. To write the word "not" instead, use
 * `withStyle(not(…), { notation: "words" })`.
 *
 * For the opposite of a number, use {@link negate}. For `x ≠ 0`, {@link ne} is
 * shorter.
 *
 * @param a - The condition to reverse, such as an equation or inequality.
 */
export const not = (a: NodeLike): Apply<"not"> => apply("not", [a]);
/**
 * Combines sets into one that has everything in any of them: `union("A", "B")`
 * is `A ∪ B`.
 *
 * @param sets - The sets to combine: a {@link finiteSet}, an {@link interval},
 * a name such as `"A"`, or anything else that stands for a set.
 */
export const union = (...sets: NodeLike[]): Apply<"union"> =>
  apply("union", sets);
/**
 * Makes the set of everything that several sets have in common:
 * `intersection("A", "B")` is `A ∩ B`.
 *
 * @param sets - The sets to compare: a {@link finiteSet}, an {@link interval},
 * a name such as `"A"`, or anything else that stands for a set.
 */
export const intersection = (...sets: NodeLike[]): Apply<"intersection"> =>
  apply("intersection", sets);
/**
 * Takes one set away from another. `setDifference("A", "B")` is `A ∖ B`, which
 * is everything in A that isn't in B.
 *
 * @param a - The set to start from.
 * @param b - The set to take away.
 */
export const setDifference = (
  a: NodeLike,
  b: NodeLike,
): Apply<"setDifference"> => apply("setDifference", [a, b]);

/**
 * Puts brackets around some math: `grouped(add("x", 1))` is `(x + 1)`. If it
 * already has brackets, the new ones go outside them.
 *
 * You don't need this to keep math correct. `multiply(2, add("x", 1))` already
 * means 2 times the whole sum, with or without brackets recorded. Use it to
 * keep brackets that someone wrote, or to choose which kind to show.
 *
 * Brackets never change a value, but they do change one thing about how math is
 * stored: a sum in brackets stays separate when you {@link add} to it. So
 * `a + (b + c)` has two terms.
 *
 * @param node - The math to put brackets around.
 * @param bracket - The kind of bracket: `"round"` (the default), `"square"` or
 * `"curly"`.
 * @typeParam N - The type of `node`, which is also the type you get back.
 *
 * @example
 * ```ts
 * import { add, grouped } from "@bamboo-math/structs";
 *
 * grouped(add("x", 1), "square"); // [x + 1]
 * add("a", grouped(add("b", "c"))); // a + (b + c), with two terms
 * ```
 */
export function grouped<N extends Node>(node: N, bracket?: Bracket): N;
/**
 * Puts brackets around a name or number: `grouped("x")` is `(x)`.
 *
 * @param node - The name or number to put brackets around.
 * @param bracket - The kind of bracket: `"round"` (the default), `"square"` or
 * `"curly"`.
 */
export function grouped(
  node: string | number | bigint,
  bracket?: Bracket,
): Node;
export function grouped(node: NodeLike, bracket: Bracket = "round"): Node {
  const value = toNode(node);
  const brackets = [bracket, ...(value.style?.grouped ?? [])];
  return { ...value, style: { ...value.style, grouped: brackets } } as Node;
}

// Relations

/**
 * Makes a chain of inequalities or equations, such as `1 < x ≤ 3`. Write it as
 * you'd read it, with each sign between the math on either side:
 * `chain(1, "lt", "x", "le", 3)`.
 *
 * For a single sign, {@link eq}, {@link lt} and the others are shorter.
 *
 * If the chain ends on a sign, as in `chain(1, "lt")`, it's built anyway. To
 * check for mistakes like that, use {@link validate}.
 *
 * @param first - The math at the start of the chain.
 * @param rest - A sign, then the math after it, as many times as you like. The
 * signs are `"eq"` (=), `"ne"` (≠), `"lt"` (<), `"le"` (≤), `"gt"` (>) and
 * `"ge"` (≥).
 */
export function chain(
  first: NodeLike,
  ...rest: (NodeLike | RelationOperator)[]
): Relation {
  const operators: RelationOperator[] = [];
  const operands: Node[] = [toNode(first)];
  for (let i = 0; i < rest.length; i += 2) {
    operators.push(rest[i] as RelationOperator);
    if (i + 1 < rest.length) operands.push(toNode(rest[i + 1] as NodeLike));
  }
  return { kind: "relation", operators, operands };
}

const relation =
  (operator: RelationOperator) =>
  (left: NodeLike, right: NodeLike): Relation =>
    chain(left, operator, right);

/**
 * Makes an equation: `eq("x", 5)` is `x = 5`. This describes the equation, and
 * doesn't check whether it's true. To compare two pieces of math, use
 * {@link equals}.
 */
export const eq = relation("eq");
/** Says that two things aren't equal: `ne("x", 0)` is `x ≠ 0`. */
export const ne = relation("ne");
/**
 * Makes a "less than" inequality: `lt("x", 5)` is `x < 5`. For a range such as
 * `1 < x < 5`, use {@link chain}.
 */
export const lt = relation("lt");
/**
 * Makes a "less than or equal to" inequality: `le("x", 5)` is `x ≤ 5`. For a
 * range such as `1 ≤ x ≤ 5`, use {@link chain}.
 */
export const le = relation("le");
/** Makes a "greater than" inequality: `gt("x", 5)` is `x > 5`. */
export const gt = relation("gt");
/** Makes a "greater than or equal to" inequality: `ge("x", 5)` is `x ≥ 5`. */
export const ge = relation("ge");

/**
 * Groups equations or inequalities that must all be true at once, such as the
 * simultaneous equations `x + y = 3` and `x − y = 1`.
 *
 * @param relations - The equations and inequalities, made with functions such
 * as {@link eq} and {@link lt}.
 *
 * @example
 * ```ts
 * import { add, eq, subtract, system } from "@bamboo-math/structs";
 *
 * system(eq(add("x", "y"), 3), eq(subtract("x", "y"), 1));
 * ```
 */
export function system(...relations: Relation[]): System {
  return { kind: "system", relations };
}

// Sets

/**
 * Makes a set by listing what's in it: `finiteSet(1, 2, 3)` is `{1, 2, 3}`.
 * With nothing listed, it's the empty set, written `{}`. To write that as `∅`,
 * use {@link emptySet}.
 *
 * @param elements - What's in the set. If you list something twice, it stays
 * there twice.
 */
export function finiteSet(...elements: NodeLike[]): FiniteSet {
  return { kind: "finiteSet", elements: elements.map(toNode) };
}

/**
 * Makes the empty set, written `∅`. `finiteSet()` makes the same set written
 * `{}`, and {@link equals} says they're equal.
 */
export function emptySet(): FiniteSet {
  return {
    kind: "finiteSet",
    elements: [],
    style: { emptySymbol: true },
  };
}

/**
 * Makes the set of all numbers between two ends, such as `[0, 1)`. You choose
 * for each end whether it's included. The arguments are in the order you'd
 * write them: `interval("[", 0, 1, ")")`.
 *
 * For a side with no end, use `constants.infinity`, as in
 * `interval("(", 0, constants.infinity, ")")`. On the left, that's
 * `negate(constants.infinity)`.
 *
 * @param open - `"["` to include the lower end, or `"("` to leave it out.
 * @param lower - The lower end.
 * @param upper - The upper end.
 * @param close - `"]"` to include the upper end, or `")"` to leave it out.
 */
export function interval(
  open: "(" | "[",
  lower: NodeLike,
  upper: NodeLike,
  close: ")" | "]",
): Interval {
  return {
    kind: "interval",
    lower: toNode(lower),
    upper: toNode(upper),
    lowerClosed: open === "[",
    upperClosed: close === "]",
  };
}

/**
 * Makes a set described by a rule, such as `{x | x > 0}`, "every x where x is
 * greater than 0". To list what's in a set instead, use {@link finiteSet}.
 *
 * @param element - What goes before the bar, describing each thing in the set.
 * @param bindings - The variables that the rule uses. Give each one as a name,
 * or as a pair of the name and the set it comes from:
 * `["k", constants.integers]` for `k ∈ ℤ`.
 * @param conditions - What must be true of those variables, if anything. When
 * there are several conditions, all of them must be true.
 *
 * @example
 * ```ts
 * import { constants, gt, multiply, setBuilder } from "@bamboo-math/structs";
 *
 * setBuilder(multiply(2, "k"), [["k", constants.integers]]); // {2k | k ∈ ℤ}
 * setBuilder("x", ["x"], [gt("x", 0)]); // {x | x > 0}
 * ```
 */
export function setBuilder(
  element: NodeLike,
  bindings: readonly (string | SymbolNode | [string | SymbolNode, NodeLike])[],
  conditions: readonly NodeLike[] = [],
): SetBuilder {
  return {
    kind: "setBuilder",
    element: toNode(element),
    bindings: bindings.map(toBinding),
    conditions: conditions.map(toNode),
  };
}

function toBinding(
  binding: string | SymbolNode | [string | SymbolNode, NodeLike],
): Binding {
  const [variable, domain] = Array.isArray(binding) ? binding : [binding];
  return {
    variable: toSymbol(variable),
    ...(domain !== undefined && { domain: toNode(domain) }),
  };
}

// Functions

/**
 * Uses a function on something: `call("f", "x")` is `f(x)`. The function comes
 * first, then its arguments, so `call("f", "x", "y")` is `f(x, y)`.
 *
 * For a built-in function, pass the one from {@link constants}, as in
 * `call(constants.sin, "x")`. The string `"sin"` would only be a function that
 * happens to be called sin.
 *
 * To leave out the parentheses, as in `sin x`, use
 * `call.bare(constants.sin, "x")`.
 *
 * For a logarithm with a base, put the base second:
 * `call(constants.log, "x", 2)` is `log₂(x)`, and
 * `call.bare(constants.log, "x", 2)` is `log₂ x`. Without one, the base is 10.
 */
export const call = Object.assign(
  (fn: NodeLike, ...args: NodeLike[]): Call => ({
    kind: "call",
    function: toNode(fn),
    args: args.map(toNode),
  }),
  {
    /**
     * Uses a function on one argument, written without parentheses, as in
     * `sin x`. The `base` is only for `log`.
     */
    bare: (fn: NodeLike, arg: NodeLike, base?: NodeLike): Call => ({
      kind: "call",
      function: toNode(fn),
      args: base === undefined ? [toNode(arg)] : [toNode(arg), toNode(base)],
      style: { parentheses: false },
    }),
  },
);

/**
 * Finds the base of a logarithm, such as the 2 in `log₂ x`.
 *
 * You get `undefined` for a logarithm with no base written, which means base
 * 10. You also get it for a call of any other function, so check that it's a
 * `log` first if you need to tell those apart. The natural logarithm, `ln`, is
 * one of those others.
 *
 * @param node - The logarithm, as a {@link Call} (a function used on
 * something).
 *
 * @example
 * ```ts
 * import { call, constants, logBase } from "@bamboo-math/structs";
 *
 * logBase(call(constants.log, "x", 2)); // the number 2
 * logBase(call(constants.log, "x")); // → undefined
 * ```
 */
export function logBase(node: Call): Node | undefined {
  const { function: fn, args } = node;
  const isLog = fn.kind === "constant" && fn.name === "log";
  return isLog && args.length === 2 ? args[1] : undefined;
}

/**
 * Makes a function without giving it a name: `lambda(["x"], power("x", 2))` is
 * `x ↦ x²`, "the function that squares x".
 *
 * To define a function with a name, such as `f(x) = x²`, write an equation
 * instead: `eq(call("f", "x"), power("x", 2))`.
 *
 * @param params - The names of the function's inputs.
 * @param body - What the function gives back.
 */
export function lambda(
  params: readonly (string | SymbolNode)[],
  body: NodeLike,
): Lambda {
  return {
    kind: "lambda",
    params: params.map(toSymbol),
    body: toNode(body),
  };
}

// Calculus

/**
 * Makes the derivative of an expression: `derivative(power("x", 2), "x")` is
 * `d/dx (x²)`. It describes the derivative without finding it. To find it, use
 * `differentiate` from `@bamboo-math/compute`.
 *
 * For a second derivative, repeat the variable. `derivative("y", "x", "x")` is
 * `d²y/dx²`.
 *
 * It's written as `d/dx` in front of the expression. To write it as `dy/dx`,
 * `y′` or `ẏ`, or with `∂`, use {@link withStyle}. For the derivative of a
 * function, such as `f′`, see {@link functionDerivative}.
 *
 * @param body - The expression to differentiate.
 * @param variables - The variable to differentiate by, once for each time.
 * There should be at least one. {@link validate} reports a derivative without
 * any.
 */
export function derivative(
  body: NodeLike,
  ...variables: (string | SymbolNode)[]
): Derivative {
  return {
    kind: "derivative",
    body: toNode(body),
    variables: variables.map(toSymbol),
  };
}

/**
 * Makes the derivative of a function, such as `f′` or `f″`. The result is a
 * function too, so use {@link call} to put something in it: `f′(x)` is
 * `call(functionDerivative("f"), "x")`.
 *
 * For the derivative of an expression, such as `d/dx (x²)`, use
 * {@link derivative}.
 *
 * @param fn - The function: a name such as `"f"`, or one from {@link constants}
 * such as `constants.sin`.
 * @param order - How many times to differentiate: 1 for `f′`, 2 for `f″`. It
 * should be a positive integer. {@link validate} reports one that isn't.
 */
export function functionDerivative(
  fn: NodeLike,
  order = 1,
): FunctionDerivative {
  return { kind: "functionDerivative", function: toNode(fn), order };
}

/**
 * Makes a limit, the value an expression gets close to as a variable gets close
 * to some point. `limit(divide(1, "x"), "x", 0, "right")` is `lim_{x→0⁺} 1/x`.
 * It describes the limit without working it out. To do that, use `findLimit`
 * from `@bamboo-math/compute`.
 *
 * @param body - The expression to take the limit of.
 * @param variable - The variable that moves.
 * @param point - What the variable gets close to. For infinity, use
 * `constants.infinity`.
 * @param side - Which side the variable comes from: `"left"` for `x → 0⁻` or
 * `"right"` for `x → 0⁺`. Leave it out to come from both.
 */
export function limit(
  body: NodeLike,
  variable: string | SymbolNode,
  point: NodeLike,
  side?: "left" | "right",
): Limit {
  return {
    kind: "limit",
    body: toNode(body),
    variable: toSymbol(variable),
    point: toNode(point),
    ...(side && { side }),
  };
}

/**
 * Makes an integral: `integral(power("x", 2), "x")` is `∫ x² dx`, and
 * `integral(power("x", 2), "x", 0, 1)` is `∫₀¹ x² dx`. It describes the
 * integral without working it out. To do that, use `integrate` from
 * `@bamboo-math/compute`.
 *
 * @param body - The expression to integrate.
 * @param variable - The variable to integrate over, the `x` of `dx`.
 */
export function integral(
  body: NodeLike,
  variable: string | SymbolNode,
): Integral;
/**
 * Makes a definite integral, one that goes from `lower` to `upper`.
 *
 * @param body - The expression to integrate.
 * @param variable - The variable to integrate over, the `x` of `dx`.
 * @param lower - Where to start, written at the bottom of the sign.
 * @param upper - Where to stop, written at the top of the sign. For infinity,
 * use `constants.infinity`.
 */
export function integral(
  body: NodeLike,
  variable: string | SymbolNode,
  lower: NodeLike,
  upper: NodeLike,
): Integral;
export function integral(
  body: NodeLike,
  variable: string | SymbolNode,
  lower?: NodeLike,
  upper?: NodeLike,
): Integral {
  return {
    kind: "integral",
    body: toNode(body),
    variable: toSymbol(variable),
    ...(lower !== undefined &&
      upper !== undefined && {
        bounds: { lower: toNode(lower), upper: toNode(upper) },
      }),
  };
}

/**
 * Makes a sum written with a sigma, which adds up an expression as a variable
 * counts from one number to another. `summation(power("n", 2), "n", 1, 5)` is
 * `∑_{n=1}^5 n²`, which stands for 1² + 2² + 3² + 4² + 5².
 *
 * To write out the terms yourself, use {@link add}.
 *
 * @param body - The expression to add up.
 * @param variable - The variable that counts, going up by one each time.
 * @param lower - The variable's first value.
 * @param upper - The variable's last value. For infinity, use
 * `constants.infinity`.
 */
export function summation(
  body: NodeLike,
  variable: string | SymbolNode,
  lower: NodeLike,
  upper: NodeLike,
): Summation {
  return {
    kind: "summation",
    body: toNode(body),
    variable: toSymbol(variable),
    bounds: { lower: toNode(lower), upper: toNode(upper) },
  };
}

/**
 * Makes a product written with a capital pi, which multiplies an expression
 * together as a variable counts from one number to another.
 * `product("n", "n", 1, 5)` is `∏_{n=1}^5 n`, which stands for 1 · 2 · 3 · 4 ·
 * 5.
 *
 * To multiply things in the ordinary way, as in `2x` or `3 × 4`, use
 * {@link multiply}.
 *
 * @param body - The expression for each factor.
 * @param variable - The variable that counts, going up by one each time.
 * @param lower - The variable's first value.
 * @param upper - The variable's last value. For infinity, use
 * `constants.infinity`.
 */
export function product(
  body: NodeLike,
  variable: string | SymbolNode,
  lower: NodeLike,
  upper: NodeLike,
): Product {
  return {
    kind: "product",
    body: toNode(body),
    variable: toSymbol(variable),
    bounds: { lower: toNode(lower), upper: toNode(upper) },
  };
}

/**
 * Makes math whose value depends on a condition, such as "−x if x < 0, and x if
 * x ≥ 0". It's often written with a large curly brace.
 *
 * @param cases - Pairs of a value and the condition it applies under. When more
 * than one condition is true, the first gives the value. Make conditions with
 * functions such as {@link lt} and {@link chain}.
 * @param otherwise - The value when none of the conditions is true. Leave it
 * out for no value there.
 * @param style - How the cases are written, such as `{ separator: "comma" }`
 * for a comma before each condition. By default it's the word "if".
 *
 * @example
 * ```ts
 * import { chain, ge, lt, negate, piecewise } from "@bamboo-math/structs";
 *
 * // −x if x < 0, and x if x ≥ 0
 * piecewise([
 *   [negate("x"), lt("x", 0)],
 *   ["x", ge("x", 0)],
 * ]);
 *
 * // 0.05 for 20 ≤ x ≤ 40, and 0 otherwise
 * piecewise([[0.05, chain(20, "le", "x", "le", 40)]], 0);
 * ```
 */
export function piecewise(
  cases: readonly (readonly [value: NodeLike, condition: Condition])[],
  otherwise?: NodeLike,
  style?: PiecewiseStyle,
): Piecewise {
  return {
    kind: "piecewise",
    cases: cases.map(([value, condition]) => ({
      value: toNode(value),
      condition,
    })),
    ...(otherwise !== undefined && { otherwise: toNode(otherwise) }),
    ...(style && { style }),
  };
}

// Collections

/**
 * Makes a vector from its entries. `vector([1, 2])` is a column, with 1 above
 * 2, and `vector([1, 2], "row")` is the row `[1, 2]`. For a point such as
 * `(1, 2)`, use {@link tuple}.
 *
 * @param entries - The values in the vector, in order.
 * @param orientation - Whether it's a `"row"` or a `"column"`. The two multiply
 * differently, so this is part of what the vector means.
 * @param style - How the vector is written, such as `{ brackets: "angle" }` for
 * `⟨1, 2⟩`. By default its brackets are square.
 */
export function vector(
  entries: readonly NodeLike[],
  orientation: "row" | "column" = "column",
  style?: VectorStyle,
): Vector {
  return {
    kind: "vector",
    entries: entries.map(toNode),
    orientation,
    ...(style && { style }),
  };
}

/**
 * Makes a matrix from its rows: `matrix([[1, 2], [3, 4]])` has 1 and 2 in its
 * first row, and 3 and 4 in its second.
 *
 * @param rows - The rows, top to bottom, each a list of its entries. They
 * should all have the same length. {@link validate} reports a matrix whose rows
 * differ.
 * @param style - How the matrix is written: `{ brackets: "round" }` for
 * parentheses. By default its brackets are square.
 */
export function matrix(
  rows: readonly (readonly NodeLike[])[],
  style?: MatrixStyle,
): Matrix {
  return {
    kind: "matrix",
    rows: rows.map((row) => row.map(toNode)),
    ...(style && { style }),
  };
}

/**
 * Makes a list of values in a certain order, such as the point `(1, 2)`, which
 * is `tuple(1, 2)`.
 *
 * To leave out the parentheses, call `tuple.bare(1, 2)`, which gives the plain
 * list `1, 2`. For other brackets, use
 * `withStyle(tuple(1, 2), { brackets: "square" })`.
 */
export const tuple = Object.assign(
  (...elements: NodeLike[]): Tuple => ({
    kind: "tuple",
    elements: elements.map(toNode),
  }),
  {
    /** Makes a list of values written with no brackets, as `1, 2`. */
    bare: (...elements: NodeLike[]): Tuple => ({
      kind: "tuple",
      elements: elements.map(toNode),
      style: { brackets: "none" },
    }),
  },
);
