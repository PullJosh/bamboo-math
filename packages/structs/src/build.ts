import type {
  ApplyStyle,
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
  InverseTrigName,
  InverseTrigStyle,
  FiniteSet,
  Bracket,
  Interval,
  Lambda,
  Limit,
  Matrix,
  MatrixStyle,
  Node,
  Rational,
  Relation,
  RelationOperator,
  SetBuilder,
  StyleOf,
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
 * Anything constructors accept in place of a node. A number or bigint becomes
 * an unstyled rational and a string becomes a symbol with that name.
 */
export type NodeLike = Node | number | bigint | string;

/** A symbol, given as itself or by its name. */
const toSymbol = (s: string | SymbolNode): SymbolNode =>
  typeof s === "string" ? symbol(s) : s;

/** The node a `NodeLike` stands for. */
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

/** The same node with a different style. */
export function withStyle<N extends Node & { style?: unknown }>(
  node: N,
  style: StyleOf<N>,
): N {
  return { ...node, style };
}

// Numbers

/**
 * The exact rational numerator/denominator, reduced, with no style. Over zero
 * it has no rational meaning, so it's the division `numerator / 0` (structs
 * ADR 0003).
 */
export function rational(numerator: IntegerLike): Rational;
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
 * An integer. It has no style, since an integer is how a rational with
 * denominator 1 is written by default, so `integer(0)` is `rational(0)`.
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
 * A decimal such as "0.50". Its style records the formatting choices: more
 * places than the value needs, no leading zero (`.5`) or a trailing point
 * (`30.`).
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
 * A fraction such as 2/4: the value ½ with scale 2. A minus written on the
 * numerator, as in (−1)/2, is recorded as `sign: "numerator"`. Over zero it's
 * the division it was written as: `fraction(1, 0)` is `1 / 0`, whose default
 * spelling is a fraction bar.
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
 * A mixed number such as 1 1/2. A negative whole part negates the whole
 * number. A fraction part not in lowest terms, as in 1 2/4, gives a scale.
 * Over zero it's the sum it was written as: `mixed(1, 2, 0)` is `1 + 2/0`.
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

/** A percentage, given the digits before the percent sign: "12.5" is 12.5%. */
export function percent(digits: string): Rational {
  const { numerator, denominator, places } = parseDecimal(digits);
  return rationalFromBigInts(numerator, denominator * 100n, {
    notation: "percent",
    ...extraPlaces(places, placesNeeded(numerator, denominator)),
  });
}

/**
 * A number in scientific notation, such as mantissa "1.20" and exponent 3.
 * The style keeps the exponent and the mantissa's places; the mantissa itself
 * is worked out from the value.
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
 * An approximate number. Significant digits default to those in `value`. A
 * number in exponent form, as JavaScript writes 1e-7 and 1e21, or a string
 * such as "2.50e3", is stored as plain digits, with the significant digits
 * of its mantissa.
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

export function symbol(name: string, subscript?: NodeLike): SymbolNode {
  return subscript === undefined
    ? { kind: "symbol", name }
    : { kind: "symbol", name, subscript: toNode(subscript) };
}

/**
 * The constant with a given name. Inverse trig functions also take how they
 * were written: `constant("arcsin", { notation: "inverse" })` is `sin⁻¹`.
 */
export function constant<N extends ConstantName>(
  name: N,
  ...style: N extends InverseTrigName ? [style?: InverseTrigStyle] : []
): ConstantOf<N> {
  return (
    style[0]
      ? { kind: "constant", name, style: style[0] }
      : { kind: "constant", name }
  ) as ConstantOf<N>;
}

/** Every known constant, by name: `constants.pi`, `constants.reals`, … */
export const constants: { readonly [N in ConstantName]: ConstantOf<N> } =
  Object.fromEntries(constantNames.map((name) => [name, constant(name)])) as {
    readonly [N in ConstantName]: ConstantOf<N>;
  };

// Operations

/**
 * `operator` applied to `args`. The style is the one that operator carries
 * (structs ADR 0002), so `apply("add", [1, 2], { sign: "dot" })` doesn't
 * typecheck. An operator a context adds can only be grouped.
 */
export function apply<O extends string>(
  operator: O,
  args: readonly NodeLike[],
  style?: ApplyStyle<O>,
): Apply<O> {
  return {
    kind: "apply",
    operator,
    args: args.map(toNode),
    ...(style && { style }),
  } as unknown as Apply<O>;
}

/**
 * A sum of `terms`. A term that's a sum not in brackets is spread into its
 * terms, so `add("a", add("b", "c"))` is `a + b + c` (structs ADR 0001).
 */
export const add = (...terms: NodeLike[]): Apply<"add"> =>
  apply("add", terms.map(toNode).flatMap(termsOf));

/** The terms `node` stands for in a sum: its own, if it's a sum not in brackets. */
const termsOf = (node: Node): readonly Node[] =>
  isUngroupedSum(node) ? node.args : [node];

/**
 * `a − b`, which is the sum `a + (−b)` (structs ADR 0001). A difference is a
 * sum with a negated term, and its negative terms after the first are written
 * as subtraction.
 */
export const subtract = (a: NodeLike, b: NodeLike): Apply<"add"> =>
  add(a, negate(b));
/**
 * `±a`, or with two arguments `a ± b`, which is the sum `a + (±b)`, the same
 * shape as subtraction (structs ADR 0001). A `plusMinus` term after the first
 * in a sum is written as `± b`.
 */
export function plusMinus(a: NodeLike): Apply<"plusMinus">;
export function plusMinus(a: NodeLike, b: NodeLike): Apply<"add">;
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
/**
 * `−a`. A minus on a rational that isn't negative folds into the number, with
 * its style, so `negate(2)` is the rational −2 (structs ADR 0001). `negate(-2)`
 * stays a negation, so `3 − −2` keeps both signs.
 */
export function negate(a: string | SymbolNode | Apply): Apply<"negate">;
export function negate(a: NodeLike): Apply<"negate"> | Rational;
export function negate(a: NodeLike): Apply<"negate"> | Rational {
  const node = toNode(a);
  return foldsMinus(node) ? oppositeOf(node) : apply("negate", [node]);
}

/**
 * `node` in its canonical shape (structs ADR 0001), as the builders would
 * have built it: a sum with a sum not in brackets among its terms has that
 * sum's terms instead, keeping its own style, and a negation of a rational
 * that isn't negative is the negative rational. Anything else, and a node
 * already canonical, comes back as itself. For code that rebuilds an
 * `apply` by hand, as by spreading new `args` into it.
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
 * A product with no style. Its properties build one written a particular way:
 * `multiply.implicit(2, "x")` is `2x` and `multiply.times(3, 4)` is `3 × 4`.
 */
export const multiply = Object.assign(
  (...factors: NodeLike[]): Apply<"multiply"> => apply("multiply", factors),
  {
    implicit: multiplyWritten("implicit"),
    times: multiplyWritten("times"),
    dot: multiplyWritten("dot"),
  },
);
const divideWritten =
  (notation: NonNullable<DivideStyle["notation"]>) =>
  (a: NodeLike, b: NodeLike): Apply<"divide"> =>
    apply("divide", [a, b], { notation });

/**
 * A quotient with no style, which is written with a fraction bar. Its
 * properties build one written a particular way: `divide.obelus(6, 3)` is
 * `6 ÷ 3` and `divide.slash(6, 3)` is `6/3`. `divide.fraction` is the default
 * spelling, so it's the same as `divide`.
 */
const quotient = (a: NodeLike, b: NodeLike): Apply<"divide"> =>
  apply("divide", [a, b]);
export const divide = Object.assign(quotient, {
  fraction: quotient,
  slash: divideWritten("slash"),
  obelus: divideWritten("obelus"),
});
/**
 * `base` raised to `exponent`. `power.onFunction(call(constants.sin, "x"), 2)`
 * is `(sin x)²` written as `sin²x`.
 */
export const power = Object.assign(
  (base: NodeLike, exponent: NodeLike): Apply<"power"> =>
    apply("power", [base, exponent]),
  {
    onFunction: (base: Call, exponent: NodeLike): Apply<"power"> =>
      apply("power", [base, exponent], { onFunction: true }),
  },
);
export const root = (radicand: NodeLike, index: NodeLike): Apply<"root"> =>
  apply("root", [radicand, index]);
/**
 * The square root of `radicand`: `root(radicand, 2)`, with the index
 * unwritten. `sqrt.showIndex(x)` is `²√x`.
 */
export const sqrt = Object.assign(
  (radicand: NodeLike): Apply<"root"> => root(radicand, integer(2)),
  {
    showIndex: (radicand: NodeLike): Apply<"root"> =>
      withStyle(sqrt(radicand), { showIndex: true }),
  },
);
/**
 * The absolute value of `a`, written with bars. `abs.function(a)` is written
 * `abs(a)`.
 */
export const abs = Object.assign(
  (a: NodeLike): Apply<"abs"> => apply("abs", [a]),
  {
    function: (a: NodeLike): Apply<"abs"> =>
      apply("abs", [a], { notation: "function" }),
  },
);
/** The sign of `a`, `sgn a`: −1, 0 or 1 as `a` is negative, zero or positive. */
export const sign = (a: NodeLike): Apply<"sign"> => apply("sign", [a]);
export const factorial = (a: NodeLike): Apply<"factorial"> =>
  apply("factorial", [a]);
export const and = (...args: NodeLike[]): Apply<"and"> => apply("and", args);
export const or = (...args: NodeLike[]): Apply<"or"> => apply("or", args);
export const not = (a: NodeLike): Apply<"not"> => apply("not", [a]);
export const union = (...sets: NodeLike[]): Apply<"union"> =>
  apply("union", sets);
export const intersection = (...sets: NodeLike[]): Apply<"intersection"> =>
  apply("intersection", sets);
export const setDifference = (
  a: NodeLike,
  b: NodeLike,
): Apply<"setDifference"> => apply("setDifference", [a, b]);

/**
 * The same node written inside one more pair of brackets, parentheses unless
 * given: `grouped(add("x", 1), "square")` is `[x + 1]`, `grouped("x")` is
 * `(x)`, and `grouped(grouped("x"))` is `((x))`. The new pair goes outside any
 * the node already has. Any kind of node can be grouped.
 */
export function grouped<N extends Node>(node: N, bracket?: Bracket): N;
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
 * A chain of relations, alternating operands and operators:
 * `chain(1, "lt", "x", "le", 3)` is `1 < x ≤ 3`. One that doesn't end on an
 * operand, such as `chain(1, "lt")`, is built as given, and `validate`
 * reports it.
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

export const eq = relation("eq");
export const ne = relation("ne");
export const lt = relation("lt");
export const le = relation("le");
export const gt = relation("gt");
export const ge = relation("ge");

export function system(...relations: Relation[]): System {
  return { kind: "system", relations };
}

// Sets

export function finiteSet(...elements: NodeLike[]): FiniteSet {
  return { kind: "finiteSet", elements: elements.map(toNode) };
}

/** The empty set, written `∅`. Use `finiteSet()` for `{}`. */
export function emptySet(): FiniteSet {
  return {
    kind: "finiteSet",
    elements: [],
    style: { emptySymbol: true },
  };
}

/**
 * An interval with the given ends: `interval("[", 0, 1, ")")` is `[0, 1)`.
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
 * `{ element | bindings, conditions }`. A binding is a variable, optionally
 * with the set it ranges over: `setBuilder(multiply(2, "k"), [["k", constants.integers]])`.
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
 * A function applied to arguments, written with parentheses: `f(x)`.
 * `call.bare(constants.sin, "x")` is written without them: `sin x`. A
 * logarithm's base is its optional second argument: `call(constants.log, "x", 2)`
 * is `log₂(x)` and `call.bare(constants.log, "x", 2)` is `log₂ x`.
 */
export const call = Object.assign(
  (fn: NodeLike, ...args: NodeLike[]): Call => ({
    kind: "call",
    function: toNode(fn),
    args: args.map(toNode),
  }),
  {
    /** `base` is only for `log`, whose base is its second argument. */
    bare: (fn: NodeLike, arg: NodeLike, base?: NodeLike): Call => ({
      kind: "call",
      function: toNode(fn),
      args: base === undefined ? [toNode(arg)] : [toNode(arg), toNode(base)],
      style: { parentheses: false },
    }),
  },
);

/**
 * The base of a logarithm with one, its second argument: `2` in `log₂ x`.
 * Nothing for any other call.
 */
export function logBase(node: Call): Node | undefined {
  const { function: fn, args } = node;
  const isLog = fn.kind === "constant" && fn.name === "log";
  return isLog && args.length === 2 ? args[1] : undefined;
}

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
 * The derivative of `body` with respect to each of `variables` in order:
 * `derivative(power("x", 2), "x")` is `d/dx (x²)`, and
 * `derivative("y", "x", "x")` is `d²y/dx²`. Give its notation with
 * `withStyle`. One with no variable is built, and `validate` reports it.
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
 * The derivative of a function, `f′`, differentiated `order` times:
 * `call(functionDerivative("f"), "x")` is `f′(x)`. An order that isn't a
 * positive integer is built, and `validate` reports it.
 */
export function functionDerivative(
  fn: NodeLike,
  order = 1,
): FunctionDerivative {
  return { kind: "functionDerivative", function: toNode(fn), order };
}

/**
 * The limit of `body` as `variable` approaches `point`, from both sides
 * unless `side` says: `limit(divide(1, "x"), "x", 0, "right")` is
 * `lim_{x→0⁺} 1/x`.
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

// Collections

/**
 * A vector, a column unless `orientation` says: `vector([1, 2])` is a column,
 * and `vector([1, 2], "row", { brackets: "angle" })` is the row `⟨1, 2⟩`.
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

/** Rows of entries. Ragged rows are built as given, and `validate` reports them. */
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
 * A tuple in parentheses, a point: `tuple(1, 2)` is `(1, 2)`.
 * `tuple.bare(1, 2)` is the bare list `1, 2`. Give other brackets with
 * `withStyle(tuple(1, 2), { brackets: "square" })`.
 */
export const tuple = Object.assign(
  (...elements: NodeLike[]): Tuple => ({
    kind: "tuple",
    elements: elements.map(toNode),
  }),
  {
    bare: (...elements: NodeLike[]): Tuple => ({
      kind: "tuple",
      elements: elements.map(toNode),
      style: { brackets: "none" },
    }),
  },
);
