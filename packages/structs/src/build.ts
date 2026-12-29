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
 * What the builders accept wherever they take a
 * node: a node, a number, a bigint or a string. Numbers and bigints become
 * rationals with no style and strings become symbols, so `add("x", 1)` is
 * `x + 1`. Convert one yourself with {@link toNode}.
 */
export type NodeLike = Node | number | bigint | string;

/** A symbol, given as itself or by its name. */
const toSymbol = (s: string | SymbolNode): SymbolNode =>
  typeof s === "string" ? symbol(s) : s;

/**
 * Converts a {@link NodeLike} to a node. A string
 * becomes a symbol with that name, and a number or bigint becomes a
 * {@link Rational} with no style, exactly: `toNode(0.1)` is 1/10. A node
 * comes back unchanged.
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
 * A copy of `node` with its style replaced by
 * `style`, which must be a style that kind of node accepts. The old style is
 * dropped, brackets included, so spread it in to keep any of it.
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
 * The integer `numerator` as a {@link Rational}
 * with no style.
 *
 * @throws {RangeError} If `numerator` is a number that isn't a safe integer.
 * @throws {SyntaxError} If `numerator` is a string that isn't an integer.
 */
export function rational(numerator: IntegerLike): Rational;
/**
 * The exact value `numerator / denominator` as a
 * {@link Rational} in lowest terms, with no style, so it's written as an
 * integer or a reduced fraction. Use {@link fraction} to keep the parts as
 * written.
 *
 * When `denominator` is zero there's no such number, and it returns the
 * division `numerator / 0` instead.
 *
 * @throws {RangeError} If either part is a number that isn't a safe integer.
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
 * An integer, as a {@link Rational} with no style.
 * Same as `rational(value)`.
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
 * The decimal written as `digits`, such as
 * `"0.50"`, `"-3.2"`, `".5"` or `"30."`. The value is exact, and the style
 * keeps how it was written: extra places, a missing leading zero or a
 * trailing point.
 *
 * @example
 * ```ts
 * import { decimal, equals, fraction } from "@bamboo-math/structs";
 *
 * decimal("0.50"); // ½, with places: 2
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
 * The fraction `numerator/denominator`, written as
 * given. The value is stored in lowest terms, and the style keeps the
 * written parts: `fraction(2, 4)` is ½ that's written `2/4`. A negative
 * numerator over a positive denominator records that the minus was written
 * on the numerator, as in `(−1)/2`.
 *
 * When `denominator` is zero there's no such number, and it returns the
 * division `numerator / 0` instead.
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
 * The mixed number `whole numerator/denominator`,
 * such as `1 1/2` for 1½. A negative `whole` makes the whole number
 * negative, so `mixed(-1, 1, 2)` is −1½, not −½. The fraction part's
 * numerator and denominator should be non-negative.
 *
 * When `denominator` is zero there's no such number, and it returns the sum
 * it was written as instead: `mixed(1, 2, 0)` is `1 + 2/0`.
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
 * A percentage, given the digits written before the
 * percent sign: `percent("12.5")` is 12.5%, whose value is 1/8.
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
 * A number in scientific notation:
 * `scientific("1.20", 3)` is `1.20 × 10³`, whose value is 1200. The style
 * keeps the exponent and the mantissa's places.
 *
 * @throws {SyntaxError} If `mantissa` isn't a plain decimal, or `exponent`
 * is a string that isn't an integer.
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
 * An {@link Approximate} number. `value` may be a
 * number or a decimal string, in exponent form or not: `1e-7` and `"2.50e3"`
 * are stored as `"0.0000001"` and `"2500"`.
 *
 * @param significantDigits - Defaults to the digits written in `value`'s
 * mantissa after any leading zeros, so `"2.50e3"` has 3.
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
 * The symbol `name`, with a subscript if given:
 * `symbol("x", 1)` is `x₁`.
 */
export function symbol(name: string, subscript?: NodeLike): SymbolNode {
  return subscript === undefined
    ? { kind: "symbol", name }
    : { kind: "symbol", name, subscript: toNode(subscript) };
}

/**
 * Every known {@link Constant} with no style, by
 * name: `constants.pi`, `constants.reals`, `constants.sin`. Give one a style
 * with {@link withStyle}: `withStyle(constants.arcsin, { notation: "inverse" })`
 * is written `sin⁻¹`.
 */
export const constants: { readonly [N in ConstantName]: ConstantOf<N> } =
  Object.fromEntries(
    constantNames.map((name) => [name, { kind: "constant", name }]),
  ) as {
    readonly [N in ConstantName]: ConstantOf<N>;
  };

// Operations

/**
 * The {@link Apply} of `operator` to `args`, with
 * an optional style for that operator. Use it for operators a context adds;
 * for the built-in ones the named builders, such as {@link add} and
 * {@link multiply}, are shorter and build canonical shapes.
 *
 * Unlike {@link add} and {@link negate}, `apply` builds exactly what it's
 * given, so `apply("add", [1, add(2, 3)])` keeps the nested sum. Pass such a
 * node through {@link canonicalShape} if it may need fixing.
 *
 * The style is checked against the operator: `apply("add", [1, 2], { sign:
 * "dot" })` doesn't typecheck.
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
 * The sum of `terms`. A term that's itself a sum
 * not in brackets is spread into this one, so `add("a", add("b", "c"))` is
 * `a + b + c`, one sum of three terms. A grouped sum stays one term.
 */
export const add = (...terms: NodeLike[]): Apply<"add"> =>
  apply("add", terms.map(toNode).flatMap(termsOf));

/** The terms `node` stands for in a sum: its own, if it's a sum not in brackets. */
const termsOf = (node: Node): readonly Node[] =>
  isUngroupedSum(node) ? node.args : [node];

// A difference is a sum with a negated term (structs ADR 0001).

/**
 * `a − b`. There's no subtraction node: this is
 * the sum of `a` and {@link negate}`(b)`, which is written as subtraction.
 * `subtract("x", 2)` is `x + (−2)`, the rational −2 as its second term.
 */
export const subtract = (a: NodeLike, b: NodeLike): Apply<"add"> =>
  add(a, negate(b));
// `±` is unary only, so `a ± b` has the same shape as subtraction (structs
// ADR 0001).

/** `±a`. */
export function plusMinus(a: NodeLike): Apply<"plusMinus">;
/**
 * `a ± b`. Like subtraction, it's a sum: `a` plus
 * the term `±b`.
 */
export function plusMinus(a: NodeLike, b: NodeLike): Apply<"add">;
/**
 * `±a`, or with two arguments `a ± b`, which is
 * the sum of `a` and the term `±b`.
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

/** `−a`, the negation of a symbol or operation. */
export function negate(a: string | SymbolNode | Apply): Apply<"negate">;
/**
 * `−a`. When `a` is a rational that isn't
 * negative, the minus goes into the number and its style is kept, so
 * `negate(2)` is the rational −2 and `negate(decimal("0.5"))` is the decimal
 * −0.5. A negative rational stays a negation, so `negate(-2)` is `−(−2)`.
 */
export function negate(a: NodeLike): Apply<"negate"> | Rational;
export function negate(a: NodeLike): Apply<"negate"> | Rational {
  const node = toNode(a);
  return foldsMinus(node) ? oppositeOf(node) : apply("negate", [node]);
}

/**
 * Puts `node` back in the shape the builders would
 * have given it, for code that rebuilds an {@link Apply} by hand, as by
 * spreading new `args` into one. A sum with an ungrouped sum among its terms
 * has that sum's terms spread in, and a negation of a rational that isn't
 * negative becomes the negative rational.
 *
 * Only `node` itself is fixed, not its descendants. A node that needs no
 * change comes back as itself.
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
 * The product of `factors`, with no style. Its
 * methods build a product written with a particular sign:
 * `multiply.implicit(2, "x")` is `2x`, `multiply.times(3, 4)` is `3 × 4` and
 * `multiply.dot(3, 4)` is `3 · 4`.
 *
 * Unlike {@link add}, a product of products isn't flattened:
 * `multiply(2, multiply(3, 4))` keeps the inner product as one factor.
 */
export const multiply = Object.assign(
  (...factors: NodeLike[]): Apply<"multiply"> => apply("multiply", factors),
  {
    /** A product written with no sign, as `2x`. */
    implicit: multiplyWritten("implicit"),
    /** A product written with `×`, as `3 × 4`. */
    times: multiplyWritten("times"),
    /** A product written with `·`, as `3 · 4`. */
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
 * The quotient `a / b`, written with a fraction
 * bar. Its methods build one written another way: `divide.slash(6, 3)` is
 * `6/3` and `divide.obelus(6, 3)` is `6 ÷ 3`.
 *
 * A quotient isn't evaluated, even of two integers: `divide(2, 4)` stays a
 * division. Use {@link fraction} or {@link rational} for the number ½.
 */
export const divide = Object.assign(quotient, {
  /** A quotient written with a slash, as `6/3`. */
  slash: divideWritten("slash"),
  /** A quotient written with `÷`, as `6 ÷ 3`. */
  obelus: divideWritten("obelus"),
});
/**
 * `base` raised to `exponent`.
 * `power.onFunction(call, exponent)` writes the exponent on the function's
 * name: `power.onFunction(call(constants.sin, "x"), 2)` is `(sin x)²`
 * written as `sin²x`.
 */
export const power = Object.assign(
  (base: NodeLike, exponent: NodeLike): Apply<"power"> =>
    apply("power", [base, exponent]),
  {
    /**
     * The power of a call with the exponent
     * written on the function's name, as `sin²x` for `(sin x)²`.
     */
    onFunction: (base: Call, exponent: NodeLike): Apply<"power"> =>
      apply("power", [base, exponent], { onFunction: true }),
  },
);
/**
 * The `index`th root of `radicand`:
 * `root("x", 3)` is `∛x`. For square roots, {@link sqrt} is shorter.
 */
export const root = (radicand: NodeLike, index: NodeLike): Apply<"root"> =>
  apply("root", [radicand, index]);
/**
 * The square root of `radicand`. There's no
 * separate square root node: `sqrt(x)` is `root(x, 2)`, and the index 2
 * isn't written. `sqrt.showIndex(x)` writes it, as `²√x`.
 */
export const sqrt = Object.assign(
  (radicand: NodeLike): Apply<"root"> => root(radicand, integer(2)),
  {
    /**
     * A square root with its index written,
     * `²√x`.
     */
    showIndex: (radicand: NodeLike): Apply<"root"> =>
      withStyle(sqrt(radicand), { showIndex: true }),
  },
);
/**
 * The absolute value of `a`, written with bars,
 * `|a|`. `abs.function(a)` is written `abs(a)`.
 */
export const abs = Object.assign(
  (a: NodeLike): Apply<"abs"> => apply("abs", [a]),
  {
    /** An absolute value written `abs(a)`. */
    function: (a: NodeLike): Apply<"abs"> =>
      apply("abs", [a], { notation: "function" }),
  },
);
/**
 * The sign function of `a`, `sgn a`: −1, 0 or 1 as
 * `a` is negative, zero or positive.
 */
export const sign = (a: NodeLike): Apply<"sign"> => apply("sign", [a]);
/** The factorial `a!`. */
export const factorial = (a: NodeLike): Apply<"factorial"> =>
  apply("factorial", [a]);
/**
 * The conjunction of `args`, `a ∧ b`, which holds
 * when all of them do. Each argument should be a {@link Condition}.
 */
export const and = (...args: NodeLike[]): Apply<"and"> => apply("and", args);
/**
 * The disjunction of `args`, `a ∨ b`, which holds
 * when any of them does. Each argument should be a {@link Condition}.
 */
export const or = (...args: NodeLike[]): Apply<"or"> => apply("or", args);
/**
 * The negation of the condition `a`, `¬a`. For the
 * opposite of a number, use {@link negate}.
 */
export const not = (a: NodeLike): Apply<"not"> => apply("not", [a]);
/** The union of `sets`, `A ∪ B`. */
export const union = (...sets: NodeLike[]): Apply<"union"> =>
  apply("union", sets);
/** The intersection of `sets`, `A ∩ B`. */
export const intersection = (...sets: NodeLike[]): Apply<"intersection"> =>
  apply("intersection", sets);
/**
 * The set difference `A ∖ B`: the elements of `a`
 * that aren't in `b`.
 */
export const setDifference = (
  a: NodeLike,
  b: NodeLike,
): Apply<"setDifference"> => apply("setDifference", [a, b]);

/**
 * `node` inside one more pair of brackets,
 * parentheses unless `bracket` says otherwise. The new pair goes outside any
 * it already has, so `grouped(grouped("x"))` is `((x))`. Brackets don't
 * change the value, but they do stop a sum being spread into a sum around
 * it.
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
 * The symbol or number `node` inside a pair of
 * brackets: `grouped("x")` is `(x)`.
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
 * A chain of relations, given as operands and
 * operators in turn: `chain(1, "lt", "x", "le", 3)` is `1 < x ≤ 3`. For a
 * single relation, {@link eq}, {@link lt} and the others are shorter.
 *
 * A chain that ends on an operator, such as `chain(1, "lt")`, is built as
 * given, and {@link validate} reports it.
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

/** The equation `left = right`. */
export const eq = relation("eq");
/** The relation `left ≠ right`. */
export const ne = relation("ne");
/** The inequality `left < right`. */
export const lt = relation("lt");
/** The inequality `left ≤ right`. */
export const le = relation("le");
/** The inequality `left > right`. */
export const gt = relation("gt");
/** The inequality `left ≥ right`. */
export const ge = relation("ge");

/**
 * A system of `relations` that hold together,
 * such as the simultaneous equations `x + y = 3` and `x − y = 1`.
 */
export function system(...relations: Relation[]): System {
  return { kind: "system", relations };
}

// Sets

/**
 * The set of `elements`, as written:
 * `finiteSet(1, 2, 3)` is `{1, 2, 3}`, and `finiteSet()` is the empty set
 * written `{}`. Repeated elements aren't removed.
 */
export function finiteSet(...elements: NodeLike[]): FiniteSet {
  return { kind: "finiteSet", elements: elements.map(toNode) };
}

/**
 * The empty set written `∅`. It equals
 * `finiteSet()`, which is written `{}`.
 */
export function emptySet(): FiniteSet {
  return {
    kind: "finiteSet",
    elements: [],
    style: { emptySymbol: true },
  };
}

/**
 * The interval between `lower` and `upper`, with
 * each end closed or open as its bracket says: `interval("[", 0, 1, ")")` is
 * `[0, 1)`. Use the constant `infinity` for an unbounded end.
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
 * The set `{ element | bindings, conditions }`.
 * Each binding is a variable, or a `[variable, domain]` pair giving the set
 * it's drawn from.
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
 * `fn` called on `args`, written with
 * parentheses: `call("f", "x")` is `f(x)`. `call.bare(fn, arg)` is written
 * without them, as `sin x`.
 *
 * A logarithm's base is its second argument: `call(constants.log, "x", 2)`
 * is `log₂(x)` and `call.bare(constants.log, "x", 2)` is `log₂ x`.
 *
 * A string `fn` becomes a symbol, so `call("sin", "x")` calls a symbol named
 * sin. Use `constants.sin` for the sine function.
 */
export const call = Object.assign(
  (fn: NodeLike, ...args: NodeLike[]): Call => ({
    kind: "call",
    function: toNode(fn),
    args: args.map(toNode),
  }),
  {
    /**
     * `fn` called on one argument without
     * parentheses, as in `sin x`. `base` is for `log` only.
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
 * The base of a logarithm: `2` in `log₂ x`.
 * Returns `undefined` for `log x`, whose base is 10, and for a call of
 * anything other than the known constant `log`.
 */
export function logBase(node: Call): Node | undefined {
  const { function: fn, args } = node;
  const isLog = fn.kind === "constant" && fn.name === "log";
  return isLog && args.length === 2 ? args[1] : undefined;
}

/**
 * The anonymous function `(params) ↦ body`:
 * `lambda(["x"], power("x", 2))` is `x ↦ x²`.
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
 * The derivative of `body` with respect to each of
 * `variables` in turn: `derivative(power("x", 2), "x")` is `d/dx (x²)` and
 * `derivative("y", "x", "x")` is `d²y/dx²`. It's written as an operator; set
 * another notation with {@link withStyle}.
 *
 * A derivative with no variables is built as given, and {@link validate}
 * reports it.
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
 * The derivative of the function `fn`,
 * differentiated `order` times: `functionDerivative("f", 2)` is `f″`. Call
 * it to get `f′(x)`: `call(functionDerivative("f"), "x")`.
 *
 * An order that isn't a positive integer is built as given, and
 * {@link validate} reports it.
 */
export function functionDerivative(
  fn: NodeLike,
  order = 1,
): FunctionDerivative {
  return { kind: "functionDerivative", function: toNode(fn), order };
}

/**
 * The limit of `body` as `variable` approaches
 * `point`, from both sides unless `side` is given:
 * `limit(divide(1, "x"), "x", 0, "right")` is `lim_{x→0⁺} 1/x`.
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
 * The integral of `body` with respect to
 * `variable`: indefinite, `∫ x² dx`, with no bounds, or definite,
 * `∫₀¹ x² dx`, from `lower` to `upper`:
 * `integral(power("x", 2), "x", 0, 1)`.
 */
export function integral(
  body: NodeLike,
  variable: string | SymbolNode,
): Integral;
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
 * The sum of `body` in sigma notation, as the
 * index `variable` steps by one from `lower` to `upper`:
 * `summation(power("n", 2), "n", 1, 5)` is `∑_{n=1}^5 n²`. For a sum of
 * terms written out, use {@link add}.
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
 * The product of `body` over an index, as
 * `variable` steps by one from `lower` to `upper`:
 * `product(power("n", 2), "n", 1, 5)` is `∏_{n=1}^5 n²`. For a product of
 * factors written out, use {@link multiply}.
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
 * A value given by cases, each a value and the
 * condition it applies under: `piecewise([[negate("x"), lt("x", 0)], ["x",
 * ge("x", 0)]])` is `−x` if `x < 0` and `x` if `x ≥ 0`. The first case that
 * holds gives the value. `otherwise` is the value where none does; leave it
 * out for no value there.
 *
 * @example
 * ```ts
 * import { chain, piecewise } from "@bamboo-math/structs";
 *
 * // 0.05 for 20 ≤ x ≤ 40, and 0 otherwise.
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
 * The vector with `entries`, a column unless
 * `orientation` is `"row"`: `vector([1, 2], "row", { brackets: "angle" })`
 * is the row vector `⟨1, 2⟩`.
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
 * The matrix with the given rows:
 * `matrix([[1, 2], [3, 4]])` is a 2 × 2 matrix. Rows of different lengths
 * are built as given, and {@link validate} reports them.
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
 * The tuple of `elements` in parentheses, such as
 * the point `(1, 2)`. `tuple.bare(1, 2)` is the list `1, 2` with no
 * brackets. For other brackets, use
 * `withStyle(tuple(1, 2), { brackets: "square" })`.
 */
export const tuple = Object.assign(
  (...elements: NodeLike[]): Tuple => ({
    kind: "tuple",
    elements: elements.map(toNode),
  }),
  {
    /**
     * A list of `elements` written with no
     * brackets, as `1, 2`.
     */
    bare: (...elements: NodeLike[]): Tuple => ({
      kind: "tuple",
      elements: elements.map(toNode),
      style: { brackets: "none" },
    }),
  },
);
