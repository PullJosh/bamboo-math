import type { Scope } from "./scope.js";

/**
 * A `Reader` gives a parselet (a parsing rule) access to the items being
 * parsed. You never make one: the parser passes a new reader to a parselet's
 * `parse` function each time it calls it.
 *
 * Most parselets need only three of its methods:
 *
 * - {@link Reader.consume} takes the next item if it's the one you want.
 * - {@link Reader.parseRight} parses the value that comes next, such as what's
 *   after a `+`.
 * - {@link Reader.decline} gives up and says what's wrong.
 *
 * The rest are for special cases, such as looking ahead, parsing the contents
 * of a fraction, or recording which items a result came from. Some of them use
 * _gaps_, which are positions between items. Gap 0 is before the first item,
 * gap 1 is between the first and second, and so on.
 *
 * @typeParam Item What's being parsed is a list of these. In a Bamboo grammar,
 *   they're beads: the characters and structures that someone typed.
 * @typeParam Result What parselets build. In a Bamboo grammar, it's a struct:
 *   an object that describes what the math means.
 * @typeParam Context The type of {@link Reader.context}.
 *
 * @example
 * ```ts
 * import { definePrefixParselet, type Parselet } from "@bamboo-math/parse";
 *
 * // Parses the minus sign and the number after it in `-3`.
 * const negative: Parselet<string, number, null> = definePrefixParselet({
 *   bindingPower: 15,
 *   parse(reader) {
 *     // Not a minus sign, so let another parselet try.
 *     if (reader.consume((item) => item === "-") === undefined) {
 *       return undefined;
 *     }
 *     const operand = reader.parseRight();
 *     // Nothing after the minus sign, so say what's wrong.
 *     if (operand === undefined) return reader.decline("missingOperand");
 *     return -operand;
 *   },
 * });
 * ```
 */
export interface Reader<Item, Result, Context> {
  /**
   * The extra value passed to {@link parse}, for anything parselets need to
   * know that isn't in the items, such as which names are functions. Every
   * parselet in a parse sees the same value.
   */
  readonly context: Context;
  /**
   * Whether this parselet is being tried right after a complete value, with no
   * operator between them, as at the `x` of `2x`.
   *
   * A prefix that can also go between two values, such as a minus sign, should
   * decline when this is `true`. Otherwise `a -b` could be parsed as `a` times
   * `-b` instead of a subtraction.
   *
   * It's `true` only for the parselets that try to start the second value.
   * Whatever they parse inside it sees `false`.
   */
  readonly juxtaposed: boolean;
  /**
   * Returns an upcoming item without consuming it, or `undefined` if there are
   * no more.
   *
   * @param offset How many items to skip first. Defaults to 0, which is the
   *   next item.
   */
  peek(offset?: number): Item | undefined;
  /**
   * Takes the next item and returns it, if there is one and it passes `test`.
   * Otherwise it takes nothing and returns `undefined`. The reader then moves
   * on to the item after the one it took.
   *
   * @param test Returns whether to take the item. If it's a type guard, such
   *   as `(item): item is Digit => …`, the item comes back with the narrower
   *   type.
   * @typeParam Narrow The type the item comes back with.
   */
  consume<Narrow extends Item>(
    test: (item: Item) => item is Narrow,
  ): Narrow | undefined;
  /**
   * Takes the next item and returns it, if there is one and it passes `test`.
   * Otherwise it takes nothing and returns `undefined`. The reader then moves
   * on to the item after the one it took.
   *
   * @param test Returns whether to take the item. Without a test, any item is
   *   taken.
   */
  consume(test?: (item: Item) => boolean): Item | undefined;
  /**
   * Where the reader is now: the number of items before the next one. It
   * counts within the list being parsed, so inside a numerator it counts from
   * the start of that numerator.
   *
   * It's useful for {@link Reader.giveRange} and {@link Reader.givePair}. When
   * an item holds a nested list, get this before consuming the item, and use
   * it in the step you pass to {@link Reader.parseChild}.
   */
  readonly gap: number;
  /**
   * Parses a list of items that's nested inside one of the items, such as the
   * numerator of a fraction, and returns the result. Returns `undefined`
   * unless the whole nested list parses.
   *
   * If it doesn't parse, an issue is recorded for you. It's `empty` for an
   * empty list, and `unexpected` for the item that parsing stopped at. If a
   * parselet inside declined with an issue of its own, that one is used.
   *
   * @param items The nested list to parse.
   * @param step A label for this nested list, so that ranges inside it can say
   *   where they are. It's added to the `path` of each {@link SourceRange}
   *   inside. It can be any plain data that says which list this is, such as a
   *   slot's name and the index of the bead that has the slot. Two steps with
   *   the same JSON count as the same step.
   */
  parseChild(items: readonly Item[], step: unknown): Result | undefined;
  /**
   * Parses the value that comes next and returns it, or `undefined` if there
   * isn't one. Use it to get what's after an operator or an opening bracket.
   *
   * With no options, it takes the right amount for most parselets:
   *
   * - A prefix or infix parselet gets its operand, along with any operators
   *   that hold tighter than it does. After the `+` of `2 + 3 × 4 + 5`, that's
   *   `3 × 4`.
   * - An infix parselet whose associativity is `"right"` also gets operators
   *   at its own binding power. After the first `^` of `a ^ b ^ c`, that's
   *   `b ^ c`.
   * - A leaf parselet has no binding power, so it gets everything that follows,
   *   up to something that doesn't parse, such as a closing bracket.
   *
   * @param options How much to take, when the usual amount isn't right.
   */
  parseRight(options?: ParseRightOptions): Result | undefined;
  /**
   * Records which items a part of your result came from. You need it only when
   * a parselet builds an object inside its result. For example, a parselet for
   * `a − b` might build "a plus negative b", and would use this to record that
   * "negative b" came from `− b`.
   *
   * The range of the whole result is recorded for you. These ranges end up in
   * {@link ParseResult.sourceMap}, which lets an app highlight the items
   * behind part of a result.
   *
   * You can also give a range for the whole result, which replaces the one the
   * parser would record. A parselet for brackets does this to add `inner`, the
   * range between its brackets. If the parselet then declines, the ranges it
   * gave are dropped.
   *
   * @param node The object to record a range for.
   * @param range Where it came from. By default, it starts where this
   *   parselet's result starts and ends at the current {@link Reader.gap}. For
   *   a parselet with a value on its left, the result starts where that value
   *   does.
   */
  giveRange(node: Result, range?: GivenRange): void;
  /**
   * Reports that two items go together, such as an opening bracket and its
   * closing one. It's for whatever draws the items, such as a math input that
   * stretches brackets to fit what's between them. It doesn't change what
   * anything means, and other parselets don't see it.
   *
   * The pair is kept even if this parselet then declines. In `(1+)`, the
   * brackets still belong together, though what's between them isn't complete.
   * It's dropped only if the parsed result pairs either item differently.
   * Pairs are returned as {@link ParseResult.pairs}.
   *
   * @param open The index of the first item. That's the same number as the
   *   {@link Reader.gap} just before consuming it.
   * @param close The index of the second item.
   */
  givePair(open: number, close: number): void;
  /**
   * Moves ahead to the next item that passes `test`, without consuming it, and
   * returns whether there is one.
   *
   * It's for finding a closing bracket when what's inside the brackets didn't
   * parse, so you can report the two with {@link Reader.givePair}. It passes
   * over items inside pairs that other parselets report, so it finds the
   * bracket that closes this one and not one nested deeper.
   *
   * What it skips isn't parsed into anything, so a parselet that calls this
   * should then decline.
   *
   * @param test Returns whether to stop at an item.
   */
  skipTo(test: (item: Item) => boolean): boolean;
  /**
   * Says what's wrong when this parselet recognized its notation but couldn't
   * finish, such as a `+` with nothing after it. It always returns
   * `undefined`, so you can write `return reader.decline("missingOperand")`.
   *
   * If the notation isn't there at all, return a plain `undefined` instead.
   * That isn't a problem, since another parselet may recognize what's next.
   *
   * The issue covers the items this parselet has consumed. It's reported only
   * if no other parselet can parse what's here, and no parselet nested deeper
   * gave an issue of its own.
   *
   * @param kind What's wrong. It's one of the built-in kinds listed under
   *   {@link IssueKind}, or any string of your own.
   */
  decline(kind: IssueKind): undefined;
  /**
   * Returns the current value of a {@link Scope}, which is a value that an
   * outer parselet can set for the ones inside it. If no parselet around this
   * one has set it, it's the scope's `initial` value.
   *
   * @param scope The scope to look up, made with {@link defineScope}.
   * @typeParam Value The type of the value the scope holds.
   */
  scope<Value>(scope: Scope<Value>): Value;
  /**
   * Sets a {@link Scope} while a function runs, so the parselets it calls can
   * look the value up with {@link Reader.scope}. For example, a parselet for
   * brackets can count how many are open around what it parses. The scope gets
   * its earlier value back afterward.
   *
   * @param scope The scope to set, made with {@link defineScope}.
   * @param value The value to give it.
   * @param parse The function to run. Everything it parses with
   *   {@link Reader.parseRight} or {@link Reader.parseChild} sees the value. If
   *   the scope's `reachesNestedSources` is `false`, nested lists don't.
   * @returns What `parse` returns.
   * @typeParam Value The type of the value the scope holds.
   * @typeParam Returned The type `parse` returns.
   */
  withScope<Value, Returned>(
    scope: Scope<Value>,
    value: Value,
    parse: () => Returned,
  ): Returned;
}

/**
 * An `IssueKind` says what kind of problem stopped something from parsing. Use
 * it to choose what to tell the user, such as "something is missing after the
 * plus sign". It's the `kind` of an {@link Issue}.
 *
 * These kinds are built in:
 *
 * - `empty`: nothing is written where something is needed, such as an empty
 *   numerator.
 * - `missingOperand`: an operator has nothing on one side, as in `2+`.
 * - `unmatchedBracket`: a bracket has no partner, as in `(x`.
 * - `unexpected`: no parsing rule fits what's here, and none gave a more
 *   specific reason.
 * - `unsupported`: this is something the parser recognizes but can't parse,
 *   such as a LaTeX command it has no rule for.
 *
 * Any other string is allowed too, because parselets (parsing rules) can add
 * kinds of their own. Handle an unknown kind with a general message.
 */
export type IssueKind =
  | "empty"
  | "missingOperand"
  | "unmatchedBracket"
  | "unexpected"
  | "unsupported"
  | (string & {});

/**
 * The range passed to {@link Reader.giveRange}. Its numbers are gaps, which are
 * positions between items, counted from 0 before the first item. Every field
 * is optional.
 */
export interface GivenRange {
  /**
   * The gap the range starts at. Defaults to where
   * the calling parselet's result starts.
   */
  start?: number;
  /**
   * The gap the range ends at. Defaults to the
   * current gap.
   */
  end?: number;
  /**
   * For something written in brackets, the range between the brackets.
   */
  inner?: { start: number; end: number };
}

/** Options for {@link Reader.parseRight}. */
export interface ParseRightOptions {
  /**
   * How much to take: only operators with a higher binding power than this are
   * included. Pass a lower number to take more, or `Infinity` to take a single
   * value with no operators. Defaults to the calling parselet's own binding
   * power.
   */
  bindingPower?: number;
  /**
   * Whether to treat the value as written right after another one, so the
   * parselets that try to start it see {@link Reader.juxtaposed} as `true`.
   * It's for a parselet that takes several values written side by side, such as
   * a function name that takes the `x` after the `2` in `sin 2x`. Defaults to
   * `false`.
   */
  juxtaposed?: boolean;
  /**
   * Where to stop, as a {@link Reader.gap}. The value is parsed as if the items
   * ended there, and the rest are available again afterward. It's for a
   * parselet that finds the end by looking ahead, such as an integral sign
   * taking everything up to its `dx`. Lists nested inside the value are still
   * parsed whole. Defaults to the end of the items.
   */
  end?: number;
}
