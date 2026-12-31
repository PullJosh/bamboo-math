/**
 * A `Scope` lets one parselet (a parsing rule) tell the parselets that run
 * inside it something they can't see for themselves. For example, a rule for
 * brackets can record how many brackets are open, and a rule that runs between
 * them can look that up. Most parselets don't need one.
 *
 * Make a scope once with {@link defineScope}, and share that object between
 * the parselets that use it. One calls {@link Reader.withScope} to set the
 * value while it parses its contents, and the others call
 * {@link Reader.scope} to look the value up. Anything parsed outside the
 * parselet that set the value doesn't see it.
 *
 * @typeParam Value The type of the value the scope holds.
 */
export interface Scope<Value> {
  /** The value that parselets see when none around them has set one. */
  readonly initial: Value;
  /**
   * Whether a value set outside a nested list of items, such as the numerator
   * of a fraction, can be seen by parselets inside it. Nested lists are the
   * ones parsed with {@link Reader.parseChild}.
   */
  readonly reachesNestedSources: boolean;
}

/** Options for {@link defineScope}. */
export interface ScopeOptions {
  /**
   * Whether a value set outside a nested list of items, such as the numerator
   * of a fraction, can be seen by parselets inside it. When `false`, each
   * nested list starts again from the scope's initial value. Defaults to
   * `true`.
   *
   * For example, a count of open absolute value bars sets this to `false`. A
   * bar inside a numerator can't close one outside the fraction, so the
   * numerator should start with no bars open.
   */
  reachesNestedSources?: boolean;
}

/**
 * Creates a {@link Scope}: a value that one parselet (a parsing rule) can set
 * for the parselets that run inside it. You need one only when a rule has to
 * know what it's inside of, such as how many brackets are open around it.
 *
 * @param initial The value to use wherever no parselet has set one.
 * @param options How far a value that's been set reaches.
 * @typeParam Value The type of the value the scope holds.
 *
 * @example
 * ```ts
 * import {
 *   defineLeafParselet,
 *   defineScope,
 *   parse,
 *   type Parselet,
 * } from "@bamboo-math/parse";
 *
 * const depth = defineScope(0);
 *
 * // Adds 1 to the depth for everything between its brackets.
 * const brackets: Parselet<string, number, null> = defineLeafParselet({
 *   parse(reader) {
 *     if (reader.consume((item) => item === "(") === undefined) {
 *       return undefined;
 *     }
 *     const inner = reader.withScope(depth, reader.scope(depth) + 1, () =>
 *       reader.parseRight(),
 *     );
 *     if (inner === undefined) return undefined;
 *     if (reader.consume((item) => item === ")") === undefined) {
 *       return reader.decline("unmatchedBracket");
 *     }
 *     return inner;
 *   },
 * });
 *
 * // `#` stands for how many brackets are open around it.
 * const count: Parselet<string, number, null> = defineLeafParselet({
 *   parse: (reader) =>
 *     reader.consume((item) => item === "#") === undefined
 *       ? undefined
 *       : reader.scope(depth),
 * });
 *
 * parse([..."((#))"], [brackets, count], null).result; // → 2
 * ```
 */
export function defineScope<Value>(
  initial: Value,
  options: ScopeOptions = {},
): Scope<Value> {
  return {
    initial,
    reachesNestedSources: options.reachesNestedSources ?? true,
  };
}
