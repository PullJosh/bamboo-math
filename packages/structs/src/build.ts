import type {
  ApplyStyle,
  Apply,
  Approximate,
  Binding,
  Call,
  Constant,
  ConstantName,
  FiniteSet,
  Interval,
  Lambda,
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
import {
  parseDecimal,
  rationalFromBigInts,
  toBigInt,
  type IntegerLike,
} from "./rational.js";

/**
 * Anything constructors accept in place of a node. A number or bigint becomes
 * an unstyled rational and a string becomes a symbol with that name.
 */
export type NodeLike = Node | number | bigint | string;

/** The node a `NodeLike` stands for. */
export function toNode(value: NodeLike): Node {
  if (typeof value === "string") return symbol(value);
  if (typeof value === "bigint") return rationalFromBigInts(value, 1n);
  if (typeof value === "number") {
    if (Number.isInteger(value))
      return rationalFromBigInts(toBigInt(value), 1n);
    if (!Number.isFinite(value)) {
      throw new RangeError(`${value} is not a finite number`);
    }
    const { numerator, denominator } = parseDecimal(String(value));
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

/** The exact rational numerator/denominator, reduced, with no style. */
export function rational(
  numerator: IntegerLike,
  denominator: IntegerLike = 1n,
): Rational {
  return rationalFromBigInts(toBigInt(numerator), toBigInt(denominator));
}

/** An integer written as one. */
export function integer(value: IntegerLike): Rational {
  return rationalFromBigInts(toBigInt(value), 1n, { notation: "integer" });
}

/** A decimal such as "0.50", keeping its digits as written. */
export function decimal(digits: string): Rational {
  const { numerator, denominator } = parseDecimal(digits);
  return rationalFromBigInts(numerator, denominator, {
    notation: "decimal",
    digits,
  });
}

/** A fraction such as 2/4, keeping its unreduced parts as written. */
export function fraction(
  numerator: IntegerLike,
  denominator: IntegerLike,
): Rational {
  return rationalFromBigInts(toBigInt(numerator), toBigInt(denominator), {
    notation: "fraction",
    numerator: String(numerator),
    denominator: String(denominator),
  });
}

/** A mixed number such as 1 1/2. A negative whole part negates the whole number. */
export function mixed(
  whole: IntegerLike,
  numerator: IntegerLike,
  denominator: IntegerLike,
): Rational {
  const w = toBigInt(whole);
  const n = toBigInt(numerator);
  const d = toBigInt(denominator);
  const magnitude = (w < 0n ? -w : w) * d + n;
  return rationalFromBigInts(w < 0n ? -magnitude : magnitude, d, {
    notation: "mixed",
    whole: String(whole),
    numerator: String(numerator),
    denominator: String(denominator),
  });
}

/** A percentage, given the digits before the percent sign: "12.5" is 12.5%. */
export function percent(digits: string): Rational {
  const { numerator, denominator } = parseDecimal(digits);
  return rationalFromBigInts(numerator, denominator * 100n, {
    notation: "percent",
    digits,
  });
}

/** A number in scientific notation, such as mantissa "1.20" and exponent 3. */
export function scientific(mantissa: string, exponent: IntegerLike): Rational {
  const { numerator, denominator } = parseDecimal(mantissa);
  const power = toBigInt(exponent);
  const scale = 10n ** (power < 0n ? -power : power);
  return rationalFromBigInts(
    power < 0n ? numerator : numerator * scale,
    power < 0n ? denominator * scale : denominator,
    { notation: "scientific", mantissa, exponent: String(exponent) },
  );
}

/** An approximate number. Significant digits default to those in `value`. */
export function approximate(
  value: string | number,
  significantDigits?: number,
): Approximate {
  const digits = String(value);
  parseDecimal(digits);
  return {
    kind: "approximate",
    value: digits,
    significantDigits:
      significantDigits ??
      digits.replace(/^[+-]?[0.]*/, "").replace(".", "").length,
  };
}

// Names

export function symbol(name: string, subscript?: NodeLike): SymbolNode {
  return subscript === undefined
    ? { kind: "symbol", name }
    : { kind: "symbol", name, subscript: toNode(subscript) };
}

export function constant(name: ConstantName): Constant {
  return { kind: "constant", name };
}

/** Every known constant, by name: `constants.pi`, `constants.reals`, … */
export const constants: { readonly [N in ConstantName]: Constant } =
  Object.fromEntries(
    (
      [
        "pi",
        "e",
        "i",
        "infinity",
        "reals",
        "complexes",
        "rationals",
        "integers",
        "naturals",
        "sin",
        "cos",
        "tan",
        "sec",
        "csc",
        "cot",
        "arcsin",
        "arccos",
        "arctan",
        "ln",
        "log",
        "exp",
      ] as const
    ).map((name) => [name, constant(name)]),
  ) as { readonly [N in ConstantName]: Constant };

// Operations

export function apply(
  operator: string,
  args: readonly NodeLike[],
  style?: ApplyStyle,
): Apply {
  return {
    kind: "apply",
    operator,
    args: args.map(toNode),
    ...(style && { style }),
  };
}

export const add = (...terms: NodeLike[]): Apply => apply("add", terms);
export const subtract = (a: NodeLike, b: NodeLike): Apply =>
  apply("subtract", [a, b]);
export const plusMinus = (a: NodeLike, b: NodeLike): Apply =>
  apply("plusMinus", [a, b]);
export const negate = (a: NodeLike): Apply => apply("negate", [a]);
export const multiply = (...factors: NodeLike[]): Apply =>
  apply("multiply", factors);
export const divide = (a: NodeLike, b: NodeLike): Apply =>
  apply("divide", [a, b]);
export const power = (base: NodeLike, exponent: NodeLike): Apply =>
  apply("power", [base, exponent]);
export const root = (radicand: NodeLike, index: NodeLike): Apply =>
  apply("root", [radicand, index]);
export const sqrt = (radicand: NodeLike): Apply => root(radicand, integer(2));
export const abs = (a: NodeLike): Apply => apply("abs", [a]);
export const factorial = (a: NodeLike): Apply => apply("factorial", [a]);
export const and = (...args: NodeLike[]): Apply => apply("and", args);
export const or = (...args: NodeLike[]): Apply => apply("or", args);
export const not = (a: NodeLike): Apply => apply("not", [a]);
export const union = (...sets: NodeLike[]): Apply => apply("union", sets);
export const intersection = (...sets: NodeLike[]): Apply =>
  apply("intersection", sets);
export const setDifference = (a: NodeLike, b: NodeLike): Apply =>
  apply("setDifference", [a, b]);

/** The same node written inside explicit parentheses. */
export function grouped(node: Apply): Apply {
  return { ...node, style: { ...node.style, grouped: true } };
}

// Relations

/**
 * A chain of relations, alternating operands and operators:
 * `chain(1, "lt", "x", "le", 3)` is `1 < x ≤ 3`.
 */
export function chain(
  first: NodeLike,
  ...rest: (NodeLike | RelationOperator)[]
): Relation {
  if (rest.length === 0 || rest.length % 2 !== 0) {
    throw new TypeError("A chain alternates operands and operators");
  }
  const operators: RelationOperator[] = [];
  const operands: Node[] = [toNode(first)];
  for (let i = 0; i < rest.length; i += 2) {
    operators.push(rest[i] as RelationOperator);
    operands.push(toNode(rest[i + 1] as NodeLike));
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
    style: { notation: "emptySymbol" },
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
    variable: typeof variable === "string" ? symbol(variable) : variable,
    ...(domain !== undefined && { domain: toNode(domain) }),
  };
}

// Functions

export function call(fn: NodeLike, ...args: NodeLike[]): Call {
  return { kind: "call", function: toNode(fn), args: args.map(toNode) };
}

export function lambda(
  params: readonly (string | SymbolNode)[],
  body: NodeLike,
): Lambda {
  return {
    kind: "lambda",
    params: params.map((p) => (typeof p === "string" ? symbol(p) : p)),
    body: toNode(body),
  };
}

// Collections

export function vector(
  entries: readonly NodeLike[],
  style?: VectorStyle,
): Vector {
  return {
    kind: "vector",
    entries: entries.map(toNode),
    ...(style && { style }),
  };
}

export function matrix(
  rows: readonly (readonly NodeLike[])[],
  style?: MatrixStyle,
): Matrix {
  if (rows.some((row) => row.length !== rows[0]?.length)) {
    throw new RangeError("Every row of a matrix must have the same length");
  }
  return {
    kind: "matrix",
    rows: rows.map((row) => row.map(toNode)),
    ...(style && { style }),
  };
}

export function tuple(...elements: NodeLike[]): Tuple {
  return { kind: "tuple", elements: elements.map(toNode) };
}
