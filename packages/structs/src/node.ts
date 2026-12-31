import type { ConstantName } from "./known-constants.js";

// Builders build every node in its canonical shape (structs ADR 0001), with
// how it was written in `style` (ADR 0002).

/**
 * A `Node` is one piece of math, such as the number 5, the sum `x + 1` or an
 * equation. It's the type nearly everything in this package builds, takes or
 * returns. The docs also call a node a struct.
 *
 * A node says what math means, rather than how it looks on the page. Most nodes
 * hold other nodes: `x + 1` is a sum holding the symbol `x` and the number 1.
 * So a longer expression is a tree of nodes.
 *
 * Every node is a plain, readonly object that survives a round trip through
 * JSON, so you can store it or send it anywhere. Its `kind` says what sort of
 * math it is. Check `kind` to find out which other fields a node has, as the
 * example does.
 *
 * To make a node, call a function such as {@link add} or {@link fraction}
 * rather than writing the object yourself. These functions, called builders,
 * store the same math in the same shape every time, which other Bamboo packages
 * rely on. For example, `x - 2` is always stored as a sum of `x` and −2.
 *
 * @example
 * ```ts
 * import { add, type Node } from "@bamboo-math/structs";
 *
 * function describe(node: Node): string {
 *   switch (node.kind) {
 *     case "rational":
 *       return `the number ${node.numerator}/${node.denominator}`;
 *     case "symbol":
 *       return `the symbol ${node.name}`;
 *     case "apply":
 *       return `${node.operator} of ${node.args.map(describe).join(" and ")}`;
 *     default:
 *       return node.kind;
 *   }
 * }
 *
 * describe(add("x", 5)); // → "add of the symbol x and the number 5/1"
 * ```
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
 * A `NodeKind` is the name of one sort of math, such as `"rational"` for an
 * exact number, `"relation"` for an equation or inequality, or `"apply"` for an
 * operation such as a sum. It's the type of the `kind` field that every
 * {@link Node} (one piece of math) has.
 */
export type NodeKind = Node["kind"];

/**
 * Gives the type of the {@link Node} (one piece of math) that has a certain
 * `kind`. For example, `NodeOf<"call">` is {@link Call} and
 * `NodeOf<"rational">` is {@link Rational}.
 *
 * It's useful in generic code, such as a table with one handler for each kind
 * of node. When you know the kind ahead of time, use the node's own type
 * instead.
 *
 * @typeParam K - The `kind` to look up, such as `"call"`.
 */
export type NodeOf<K extends NodeKind> = Extract<Node, { kind: K }>;

/**
 * Records the brackets that someone wrote around a piece of math, such as the
 * parentheses in `(x + 1)`. Every node (one piece of math) can have them, in
 * its `style` field, which holds how the math was written.
 *
 * You rarely need to write this type. Use {@link grouped} to put brackets
 * around a node, and read `node.style?.grouped` to see which ones it has.
 */
export interface Grouped {
  /**
   * The brackets written around this math, outermost first: `["round"]` for
   * `(x)`, and `["square", "round"]` for `[(x)]`. They're a record of how the
   * math was written and never change its value, so {@link equals} ignores
   * them. Leave the field out when there are none, rather than giving an empty
   * array.
   */
  readonly grouped?: readonly Bracket[];
}

/**
 * Names a kind of bracket: `"round"` for `( )`, `"square"` for `[ ]` or
 * `"curly"` for `{ }`. You pass one to {@link grouped} to choose which brackets
 * to write around some math.
 */
export type Bracket = "round" | "square" | "curly";

// Numbers

/**
 * A `Rational` is an exact number: an integer, or a fraction of two integers.
 * Decimals, mixed numbers, percentages and numbers in scientific notation are
 * rationals too, so 0.5, ½ and 50% are all the same number. What differs is
 * their `style`, which records how each was written.
 *
 * Make one with {@link integer}, {@link fraction}, {@link decimal},
 * {@link percent}, {@link mixed}, {@link scientific} or {@link rational}. For a
 * number that's only known to some digits, such as 3.14159 for π, there's
 * {@link Approximate}.
 *
 * The value is always in lowest terms, with a positive denominator. Both parts
 * are strings of digits rather than JavaScript numbers, so integers of any size
 * stay exact, even as JSON. To calculate with them, {@link rationalParts} gives
 * them as bigints.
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
   * The top of the fraction in lowest terms, as a string of digits. It carries
   * the number's sign: `"-1"` for −½.
   */
  readonly numerator: string;
  /**
   * The bottom of the fraction in lowest terms, as a string of digits. It's
   * always positive, and it's `"1"` for an integer.
   */
  readonly denominator: string;
  /**
   * How the number was written. Its `notation` is one of these, each with
   * details of its own:
   *
   * - `"decimal"`, as in `0.50`. `places` counts the digits after the point
   *   when there are more than the value needs. `leadingZero: false` is for
   *   `.5`, and `trailingPoint: true` for `30.`.
   * - `"fraction"`, as in `2/4`. `scale` is what both parts were multiplied by,
   *   `"2"` here. `sign: "numerator"` puts a minus sign on top, as in `(−1)/2`,
   *   rather than in front.
   * - `"mixed"`, as in `1 1/2`. `scale` is the same for its fraction part.
   * - `"percent"`, as in `12.5%`, with `places` as for a decimal.
   * - `"scientific"`, as in `1.2 × 10³`. `exponent` is the power of ten, and
   *   `places` counts digits after the point in `1.2`.
   *
   * With no `notation`, the number is written as an integer if it is one, and
   * as a fraction in lowest terms if it isn't. Brackets around it are in
   * `grouped`.
   */
  readonly style?: RationalStyle;
}

// Style records formatting choices only, never the value again (structs ADR
// 0002).

/**
 * Records how a {@link Rational} (an exact number) was written, such as `0.5`
 * or `1/2`. With no `notation`, it's written as an integer when its denominator
 * is 1 and as a fraction otherwise, with any minus sign in front of the bar.
 *
 * The style never repeats the value. A fraction written `2/4` stores ½ with
 * `scale: "2"`, not the 2 and the 4.
 */
export type RationalStyle = Grouped &
  (RationalNotation | { readonly notation?: undefined });

/**
 * Lists the ways to write a {@link Rational} (an exact number), other than as a
 * plain integer or fraction, each with the options that apply to it.
 */
export type RationalNotation =
  | {
      readonly notation: "decimal";
      /**
       * How many digits follow the decimal point, when more were written than
       * the value needs: `0.50` has 2. It's never fewer than the value needs.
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
       * What both written parts were multiplied by, as a string of digits.
       * `2/4` is ½ with scale `"2"`. Leave it out for a fraction in lowest
       * terms.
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
       * What both parts of the fraction were multiplied by: `1 2/4` is 1½ with
       * scale `"2"`.
       */
      readonly scale?: string;
    }
  | {
      readonly notation: "percent";
      /**
       * How many digits follow the decimal point, when more were written than
       * the value needs: `12.50%` has 2.
       */
      readonly places?: number;
    }
  | {
      readonly notation: "scientific";
      /**
       * The power of ten: 3 in `1.2 × 10³`. The 1.2 (the mantissa) isn't
       * stored, since it follows from the value and the exponent.
       */
      readonly exponent: number;
      /**
       * How many digits follow the mantissa's decimal point, when more were
       * written than it needs: `1.20 × 10³` has 2.
       */
      readonly places?: number;
    };

/**
 * An `Approximate` is a number that's only known to some of its digits, such as
 * 3.14159 for π. You usually get one from a calculation whose answer can't be
 * written exactly. To make one yourself, call {@link approximate}.
 *
 * An exact number, including a decimal such as `0.5`, is a {@link Rational}
 * instead. Bamboo keeps the two apart so that a rounded value is never mistaken
 * for an exact one.
 */
export interface Approximate {
  /**
   * Identifies the node as an
   * {@link Approximate}.
   */
  readonly kind: "approximate";
  /**
   * The value as plain digits, such as `"3.14159"` or `"0.0000001"`. It's never
   * in exponent form, such as `"1e-7"`.
   */
  readonly value: string;
  /**
   * How many of the digits in `value` can be relied on, not counting zeros at
   * the start. It may be fewer than `value` has.
   */
  readonly significantDigits: number;
  /** How the number was written. */
  readonly style?: ApproximateStyle;
}

/** How an {@link Approximate} number was written. */
export interface ApproximateStyle extends Grouped {
  /**
   * `"scientific"` to write the number with a power of ten, as in
   * `6.02 × 10²³`. Left out, it's written as a plain decimal.
   */
  readonly notation?: "scientific";
}

// Names

/**
 * A `SymbolNode` is a letter or name in math, such as `x`, `θ`, `speed` or
 * `x₁`. Make one with {@link symbol}. The functions that build math also take a
 * plain string in its place, so `add("x", 1)` works without making the symbol
 * first.
 *
 * A symbol on its own doesn't say what the name stands for. That's described
 * separately, in a {@link Context}, which can say that `x` is a variable, or
 * that the 1 in `x₁` picks out the first entry of `x` instead of being part of
 * the name.
 *
 * Names whose meaning is fixed, such as `π` and `sin`, are {@link Constant}s
 * instead. The type is called `SymbolNode` because JavaScript already has a
 * `Symbol`.
 */
export interface SymbolNode {
  /** Identifies the node as a {@link SymbolNode}. */
  readonly kind: "symbol";
  /** The name, which can be any text: `"x"`, `"θ"`, `"speed"` or `"🍎"`. */
  readonly name: string;
  /**
   * The small math written below and after the name, if there is any: the 1 in
   * `x₁`. It can be any node, so `xₙ₊₁` works too.
   */
  readonly subscript?: Node;
  /** The brackets the symbol was written inside. */
  readonly style?: Grouped;
}

/**
 * A `Constant` is a name whose meaning never changes, such as the number `π`,
 * the set of real numbers `ℝ` or the function `sin`. Take one from
 * {@link constants}, as in `constants.pi`.
 *
 * A name that could mean anything, such as `x` or `f`, is a {@link SymbolNode}
 * instead. {@link ConstantName} lists every constant there is.
 */
export type Constant = ConstantOf<ConstantName>;

/**
 * Gives the type of one particular {@link Constant} (a name with a fixed
 * meaning, such as π). For example, `ConstantOf<"pi">` is the type of
 * `constants.pi`. You'll mostly see it in the types of other things; to accept
 * any constant, use {@link Constant}.
 *
 * Like all math here, a constant can have a `style` that records how it was
 * written. It holds the brackets around the constant, if any. For `arcsin`,
 * `arccos` and `arctan` it can also have `notation: "inverse"`, which means it
 * was written as `sin⁻¹`, `cos⁻¹` or `tan⁻¹`.
 *
 * @typeParam N - The constant's name, such as `"pi"` or `"arcsin"`.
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
 * Names the constants that can be written two ways, such as `arcsin` or
 * `sin⁻¹`.
 */
export type InverseTrigName = "arcsin" | "arccos" | "arctan";

/**
 * Records how an inverse trig function was written. Left out, it's written by
 * name, as `arcsin`.
 */
export interface InverseTrigStyle extends Grouped {
  /** `"inverse"` when written as `sin⁻¹`. */
  readonly notation?: "inverse";
}

export type { ConstantName } from "./known-constants.js";

// Operations

/**
 * An `Apply` is an operation on other math, such as the sum `x + 1`, the
 * fraction `x/2` or the union `A ∪ B`. Its `operator` says which operation it
 * is, and its `args` hold the math it works on. So `x + 1` has the operator
 * `"add"`, and its arguments are `x` and 1.
 *
 * You don't usually write one out. Call the function for the operation, such as
 * {@link add}, {@link divide} or {@link union}. There isn't an operator for
 * subtraction: `a − b` is the sum of `a` and `−b`, which {@link subtract} makes
 * for you. Functions such as `sin x` and `f(x)` are {@link Call}s, not
 * operations.
 *
 * To work with one operation, name it in the type: `Apply<"divide">` is a
 * division. Plain `Apply` is any operation, and checking its `operator` narrows
 * it.
 *
 * `style` records how the operation was written, and never changes its value.
 * Any operation can have `grouped`, the brackets around it. These have more:
 *
 * - `multiply` has `sign`: `"implicit"` for `2x`, `"times"` for `×` or `"dot"`
 *   for `·`.
 * - `divide` has `notation`: `"slash"` for `a/b` or `"obelus"` for `a ÷ b`.
 *   Left out, it's a fraction with a bar.
 * - `negate` has `afterPlus: true` for a minus that follows a plus, as in
 *   `3 + −x`. Left out, that's `3 − x`. It's only for terms after the first in
 *   a sum.
 * - `power` has `onFunction: true` for `sin²x`. Left out, that's `(sin x)²`.
 * - `root` has `showIndex: true` for a square root with its 2 written, `²√x`.
 * - `abs` has `notation: "function"` for `abs(x)` rather than `|x|`.
 * - `and`, `or` and `not` have `notation: "words"`. Left out, they're written
 *   `∧`, `∨` and `¬`.
 *
 * {@link BuiltinOperator} lists all the operators. A {@link Context}, which
 * says what names and operators mean, can define more.
 *
 * @typeParam O - The operator's name, such as `"add"`. Leave it out for any
 * operation.
 *
 * @example
 * ```ts
 * import { divide, type Apply } from "@bamboo-math/structs";
 *
 * const half: Apply<"divide"> = divide.slash("x", 2);
 * half.args[1]; // the number 2
 * half.style?.notation; // → "slash"
 * ```
 */
export type Apply<O extends string = string> = string extends O
  ? BuiltinApply | ContextApply
  : O extends BuiltinOperator
    ? ApplyOf<O, ApplyStyles[O]>
    : ContextApply;

interface ApplyOf<O extends string, S> {
  /** Identifies the node as an {@link Apply}. */
  readonly kind: "apply";
  /** The name of the operation, such as `"add"`. */
  readonly operator: O;
  /** The math the operation works on, in order. */
  readonly args: readonly Node[];
  /** How the operation was written. */
  readonly style?: S;
}

type BuiltinApply = {
  [O in BuiltinOperator]: ApplyOf<O, ApplyStyles[O]>;
}[BuiltinOperator];

/**
 * A `ContextApply` is an operation that isn't built into Bamboo, such as a
 * `mod` or cross product that your own code defines. You only meet it if you
 * add operators, which you do in a {@link Context}. Build one with
 * {@link apply}: `apply("mod", [17, 5])`.
 *
 * It has the same shape as any other {@link Apply} (an operation on other
 * math): the operation's name in `operator` and the math it works on in `args`.
 * Its `style` can only record the brackets written around it.
 */
export type ContextApply = ApplyOf<string, ContextApplyStyle>;

/**
 * Records how an operation that a context adds was written, which can only be
 * the brackets around it. None of the built-in operators' style fields are
 * allowed, which keeps narrowing on a built-in operator's name working.
 */
export type ContextApplyStyle = Grouped & {
  readonly [F in BuiltinStyleField]?: never;
};

type BuiltinStyleField = Exclude<
  { [O in BuiltinOperator]: keyof ApplyStyles[O] }[BuiltinOperator],
  keyof Grouped
>;

/**
 * A `BuiltinOperator` is the name of an operation that Bamboo knows without
 * being told about it. It's what you'll find in the `operator` field of an
 * {@link Apply}, such as `"add"` for `x + 1`.
 *
 * - Arithmetic: `"add"`, `"multiply"`, `"divide"`, `"negate"` (`−a`),
 *   `"plusMinus"` (`±a`), `"power"`, `"root"`, `"abs"` (`|a|`), `"sign"`
 *   (whether a number is negative, zero or positive) and `"factorial"`
 * - Logic: `"and"`, `"or"` and `"not"`
 * - Sets: `"union"`, `"intersection"` and `"setDifference"`
 *
 * Subtraction isn't listed because `a − b` is stored as `a` plus `−b`. For how
 * many arguments an operator takes, see {@link operatorDefinition}. You can
 * define operators of your own in a {@link Context}.
 */
export type BuiltinOperator = keyof ApplyStyles;

/**
 * Gives the style type of each built-in operator, by the operator's name. Its
 * keys are the {@link BuiltinOperator}s.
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
 * Names the sign in an equation or inequality, such as `"eq"` for an equals
 * sign. You pass these to {@link chain}, and find them in the `operators` of a
 * {@link Relation} (an equation, an inequality or a chain of them).
 *
 * - `"eq"` is `=`, and `"ne"` is `≠`
 * - `"lt"` is `<`, and `"le"` is `≤`
 * - `"gt"` is `>`, and `"ge"` is `≥`
 */
export type RelationOperator = "eq" | "ne" | "lt" | "le" | "gt" | "ge";

/**
 * A `Relation` is an equation such as `x = 2`, an inequality such as `x < 5`,
 * or a chain of them such as `1 < x ≤ 3`. For one sign, make it with
 * {@link eq}, {@link ne}, {@link lt}, {@link le}, {@link gt} or {@link ge}. For
 * a chain, use {@link chain}.
 *
 * The math on either side of the signs is in `operands`, and the signs are in
 * `operators`. So `1 < x ≤ 3` has three operands (1, `x` and 3) and two
 * operators (`"lt"` and `"le"`). Operator `i` always sits between operands `i`
 * and `i + 1`, and there's one more operand than there are operators.
 */
export interface Relation {
  /** Identifies the node as a {@link Relation}. */
  readonly kind: "relation";
  /** The signs, left to right, such as `"eq"` for `=` or `"lt"` for `<`. */
  readonly operators: readonly RelationOperator[];
  /** The math between the signs, left to right. */
  readonly operands: readonly Node[];
  /** The brackets the relation was written inside. */
  readonly style?: Grouped;
}

/**
 * A `Condition` is math that's either true or false once its symbols have
 * values, such as `x > 0`. Some functions only accept conditions: for example,
 * {@link piecewise} takes one to say when each of its values applies.
 *
 * It can be an equation or inequality (a {@link Relation}), a {@link System} of
 * them, or conditions combined with {@link and}, {@link or} and {@link not}, as
 * in `x < −1 or x > 1`. To find out whether some math is a condition, call
 * {@link isCondition}.
 */
export type Condition =
  Relation | System | Apply<"and"> | Apply<"or"> | Apply<"not">;

/**
 * A `System` is a list of equations or inequalities that must all be true at
 * once, such as `x + y = 3` and `x − y = 1`. Make one with {@link system}.
 */
export interface System {
  /** Identifies the node as a {@link System}. */
  readonly kind: "system";
  /** The equations and inequalities, in the order written. */
  readonly relations: readonly Relation[];
  /** The brackets the system was written inside. */
  readonly style?: Grouped;
}

// Sets

/**
 * A `FiniteSet` is a set written by listing what's in it, such as `{1, 2, 3}`.
 * Make one with {@link finiteSet}. With nothing listed it's the empty set,
 * which {@link emptySet} writes as `∅`.
 *
 * For a set described by a rule, such as `{x | x > 0}`, see {@link SetBuilder}.
 * For all the numbers between two ends, see {@link Interval}.
 */
export interface FiniteSet {
  /** Identifies the node as a {@link FiniteSet}. */
  readonly kind: "finiteSet";
  /**
   * What's in the set, in the order written. An element that was written twice
   * is listed twice.
   */
  readonly elements: readonly Node[];
  /** How the set was written. */
  readonly style?: FiniteSetStyle;
}

/** How a {@link FiniteSet} was written. */
export interface FiniteSetStyle extends Grouped {
  /**
   * `true` when the empty set was written `∅` rather than `{}`. It's only valid
   * on a set with no elements.
   */
  readonly emptySymbol?: true;
}

/**
 * An `Interval` is every number between two ends, such as `[0, 1)`. A square
 * bracket means that end is included, and a parenthesis means it isn't, so
 * `[0, 1)` has 0 in it but not 1. Make one with {@link interval}.
 */
export interface Interval {
  /** Identifies the node as an {@link Interval}. */
  readonly kind: "interval";
  /**
   * The lower end, which can be `−∞`. It shouldn't be above the upper end;
   * {@link validate} reports an interval where it is.
   */
  readonly lower: Node;
  /** The upper end, which can be `∞`. */
  readonly upper: Node;
  /** Whether the lower end is part of the interval, as in `[0, 1)`. */
  readonly lowerClosed: boolean;
  /** Whether the upper end is part of the interval, as in `(0, 1]`. */
  readonly upperClosed: boolean;
  /** How the interval was written. */
  readonly style?: IntervalStyle;
}

/** How an {@link Interval} was written. */
export interface IntervalStyle extends Grouped {
  /**
   * `"outwardSquare"` when an end that isn't included was written as a square
   * bracket facing away, as in `]a, b[`. Left out, it's a parenthesis, as in
   * `(a, b)`.
   */
  readonly openEnd?: "outwardSquare";
}

/**
 * A `SetBuilder` is a set described by a rule, such as `{x | x > 0}`, "every x
 * where x is greater than 0". Make one with {@link setBuilder}. For a set that
 * lists what's in it, see {@link FiniteSet}.
 *
 * The rule has three parts. In `{2k | k ∈ ℤ, k > 0}`, `element` is `2k`,
 * `bindings` holds the variable `k` with the set `ℤ` it comes from, and
 * `conditions` holds `k > 0`.
 *
 * The variables in `bindings` belong to the set, so they have no meaning
 * outside it. Replacing `k` in a larger expression with {@link substitute}
 * leaves the `k`s in the element and conditions alone. The set that a variable
 * comes from isn't covered by this: a `k` there is some other `k`.
 */
export interface SetBuilder {
  /** Identifies the node as a {@link SetBuilder}. */
  readonly kind: "setBuilder";
  /**
   * The math before the bar, which describes each thing in the set: `2k` in
   * `{2k | k ∈ ℤ}`.
   */
  readonly element: Node;
  /**
   * The variables that the rule uses. Each is an object with the `variable`,
   * and a `domain` if the set it comes from was written: `k` and `ℤ` for
   * `k ∈ ℤ`.
   */
  readonly bindings: readonly Binding[];
  /**
   * The conditions after the bar, which must all be true: `x > 0` in
   * `{x | x > 0}`.
   */
  readonly conditions: readonly Node[];
  /** How the set was written. */
  readonly style?: SetBuilderStyle;
}

/** How a {@link SetBuilder} was written. */
export interface SetBuilderStyle extends Grouped {
  /**
   * `"colon"` when a colon was written instead of the bar, as in `{x : x > 0}`.
   */
  readonly separator?: "colon";
}

/**
 * Holds a variable that a {@link SetBuilder} uses, with the set it comes from:
 * `k ∈ ℤ`.
 */
export interface Binding {
  /** The variable, such as `k`. */
  readonly variable: SymbolNode;
  /** The set it comes from, such as `ℤ`, if one was written. */
  readonly domain?: Node;
}

// Functions

/**
 * A `Call` is a function used on something, such as `f(x, y)`, `sin x` or
 * `log₂ x`. Make one with {@link call}.
 *
 * The function is usually a built-in one such as `sin`, which is a
 * {@link Constant}, or a name such as `f`, which is a {@link SymbolNode}.
 * Operations written with signs, such as `x + 1` and `|x|`, are {@link Apply}
 * nodes instead.
 *
 * A logarithm's base is its second argument: `log₂ x` is `log` called on `x`
 * and `2`. With one argument, as in `log x`, the base is 10. Use
 * {@link logBase} to read it.
 */
export interface Call {
  /** Identifies the node as a {@link Call}. */
  readonly kind: "call";
  /**
   * The function being called. It's usually a {@link Constant} such as `sin` or
   * a {@link SymbolNode} such as `f`. It can be any math that stands for a
   * function, such as a {@link Lambda} (a function without a name) or a
   * {@link FunctionDerivative} (`f′`).
   */
  readonly function: Node;
  /** What the function is called on, in order. */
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
   * `false` when the argument was written without parentheses, as in `sin x`.
   * Left out, it has them, as in `sin(x)`.
   */
  readonly parentheses?: false;
}

/**
 * A `Lambda` is a function written out without giving it a name, such as
 * `x ↦ x²`, "the function that squares x". Make one with {@link lambda}.
 *
 * Its parameters only have meaning inside it. In `x ↦ x + a`, the `a` is
 * whatever `a` is elsewhere, but the `x` is just a placeholder for what the
 * function is given. Replacing `x` with {@link substitute} leaves the function
 * alone.
 */
export interface Lambda {
  /** Identifies the node as a {@link Lambda}. */
  readonly kind: "lambda";
  /** The names of the function's inputs, in order. */
  readonly params: readonly SymbolNode[];
  /** What the function gives back: `x²` in `x ↦ x²`. */
  readonly body: Node;
  /** The brackets the function was written inside. */
  readonly style?: Grouped;
}

// Calculus

/**
 * A `Derivative` describes the derivative of an expression without working it
 * out, such as `d/dx (x²)`, `dy/dx`, `y′` or `∂²f/∂x∂y`. Make one with
 * {@link derivative}.
 *
 * `variables` has one entry for each time the expression is differentiated, so
 * `d²y/dx²` has `[x, x]` and `∂²f/∂x∂y` has `[x, y]`.
 *
 * You can't put a number in for one of those variables until you've found the
 * derivative. At 3, the derivative of `x²` is 6, but replacing `x` too early
 * would give `d/dx 9`, which is 0. So {@link substitute} throws instead.
 *
 * This is the derivative of an expression. For a function that has been
 * differentiated, such as `f′` before it's used on anything, see
 * {@link FunctionDerivative}.
 */
export interface Derivative {
  /** Identifies the node as a {@link Derivative}. */
  readonly kind: "derivative";
  /** The expression being differentiated: `x²` in `d/dx (x²)`. */
  readonly body: Node;
  /**
   * The variable of each differentiation, in order. There should be at least
   * one; {@link validate} reports a derivative without any.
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
   * `"fraction"` for `dy/dx`, `"prime"` for `y′` or `"dot"` for `ẏ`. Left out,
   * it's `d/dx` in front of the expression. Primes and dots don't show the
   * variable, but `variables` still has to name it.
   */
  readonly notation?: "fraction" | "prime" | "dot";
  /** `true` when written with `∂`, as in `∂f/∂x`. */
  readonly partial?: true;
}

/**
 * A `FunctionDerivative` is the derivative of a function, such as `f′` or `f″`.
 * It's a function too, so you can use it on something: `f′(x)` is a
 * {@link Call} of it. Make one with {@link functionDerivative}.
 *
 * This is different from the {@link Derivative} of an expression. `f′(2x)`
 * finds the derivative of `f` and then uses it on `2x`, while `d/dx f(2x)` is
 * the derivative of the whole expression, which is twice as much.
 */
export interface FunctionDerivative {
  /**
   * Identifies the node as a
   * {@link FunctionDerivative}.
   */
  readonly kind: "functionDerivative";
  /**
   * The function that's differentiated. It can be a name such as `f`, a
   * built-in function such as `sin`, or a {@link Lambda} (a function without a
   * name).
   */
  readonly function: Node;
  /**
   * How many times it's differentiated: 1 for `f′`, 2 for `f″`. It should be a
   * positive integer.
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
   * `"parenthesizedOrder"` for `f⁽⁴⁾` or `"dot"` for `ḟ`. Left out, it's
   * written with primes, `f″`.
   */
  readonly notation?: "parenthesizedOrder" | "dot";
}

/**
 * A `Limit` is the value an expression gets close to as a variable gets close
 * to some point, such as `lim_{x→2} x²`. It describes the limit without working
 * it out. Make one with {@link limit}.
 *
 * The variable only has meaning inside `body`. Replacing `x` elsewhere with
 * {@link substitute} leaves the body alone, but does change an `x` in `point`.
 */
export interface Limit {
  /** Identifies the node as a {@link Limit}. */
  readonly kind: "limit";
  /** The expression whose limit is taken: `x²` in `lim_{x→2} x²`. */
  readonly body: Node;
  /** The variable that approaches `point`. */
  readonly variable: SymbolNode;
  /** The value the variable gets close to. It can be `∞` or `−∞`. */
  readonly point: Node;
  /**
   * Which side the variable comes from, for a one-sided limit: `"left"` for
   * `x → a⁻` or `"right"` for `x → a⁺`. Left out, it comes from both. The two
   * sides can give different limits, so this isn't part of `style`.
   */
  readonly side?: "left" | "right";
  /** The brackets the limit was written inside. */
  readonly style?: Grouped;
}

/**
 * An `Integral` describes the integral of an expression without working it out,
 * such as `∫ x² dx` or `∫₀¹ x² dx`. Make one with {@link integral}.
 *
 * With `bounds`, as in `∫₀¹ x² dx`, it's a definite integral. This one is the
 * number 1/3 whatever `x` is elsewhere, so the variable only has meaning inside
 * `body`, and {@link substitute} leaves it alone there.
 *
 * Without `bounds`, it's an indefinite integral, whose answer is an expression
 * in `x`. You can't put a number in for `x` until you've integrated, so
 * {@link substitute} throws if you try.
 */
export interface Integral {
  /** Identifies the node as an {@link Integral}. */
  readonly kind: "integral";
  /** The expression being integrated: `x²` in `∫ x² dx`. */
  readonly body: Node;
  /** The variable to integrate over: the `x` of `dx`. */
  readonly variable: SymbolNode;
  /**
   * Where a definite integral starts and ends: `lower`, written below the sign,
   * and `upper`, written above it. Either can be `∞` or `−∞`. Left out, the
   * integral is indefinite.
   */
  readonly bounds?: { readonly lower: Node; readonly upper: Node };
  /** The brackets the integral was written inside. */
  readonly style?: Grouped;
}

/**
 * A `Summation` adds up an expression as a variable counts from one number to
 * another, written with a sigma. For example, `∑_{n=1}^5 n²` adds up `n²` for
 * every `n` from 1 to 5. Make one with {@link summation}. A sum written out
 * with plus signs, such as `x + 1`, is an {@link Apply} instead.
 *
 * The variable `n` counts the steps, and only has meaning inside `body`.
 * Replacing `n` elsewhere with {@link substitute} leaves the body alone, but
 * does change an `n` in `bounds`.
 */
export interface Summation {
  /** Identifies the node as a {@link Summation}. */
  readonly kind: "summation";
  /** The expression that's added up at each step: `n²` in `∑_{n=1}^5 n²`. */
  readonly body: Node;
  /** The variable that counts the steps, called the index: the `n` in `n=1`. */
  readonly variable: SymbolNode;
  /**
   * The first and last values of `variable`: `lower`, written below the sign,
   * and `upper`, written above it. Either can be `∞` or `−∞`.
   */
  readonly bounds: { readonly lower: Node; readonly upper: Node };
  /** The brackets the sum was written inside. */
  readonly style?: Grouped;
}

/**
 * A `Product` multiplies an expression together as a variable counts from one
 * number to another, written with a capital pi. For example, `∏_{n=1}^5 n²`
 * multiplies `n²` for every `n` from 1 to 5. Make one with {@link product}. An
 * ordinary multiplication, such as `2x` or `3 × 4`, is an {@link Apply}
 * instead.
 *
 * The variable `n` counts the steps, and only has meaning inside `body`.
 * Replacing `n` elsewhere with {@link substitute} leaves the body alone, but
 * does change an `n` in `bounds`.
 */
export interface Product {
  /** Identifies the node as a {@link Product}. */
  readonly kind: "product";
  /** The expression that gives each factor: `n²` in `∏_{n=1}^5 n²`. */
  readonly body: Node;
  /** The variable that counts the steps, called the index: the `n` in `n=1`. */
  readonly variable: SymbolNode;
  /**
   * The first and last values of `variable`: `lower`, written below the sign,
   * and `upper`, written above it. Either can be `∞` or `−∞`.
   */
  readonly bounds: { readonly lower: Node; readonly upper: Node };
  /** The brackets the product was written inside. */
  readonly style?: Grouped;
}

/**
 * A `Piecewise` is math whose value depends on which condition is true, such as
 * `−x if x < 0; x if x ≥ 0`. It's often written with a large curly brace. Make
 * one with {@link piecewise}.
 *
 * The first case whose condition is true gives the value, so when two overlap,
 * the earlier one wins. If none is true, the value is `otherwise`. Without an
 * `otherwise`, there's no value there.
 */
export interface Piecewise {
  /** Identifies the node as a {@link Piecewise}. */
  readonly kind: "piecewise";
  /** The values and when each applies, in the order written. */
  readonly cases: readonly PiecewiseCase[];
  /**
   * The value when no case's condition is true. Left out, there's no value
   * there. If the last line was written with a condition, such as `x ≥ 0`, it's
   * one of the `cases` instead.
   */
  readonly otherwise?: Node;
  /** How the cases were written. */
  readonly style?: PiecewiseStyle;
}

/**
 * A `PiecewiseCase` is one line of a {@link Piecewise} (math whose value
 * depends on a condition): a value, and when it applies. In `−x if x < 0`, the
 * value is `−x` and the condition is `x < 0`.
 *
 * You find these in a piecewise node's `cases`. To make a piecewise node, give
 * the values and conditions to {@link piecewise} as pairs.
 */
export interface PiecewiseCase {
  /** The value when the condition is true. */
  readonly value: Node;
  /** When this case applies. */
  readonly condition: Condition;
}

/** How a {@link Piecewise} was written. */
export interface PiecewiseStyle extends Grouped {
  /**
   * What was written between each value and its condition. Left out, it's the
   * word "if".
   */
  readonly separator?: "comma" | "semicolon" | "space";
}

// Collections

/**
 * A `Vector` is a list of values written in a row or a column, such as `[1, 2]`
 * or `⟨1, 2⟩`. Make one with {@link vector}.
 *
 * Rows and columns multiply differently, so a row vector and a column vector
 * aren't equal even when their entries are. For a point such as `(1, 2)`, see
 * {@link Tuple}.
 */
export interface Vector {
  /** Identifies the node as a {@link Vector}. */
  readonly kind: "vector";
  /** The entries, in order. */
  readonly entries: readonly Node[];
  /** Whether the entries are in a row or a column. */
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
   * `"round"` for `(1, 2)` or `"angle"` for `⟨1, 2⟩`. Left out, they're square,
   * `[1, 2]`.
   */
  readonly brackets?: "round" | "angle";
}

/**
 * A `Matrix` is a grid of values in rows and columns. Make one with
 * {@link matrix}. Every row should have the same number of entries;
 * {@link validate} reports a matrix whose rows differ.
 */
export interface Matrix {
  /** Identifies the node as a {@link Matrix}. */
  readonly kind: "matrix";
  /** The rows, top to bottom. Each is a list of its entries, left to right. */
  readonly rows: readonly (readonly Node[])[];
  /** How the matrix was written. */
  readonly style?: MatrixStyle;
}

/**
 * How a {@link Matrix} was written. Left out, its
 * brackets are square.
 */
export interface MatrixStyle extends Grouped {
  /**
   * `"round"` for a matrix in parentheses. Left out, its brackets are square.
   */
  readonly brackets?: "round";
}

/**
 * A `Tuple` is a list of values in a certain order, such as the point `(1, 2)`
 * or the plain list `1, 2`. Make one with {@link tuple}.
 *
 * The parentheses of `(1, 2)` are the tuple's own, so they're in the style's
 * `brackets`. Only extra ones around it are in `grouped`, where other math
 * keeps its brackets: `((1, 2))` is a tuple with one extra pair.
 */
export interface Tuple {
  /** Identifies the node as a {@link Tuple}. */
  readonly kind: "tuple";
  /** The values, in order. */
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
   * The tuple's own brackets, or `"none"` for a plain list such as `1, 2`. Left
   * out, they're parentheses, `(1, 2)`.
   */
  readonly brackets?: Bracket | "none";
}

/**
 * Checks whether some math is a {@link Condition}, which is math that's either
 * true or false once its symbols have values. `x > 0` is one, but `x + 1`
 * isn't.
 *
 * It's useful before passing math you didn't build yourself to a function that
 * needs a condition, such as {@link piecewise}. In TypeScript, it also narrows
 * the node's type to {@link Condition}.
 *
 * Equations, inequalities and systems of them are conditions. So are `and`,
 * `or` and `not`, but only when everything inside them is a condition:
 * `and(1, 2)` isn't.
 *
 * @param node - The math to check.
 *
 * @example
 * ```ts
 * import { add, gt, isCondition } from "@bamboo-math/structs";
 *
 * isCondition(gt("x", 0)); // → true
 * isCondition(add("x", 1)); // → false
 * ```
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
