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
   * Gives a range in the source being read to `node`, which this parselet
   * built inside its result, such as the negation it builds for `− b` in `a −
   * b`. The core records every result's range itself; this is for the nodes
   * it can't see, and nothing a parselet gives is visible to any other
   * parselet. The range starts where this parselet's result does (for a
   * parselet that takes a result on its left, where that result starts)
   * unless `start` says otherwise, and ends at the gap now unless `end` does.
   *
   * `inner` is the range inside the brackets `node` is written in. A range
   * given to the parselet's own result replaces the one the core records for
   * it, so a bracket parselet gives its result the range inside its brackets
   * this way. Everything given is dropped if the parselet declines.
   */
  giveRange(node: Result, range?: GivenRange): void;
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

/**
 * A range a parselet gives a node it built (see `Reader.giveRange`), in gaps
 * of the source being read.
 */
export interface GivenRange {
  /** The gap it starts at: where the parselet's result starts by default. */
  start?: number;
  /** The gap it ends at: the gap now by default. */
  end?: number;
  /** The range inside the brackets the node is written in, if it is. */
  inner?: { start: number; end: number };
}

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
