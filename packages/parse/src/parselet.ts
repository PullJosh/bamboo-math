import type { Reader } from "./reader.js";

/**
 * A definition that recognizes one pattern in a source and builds a result
 * from it, or declines by returning nothing, in which case the core rewinds
 * whatever it consumed. Parselets are plain objects with no names; a parser
 * tries them in the order it's given them.
 *
 * Every kind's `parse` takes the reader first, so a define helper whose
 * result is assigned to a `Parselet` infers its types from it.
 */
export type Parselet<Item, Result, Context> =
  | LeafParselet<Item, Result, Context>
  | InfixParselet<Item, Result, Context>
  | PostfixParselet<Item, Result, Context>;

/** A parselet for something that stands on its own, such as a number. */
export interface LeafParselet<Item, Result, Context> {
  readonly kind: "leaf";
  /** Builds a result from what the reader consumes, or returns nothing. */
  parse(reader: Reader<Item, Result, Context>): Result | undefined;
}

/**
 * Which way repeated infix operators at the same binding power group: `a - b
 * - c` is `(a - b) - c` (left) and `a ^ b ^ c` is `a ^ (b ^ c)` (right).
 */
export type Associativity = "left" | "right";

/**
 * A parselet for something written between two operands, such as `+`. It's
 * tried once there's a result on its left, and only where its binding power
 * lets it take that result.
 */
export interface InfixParselet<Item, Result, Context> {
  readonly kind: "infix";
  /** How tightly it holds its operands: higher binds tighter. */
  readonly bindingPower: number;
  /** How ties with infix parselets at the same binding power are settled. */
  readonly associativity: Associativity;
  /**
   * Builds a result from the result on the left and what the reader consumes
   * after it, or returns nothing.
   */
  parse(
    reader: Reader<Item, Result, Context>,
    left: Result,
  ): Result | undefined;
}

/**
 * A parselet for something written after what it applies to, such as `!`. It's
 * tried once there's a result on its left, and only where its binding power
 * lets it take that result.
 */
export interface PostfixParselet<Item, Result, Context> {
  readonly kind: "postfix";
  /** How tightly it holds its operand: higher binds tighter. */
  readonly bindingPower: number;
  /**
   * Builds a result from the result on the left and what the reader consumes
   * after it, or returns nothing.
   */
  parse(
    reader: Reader<Item, Result, Context>,
    left: Result,
  ): Result | undefined;
}

/** Makes a leaf parselet. */
export function defineLeafParselet<Item, Result, Context>(
  definition: Omit<LeafParselet<Item, Result, Context>, "kind">,
): LeafParselet<Item, Result, Context> {
  return { kind: "leaf", parse: definition.parse };
}

/** Makes an infix parselet. */
export function defineInfixParselet<Item, Result, Context>(
  definition: Omit<InfixParselet<Item, Result, Context>, "kind">,
): InfixParselet<Item, Result, Context> {
  return {
    kind: "infix",
    bindingPower: definition.bindingPower,
    associativity: definition.associativity,
    parse: definition.parse,
  };
}

/** Makes a postfix parselet. */
export function definePostfixParselet<Item, Result, Context>(
  definition: Omit<PostfixParselet<Item, Result, Context>, "kind">,
): PostfixParselet<Item, Result, Context> {
  return {
    kind: "postfix",
    bindingPower: definition.bindingPower,
    parse: definition.parse,
  };
}
