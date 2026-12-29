import type { ConstantName } from "./known-constants.js";

// Builders build every node in its canonical shape (structs ADR 0001), with
// how it was written in `style` (ADR 0002).

/**
 * Any piece of math that structs can represent.
 * Every node is plain, readonly data that survives a round trip through JSON.
 * Switch on `kind` to narrow it to one of the node types.
 *
 * Build nodes with the builders, such as {@link add} and {@link fraction},
 * rather than writing object literals. The builders put each node in the one
 * shape every package expects, so `x - 2` is always a sum with a negated term
 * and `-2` is always the rational −2.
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
  | Integral
  | Summation
  | Product
  | Piecewise
  | Vector
  | Matrix
  | Tuple;

/**
 * The `kind` of a node, such as `"rational"`,
 * `"apply"` or `"setBuilder"`.
 */
export type NodeKind = Node["kind"];

/**
 * The node type with the given `kind`:
 * `NodeOf<"call">` is {@link Call}.
 */
export type NodeOf<K extends NodeKind> = Extract<Node, { kind: K }>;

/**
 * The style field that every kind of node accepts:
 * the brackets it was written inside.
 */
export interface Grouped {
  /**
   * The brackets around the node, outermost first.
   * `((x))` has `["round", "round"]` and `[(x)]` has `["square", "round"]`.
   * Brackets never change a node's value, so {@link equals} ignores them.
   * Leave the field out when there are none, rather than giving an empty
   * array.
   */
  readonly grouped?: readonly Bracket[];
}

/**
 * A kind of bracket: `"round"` for `( )`,
 * `"square"` for `[ ]` and `"curly"` for `{ }`.
 */
export type Bracket = "round" | "square" | "curly";

// Numbers

/**
 * An exact rational number. Integers, decimals,
 * fractions, mixed numbers, percentages and scientific notation are all
 * rationals; they differ only in `style`.
 *
 * The value is always stored in lowest terms with a positive denominator,
 * so `0.50`, `2/4` and `1/2` hold the same numerator and denominator. Both
 * are base-10 integer strings, which keeps integers of any size exact
 * through JSON.
 *
 * @example
 * ```ts
 * import { decimal } from "@bamboo-math/structs";
 *
 * decimal("-0.50");
 * // → { kind: "rational", numerator: "-1", denominator: "2",
 * //     style: { notation: "decimal", places: 2 } }
 * ```
 */
export interface Rational {
  /** Identifies the node as a {@link Rational}. */
  readonly kind: "rational";
  /**
   * The numerator in lowest terms, as an integer
   * string. It carries the number's sign: `"-1"` for −½.
   */
  readonly numerator: string;
  /**
   * The denominator in lowest terms, as an integer
   * string. Always positive, and `"1"` for an integer.
   */
  readonly denominator: string;
  /** How the number was written. */
  readonly style?: RationalStyle;
}

// Style records formatting choices only, never the value again (structs ADR
// 0002).

/**
 * How a {@link Rational} was written. With no
 * `notation`, it's written as an integer when its denominator is 1 and as a
 * fraction otherwise, with any minus sign in front of the bar.
 *
 * The style never repeats the value. A fraction written `2/4` stores ½ with
 * `scale: "2"`, not the 2 and the 4.
 */
export type RationalStyle = Grouped &
  (RationalNotation | { readonly notation?: undefined });

/**
 * The notations a {@link Rational} can be written
 * in, other than the default integer or fraction, each with the options that
 * apply to it.
 */
export type RationalNotation =
  | {
      readonly notation: "decimal";
      /**
       * Digits after the decimal point, when more
       * were written than the value needs: `0.50` has 2. Never fewer than the
       * value needs.
       */
      readonly places?: number;
      /**
       * `false` when a number below 1 was written
       * without its leading zero, as in `.5`.
       */
      readonly leadingZero?: false;
      /**
       * `true` when an integer was written with a
       * decimal point after it, as in `30.`.
       */
      readonly trailingPoint?: true;
    }
  | {
      readonly notation: "fraction";
      /**
       * The factor both written parts were
       * multiplied by, as a positive integer string. `2/4` is ½ with scale
       * `"2"`. Leave it out for a fraction in lowest terms.
       */
      readonly scale?: string;
      /**
       * `"numerator"` when a negative fraction's
       * minus sign was written on the numerator, as in `(−1)/2`, rather than
       * in front of the bar.
       */
      readonly sign?: "numerator";
    }
  | {
      readonly notation: "mixed";
      /**
       * The factor the fraction part was multiplied
       * by: `1 2/4` is 1½ with scale `"2"`.
       */
      readonly scale?: string;
    }
  | {
      readonly notation: "percent";
      /**
       * Digits after the decimal point, when more
       * were written than the value needs: `12.50%` has 2.
       */
      readonly places?: number;
    }
  | {
      readonly notation: "scientific";
      /**
       * The power of ten: 3 in `1.2 × 10³`. The
       * mantissa isn't stored, since it follows from the value and the
       * exponent.
       */
      readonly exponent: number;
      /**
       * Digits after the mantissa's decimal point,
       * when more were written than it needs: `1.20 × 10³` has 2.
       */
      readonly places?: number;
    };

/**
 * A number known only to some number of
 * significant digits, such as the result of evaluating π numerically. Use
 * {@link Rational} for exact numbers. Packages never treat an approximate
 * number as exact.
 */
export interface Approximate {
  /**
   * Identifies the node as an
   * {@link Approximate}.
   */
  readonly kind: "approximate";
  /**
   * The value as plain base-10 digits, such as
   * `"3.14159"` or `"0.0000001"`. Never in exponent form.
   */
  readonly value: string;
  /** How many digits of `value` are significant. */
  readonly significantDigits: number;
  /** How the number was written. */
  readonly style?: ApproximateStyle;
}

/** How an {@link Approximate} number was written. */
export interface ApproximateStyle extends Grouped {
  /**
   * `"scientific"` for a mantissa times a power of
   * ten. Left out, the number is written as a plain decimal.
   */
  readonly notation?: "scientific";
}

// Names

/**
 * A name with no fixed meaning, such as `x`, `θ`
 * or `x₁`. Build one with {@link symbol}.
 *
 * A symbol isn't a variable on its own. A {@link Context} says which symbols
 * are variables, and whether a subscript is part of the name (`x₁` as its
 * own variable) or an index into it (`x₁` as the first entry of `x`).
 */
export interface SymbolNode {
  /** Identifies the node as a {@link SymbolNode}. */
  readonly kind: "symbol";
  /**
   * The name, which may be any Unicode string:
   * `"x"`, `"θ"`, `"speed"` or `"🍎"`.
   */
  readonly name: string;
  /** The subscript, if the symbol has one. */
  readonly subscript?: Node;
  /** The brackets the symbol was written inside. */
  readonly style?: Grouped;
}

/**
 * A known constant: a name with a fixed meaning
 * that no context can change, such as `π`, `ℝ` or `sin`. Its name is a
 * {@link ConstantName}. Take one from {@link constants}, and give it a style
 * with {@link withStyle}.
 */
export type Constant = ConstantOf<ConstantName>;

/**
 * The {@link Constant} with the given name. An
 * inverse trig function's style can also say whether it was written `arcsin`
 * or `sin⁻¹`; any other constant's style holds only its brackets.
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

/**
 * The known constants that can be written two
 * ways, such as `arcsin` or `sin⁻¹`.
 */
export type InverseTrigName = "arcsin" | "arccos" | "arctan";

/**
 * How an inverse trig function was written. Left
 * out, it's written by name, as `arcsin`.
 */
export interface InverseTrigStyle extends Grouped {
  /** `"inverse"` when written as `sin⁻¹`. */
  readonly notation?: "inverse";
}

export type { ConstantName } from "./known-constants.js";

// Operations

/**
 * An operator applied to arguments, such as a sum,
 * a product or a union. The operator is an id, either one of the
 * {@link BuiltinOperator}s or one a {@link Context} adds.
 *
 * Give the type an operator id to get the node for that operator, with that
 * operator's style: `Apply<"divide">["style"]` is the style of a quotient,
 * and `Apply<"multiply">["style"]` that of a product. Narrowing
 * an `Apply` on `operator` narrows its style the same way. An operator a
 * context adds can only be grouped.
 *
 * Functions such as `sin` and `f` are applied with a {@link Call}, not an
 * `Apply`.
 */
export type Apply<O extends string = string> = string extends O
  ? BuiltinApply | ContextApply
  : O extends BuiltinOperator
    ? ApplyOf<O, ApplyStyles[O]>
    : ContextApply;

interface ApplyOf<O extends string, S> {
  /** Identifies the node as an {@link Apply}. */
  readonly kind: "apply";
  /** The id of the operator applied. */
  readonly operator: O;
  /** The operator's arguments, in order. */
  readonly args: readonly Node[];
  /** How the operation was written. */
  readonly style?: S;
}

type BuiltinApply = {
  [O in BuiltinOperator]: ApplyOf<O, ApplyStyles[O]>;
}[BuiltinOperator];

/**
 * An {@link Apply} of an operator that a
 * {@link Context} adds. Its style can only hold brackets.
 */
export type ContextApply = ApplyOf<string, ContextApplyStyle>;

/**
 * The style of an operator that a context adds:
 * only {@link Grouped}. None of the built-in operators' style fields are
 * allowed, which keeps narrowing on a built-in operator id working.
 */
export type ContextApplyStyle = Grouped & {
  readonly [F in BuiltinStyleField]?: never;
};

type BuiltinStyleField = Exclude<
  { [O in BuiltinOperator]: keyof ApplyStyles[O] }[BuiltinOperator],
  keyof Grouped
>;

/**
 * The id of an operator that every context knows,
 * such as `"add"` or `"union"`. {@link operatorDefinition} gives their
 * definitions.
 */
export type BuiltinOperator = keyof ApplyStyles;

/**
 * The style type of each built-in operator, by
 * operator id. Its keys are the {@link BuiltinOperator}s.
 */
export interface ApplyStyles {
  /** A sum, `a + b + c`. Subtraction is a sum too. */
  readonly add: Grouped;
  /** `±a`, which takes one argument. */
  readonly plusMinus: Grouped;
  /** A product, `a · b · c`. */
  readonly multiply: MultiplyStyle;
  /** A quotient, `a / b`. */
  readonly divide: DivideStyle;
  /** The opposite, `−a`. */
  readonly negate: NegateStyle;
  /** A power, `aᵇ`. */
  readonly power: PowerStyle;
  /** A root, with the radicand then the index. */
  readonly root: RootStyle;
  /** An absolute value, `|a|`. */
  readonly abs: AbsStyle;
  /** The sign function, `sgn a`. */
  readonly sign: Grouped;
  /** A factorial, `a!`. */
  readonly factorial: Grouped;
  /** Logical and, `a ∧ b`. */
  readonly and: LogicStyle;
  /** Logical or, `a ∨ b`. */
  readonly or: LogicStyle;
  /** Logical not, `¬a`. */
  readonly not: LogicStyle;
  /** A union of sets, `A ∪ B`. */
  readonly union: Grouped;
  /** An intersection of sets, `A ∩ B`. */
  readonly intersection: Grouped;
  /** A set difference, `A ∖ B`. */
  readonly setDifference: Grouped;
}

/** How a product was written. */
export interface MultiplyStyle extends Grouped {
  /**
   * The sign between factors: nothing for
   * `"implicit"` (`2x`), `×` for `"times"` or `·` for `"dot"`. Left out, the
   * product doesn't say, and a printer chooses.
   */
  readonly sign?: "implicit" | "times" | "dot";
}

/**
 * How a quotient was written. Left out, it's
 * written as a fraction with a bar.
 */
export interface DivideStyle extends Grouped {
  /**
   * `"slash"` for `a/b` or `"obelus"` for
   * `a ÷ b`.
   */
  readonly notation?: "slash" | "obelus";
}

/** How a power was written. */
export interface PowerStyle extends Grouped {
  /**
   * `true` when the exponent was written on a
   * function's name, as `sin²x` for `(sin x)²`. Only valid when the base is
   * a {@link Call}.
   */
  readonly onFunction?: true;
}

/** How a root was written. */
export interface RootStyle extends Grouped {
  /**
   * `true` when an index of 2 was written, as in
   * `²√x`. Any other index is always written.
   */
  readonly showIndex?: true;
}

/**
 * How an absolute value was written. Left out,
 * it's written with bars, `|x|`.
 */
export interface AbsStyle extends Grouped {
  /** `"function"` when written `abs(x)`. */
  readonly notation?: "function";
}

// `afterPlus` is the one style that describes how a node sits in its parent
// (structs ADR 0002).

/** How a negation was written. */
export interface NegateStyle extends Grouped {
  /**
   * `true` when the negation follows a plus sign,
   * as `−2` does in `3 + −2`. Left out, a negated term of a sum is written as
   * subtraction, `3 − 2`. Only valid on a term after the first in a sum.
   */
  readonly afterPlus?: true;
}

/**
 * How `and`, `or` or `not` was written. Left out,
 * they're written as `∧`, `∨` and `¬`.
 */
export interface LogicStyle extends Grouped {
  /**
   * `"words"` when written as `and`, `or` or
   * `not`.
   */
  readonly notation?: "words";
}

// Relations

/**
 * A relation sign: `"eq"` (=), `"ne"` (≠), `"lt"`
 * (<), `"le"` (≤), `"gt"` (>) or `"ge"` (≥).
 */
export type RelationOperator = "eq" | "ne" | "lt" | "le" | "gt" | "ge";

/**
 * An equation, inequality, or chain of them such
 * as `1 < x ≤ 3`. Build one with {@link eq}, {@link lt} and the like, or
 * {@link chain} for more than one sign.
 *
 * `operands` has one more entry than `operators`, and operator `i` sits
 * between operands `i` and `i + 1`. An equation `a = b` is a chain of
 * length one.
 */
export interface Relation {
  /** Identifies the node as a {@link Relation}. */
  readonly kind: "relation";
  /** The relation signs, left to right. */
  readonly operators: readonly RelationOperator[];
  /** The expressions being related, left to right. */
  readonly operands: readonly Node[];
  /** The brackets the relation was written inside. */
  readonly style?: Grouped;
}

/**
 * A node that is true or false once its symbols
 * have values: a {@link Relation}, a {@link System}, or `and`, `or` or `not`
 * of conditions, such as `x < −1 ∨ x > 1`. Check a node with
 * {@link isCondition}.
 */
export type Condition =
  Relation | System | Apply<"and"> | Apply<"or"> | Apply<"not">;

/**
 * A system of equations or inequalities, which
 * holds when every one of its relations holds. Build one with
 * {@link system}.
 */
export interface System {
  /** Identifies the node as a {@link System}. */
  readonly kind: "system";
  /** The relations, in the order written. */
  readonly relations: readonly Relation[];
  /** The brackets the system was written inside. */
  readonly style?: Grouped;
}

// Sets

/**
 * A set given by listing its elements, such as
 * `{1, 2, 3}`. With no elements it's the empty set. Build one with
 * {@link finiteSet}, or {@link emptySet} for `∅`.
 */
export interface FiniteSet {
  /** Identifies the node as a {@link FiniteSet}. */
  readonly kind: "finiteSet";
  /**
   * The elements, in the order written. Repeats
   * are kept as written.
   */
  readonly elements: readonly Node[];
  /** How the set was written. */
  readonly style?: FiniteSetStyle;
}

/** How a {@link FiniteSet} was written. */
export interface FiniteSetStyle extends Grouped {
  /**
   * `true` when the empty set was written `∅`
   * rather than `{}`. Only valid on a set with no elements.
   */
  readonly emptySymbol?: true;
}

/**
 * An interval of the real line, such as `[0, 1)`.
 * Each end is open or closed. Build one with {@link interval}.
 */
export interface Interval {
  /** Identifies the node as an {@link Interval}. */
  readonly kind: "interval";
  /**
   * The lower end. May be `−∞`. An interval whose
   * lower end is above its upper end is a problem {@link validate} reports.
   */
  readonly lower: Node;
  /** The upper end. May be `∞`. */
  readonly upper: Node;
  /** Whether the interval includes its lower end. */
  readonly lowerClosed: boolean;
  /** Whether the interval includes its upper end. */
  readonly upperClosed: boolean;
  /** How the interval was written. */
  readonly style?: IntervalStyle;
}

/** How an {@link Interval} was written. */
export interface IntervalStyle extends Grouped {
  /**
   * `"outwardSquare"` when an open end was written
   * as a square bracket facing out, as in `]a, b[`. Left out, open ends are
   * parentheses, `(a, b)`.
   */
  readonly openEnd?: "outwardSquare";
}

/**
 * A set given by a rule, such as `{2k | k ∈ ℤ}`
 * or `{x | x > 0}`. Build one with {@link setBuilder}.
 *
 * The variables in `bindings` are bound in `element` and `conditions`, so
 * they aren't free symbols of the set and {@link substitute} leaves them
 * alone. Their domains are outside that scope.
 */
export interface SetBuilder {
  /** Identifies the node as a {@link SetBuilder}. */
  readonly kind: "setBuilder";
  /**
   * The expression before the bar, describing
   * each element: `2k` in `{2k | k ∈ ℤ}`.
   */
  readonly element: Node;
  /**
   * The variables the set ranges over, each with
   * the set it's drawn from if one was given.
   */
  readonly bindings: readonly Binding[];
  /**
   * The conditions after the bar, which must all
   * hold: `x > 0` in `{x | x > 0}`.
   */
  readonly conditions: readonly Node[];
  /** How the set was written. */
  readonly style?: SetBuilderStyle;
}

/** How a {@link SetBuilder} was written. */
export interface SetBuilderStyle extends Grouped {
  /**
   * `"colon"` when the separator was a colon, as
   * in `{x : x > 0}`. Left out, it's a bar.
   */
  readonly separator?: "colon";
}

/**
 * A variable that a {@link SetBuilder} ranges
 * over, with the set it's drawn from: `k ∈ ℤ`.
 */
export interface Binding {
  /** The bound variable. */
  readonly variable: SymbolNode;
  /** The set it's drawn from, if one was given. */
  readonly domain?: Node;
}

// Functions

/**
 * A function applied to arguments, such as
 * `f(x, y)`, `sin x` or `log₂ x`. Build one with {@link call}.
 *
 * A logarithm's base is its second argument: `log₂ x` is `log` called on
 * `x` and `2`, and `log x` with one argument has base 10. Read it with
 * {@link logBase}.
 */
export interface Call {
  /** Identifies the node as a {@link Call}. */
  readonly kind: "call";
  /**
   * The function called: usually a known
   * {@link Constant} such as `sin` or a {@link SymbolNode} such as `f`, but
   * any node that stands for a function, such as a {@link Lambda} or
   * {@link FunctionDerivative}.
   */
  readonly function: Node;
  /** The arguments, in order. */
  readonly args: readonly Node[];
  /** How the call was written. */
  readonly style?: CallStyle;
}

/**
 * How a {@link Call} was written. Left out, its
 * arguments are in parentheses.
 */
export interface CallStyle extends Grouped {
  /**
   * `false` when the argument was written without
   * parentheses, as in `sin x`.
   */
  readonly parentheses?: false;
}

/**
 * An anonymous function, `(x, y) ↦ body`. Build
 * one with {@link lambda}. Its parameters are bound in its body.
 */
export interface Lambda {
  /** Identifies the node as a {@link Lambda}. */
  readonly kind: "lambda";
  /** The parameters, in order. */
  readonly params: readonly SymbolNode[];
  /** The value the function gives. */
  readonly body: Node;
  /** The brackets the function was written inside. */
  readonly style?: Grouped;
}

// Calculus

/**
 * The derivative of an expression, such as
 * `d/dx (x²)`, `dy/dx`, `y′` or `∂²f/∂x∂y`. Build one with
 * {@link derivative}.
 *
 * `variables` lists one variable per differentiation, in order, so its
 * length is the order: `d²y/dx²` has `[x, x]` and `∂²f/∂x∂y` has `[x, y]`.
 *
 * The variables are free, since the derivative's value depends on them, but
 * a value can't be put in for one before differentiating: `d/dx x²` at 3
 * is 6, not `d/dx 9`. {@link substitute} throws if asked to.
 *
 * For the derivative of a function, such as `f′`, use
 * {@link FunctionDerivative}.
 */
export interface Derivative {
  /** Identifies the node as a {@link Derivative}. */
  readonly kind: "derivative";
  /** The expression differentiated. */
  readonly body: Node;
  /**
   * The variables differentiated with respect to,
   * one per differentiation, in order. Never empty.
   */
  readonly variables: readonly SymbolNode[];
  /** How the derivative was written. */
  readonly style?: DerivativeStyle;
}

/**
 * How a {@link Derivative} was written. Left out,
 * it's written as an operator, `d/dx (x²)`.
 */
export interface DerivativeStyle extends Grouped {
  /**
   * `"fraction"` for `dy/dx`, `"prime"` for `y′`,
   * or `"dot"` for `ẏ`. Primes and dots don't name the variable, so whoever
   * builds the node, such as a parser, has to supply it.
   */
  readonly notation?: "fraction" | "prime" | "dot";
  /** `true` when written with `∂`. */
  readonly partial?: true;
}

/**
 * The derivative of a function, which is itself a
 * function: `f′`, `f″` or `f⁽⁴⁾`. Build one with
 * {@link functionDerivative}.
 *
 * `f′(x)` is a {@link Call} of a function derivative. It isn't the same as
 * differentiating the call `f(x)`: `f′(2x)` and `d/dx f(2x)` differ by a
 * factor of 2.
 */
export interface FunctionDerivative {
  /**
   * Identifies the node as a
   * {@link FunctionDerivative}.
   */
  readonly kind: "functionDerivative";
  /**
   * The function differentiated: a symbol naming
   * one, a lambda, or a known function.
   */
  readonly function: Node;
  /**
   * How many times it's differentiated, a
   * positive integer: 2 for `f″`.
   */
  readonly order: number;
  /** How the derivative was written. */
  readonly style?: FunctionDerivativeStyle;
}

/**
 * How a {@link FunctionDerivative} was written.
 * Left out, it's written with primes, `f″`.
 */
export interface FunctionDerivativeStyle extends Grouped {
  /**
   * `"parenthesizedOrder"` for `f⁽⁴⁾` or `"dot"`
   * for `ḟ`.
   */
  readonly notation?: "parenthesizedOrder" | "dot";
}

/**
 * A limit, such as `lim_{x→2} x²` or
 * `lim_{x→0⁺} ln x`. Build one with {@link limit}.
 *
 * `variable` is bound in `body` but not in `point`.
 */
export interface Limit {
  /** Identifies the node as a {@link Limit}. */
  readonly kind: "limit";
  /** The expression whose limit is taken. */
  readonly body: Node;
  /** The variable that approaches `point`. */
  readonly variable: SymbolNode;
  /**
   * The value the variable approaches. May be the
   * constant `∞` or its negation.
   */
  readonly point: Node;
  /**
   * For a one-sided limit, the side the variable
   * approaches from: `"left"` for `x → a⁻` or `"right"` for `x → a⁺`. Left
   * out, the limit is two-sided. This is part of the limit's value, not of
   * how it was written.
   */
  readonly side?: "left" | "right";
  /** The brackets the limit was written inside. */
  readonly style?: Grouped;
}

/**
 * An integral, such as `∫ x² dx` or
 * `∫₀¹ x² dx`. Build one with {@link integral}.
 *
 * A definite integral, one with `bounds`, binds `variable` in `body`: its
 * value doesn't depend on it, so `∫₀¹ x² dx` is `1/3`. An indefinite
 * integral doesn't: its value is a function of `variable`, as a
 * derivative's is, so its variable stays free.
 */
export interface Integral {
  /** Identifies the node as an {@link Integral}. */
  readonly kind: "integral";
  /** The expression integrated, the integrand. */
  readonly body: Node;
  /**
   * The variable of integration, the `x` of `dx`.
   */
  readonly variable: SymbolNode;
  /**
   * For a definite integral, the bounds it's taken
   * between: `lower` below the sign and `upper` above it. Left out, the
   * integral is indefinite. Either bound may be the constant `∞` or its
   * negation.
   */
  readonly bounds?: { readonly lower: Node; readonly upper: Node };
  /** The brackets the integral was written inside. */
  readonly style?: Grouped;
}

/**
 * A sum in sigma notation, such as `∑_{n=1}^5 n²`.
 * Build one with {@link summation}. A sum written with `+` is an `add`
 * {@link Apply} instead.
 *
 * `variable`, the index, steps by one from the lower bound to the upper. It's
 * bound in `body` but not in `bounds`.
 */
export interface Summation {
  /** Identifies the node as a {@link Summation}. */
  readonly kind: "summation";
  /** The expression added up, the summand. */
  readonly body: Node;
  /** The index, the `n` of `n=1` below the sign. */
  readonly variable: SymbolNode;
  /**
   * The index's first and last values: `lower`
   * below the sign and `upper` above it. Either may be the constant `∞` or
   * its negation.
   */
  readonly bounds: { readonly lower: Node; readonly upper: Node };
  /** The brackets the sum was written inside. */
  readonly style?: Grouped;
}

/**
 * A product over an index, such as `∏_{n=1}^5 n²`.
 * Build one with {@link product}. A product of factors written out is a
 * `multiply` {@link Apply} instead.
 *
 * `variable`, the index, steps by one from the lower bound to the upper. It's
 * bound in `body` but not in `bounds`.
 */
export interface Product {
  /** Identifies the node as a {@link Product}. */
  readonly kind: "product";
  /** The expression multiplied together, each factor. */
  readonly body: Node;
  /** The index, the `n` of `n=1` below the sign. */
  readonly variable: SymbolNode;
  /**
   * The index's first and last values: `lower`
   * below the sign and `upper` above it. Either may be the constant `∞` or
   * its negation.
   */
  readonly bounds: { readonly lower: Node; readonly upper: Node };
  /** The brackets the product was written inside. */
  readonly style?: Grouped;
}

/**
 * A value given by cases, such as
 * `{ −x if x < 0; x if x ≥ 0 }`. Build one with {@link piecewise}.
 *
 * Its value is that of the first case whose condition holds, so where two
 * cases overlap the earlier one wins. Where none holds it's `otherwise`, and
 * without an `otherwise` it has no value there.
 */
export interface Piecewise {
  /** Identifies the node as a {@link Piecewise}. */
  readonly kind: "piecewise";
  /** The cases, in the order written. */
  readonly cases: readonly PiecewiseCase[];
  /**
   * The value where no case's condition holds, if
   * one was given. Left out, there's no value there. A last condition
   * written out, such as `x ≥ 0`, is a case and not an `otherwise`.
   */
  readonly otherwise?: Node;
  /** How the cases were written. */
  readonly style?: PiecewiseStyle;
}

/** One case of a {@link Piecewise}: `−x if x < 0`. */
export interface PiecewiseCase {
  /** The value where the condition holds. */
  readonly value: Node;
  /** When the case applies. */
  readonly condition: Condition;
}

/** How a {@link Piecewise} was written. */
export interface PiecewiseStyle extends Grouped {
  /**
   * What was written between each value and its
   * condition. Left out, it's the word "if".
   */
  readonly separator?: "comma" | "semicolon" | "space";
}

// Collections

/**
 * A vector, such as `[1, 2]`. Build one with
 * {@link vector}. Whether it's a row or a column is part of its value,
 * since the two multiply differently.
 */
export interface Vector {
  /** Identifies the node as a {@link Vector}. */
  readonly kind: "vector";
  /** The entries, in order. */
  readonly entries: readonly Node[];
  /** Whether it's a row or a column vector. */
  readonly orientation: "row" | "column";
  /** How the vector was written. */
  readonly style?: VectorStyle;
}

/**
 * How a {@link Vector} was written. Left out, its
 * brackets are square, `[1, 2]`.
 */
export interface VectorStyle extends Grouped {
  /**
   * `"round"` for `(1, 2)` or `"angle"` for
   * `⟨1, 2⟩`.
   */
  readonly brackets?: "round" | "angle";
}

/**
 * A matrix, as a list of rows. Build one with
 * {@link matrix}. Every row should have the same length; a matrix whose rows
 * differ is a problem {@link validate} reports.
 */
export interface Matrix {
  /** Identifies the node as a {@link Matrix}. */
  readonly kind: "matrix";
  /** The rows, top to bottom, each left to right. */
  readonly rows: readonly (readonly Node[])[];
  /** How the matrix was written. */
  readonly style?: MatrixStyle;
}

/**
 * How a {@link Matrix} was written. Left out, its
 * brackets are square.
 */
export interface MatrixStyle extends Grouped {
  /** `"round"` for parentheses. */
  readonly brackets?: "round";
}

/**
 * An ordered list of values, such as the point
 * `(1, 2)` or the bare list `1, 2`. Build one with {@link tuple}.
 *
 * A tuple's own brackets are part of its style's `brackets`, not
 * `grouped`, so `((1, 2))` is a point inside one pair of grouping brackets.
 */
export interface Tuple {
  /** Identifies the node as a {@link Tuple}. */
  readonly kind: "tuple";
  /** The elements, in order. */
  readonly elements: readonly Node[];
  /** How the tuple was written. */
  readonly style?: TupleStyle;
}

/**
 * How a {@link Tuple} was written. Left out, its
 * brackets are parentheses, as for a point.
 */
export interface TupleStyle extends Grouped {
  /**
   * The tuple's own brackets, or `"none"` for a
   * bare list such as `1, 2`.
   */
  readonly brackets?: Bracket | "none";
}

/**
 * Whether `node` is a {@link Condition}: a
 * relation, a system, or `and`, `or` or `not` whose arguments are all
 * conditions. `and(1, 2)` isn't one.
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
