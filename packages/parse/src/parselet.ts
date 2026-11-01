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
  | PrefixParselet<Item, Result, Context>
  | InfixParselet<Item, Result, Context>
  | PostfixParselet<Item, Result, Context>
  | JuxtapositionParselet<Item, Result, Context>;

/** A parselet for something that stands on its own, such as a number. */
export interface LeafParselet<Item, Result, Context> {
  readonly kind: "leaf";
  /** Builds a result from what the reader consumes, or returns nothing. */
  parse(reader: Reader<Item, Result, Context>): Result | undefined;
}

/**
 * A parselet for something written before what it applies to, such as a
 * negative sign. It's tried where an operand starts, along with leaf
 * parselets, in the order given.
 */
export interface PrefixParselet<Item, Result, Context> {
  readonly kind: "prefix";
  /**
   * How tightly it holds its operand: higher binds tighter. By default,
   * `parseRight` parses its operand at this binding power.
   */
  readonly bindingPower: number;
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

/**
 * A parselet for two things written side by side with nothing between them,
 * such as `2x`. Once there's a result on the left, the core parses the
 * operand after it at this parselet's binding power, taking only what binds
 * tighter, and offers the two to `combine`. Juxtaposition parselets at one
 * binding power share that parse: each is offered the same operand, in the
 * order given, and the first to combine them wins.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Item keeps every parselet kind's parameters the same, for the Parselet union
export interface JuxtapositionParselet<Item, Result, Context> {
  readonly kind: "juxtaposition";
  /** How tightly it holds its operands: higher binds tighter. */
  readonly bindingPower: number;
  /** Builds a result from the two operands, or returns nothing. */
  combine(left: Result, right: Result, context: Context): Result | undefined;
}

/** Makes a leaf parselet. */
export function defineLeafParselet<Item, Result, Context>(
  definition: Omit<LeafParselet<Item, Result, Context>, "kind">,
): LeafParselet<Item, Result, Context> {
  return { kind: "leaf", parse: definition.parse };
}

/** Makes a prefix parselet. */
export function definePrefixParselet<Item, Result, Context>(
  definition: Omit<PrefixParselet<Item, Result, Context>, "kind">,
): PrefixParselet<Item, Result, Context> {
  return {
    kind: "prefix",
    bindingPower: definition.bindingPower,
    parse: definition.parse,
  };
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

/** Makes a juxtaposition parselet. */
export function defineJuxtapositionParselet<Item, Result, Context>(
  definition: Omit<JuxtapositionParselet<Item, Result, Context>, "kind">,
): JuxtapositionParselet<Item, Result, Context> {
  return {
    kind: "juxtaposition",
    bindingPower: definition.bindingPower,
    combine: definition.combine,
  };
}
