import type { Reader } from "./reader.js";

// Every kind's `parse` takes the reader first, so a define helper whose
// result is assigned to a `Parselet` infers its types from it.
/**
 * A parselet is one parsing rule. It recognizes one piece of notation, such as
 * a number or `a + b`, and builds a result from it. You write one when you
 * want to teach Bamboo a new notation.
 *
 * There are five kinds, by where the notation is written. An _operand_ is
 * whatever an operator applies to, such as the `2` and the `x` in `2 + x`.
 *
 * | Kind          | Example     | Make one with                         |
 * | ------------- | ----------- | ------------------------------------- |
 * | leaf          | `42`, `(…)` | {@link defineLeafParselet}            |
 * | prefix        | `-x`        | {@link definePrefixParselet}          |
 * | infix         | `a + b`     | {@link defineInfixParselet}           |
 * | postfix       | `n!`        | {@link definePostfixParselet}         |
 * | juxtaposition | `2x`        | {@link defineJuxtapositionParselet}   |
 *
 * Every kind but leaf has a _binding power_, a number that settles which
 * operator gets an operand that sits between two. If `×` has a higher binding
 * power than `+`, then `2 + 3 × 4` means 2 + (3 × 4). The numbers matter only
 * in comparison with each other. When you add to Bamboo's own math, choose
 * yours relative to `bindingPowers` from `@bamboo-math/strands`.
 *
 * When a parselet sees that what's next isn't its notation, it _declines_ by
 * returning `undefined`. The parser then puts back everything the parselet
 * consumed and tries another one. Parselets are tried in the order they're
 * given to {@link parse}. In a Bamboo grammar, which is a set of parselets
 * for math, the grammar decides the order.
 *
 * @typeParam Item What's being parsed is a list of these, such as characters.
 *   In a Bamboo grammar, they're beads: the characters and structures that
 *   someone typed.
 * @typeParam Result What parselets build. In a Bamboo grammar, it's a struct:
 *   an object that describes what the math means.
 * @typeParam Context The type of the extra value passed to {@link parse},
 *   which every parselet can look at.
 */
export type Parselet<Item, Result, Context> =
  | LeafParselet<Item, Result, Context>
  | PrefixParselet<Item, Result, Context>
  | InfixParselet<Item, Result, Context>
  | PostfixParselet<Item, Result, Context>
  | JuxtapositionParselet<Item, Result, Context>;

/**
 * A `LeafParselet` is a parsing rule for something that's complete on its own,
 * such as a number, a letter, a fraction, or a pair of brackets with what's
 * between them. Make one with {@link defineLeafParselet}, which has an
 * example. See {@link Parselet} for the other kinds.
 *
 * The parser tries it wherever a new value can start: at the beginning, or
 * right after an operator.
 *
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What the parselet builds.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 */
export interface LeafParselet<Item, Result, Context> {
  /** Marks this as a leaf parselet. */
  readonly kind: "leaf";
  /**
   * Consumes the items it recognizes and returns a result built from them. If
   * what's next isn't its notation, it returns `undefined`, and the parser
   * tries another parselet.
   *
   * @param reader Gives access to the items, starting at the next one.
   */
  parse(reader: Reader<Item, Result, Context>): Result | undefined;
}

/**
 * A `PrefixParselet` is a parsing rule for something written in front of what
 * it applies to, such as the minus sign in `-x`. Make one with
 * {@link definePrefixParselet}, which has an example. See {@link Parselet} for
 * the other kinds.
 *
 * The parser tries it wherever a new value can start: at the beginning, or
 * right after an operator. Prefix and leaf parselets are tried together, in
 * the order they're listed.
 *
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What the parselet builds.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 */
export interface PrefixParselet<Item, Result, Context> {
  /** Marks this as a prefix parselet. */
  readonly kind: "prefix";
  /**
   * How tightly the prefix holds what's after it, compared with other
   * operators. Higher numbers hold tighter. If a minus sign has a higher
   * binding power than `+`, then `-a + b` means (-a) + b.
   *
   * {@link Reader.parseRight} uses this number to decide how much to take,
   * unless it's given another.
   */
  readonly bindingPower: number;
  /**
   * Consumes the prefix, usually calls {@link Reader.parseRight} to get what
   * it applies to, and returns a result built from it. If the prefix isn't
   * next, it returns `undefined`, and the parser tries another parselet.
   *
   * @param reader Gives access to the items, starting at the next one.
   */
  parse(reader: Reader<Item, Result, Context>): Result | undefined;
}

/**
 * Which way a chain of operators groups when they all have the same binding
 * power. With `"left"`, `a - b - c` is `(a - b) - c`. With `"right"`,
 * `a ^ b ^ c` is `a ^ (b ^ c)`. Most operators are `"left"`.
 */
export type Associativity = "left" | "right";

/**
 * An `InfixParselet` is a parsing rule for an operator written between two
 * values, such as the `+` in `a + b`. Make one with
 * {@link defineInfixParselet}, which has an example. See {@link Parselet} for
 * the other kinds.
 *
 * The parser tries it once the value on the left has been parsed. It's passed
 * over when an earlier operator holds that value more tightly. For example,
 * after the `3` of `2 × 3 + 4`, the `+` has to wait until `2 × 3` is complete.
 *
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What the parselet builds.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 */
export interface InfixParselet<Item, Result, Context> {
  /** Marks this as an infix parselet. */
  readonly kind: "infix";
  /**
   * How tightly the operator holds the values beside it, compared with other
   * operators. Higher numbers hold tighter. If `×` has a higher binding power
   * than `+`, then `2 + 3 × 4` means 2 + (3 × 4).
   */
  readonly bindingPower: number;
  /**
   * How the operator groups in a chain with itself, or with others at the same
   * binding power.
   */
  readonly associativity: Associativity;
  /**
   * Returns whether an item is this operator. Give this test when the operator
   * is a single item, such as `+`.
   *
   * The parser then consumes the operator for you and passes it to `parse`. It
   * can also tell when the operator has nothing on its left, as in `×3`, and
   * reports that as a `missingOperand` issue. Without this test, `parse` has
   * to consume the operator itself, and that issue isn't reported for it.
   */
  readonly operator?: (item: Item) => boolean;
  /**
   * Usually calls {@link Reader.parseRight} to get the value on the right, and
   * returns a result built from both sides. It returns `undefined` if it can't
   * build one, and the parser tries another parselet.
   *
   * @param reader Gives access to the items, starting after the operator if
   *   there's an {@link InfixParselet.operator} test, or at it if not.
   * @param left The result already parsed from what's on the left.
   * @param operator The operator the parser consumed. It's `undefined` if
   *   there's no {@link InfixParselet.operator} test.
   */
  parse(
    reader: Reader<Item, Result, Context>,
    left: Result,
    operator?: Item,
  ): Result | undefined;
}

/**
 * A `PostfixParselet` is a parsing rule for something written after what it
 * applies to, such as the `!` in `n!` or the exponent in x². Make one with
 * {@link definePostfixParselet}, which has an example. See {@link Parselet}
 * for the other kinds.
 *
 * The parser tries it once the value on the left has been parsed. It's passed
 * over when an earlier operator holds that value more tightly.
 *
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What the parselet builds.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 */
export interface PostfixParselet<Item, Result, Context> {
  /** Marks this as a postfix parselet. */
  readonly kind: "postfix";
  /**
   * How tightly the postfix holds what's before it, compared with other
   * operators. Higher numbers hold tighter. If `!` has a higher binding power
   * than `×`, then `2 × n!` means 2 × (n!).
   */
  readonly bindingPower: number;
  /**
   * Consumes the postfix and returns a result built from it and `left`. If the
   * postfix isn't next, it returns `undefined`, and the parser tries another
   * parselet.
   *
   * @param reader Gives access to the items, starting at the next one.
   * @param left The result already parsed from what's on the left.
   */
  parse(
    reader: Reader<Item, Result, Context>,
    left: Result,
  ): Result | undefined;
}

/**
 * A `JuxtapositionParselet` is a parsing rule for two values written side by
 * side with nothing between them, such as `2x` or `f(x)`. Make one with
 * {@link defineJuxtapositionParselet}, which has an example. See
 * {@link Parselet} for the other kinds.
 *
 * Unlike the other kinds, it has no `parse` function, because there's no
 * operator to look for. The parser parses both sides and passes them to
 * `combine`. The right side takes in only operators with a higher binding
 * power than this parselet's.
 *
 * You can have several, such as one for products and one for function calls.
 * When they have the same binding power, the right side is parsed once and
 * offered to each in the order they're listed, until one combines the two.
 *
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What the parselet builds.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Item keeps every parselet kind's parameters the same, for the Parselet union
export interface JuxtapositionParselet<Item, Result, Context> {
  /** Marks this as a juxtaposition parselet. */
  readonly kind: "juxtaposition";
  /**
   * How tightly the two values hold together, compared with operators beside
   * them. Higher numbers hold tighter. If this is higher than the binding
   * power of `+`, then `2x + 1` means (2x) + 1.
   */
  readonly bindingPower: number;
  /**
   * Returns a result built from two values written side by side, or
   * `undefined` if this parselet doesn't combine them.
   *
   * @param left The result parsed from what's on the left.
   * @param right The result parsed from what's right after it.
   * @param context The extra value passed to {@link parse}.
   */
  combine(left: Result, right: Result, context: Context): Result | undefined;
}

/**
 * Creates a parsing rule for something that's complete on its own, such as a
 * number, a letter, or a pair of brackets with what's between them.
 *
 * Rules like this are called parselets. To use one, pass it to {@link parse},
 * or put it in a grammar piece to add notation to Bamboo's math (see
 * `defineGrammarPiece` in `@bamboo-math/strands`).
 *
 * @param definition How to parse the notation. Its `parse` function takes a
 *   {@link Reader}, consumes the items it recognizes, and returns what they
 *   mean. It returns `undefined` if what's next is something else.
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What `parse` returns.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 *
 * @example
 * ```ts
 * import { defineLeafParselet, parse } from "@bamboo-math/parse";
 *
 * const digit = defineLeafParselet<string, number, null>({
 *   parse: (reader) => {
 *     const char = reader.consume((item) => /[0-9]/.test(item));
 *     return char === undefined ? undefined : Number(char);
 *   },
 * });
 *
 * parse(["7"], [digit], null).result; // → 7
 * ```
 */
export function defineLeafParselet<Item, Result, Context>(
  definition: Omit<LeafParselet<Item, Result, Context>, "kind">,
): LeafParselet<Item, Result, Context> {
  return { kind: "leaf", parse: definition.parse };
}

/**
 * Creates a parsing rule for something written in front of what it applies to,
 * such as the minus sign in `-x`.
 *
 * Rules like this are called parselets. To use one, pass it to {@link parse},
 * or put it in a grammar piece to add notation to Bamboo's math (see
 * `defineGrammarPiece` in `@bamboo-math/strands`).
 *
 * @param definition How to parse the prefix, and how tightly it holds what's
 *   after it. Its `parse` function takes a {@link Reader}, consumes the prefix
 *   and what it applies to, and returns what they mean. It returns `undefined`
 *   if the prefix isn't next.
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What `parse` returns.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 *
 * @example
 * ```ts
 * import {
 *   defineLeafParselet,
 *   definePrefixParselet,
 *   parse,
 * } from "@bamboo-math/parse";
 *
 * const digit = defineLeafParselet<string, number, null>({
 *   parse: (reader) => {
 *     const char = reader.consume((item) => /[0-9]/.test(item));
 *     return char === undefined ? undefined : Number(char);
 *   },
 * });
 * const negative = definePrefixParselet<string, number, null>({
 *   bindingPower: 15,
 *   parse: (reader) => {
 *     // Not a minus sign, so let another parselet try.
 *     if (reader.consume((item) => item === "-") === undefined) {
 *       return undefined;
 *     }
 *     const operand = reader.parseRight();
 *     return operand === undefined
 *       ? reader.decline("missingOperand")
 *       : -operand;
 *   },
 * });
 *
 * parse([..."-3"], [digit, negative], null).result; // → -3
 * ```
 */
export function definePrefixParselet<Item, Result, Context>(
  definition: Omit<PrefixParselet<Item, Result, Context>, "kind">,
): PrefixParselet<Item, Result, Context> {
  return {
    kind: "prefix",
    bindingPower: definition.bindingPower,
    parse: definition.parse,
  };
}

/**
 * Creates a parsing rule for an operator written between two values, such as
 * the `+` in `a + b`.
 *
 * Rules like this are called parselets. To use one, pass it to {@link parse},
 * or put it in a grammar piece to add notation to Bamboo's math (see
 * `defineGrammarPiece` in `@bamboo-math/strands`).
 *
 * If your operator is a single item, such as `+`, give an `operator` test, as
 * in the example. The parser then consumes the operator for you and passes it
 * to `parse` as the third argument. It also reports a `missingOperand` issue
 * when the operator has nothing on its left. If your operator is longer than
 * one item, leave `operator` out and consume it in `parse`.
 *
 * A missing value on the right isn't reported for you. When `parseRight` finds
 * nothing, return `reader.decline("missingOperand")`.
 *
 * The `bindingPower` puts your operator in the order of operations. When you
 * add to Bamboo's own math, choose it relative to `bindingPowers` from
 * `@bamboo-math/strands`.
 *
 * @param definition What the operator looks like, what it means, and how it
 *   groups with other operators.
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What `parse` returns.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 *
 * @example
 * ```ts
 * import {
 *   defineInfixParselet,
 *   defineLeafParselet,
 *   parse,
 * } from "@bamboo-math/parse";
 *
 * const digit = defineLeafParselet<string, number, null>({
 *   parse: (reader) => {
 *     const char = reader.consume((item) => /[0-9]/.test(item));
 *     return char === undefined ? undefined : Number(char);
 *   },
 * });
 * const minus = defineInfixParselet<string, number, null>({
 *   bindingPower: 10,
 *   associativity: "left",
 *   operator: (item) => item === "-",
 *   parse: (reader, left) => {
 *     const right = reader.parseRight();
 *     return right === undefined
 *       ? reader.decline("missingOperand")
 *       : left - right;
 *   },
 * });
 *
 * parse([..."9-4-2"], [digit, minus], null).result; // → 3
 * parse([..."9-"], [digit, minus], null).issues[0]?.kind; // → "missingOperand"
 * parse([..."-4"], [digit, minus], null).issues[0]?.kind; // → "missingOperand"
 * ```
 */
export function defineInfixParselet<Item, Result, Context>(definition: {
  /**
   * How tightly the operator holds the values beside it, compared with other
   * operators. Higher numbers hold tighter. If `×` has a higher binding power
   * than `+`, then `2 + 3 × 4` means 2 + (3 × 4).
   */
  readonly bindingPower: number;
  readonly associativity: Associativity;
  /** Returns whether an item is this operator. */
  readonly operator: (item: Item) => boolean;
  /**
   * Usually calls {@link Reader.parseRight} to get the value on the right, and
   * returns a result built from both sides. The operator is already consumed.
   * Returns `undefined` if it can't build a result.
   */
  readonly parse: (
    reader: Reader<Item, Result, Context>,
    left: Result,
    operator: Item,
  ) => Result | undefined;
}): InfixParselet<Item, Result, Context>;
/**
 * Creates the rule for an operator that `parse` consumes itself, such as one
 * that's longer than one item. No `missingOperand` issue is reported for it
 * when nothing is on its left.
 *
 * @param definition What the operator looks like, what it means, and how it
 *   groups with other operators.
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What `parse` returns.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 */
export function defineInfixParselet<Item, Result, Context>(definition: {
  /**
   * How tightly the operator holds the values beside it, compared with other
   * operators. Higher numbers hold tighter.
   */
  readonly bindingPower: number;
  readonly associativity: Associativity;
  /**
   * Consumes the operator, usually calls {@link Reader.parseRight} to get the
   * value on the right, and returns a result built from both sides. Returns
   * `undefined` if the operator isn't next.
   */
  readonly parse: (
    reader: Reader<Item, Result, Context>,
    left: Result,
  ) => Result | undefined;
}): InfixParselet<Item, Result, Context>;
export function defineInfixParselet<Item, Result, Context>(
  definition: Omit<InfixParselet<Item, Result, Context>, "kind">,
): InfixParselet<Item, Result, Context> {
  return {
    kind: "infix",
    bindingPower: definition.bindingPower,
    associativity: definition.associativity,
    ...(definition.operator && { operator: definition.operator }),
    parse: definition.parse,
  };
}

/**
 * Creates a parsing rule for something written after what it applies to, such
 * as the `!` in `n!`.
 *
 * Rules like this are called parselets. To use one, pass it to {@link parse},
 * or put it in a grammar piece to add notation to Bamboo's math (see
 * `defineGrammarPiece` in `@bamboo-math/strands`).
 *
 * @param definition How to parse the postfix, and how tightly it holds what's
 *   before it. Its `parse` function takes a {@link Reader} and the value on the
 *   left, consumes the postfix, and returns what the two mean. It returns
 *   `undefined` if the postfix isn't next.
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What `parse` returns.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 *
 * @example
 * ```ts
 * import {
 *   defineLeafParselet,
 *   definePostfixParselet,
 *   parse,
 * } from "@bamboo-math/parse";
 *
 * const digit = defineLeafParselet<string, number, null>({
 *   parse: (reader) => {
 *     const char = reader.consume((item) => /[0-9]/.test(item));
 *     return char === undefined ? undefined : Number(char);
 *   },
 * });
 * const percent = definePostfixParselet<string, number, null>({
 *   bindingPower: 40,
 *   parse: (reader, left) =>
 *     reader.consume((item) => item === "%") === undefined
 *       ? undefined
 *       : left / 100,
 * });
 *
 * parse([..."5%"], [digit, percent], null).result; // → 0.05
 * ```
 */
export function definePostfixParselet<Item, Result, Context>(
  definition: Omit<PostfixParselet<Item, Result, Context>, "kind">,
): PostfixParselet<Item, Result, Context> {
  return {
    kind: "postfix",
    bindingPower: definition.bindingPower,
    parse: definition.parse,
  };
}

/**
 * Creates a parsing rule for two values written side by side with nothing
 * between them, such as `2x` or `f(x)`.
 *
 * Rules like this are called parselets. To use one, pass it to {@link parse},
 * or put it in a grammar piece to add notation to Bamboo's math (see
 * `defineGrammarPiece` in `@bamboo-math/strands`).
 *
 * @param definition What two values side by side mean, and how tightly they
 *   hold together. Its `combine` function takes the left value, the right value
 *   and the context, and returns what they mean together. It returns
 *   `undefined` if it doesn't combine them.
 * @typeParam Item What's being parsed is a list of these, such as characters.
 * @typeParam Result What `combine` returns.
 * @typeParam Context The type of the extra value passed to {@link parse}.
 *
 * @example
 * ```ts
 * import {
 *   defineJuxtapositionParselet,
 *   defineLeafParselet,
 *   parse,
 * } from "@bamboo-math/parse";
 *
 * const item = defineLeafParselet<string, string, null>({
 *   parse: (reader) => reader.consume((char) => /[0-9a-z]/.test(char)),
 * });
 * const product = defineJuxtapositionParselet<string, string, null>({
 *   bindingPower: 20,
 *   combine: (left, right) => `${left} times ${right}`,
 * });
 *
 * parse([..."2x"], [item, product], null).result; // → "2 times x"
 * ```
 */
export function defineJuxtapositionParselet<Item, Result, Context>(
  definition: Omit<JuxtapositionParselet<Item, Result, Context>, "kind">,
): JuxtapositionParselet<Item, Result, Context> {
  return {
    kind: "juxtaposition",
    bindingPower: definition.bindingPower,
    combine: definition.combine,
  };
}
