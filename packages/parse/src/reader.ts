import type { Scope } from "./scope.js";

/**
 * AI-GENERATED DESCRIPTION: What a parselet reads its source through. Each
 * call of a parselet's `parse` gets its own reader, which can look at and
 * consume items, parse operands and nested sources, and decline with an
 * issue.
 */
export interface Reader<Item, Result, Context> {
  /**
   * AI-GENERATED DESCRIPTION: The `context` passed to {@link parse}. Every
   * parselet in a parse sees the same value.
   */
  readonly context: Context;
  /**
   * AI-GENERATED DESCRIPTION: Whether this parselet is starting the right
   * operand of a juxtaposition, written right after a complete operand with
   * nothing between them.
   *
   * Only the parselets that try to start that operand see `true`. Whatever
   * they parse inside it sees `false`. A prefix that also means something
   * between operands, such as a minus sign, can decline when this is set, so
   * `a -b` isn't read as `a` times `-b`.
   */
  readonly juxtaposed: boolean;
  /**
   * AI-GENERATED DESCRIPTION: The item `offset` items ahead, without
   * consuming it, or `undefined` past the end of the source. With no
   * `offset`, the next item.
   */
  peek(offset?: number): Item | undefined;
  /**
   * AI-GENERATED DESCRIPTION: Consumes the next item and returns it, if
   * there is one and it passes `test`. Otherwise consumes nothing and returns
   * `undefined`.
   *
   * When `test` is a type guard, such as `(item): item is Digit => …`, the
   * item comes back with the narrower type.
   */
  consume<Narrow extends Item>(
    test: (item: Item) => item is Narrow,
  ): Narrow | undefined;
  /**
   * AI-GENERATED DESCRIPTION: Consumes the next item and returns it, if
   * there is one and it passes `test`. Otherwise consumes nothing and returns
   * `undefined`.
   */
  consume(test?: (item: Item) => boolean): Item | undefined;
  /**
   * AI-GENERATED DESCRIPTION: The gap before the next item in the source
   * being read, counting from 0 before the first item.
   *
   * A parselet about to parse a nested source can read this before consuming
   * the item that holds it, and use it in the step it passes to
   * {@link Reader.parseChild}.
   */
  readonly gap: number;
  /**
   * AI-GENERATED DESCRIPTION: Parses `items`, a source nested in the one
   * being read, such as a slot of a bead, and returns the result. Returns
   * `undefined` unless all of `items` parses.
   *
   * Ranges of results inside it are in `items`, and their path is this
   * source's path with `step` added. A step can be any value that says which
   * nested source this is, such as a slot's name and the gap of the bead it's
   * in. Use plain data: two steps with the same JSON count as the same step.
   *
   * When `items` doesn't parse, the issue recorded is `empty` for an empty
   * source and `unexpected` for the item the parse stopped at, unless a
   * parselet inside it declined with an issue of its own.
   */
  parseChild(items: readonly Item[], step: unknown): Result | undefined;
  /**
   * AI-GENERATED DESCRIPTION: Parses an operand from the next item on, along
   * with every infix, postfix and juxtaposition that binds tighter than
   * `options.bindingPower`, and returns it. Returns `undefined` if no operand
   * starts here.
   *
   * The binding power defaults to the calling parselet's own, which gives a
   * prefix or infix parselet exactly its operand. A leaf parselet has no
   * binding power, so by default it gets everything that follows. A
   * right-associative infix parselet also takes operators at its own binding
   * power.
   */
  parseRight(options?: ParseRightOptions): Result | undefined;
  /**
   * AI-GENERATED DESCRIPTION: Records a source range for `node`, a node this
   * parselet built inside its result, such as the negation built for `− b` in
   * `a − b`.
   *
   * The parser records the range of every parselet's result by itself. This
   * is for the nodes inside a result that it can't see. The range starts
   * where this parselet's result starts and ends at the current gap, unless
   * `range` says otherwise. For a parselet with a result on its left, the
   * result starts where the left one does.
   *
   * Giving a range to the parselet's own result replaces the one the parser
   * would record, which is how a bracket parselet records `inner`, the range
   * inside its brackets. Ranges given by a parselet that then declines are
   * dropped.
   */
  giveRange(node: Result, range?: GivenRange): void;
  /**
   * AI-GENERATED DESCRIPTION: Proposes an issue of the given kind, covering
   * what this parselet has consumed, and returns `undefined` so a parselet can
   * write `return reader.decline("missingOperand")`.
   *
   * The issue is kept only if the parselet then does decline and no parselet
   * nested deeper inside it proposed an issue of its own. It's reported only
   * if the parse gets stuck at this point.
   */
  decline(kind: IssueKind): undefined;
  /**
   * AI-GENERATED DESCRIPTION: The value of `scope` here: the value set by the
   * nearest enclosing {@link Reader.withScope}, or the scope's `initial`
   * value if none set it.
   */
  scope<Value>(scope: Scope<Value>): Value;
  /**
   * AI-GENERATED DESCRIPTION: Calls `parse` with `scope` set to `value`, and
   * returns what it returns.
   *
   * Everything parsed during the call through {@link Reader.parseRight} or
   * {@link Reader.parseChild} sees the value, except inside a nested source
   * when the scope's `reachesNestedSources` is `false`. Once `parse` returns,
   * the scope has its earlier value again.
   */
  withScope<Value, Returned>(
    scope: Scope<Value>,
    value: Value,
    parse: () => Returned,
  ): Returned;
}

/**
 * AI-GENERATED DESCRIPTION: What kind of problem an {@link Issue} is. Any
 * string is allowed, so parselets can add their own kinds, and these are
 * built in:
 *
 * - `empty`: an empty source where something is needed. The parser records
 *   it for an empty source or nested source.
 * - `missingOperand`: an operator with nothing on one side.
 * - `unmatchedBracket`: a bracket without its partner.
 * - `unexpected`: an item nothing parses. The parser records it when it gets
 *   stuck and no parselet declined with an issue.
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
 * AI-GENERATED DESCRIPTION: The range passed to {@link Reader.giveRange}, in
 * gaps of the source being read. Every field is optional.
 */
export interface GivenRange {
  /**
   * AI-GENERATED DESCRIPTION: The gap the range starts at. Defaults to where
   * the calling parselet's result starts.
   */
  start?: number;
  /**
   * AI-GENERATED DESCRIPTION: The gap the range ends at. Defaults to the
   * current gap.
   */
  end?: number;
  /**
   * AI-GENERATED DESCRIPTION: The range inside the brackets the node is
   * written in, for a node written in brackets.
   */
  inner?: { start: number; end: number };
}

/** AI-GENERATED DESCRIPTION: Options for {@link Reader.parseRight}. */
export interface ParseRightOptions {
  /**
   * AI-GENERATED DESCRIPTION: Take only the infix, postfix and juxtaposition
   * parselets that bind tighter than this. Defaults to the calling
   * parselet's own binding power.
   */
  bindingPower?: number;
  /**
   * AI-GENERATED DESCRIPTION: Parse the operand as if it were written right
   * after a complete one, so the parselets that try to start it see
   * {@link Reader.juxtaposed} as `true`. For a parselet that itself takes
   * operands written side by side, such as a function name taking `2x` in
   * `sin 2x`. Defaults to `false`.
   */
  juxtaposed?: boolean;
  /**
   * AI-GENERATED DESCRIPTION: Parse only the items before this gap of the
   * source being read. The items from it on are out of sight while the
   * operand is parsed, as if the source ended there, and come back into
   * sight once it's parsed. For a parselet that finds where its operand ends
   * by looking ahead, such as an integral sign taking everything up to its
   * `dx`. A nested source parsed inside the operand is read whole. Defaults
   * to the end of the source.
   */
  end?: number;
}
