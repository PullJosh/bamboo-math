import type { Scope } from "./scope.js";

/** What a parselet reads its source through. */
export interface Reader<Item, Result, Context> {
  /** Whatever the caller of `parse` passed in, for every parselet. */
  readonly context: Context;
  /**
   * Whether this parselet is starting an operand written right after a
   * complete one, with nothing between them: the right operand a
   * juxtaposition parselet is offered. Only parselets that start that operand
   * see it; whatever they parse inside it isn't juxtaposed. A parselet for
   * something that also has another meaning between operands, such as a
   * minus sign, can decline when it's set.
   */
  readonly juxtaposed: boolean;
  /** The item `offset` items ahead (the next one by default), without taking it. */
  peek(offset?: number): Item | undefined;
  /**
   * Takes the next item if there is one and it passes `test`, and returns it.
   * Returns nothing, and takes nothing, otherwise.
   */
  consume(test?: (item: Item) => boolean): Item | undefined;
  /**
   * The gap the next item starts at in the source being read: 0 before the
   * first item. A parselet that parses a nested source reads it before
   * consuming the item that holds it, to say which item it steps into.
   */
  readonly gap: number;
  /**
   * Parses `items`, a source nested in the one being read (such as a slot of
   * a bead), as a whole, and returns the result, or nothing if it doesn't all
   * parse. Results in it get source ranges in `items`, with `step` added to
   * the path: a step is whatever says which nested source this is, such as a
   * slot's name and the gap of the bead it's in.
   *
   * When it doesn't parse, the issue is `empty` for an empty source and
   * `unexpected` for the item it's stuck on, unless a parselet inside it
   * declined with an issue, which is deeper and wins.
   */
  parseChild(items: readonly Item[], step: unknown): Result | undefined;
  /**
   * Parses what follows as an operand, taking every infix, postfix and
   * juxtaposition parselet that binds tighter than `bindingPower`, and
   * returns it, or nothing if it doesn't parse.
   *
   * By default `bindingPower` is the asking parselet's own, so an infix or
   * prefix parselet gets its operand, and a leaf parselet, which has none,
   * gets everything that follows it. A right-associative infix parselet also
   * takes ties at its own binding power.
   */
  parseRight(options?: ParseRightOptions): Result | undefined;
  /**
   * Declines with an issue of the given kind, for what this parselet
   * consumed. Returns nothing, so a parselet can `return
   * reader.decline("missingOperand")`. The issue counts only if the parselet
   * does decline, and only if nothing inside it had an issue of its own.
   */
  decline(kind: IssueKind): undefined;
  /**
   * The value `scope` has here: what the nearest enclosing parselet set it
   * to, or its starting value if none did.
   */
  scope<Value>(scope: Scope<Value>): Value;
  /**
   * Runs `parse` with `scope` set to `value`, and returns what it returns.
   * Everything parsed inside it, through `parseRight` or `parseChild`, sees
   * the value, except in a nested source for a scope that doesn't reach
   * nested sources; nothing parsed after it returns does, and neither does
   * anything outside this parselet.
   */
  withScope<Value, Returned>(
    scope: Scope<Value>,
    value: Value,
    parse: () => Returned,
  ): Returned;
}

/**
 * The kind of an issue: one of the built-in kinds, or any other string a
 * parselet declines with.
 *
 * - `empty`: an empty source where something is needed. The core records it.
 * - `missingOperand`: an operator with nothing on one side.
 * - `unmatchedBracket`: a bracket without its partner.
 * - `unexpected`: an item nothing parses. The core records it when it's stuck
 *   and no parselet said why.
 * - `unsupported`: an item that's recognized but can't be parsed yet.
 */
export type IssueKind =
  | "empty"
  | "missingOperand"
  | "unmatchedBracket"
  | "unexpected"
  | "unsupported"
  | (string & {});

export interface ParseRightOptions {
  /**
   * Take only infix, postfix and juxtaposition parselets that bind tighter
   * than this.
   */
  bindingPower?: number;
  /**
   * Parse the operand as one written right after a complete one, as a
   * juxtaposition parselet's right operand is: the parselets that try to
   * start it see `juxtaposed`. For a parselet that takes several operands
   * side by side itself, such as a function name taking `2x` in `sin 2x`.
   */
  juxtaposed?: boolean;
}
