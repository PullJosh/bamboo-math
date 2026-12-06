import type { ConstantName } from "./known-constants.js";

// Builders build every node in its canonical shape (structs ADR 0001), with
// how it was written in `style` (ADR 0002).

/**
 * AI-GENERATED DESCRIPTION: Any piece of math that structs can represent.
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
  | Vector
  | Matrix
  | Tuple;

/**
 * AI-GENERATED DESCRIPTION: The `kind` of a node, such as `"rational"`,
 * `"apply"` or `"setBuilder"`.
 */
export type NodeKind = Node["kind"];

/**
 * AI-GENERATED DESCRIPTION: The node type with the given `kind`:
 * `NodeOf<"call">` is {@link Call}.
 */
export type NodeOf<K extends NodeKind> = Extract<Node, { kind: K }>;

/**
 * AI-GENERATED DESCRIPTION: The style field that every kind of node accepts:
 * the brackets it was written inside.
 */
export interface Grouped {
  /**
   * AI-GENERATED DESCRIPTION: The brackets around the node, outermost first.
   * `((x))` has `["round", "round"]` and `[(x)]` has `["square", "round"]`.
   * Brackets never change a node's value, so {@link equals} ignores them.
   * Leave the field out when there are none, rather than giving an empty
   * array.
   */
  readonly grouped?: readonly Bracket[];
}

/**
 * AI-GENERATED DESCRIPTION: A kind of bracket: `"round"` for `( )`,
 * `"square"` for `[ ]` and `"curly"` for `{ }`.
 */
export type Bracket = "round" | "square" | "curly";

// Numbers

/**
 * AI-GENERATED DESCRIPTION: An exact rational number. Integers, decimals,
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
 * import { decimal } from "@math-libraries/structs";
 *
 * decimal("-0.50");
 * // → { kind: "rational", numerator: "-1", denominator: "2",
 * //     style: { notation: "decimal", places: 2 } }
 * ```
 */
export interface Rational {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Rational}. */
  readonly kind: "rational";
  /**
   * AI-GENERATED DESCRIPTION: The numerator in lowest terms, as an integer
   * string. It carries the number's sign: `"-1"` for −½.
   */
  readonly numerator: string;
  /**
   * AI-GENERATED DESCRIPTION: The denominator in lowest terms, as an integer
   * string. Always positive, and `"1"` for an integer.
   */
  readonly denominator: string;
  /** AI-GENERATED DESCRIPTION: How the number was written. */
  readonly style?: RationalStyle;
}

// Style records formatting choices only, never the value again (structs ADR
// 0002).

/**
 * AI-GENERATED DESCRIPTION: How a {@link Rational} was written. With no
 * `notation`, it's written as an integer when its denominator is 1 and as a
 * fraction otherwise, with any minus sign in front of the bar.
 *
 * The style never repeats the value. A fraction written `2/4` stores ½ with
 * `scale: "2"`, not the 2 and the 4.
 */
export type RationalStyle = Grouped &
  (RationalNotation | { readonly notation?: undefined });

/**
 * AI-GENERATED DESCRIPTION: The notations a {@link Rational} can be written
 * in, other than the default integer or fraction, each with the options that
 * apply to it.
 */
export type RationalNotation =
  | {
      readonly notation: "decimal";
      /**
       * AI-GENERATED DESCRIPTION: Digits after the decimal point, when more
       * were written than the value needs: `0.50` has 2. Never fewer than the
       * value needs.
       */
      readonly places?: number;
      /**
       * AI-GENERATED DESCRIPTION: `false` when a number below 1 was written
       * without its leading zero, as in `.5`.
       */
      readonly leadingZero?: false;
      /**
       * AI-GENERATED DESCRIPTION: `true` when an integer was written with a
       * decimal point after it, as in `30.`.
       */
      readonly trailingPoint?: true;
    }
  | {
      readonly notation: "fraction";
      /**
       * AI-GENERATED DESCRIPTION: The factor both written parts were
       * multiplied by, as a positive integer string. `2/4` is ½ with scale
       * `"2"`. Leave it out for a fraction in lowest terms.
       */
      readonly scale?: string;
      /**
       * AI-GENERATED DESCRIPTION: `"numerator"` when a negative fraction's
       * minus sign was written on the numerator, as in `(−1)/2`, rather than
       * in front of the bar.
       */
      readonly sign?: "numerator";
    }
  | {
      readonly notation: "mixed";
      /**
       * AI-GENERATED DESCRIPTION: The factor the fraction part was multiplied
       * by: `1 2/4` is 1½ with scale `"2"`.
       */
      readonly scale?: string;
    }
  | {
      readonly notation: "percent";
      /**
       * AI-GENERATED DESCRIPTION: Digits after the decimal point, when more
       * were written than the value needs: `12.50%` has 2.
       */
      readonly places?: number;
    }
  | {
      readonly notation: "scientific";
      /**
       * AI-GENERATED DESCRIPTION: The power of ten: 3 in `1.2 × 10³`. The
       * mantissa isn't stored, since it follows from the value and the
       * exponent.
       */
      readonly exponent: number;
      /**
       * AI-GENERATED DESCRIPTION: Digits after the mantissa's decimal point,
       * when more were written than it needs: `1.20 × 10³` has 2.
       */
      readonly places?: number;
    };

/**
 * AI-GENERATED DESCRIPTION: A number known only to some number of
 * significant digits, such as the result of evaluating π numerically. Use
 * {@link Rational} for exact numbers. Packages never treat an approximate
 * number as exact.
 */
export interface Approximate {
  /**
   * AI-GENERATED DESCRIPTION: Identifies the node as an
   * {@link Approximate}.
   */
  readonly kind: "approximate";
  /**
   * AI-GENERATED DESCRIPTION: The value as plain base-10 digits, such as
   * `"3.14159"` or `"0.0000001"`. Never in exponent form.
   */
  readonly value: string;
  /** AI-GENERATED DESCRIPTION: How many digits of `value` are significant. */
  readonly significantDigits: number;
  /** AI-GENERATED DESCRIPTION: How the number was written. */
  readonly style?: ApproximateStyle;
}

/** AI-GENERATED DESCRIPTION: How an {@link Approximate} number was written. */
export interface ApproximateStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `"scientific"` for a mantissa times a power of
   * ten. Left out, the number is written as a plain decimal.
   */
  readonly notation?: "scientific";
}

// Names

/**
 * AI-GENERATED DESCRIPTION: A name with no fixed meaning, such as `x`, `θ`
 * or `x₁`. Build one with {@link symbol}.
 *
 * A symbol isn't a variable on its own. A {@link Context} says which symbols
 * are variables, and whether a subscript is part of the name (`x₁` as its
 * own variable) or an index into it (`x₁` as the first entry of `x`).
 */
export interface SymbolNode {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link SymbolNode}. */
  readonly kind: "symbol";
  /**
   * AI-GENERATED DESCRIPTION: The name, which may be any Unicode string:
   * `"x"`, `"θ"`, `"speed"` or `"🍎"`.
   */
  readonly name: string;
  /** AI-GENERATED DESCRIPTION: The subscript, if the symbol has one. */
  readonly subscript?: Node;
  /** AI-GENERATED DESCRIPTION: The brackets the symbol was written inside. */
  readonly style?: Grouped;
}

/**
 * AI-GENERATED DESCRIPTION: A known constant: a name with a fixed meaning
 * that no context can change, such as `π`, `ℝ` or `sin`. Its name is a
 * {@link ConstantName}. Take one from {@link constants}, and give it a style
 * with {@link withStyle}.
 */
export type Constant = ConstantOf<ConstantName>;

/**
 * AI-GENERATED DESCRIPTION: The {@link Constant} with the given name. An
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
 * AI-GENERATED DESCRIPTION: The known constants that can be written two
 * ways, such as `arcsin` or `sin⁻¹`.
 */
export type InverseTrigName = "arcsin" | "arccos" | "arctan";

/**
 * AI-GENERATED DESCRIPTION: How an inverse trig function was written. Left
 * out, it's written by name, as `arcsin`.
 */
export interface InverseTrigStyle extends Grouped {
  /** AI-GENERATED DESCRIPTION: `"inverse"` when written as `sin⁻¹`. */
  readonly notation?: "inverse";
}

export type { ConstantName } from "./known-constants.js";

// Operations

/**
 * AI-GENERATED DESCRIPTION: An operator applied to arguments, such as a sum,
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
  /** AI-GENERATED DESCRIPTION: Identifies the node as an {@link Apply}. */
  readonly kind: "apply";
  /** AI-GENERATED DESCRIPTION: The id of the operator applied. */
  readonly operator: O;
  /** AI-GENERATED DESCRIPTION: The operator's arguments, in order. */
  readonly args: readonly Node[];
  /** AI-GENERATED DESCRIPTION: How the operation was written. */
  readonly style?: S;
}

type BuiltinApply = {
  [O in BuiltinOperator]: ApplyOf<O, ApplyStyles[O]>;
}[BuiltinOperator];

/**
 * AI-GENERATED DESCRIPTION: An {@link Apply} of an operator that a
 * {@link Context} adds. Its style can only hold brackets.
 */
export type ContextApply = ApplyOf<string, ContextApplyStyle>;

/**
 * AI-GENERATED DESCRIPTION: The style of an operator that a context adds:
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
 * AI-GENERATED DESCRIPTION: The id of an operator that every context knows,
 * such as `"add"` or `"union"`. {@link operatorDefinition} gives their
 * definitions.
 */
export type BuiltinOperator = keyof ApplyStyles;

/**
 * AI-GENERATED DESCRIPTION: The style type of each built-in operator, by
 * operator id. Its keys are the {@link BuiltinOperator}s.
 */
export interface ApplyStyles {
  /** AI-GENERATED DESCRIPTION: A sum, `a + b + c`. Subtraction is a sum too. */
  readonly add: Grouped;
  /** AI-GENERATED DESCRIPTION: `±a`, which takes one argument. */
  readonly plusMinus: Grouped;
  /** AI-GENERATED DESCRIPTION: A product, `a · b · c`. */
  readonly multiply: MultiplyStyle;
  /** AI-GENERATED DESCRIPTION: A quotient, `a / b`. */
  readonly divide: DivideStyle;
  /** AI-GENERATED DESCRIPTION: The opposite, `−a`. */
  readonly negate: NegateStyle;
  /** AI-GENERATED DESCRIPTION: A power, `aᵇ`. */
  readonly power: PowerStyle;
  /** AI-GENERATED DESCRIPTION: A root, with the radicand then the index. */
  readonly root: RootStyle;
  /** AI-GENERATED DESCRIPTION: An absolute value, `|a|`. */
  readonly abs: AbsStyle;
  /** AI-GENERATED DESCRIPTION: The sign function, `sgn a`. */
  readonly sign: Grouped;
  /** AI-GENERATED DESCRIPTION: A factorial, `a!`. */
  readonly factorial: Grouped;
  /** AI-GENERATED DESCRIPTION: Logical and, `a ∧ b`. */
  readonly and: LogicStyle;
  /** AI-GENERATED DESCRIPTION: Logical or, `a ∨ b`. */
  readonly or: LogicStyle;
  /** AI-GENERATED DESCRIPTION: Logical not, `¬a`. */
  readonly not: LogicStyle;
  /** AI-GENERATED DESCRIPTION: A union of sets, `A ∪ B`. */
  readonly union: Grouped;
  /** AI-GENERATED DESCRIPTION: An intersection of sets, `A ∩ B`. */
  readonly intersection: Grouped;
  /** AI-GENERATED DESCRIPTION: A set difference, `A ∖ B`. */
  readonly setDifference: Grouped;
}

/** AI-GENERATED DESCRIPTION: How a product was written. */
export interface MultiplyStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: The sign between factors: nothing for
   * `"implicit"` (`2x`), `×` for `"times"` or `·` for `"dot"`. Left out, the
   * product doesn't say, and a printer chooses.
   */
  readonly sign?: "implicit" | "times" | "dot";
}

/**
 * AI-GENERATED DESCRIPTION: How a quotient was written. Left out, it's
 * written as a fraction with a bar.
 */
export interface DivideStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `"slash"` for `a/b` or `"obelus"` for
   * `a ÷ b`.
   */
  readonly notation?: "slash" | "obelus";
}

/** AI-GENERATED DESCRIPTION: How a power was written. */
export interface PowerStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `true` when the exponent was written on a
   * function's name, as `sin²x` for `(sin x)²`. Only valid when the base is
   * a {@link Call}.
   */
  readonly onFunction?: true;
}

/** AI-GENERATED DESCRIPTION: How a root was written. */
export interface RootStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `true` when an index of 2 was written, as in
   * `²√x`. Any other index is always written.
   */
  readonly showIndex?: true;
}

/**
 * AI-GENERATED DESCRIPTION: How an absolute value was written. Left out,
 * it's written with bars, `|x|`.
 */
export interface AbsStyle extends Grouped {
  /** AI-GENERATED DESCRIPTION: `"function"` when written `abs(x)`. */
  readonly notation?: "function";
}

// `afterPlus` is the one style that describes how a node sits in its parent
// (structs ADR 0002).

/** AI-GENERATED DESCRIPTION: How a negation was written. */
export interface NegateStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `true` when the negation follows a plus sign,
   * as `−2` does in `3 + −2`. Left out, a negated term of a sum is written as
   * subtraction, `3 − 2`. Only valid on a term after the first in a sum.
   */
  readonly afterPlus?: true;
}

/**
 * AI-GENERATED DESCRIPTION: How `and`, `or` or `not` was written. Left out,
 * they're written as `∧`, `∨` and `¬`.
 */
export interface LogicStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `"words"` when written as `and`, `or` or
   * `not`.
   */
  readonly notation?: "words";
}

// Relations

/**
 * AI-GENERATED DESCRIPTION: A relation sign: `"eq"` (=), `"ne"` (≠), `"lt"`
 * (<), `"le"` (≤), `"gt"` (>) or `"ge"` (≥).
 */
export type RelationOperator = "eq" | "ne" | "lt" | "le" | "gt" | "ge";

/**
 * AI-GENERATED DESCRIPTION: An equation, inequality, or chain of them such
 * as `1 < x ≤ 3`. Build one with {@link eq}, {@link lt} and the like, or
 * {@link chain} for more than one sign.
 *
 * `operands` has one more entry than `operators`, and operator `i` sits
 * between operands `i` and `i + 1`. An equation `a = b` is a chain of
 * length one.
 */
export interface Relation {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Relation}. */
  readonly kind: "relation";
  /** AI-GENERATED DESCRIPTION: The relation signs, left to right. */
  readonly operators: readonly RelationOperator[];
  /** AI-GENERATED DESCRIPTION: The expressions being related, left to right. */
  readonly operands: readonly Node[];
  /** AI-GENERATED DESCRIPTION: The brackets the relation was written inside. */
  readonly style?: Grouped;
}

/**
 * AI-GENERATED DESCRIPTION: A node that is true or false once its symbols
 * have values: a {@link Relation}, a {@link System}, or `and`, `or` or `not`
 * of conditions, such as `x < −1 ∨ x > 1`. Check a node with
 * {@link isCondition}.
 */
export type Condition =
  Relation | System | Apply<"and"> | Apply<"or"> | Apply<"not">;

/**
 * AI-GENERATED DESCRIPTION: A system of equations or inequalities, which
 * holds when every one of its relations holds. Build one with
 * {@link system}.
 */
export interface System {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link System}. */
  readonly kind: "system";
  /** AI-GENERATED DESCRIPTION: The relations, in the order written. */
  readonly relations: readonly Relation[];
  /** AI-GENERATED DESCRIPTION: The brackets the system was written inside. */
  readonly style?: Grouped;
}

// Sets

/**
 * AI-GENERATED DESCRIPTION: A set given by listing its elements, such as
 * `{1, 2, 3}`. With no elements it's the empty set. Build one with
 * {@link finiteSet}, or {@link emptySet} for `∅`.
 */
export interface FiniteSet {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link FiniteSet}. */
  readonly kind: "finiteSet";
  /**
   * AI-GENERATED DESCRIPTION: The elements, in the order written. Repeats
   * are kept as written.
   */
  readonly elements: readonly Node[];
  /** AI-GENERATED DESCRIPTION: How the set was written. */
  readonly style?: FiniteSetStyle;
}

/** AI-GENERATED DESCRIPTION: How a {@link FiniteSet} was written. */
export interface FiniteSetStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `true` when the empty set was written `∅`
   * rather than `{}`. Only valid on a set with no elements.
   */
  readonly emptySymbol?: true;
}

/**
 * AI-GENERATED DESCRIPTION: An interval of the real line, such as `[0, 1)`.
 * Each end is open or closed. Build one with {@link interval}.
 */
export interface Interval {
  /** AI-GENERATED DESCRIPTION: Identifies the node as an {@link Interval}. */
  readonly kind: "interval";
  /**
   * AI-GENERATED DESCRIPTION: The lower end. May be `−∞`. An interval whose
   * lower end is above its upper end is a problem {@link validate} reports.
   */
  readonly lower: Node;
  /** AI-GENERATED DESCRIPTION: The upper end. May be `∞`. */
  readonly upper: Node;
  /** AI-GENERATED DESCRIPTION: Whether the interval includes its lower end. */
  readonly lowerClosed: boolean;
  /** AI-GENERATED DESCRIPTION: Whether the interval includes its upper end. */
  readonly upperClosed: boolean;
  /** AI-GENERATED DESCRIPTION: How the interval was written. */
  readonly style?: IntervalStyle;
}

/** AI-GENERATED DESCRIPTION: How an {@link Interval} was written. */
export interface IntervalStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `"outwardSquare"` when an open end was written
   * as a square bracket facing out, as in `]a, b[`. Left out, open ends are
   * parentheses, `(a, b)`.
   */
  readonly openEnd?: "outwardSquare";
}

/**
 * AI-GENERATED DESCRIPTION: A set given by a rule, such as `{2k | k ∈ ℤ}`
 * or `{x | x > 0}`. Build one with {@link setBuilder}.
 *
 * The variables in `bindings` are bound in `element` and `conditions`, so
 * they aren't free symbols of the set and {@link substitute} leaves them
 * alone. Their domains are outside that scope.
 */
export interface SetBuilder {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link SetBuilder}. */
  readonly kind: "setBuilder";
  /**
   * AI-GENERATED DESCRIPTION: The expression before the bar, describing
   * each element: `2k` in `{2k | k ∈ ℤ}`.
   */
  readonly element: Node;
  /**
   * AI-GENERATED DESCRIPTION: The variables the set ranges over, each with
   * the set it's drawn from if one was given.
   */
  readonly bindings: readonly Binding[];
  /**
   * AI-GENERATED DESCRIPTION: The conditions after the bar, which must all
   * hold: `x > 0` in `{x | x > 0}`.
   */
  readonly conditions: readonly Node[];
  /** AI-GENERATED DESCRIPTION: How the set was written. */
  readonly style?: SetBuilderStyle;
}

/** AI-GENERATED DESCRIPTION: How a {@link SetBuilder} was written. */
export interface SetBuilderStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `"colon"` when the separator was a colon, as
   * in `{x : x > 0}`. Left out, it's a bar.
   */
  readonly separator?: "colon";
}

/**
 * AI-GENERATED DESCRIPTION: A variable that a {@link SetBuilder} ranges
 * over, with the set it's drawn from: `k ∈ ℤ`.
 */
export interface Binding {
  /** AI-GENERATED DESCRIPTION: The bound variable. */
  readonly variable: SymbolNode;
  /** AI-GENERATED DESCRIPTION: The set it's drawn from, if one was given. */
  readonly domain?: Node;
}

// Functions

/**
 * AI-GENERATED DESCRIPTION: A function applied to arguments, such as
 * `f(x, y)`, `sin x` or `log₂ x`. Build one with {@link call}.
 *
 * A logarithm's base is its second argument: `log₂ x` is `log` called on
 * `x` and `2`, and `log x` with one argument has base 10. Read it with
 * {@link logBase}.
 */
export interface Call {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Call}. */
  readonly kind: "call";
  /**
   * AI-GENERATED DESCRIPTION: The function called: usually a known
   * {@link Constant} such as `sin` or a {@link SymbolNode} such as `f`, but
   * any node that stands for a function, such as a {@link Lambda} or
   * {@link FunctionDerivative}.
   */
  readonly function: Node;
  /** AI-GENERATED DESCRIPTION: The arguments, in order. */
  readonly args: readonly Node[];
  /** AI-GENERATED DESCRIPTION: How the call was written. */
  readonly style?: CallStyle;
}

/**
 * AI-GENERATED DESCRIPTION: How a {@link Call} was written. Left out, its
 * arguments are in parentheses.
 */
export interface CallStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `false` when the argument was written without
   * parentheses, as in `sin x`.
   */
  readonly parentheses?: false;
}

/**
 * AI-GENERATED DESCRIPTION: An anonymous function, `(x, y) ↦ body`. Build
 * one with {@link lambda}. Its parameters are bound in its body.
 */
export interface Lambda {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Lambda}. */
  readonly kind: "lambda";
  /** AI-GENERATED DESCRIPTION: The parameters, in order. */
  readonly params: readonly SymbolNode[];
  /** AI-GENERATED DESCRIPTION: The value the function gives. */
  readonly body: Node;
  /** AI-GENERATED DESCRIPTION: The brackets the function was written inside. */
  readonly style?: Grouped;
}

// Calculus

/**
 * AI-GENERATED DESCRIPTION: The derivative of an expression, such as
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
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Derivative}. */
  readonly kind: "derivative";
  /** AI-GENERATED DESCRIPTION: The expression differentiated. */
  readonly body: Node;
  /**
   * AI-GENERATED DESCRIPTION: The variables differentiated with respect to,
   * one per differentiation, in order. Never empty.
   */
  readonly variables: readonly SymbolNode[];
  /** AI-GENERATED DESCRIPTION: How the derivative was written. */
  readonly style?: DerivativeStyle;
}

/**
 * AI-GENERATED DESCRIPTION: How a {@link Derivative} was written. Left out,
 * it's written as an operator, `d/dx (x²)`.
 */
export interface DerivativeStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `"fraction"` for `dy/dx`, `"prime"` for `y′`,
   * or `"dot"` for `ẏ`. Primes and dots don't name the variable, so whoever
   * builds the node, such as a parser, has to supply it.
   */
  readonly notation?: "fraction" | "prime" | "dot";
  /** AI-GENERATED DESCRIPTION: `true` when written with `∂`. */
  readonly partial?: true;
}

/**
 * AI-GENERATED DESCRIPTION: The derivative of a function, which is itself a
 * function: `f′`, `f″` or `f⁽⁴⁾`. Build one with
 * {@link functionDerivative}.
 *
 * `f′(x)` is a {@link Call} of a function derivative. It isn't the same as
 * differentiating the call `f(x)`: `f′(2x)` and `d/dx f(2x)` differ by a
 * factor of 2.
 */
export interface FunctionDerivative {
  /**
   * AI-GENERATED DESCRIPTION: Identifies the node as a
   * {@link FunctionDerivative}.
   */
  readonly kind: "functionDerivative";
  /**
   * AI-GENERATED DESCRIPTION: The function differentiated: a symbol naming
   * one, a lambda, or a known function.
   */
  readonly function: Node;
  /**
   * AI-GENERATED DESCRIPTION: How many times it's differentiated, a
   * positive integer: 2 for `f″`.
   */
  readonly order: number;
  /** AI-GENERATED DESCRIPTION: How the derivative was written. */
  readonly style?: FunctionDerivativeStyle;
}

/**
 * AI-GENERATED DESCRIPTION: How a {@link FunctionDerivative} was written.
 * Left out, it's written with primes, `f″`.
 */
export interface FunctionDerivativeStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `"parenthesizedOrder"` for `f⁽⁴⁾` or `"dot"`
   * for `ḟ`.
   */
  readonly notation?: "parenthesizedOrder" | "dot";
}

/**
 * AI-GENERATED DESCRIPTION: A limit, such as `lim_{x→2} x²` or
 * `lim_{x→0⁺} ln x`. Build one with {@link limit}.
 *
 * `variable` is bound in `body` but not in `point`.
 */
export interface Limit {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Limit}. */
  readonly kind: "limit";
  /** AI-GENERATED DESCRIPTION: The expression whose limit is taken. */
  readonly body: Node;
  /** AI-GENERATED DESCRIPTION: The variable that approaches `point`. */
  readonly variable: SymbolNode;
  /**
   * AI-GENERATED DESCRIPTION: The value the variable approaches. May be the
   * constant `∞` or its negation.
   */
  readonly point: Node;
  /**
   * AI-GENERATED DESCRIPTION: For a one-sided limit, the side the variable
   * approaches from: `"left"` for `x → a⁻` or `"right"` for `x → a⁺`. Left
   * out, the limit is two-sided. This is part of the limit's value, not of
   * how it was written.
   */
  readonly side?: "left" | "right";
  /** AI-GENERATED DESCRIPTION: The brackets the limit was written inside. */
  readonly style?: Grouped;
}

/**
 * AI-GENERATED DESCRIPTION: An integral, such as `∫ x² dx` or
 * `∫₀¹ x² dx`. Build one with {@link integral}.
 *
 * A definite integral, one with `bounds`, binds `variable` in `body`: its
 * value doesn't depend on it, so `∫₀¹ x² dx` is `1/3`. An indefinite
 * integral doesn't: its value is a function of `variable`, as a
 * derivative's is, so its variable stays free.
 */
export interface Integral {
  /** AI-GENERATED DESCRIPTION: Identifies the node as an {@link Integral}. */
  readonly kind: "integral";
  /** AI-GENERATED DESCRIPTION: The expression integrated, the integrand. */
  readonly body: Node;
  /**
   * AI-GENERATED DESCRIPTION: The variable of integration, the `x` of `dx`.
   */
  readonly variable: SymbolNode;
  /**
   * AI-GENERATED DESCRIPTION: For a definite integral, the bounds it's taken
   * between: `lower` below the sign and `upper` above it. Left out, the
   * integral is indefinite. Either bound may be the constant `∞` or its
   * negation.
   */
  readonly bounds?: { readonly lower: Node; readonly upper: Node };
  /** AI-GENERATED DESCRIPTION: The brackets the integral was written inside. */
  readonly style?: Grouped;
}

// Collections

/**
 * AI-GENERATED DESCRIPTION: A vector, such as `[1, 2]`. Build one with
 * {@link vector}. Whether it's a row or a column is part of its value,
 * since the two multiply differently.
 */
export interface Vector {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Vector}. */
  readonly kind: "vector";
  /** AI-GENERATED DESCRIPTION: The entries, in order. */
  readonly entries: readonly Node[];
  /** AI-GENERATED DESCRIPTION: Whether it's a row or a column vector. */
  readonly orientation: "row" | "column";
  /** AI-GENERATED DESCRIPTION: How the vector was written. */
  readonly style?: VectorStyle;
}

/**
 * AI-GENERATED DESCRIPTION: How a {@link Vector} was written. Left out, its
 * brackets are square, `[1, 2]`.
 */
export interface VectorStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: `"round"` for `(1, 2)` or `"angle"` for
   * `⟨1, 2⟩`.
   */
  readonly brackets?: "round" | "angle";
}

/**
 * AI-GENERATED DESCRIPTION: A matrix, as a list of rows. Build one with
 * {@link matrix}. Every row should have the same length; a matrix whose rows
 * differ is a problem {@link validate} reports.
 */
export interface Matrix {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Matrix}. */
  readonly kind: "matrix";
  /** AI-GENERATED DESCRIPTION: The rows, top to bottom, each left to right. */
  readonly rows: readonly (readonly Node[])[];
  /** AI-GENERATED DESCRIPTION: How the matrix was written. */
  readonly style?: MatrixStyle;
}

/**
 * AI-GENERATED DESCRIPTION: How a {@link Matrix} was written. Left out, its
 * brackets are square.
 */
export interface MatrixStyle extends Grouped {
  /** AI-GENERATED DESCRIPTION: `"round"` for parentheses. */
  readonly brackets?: "round";
}

/**
 * AI-GENERATED DESCRIPTION: An ordered list of values, such as the point
 * `(1, 2)` or the bare list `1, 2`. Build one with {@link tuple}.
 *
 * A tuple's own brackets are part of its style's `brackets`, not
 * `grouped`, so `((1, 2))` is a point inside one pair of grouping brackets.
 */
export interface Tuple {
  /** AI-GENERATED DESCRIPTION: Identifies the node as a {@link Tuple}. */
  readonly kind: "tuple";
  /** AI-GENERATED DESCRIPTION: The elements, in order. */
  readonly elements: readonly Node[];
  /** AI-GENERATED DESCRIPTION: How the tuple was written. */
  readonly style?: TupleStyle;
}

/**
 * AI-GENERATED DESCRIPTION: How a {@link Tuple} was written. Left out, its
 * brackets are parentheses, as for a point.
 */
export interface TupleStyle extends Grouped {
  /**
   * AI-GENERATED DESCRIPTION: The tuple's own brackets, or `"none"` for a
   * bare list such as `1, 2`.
   */
  readonly brackets?: Bracket | "none";
}

/**
 * AI-GENERATED DESCRIPTION: Whether `node` is a {@link Condition}: a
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
