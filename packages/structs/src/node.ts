import type { ConstantName } from "./known-constants.js";

/**
 * Every struct is a node: plain, readonly, JSON-serializable data. The
 * builders build each in its canonical shape (structs ADR 0001), with how it
 * was written in `style` (ADR 0002): a rational keeps its value in lowest
 * terms, and a sum spreads in any sum among its terms that isn't grouped.
 */
export type Node =
  | Rational
  | Approximate
  | SymbolNode
  | Constant
  | Apply
  | Relation
  | System
  | FiniteSet
  | Interval
  | SetBuilder
  | Call
  | Lambda
  | Derivative
  | FunctionDerivative
  | Limit
  | Vector
  | Matrix
  | Tuple;

export type NodeKind = Node["kind"];

/** The node of a given kind. */
export type NodeOf<K extends NodeKind> = Extract<Node, { kind: K }>;

/** The style a node of a given kind can carry. */
export type StyleOf<N extends Node> = N extends { style?: infer S } ? S : never;

/** Style every kind of node can carry. */
export interface Grouped {
  /**
   * The brackets the node is written inside, outermost first: `(…)`, `[…]`,
   * or `{…}`, as in `2{3[4(x + 1)]}`, `(x)`, or `(-3)`, and `((x))` is
   * `["round", "round"]`. A grouped node is still the same value; only how it
   * was written differs.
   */
  readonly grouped?: readonly Bracket[];
}

/** Parentheses, square brackets, or curly braces. */
export type Bracket = "round" | "square" | "curly";

// Numbers

/**
 * An exact rational number in lowest terms. The sign is on the numerator and
 * the denominator is always positive. Both are base-10 integer strings, so any
 * size of integer survives JSON.
 */
export interface Rational {
  readonly kind: "rational";
  readonly numerator: string;
  readonly denominator: string;
  readonly style?: RationalStyle;
}

/**
 * How a rational was written: formatting choices only, never the value again
 * (structs ADR 0002). Every field is optional, and leaving one out means the
 * default spelling. With no `notation`, a rational is written as an integer if
 * its denominator is 1 and as a fraction otherwise.
 */
export type RationalStyle = Grouped &
  (RationalNotation | { readonly notation?: undefined });

/** The ways of writing a rational other than the default. */
export type RationalNotation =
  | {
      readonly notation: "decimal";
      /** 0.50 has 2. At least as many as the value needs. */
      readonly places?: number;
      /** `.5` */
      readonly leadingZero?: false;
      /** `30.` */
      readonly trailingPoint?: true;
    }
  | {
      readonly notation: "fraction";
      /** 2/4 is ½ with scale "2": both written parts are the value's times it. */
      readonly scale?: string;
      /** (−1)/2. By default −½ has the minus outside the bar. */
      readonly sign?: "numerator";
    }
  /** 1 2/4 is 1½ with scale "2". */
  | { readonly notation: "mixed"; readonly scale?: string }
  /** 12.50% has 2 places. At least as many as the value needs. */
  | { readonly notation: "percent"; readonly places?: number }
  /**
   * 1.20 × 10³ is 1200 with exponent 3 and 2 places. The mantissa is worked
   * out from the value.
   */
  | {
      readonly notation: "scientific";
      readonly exponent: number;
      readonly places?: number;
    };

/**
 * An approximate real number, such as the result of evaluating π numerically.
 * Never mixed silently with exact rationals.
 */
export interface Approximate {
  readonly kind: "approximate";
  /** A base-10 decimal string, e.g. "3.14159". */
  readonly value: string;
  /** How many digits of `value` are significant. */
  readonly significantDigits: number;
  readonly style?: ApproximateStyle;
}

export interface ApproximateStyle extends Grouped {
  /** A mantissa times a power of ten. Default: a plain decimal. */
  readonly notation?: "scientific";
}

// Names

/**
 * A name with no fixed meaning. Whether a subscript is part of the name or an
 * index into the symbol is decided by context, not here.
 */
export interface SymbolNode {
  readonly kind: "symbol";
  /** Any Unicode string: "x", "θ", "speed", "🍎". */
  readonly name: string;
  readonly subscript?: Node;
  readonly style?: Grouped;
}

/** A name with a fixed meaning that no context can rebind. */
export type Constant = ConstantOf<ConstantName>;

/**
 * The constant with a given name. Any constant can be grouped, and inverse
 * trig functions also record whether they were written `arcsin` or `sin⁻¹`,
 * since they're the only constants spelled more than one way.
 */
export type ConstantOf<N extends ConstantName> = N extends InverseTrigName
  ? {
      readonly kind: "constant";
      readonly name: N;
      readonly style?: InverseTrigStyle;
    }
  : {
      readonly kind: "constant";
      readonly name: N;
      readonly style?: Grouped;
    };

export type InverseTrigName = "arcsin" | "arccos" | "arctan";

/** How an inverse trig function was written. Default: `arcsin`. */
export interface InverseTrigStyle extends Grouped {
  /** `sin⁻¹` */
  readonly notation?: "inverse";
}

export type { ConstantName } from "./known-constants.js";

// Operations

/**
 * An operator applied to arguments. The operator is looked up by id in an
 * operator registry (see `operators.ts`), so new operators need no new kind.
 *
 * `Apply` is a union keyed by operator id: each built-in operator carries its
 * own style type (see `ApplyStyles`), so narrowing on `operator` narrows the
 * style, and a style that means nothing on its node doesn't typecheck. One
 * more case, `ContextApply`, is for operators a context adds. `Apply<"divide">`
 * is the node of one operator.
 */
export type Apply<O extends string = string> = string extends O
  ? BuiltinApply | ContextApply
  : O extends BuiltinOperator
    ? ApplyOf<O, ApplyStyles[O]>
    : ContextApply;

/** The style an `apply` of operator `O` can carry. */
export type ApplyStyle<O extends string = string> = string extends O
  ? ApplyStyles[BuiltinOperator] | ContextApplyStyle
  : O extends BuiltinOperator
    ? ApplyStyles[O]
    : ContextApplyStyle;

interface ApplyOf<O extends string, S> {
  readonly kind: "apply";
  readonly operator: O;
  readonly args: readonly Node[];
  readonly style?: S;
}

type BuiltinApply = {
  [O in BuiltinOperator]: ApplyOf<O, ApplyStyles[O]>;
}[BuiltinOperator];

/** An operator a context adds. It can only be grouped. */
export type ContextApply = ApplyOf<string, ContextApplyStyle>;

/**
 * Grouped, and none of the built-in operators' fields, so that narrowing on a
 * built-in operator id still reads that operator's style.
 */
export type ContextApplyStyle = Grouped & {
  readonly [F in BuiltinStyleField]?: never;
};

type BuiltinStyleField = Exclude<
  { [O in BuiltinOperator]: keyof ApplyStyles[O] }[BuiltinOperator],
  keyof Grouped
>;

/** The ids of the operators every context knows. */
export type BuiltinOperator = keyof ApplyStyles;

/** Each built-in operator's style, by operator id. */
export interface ApplyStyles {
  readonly add: Grouped;
  readonly plusMinus: Grouped;
  readonly multiply: MultiplyStyle;
  readonly divide: DivideStyle;
  readonly negate: NegateStyle;
  readonly power: PowerStyle;
  readonly root: RootStyle;
  readonly abs: AbsStyle;
  readonly sign: Grouped;
  readonly factorial: Grouped;
  readonly and: LogicStyle;
  readonly or: LogicStyle;
  readonly not: LogicStyle;
  readonly union: Grouped;
  readonly intersection: Grouped;
  readonly setDifference: Grouped;
}

export interface MultiplyStyle extends Grouped {
  /** The sign written between factors: `2x`, `3 × 4`, or `3 · 4`. */
  readonly sign?: "implicit" | "times" | "dot";
}

export interface DivideStyle extends Grouped {
  /** `a/b` or `a ÷ b`. By default, a fraction bar. */
  readonly notation?: "slash" | "obelus";
}

export interface PowerStyle extends Grouped {
  /**
   * The exponent written on the function's name, as in `sin²x` for
   * `(sin x)²`. Only valid when the base is a call.
   */
  readonly onFunction?: true;
}

export interface RootStyle extends Grouped {
  /** `²√x`. By default an index of 2 is unwritten. */
  readonly showIndex?: true;
}

export interface AbsStyle extends Grouped {
  /** `abs(x)`. By default, bars. */
  readonly notation?: "function";
}

export interface NegateStyle extends Grouped {
  /**
   * Written after a plus, as in `3 + −2`. Only valid on a term of a sum. The
   * one style that describes how a node sits in its parent (structs ADR 0002).
   */
  readonly afterPlus?: true;
}

export interface LogicStyle extends Grouped {
  /** `and`, `or`, `not`. By default, `∧`, `∨`, `¬`. */
  readonly notation?: "words";
}

// Relations

export type RelationOperator = "eq" | "ne" | "lt" | "le" | "gt" | "ge";

/**
 * A chain of relations, such as `1 < x ≤ 3`. There is one more operand than
 * operator. A plain equation is a chain of length one.
 */
export interface Relation {
  readonly kind: "relation";
  readonly operators: readonly RelationOperator[];
  readonly operands: readonly Node[];
  readonly style?: Grouped;
}

/**
 * Something that holds or doesn't once its symbols have values: a relation,
 * a system, or `and`, `or` and `not` of conditions, as in `x < −1 ∨ x > 1`.
 * Restrictions and the `where` of a curve are conditions, so they can say
 * "any of these" as well as "all of these".
 */
export type Condition =
  Relation | System | Apply<"and"> | Apply<"or"> | Apply<"not">;

/** Relations that all hold at once. */
export interface System {
  readonly kind: "system";
  readonly relations: readonly Relation[];
  readonly style?: Grouped;
}

// Sets

/** A set listing its elements. With no elements it is the empty set. */
export interface FiniteSet {
  readonly kind: "finiteSet";
  readonly elements: readonly Node[];
  readonly style?: FiniteSetStyle;
}

export interface FiniteSetStyle extends Grouped {
  /** The empty set written `∅`. Only valid when empty. Default: `{}`. */
  readonly emptySymbol?: true;
}

export interface Interval {
  readonly kind: "interval";
  readonly lower: Node;
  readonly upper: Node;
  readonly lowerClosed: boolean;
  readonly upperClosed: boolean;
  readonly style?: IntervalStyle;
}

export interface IntervalStyle extends Grouped {
  /** An open end written as a square bracket facing out, `]a, b[`. Default: `(a, b)`. */
  readonly openEnd?: "outwardSquare";
}

/**
 * `{ element | bindings, conditions }`, e.g. `{ 2k | k ∈ ℤ }` or
 * `{ x | x > 0 }`. Binds the variables in `bindings`.
 */
export interface SetBuilder {
  readonly kind: "setBuilder";
  readonly element: Node;
  readonly bindings: readonly Binding[];
  readonly conditions: readonly Node[];
  readonly style?: SetBuilderStyle;
}

export interface SetBuilderStyle extends Grouped {
  /** `{ x : x > 0 }`. Default: a bar, `{ x | x > 0 }`. */
  readonly separator?: "colon";
}

export interface Binding {
  readonly variable: SymbolNode;
  /** The set the variable ranges over, if given. */
  readonly domain?: Node;
}

// Functions

/**
 * A function applied to arguments, e.g. `f(x, y)` or `sin(x)`. A logarithm's
 * base is its optional second argument: `log₂ x` is a call of `log` on `x`
 * and `2`, and `log x` with no base is base 10.
 */
export interface Call {
  readonly kind: "call";
  readonly function: Node;
  readonly args: readonly Node[];
  readonly style?: CallStyle;
}

export interface CallStyle extends Grouped {
  /** Written without parentheses, as in `sin x`. */
  readonly parentheses?: false;
}

/** An anonymous function `(x, y) ↦ body`. Binds its parameters. */
export interface Lambda {
  readonly kind: "lambda";
  readonly params: readonly SymbolNode[];
  readonly body: Node;
  readonly style?: Grouped;
}

// Calculus

/**
 * The derivative of an expression, as written: `d/dx (x²)`, `dy/dx`, `y′`
 * or `∂f/∂x`. It is differentiated with respect to each of `variables` in
 * order, so `d²y/dx²` has `[x, x]` and `∂²f/∂x∂y` has `[x, y]`; the order
 * is the list's length.
 *
 * Not a binder: the value depends on its variables, so they stay free. But
 * a value can't be put in for one of them before differentiating, since
 * `d/dx x²` at 3 is 6, not `d/dx 9`. `substitute` refuses to.
 */
export interface Derivative {
  readonly kind: "derivative";
  readonly body: Node;
  readonly variables: readonly SymbolNode[];
  readonly style?: DerivativeStyle;
}

export interface DerivativeStyle extends Grouped {
  /**
   * How it was written: as a fraction, `dy/dx`; with primes, `y′`; or with
   * dots, `ẏ`. Default: as an operator, `d/dx (x²)`. Primes and dots don't
   * name the variable, so a parser fills it in.
   */
  readonly notation?: "fraction" | "prime" | "dot";
  /** Written with `∂`, as a partial derivative. */
  readonly partial?: true;
}

/**
 * The derivative of a function, a function itself: `f′`, `f″`, or `f⁽⁴⁾`.
 * `f′(x)` is a call of it. It isn't a derivative of the call `f(x)`, since
 * `f′(2x)` is not `d/dx f(2x)`.
 */
export interface FunctionDerivative {
  readonly kind: "functionDerivative";
  /** A function: a symbol naming one, a lambda, or a known constant. */
  readonly function: Node;
  /** How many times it's differentiated: a positive integer. */
  readonly order: number;
  readonly style?: FunctionDerivativeStyle;
}

export interface FunctionDerivativeStyle extends Grouped {
  /** Its order in parentheses, `f⁽⁴⁾`, or dots. Default: primes, `f″`. */
  readonly notation?: "parenthesizedOrder" | "dot";
}

/**
 * The limit of `body` as `variable` approaches `point`, from both sides or
 * from one: `lim_{x→2} x²`, or `lim_{x→0⁺} ln x`. `point` may be `∞` or
 * `−∞`. Binds `variable` in `body`, but not in `point`.
 */
export interface Limit {
  readonly kind: "limit";
  readonly body: Node;
  readonly variable: SymbolNode;
  readonly point: Node;
  /** From below (`left`, x → a⁻) or above (`right`, x → a⁺) only. */
  readonly side?: "left" | "right";
  readonly style?: Grouped;
}

// Collections

/**
 * A vector's entries. A row and a column vector multiply differently, so its
 * orientation is part of its meaning.
 */
export interface Vector {
  readonly kind: "vector";
  readonly entries: readonly Node[];
  readonly orientation: "row" | "column";
  readonly style?: VectorStyle;
}

export interface VectorStyle extends Grouped {
  /** `(1, 2)` or `⟨1, 2⟩`. Default: square brackets, `[1, 2]`. */
  readonly brackets?: "round" | "angle";
}

/** Rows of entries. Every row has the same length. */
export interface Matrix {
  readonly kind: "matrix";
  readonly rows: readonly (readonly Node[])[];
  readonly style?: MatrixStyle;
}

export interface MatrixStyle extends Grouped {
  /** Default: square brackets. */
  readonly brackets?: "round";
}

/**
 * An ordered list of values, such as the point `(1, 2)` or the bare list
 * `1, 2`. Which brackets it's written in, if any, is its own style, not its
 * grouping, so `((1, 2))` is a point in one more pair of brackets.
 */
export interface Tuple {
  readonly kind: "tuple";
  readonly elements: readonly Node[];
  readonly style?: TupleStyle;
}

export interface TupleStyle extends Grouped {
  /** The tuple's own brackets, or `"none"` for a bare list. Default: round, so a point. */
  readonly brackets?: Bracket | "none";
}

/**
 * Whether a node is a condition: a relation or system, or `and`, `or` or
 * `not` whose arguments are all conditions.
 */
export function isCondition(node: Node): node is Condition {
  if (node.kind === "relation" || node.kind === "system") return true;
  if (node.kind !== "apply") return false;
  const logic =
    node.operator === "and" ||
    node.operator === "or" ||
    node.operator === "not";
  return logic && node.args.every(isCondition);
}

/** Whether a node is of the given kind. */
export function isKind<K extends NodeKind>(
  node: Node,
  kind: K,
): node is NodeOf<K> {
  return node.kind === kind;
}
