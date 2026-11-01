/** What a parselet reads its source through. */
export interface Reader<Item, Result, Context> {
  /** Whatever the caller of `parse` passed in, for every parselet. */
  readonly context: Context;
  /** The item `offset` items ahead (the next one by default), without taking it. */
  peek(offset?: number): Item | undefined;
  /**
   * Takes the next item if there is one and it passes `test`, and returns it.
   * Returns nothing, and takes nothing, otherwise.
   */
  consume(test?: (item: Item) => boolean): Item | undefined;
  /**
   * Parses what follows as an operand, taking every infix parselet that binds
   * tighter than `bindingPower`, and returns it, or nothing if it doesn't
   * parse.
   *
   * By default `bindingPower` is the asking parselet's own, so an infix
   * parselet gets its right operand, and a leaf parselet, which has none,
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
  /** Take only infix parselets that bind tighter than this. */
  bindingPower?: number;
}
