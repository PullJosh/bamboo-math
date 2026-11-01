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
   */
  parseChild(items: readonly Item[], step: unknown): Result | undefined;
  /**
   * Parses what follows as an operand, taking every infix and postfix
   * parselet that binds tighter than `bindingPower`, and returns it, or
   * nothing if it doesn't parse.
   *
   * By default `bindingPower` is the asking parselet's own, so an infix
   * parselet gets its right operand, and a leaf parselet, which has none,
   * gets everything that follows it. A right-associative infix parselet also
   * takes ties at its own binding power.
   */
  parseRight(options?: ParseRightOptions): Result | undefined;
}

export interface ParseRightOptions {
  /** Take only infix and postfix parselets that bind tighter than this. */
  bindingPower?: number;
}
