import type { Reader } from "./reader.js";

// Every kind's `parse` takes the reader first, so a define helper whose
// result is assigned to a `Parselet` infers its types from it.
/**
 * AI-GENERATED DESCRIPTION: Recognizes one pattern in a source, such as a
 * fraction bead or `a + b`, and builds a result from it.
 *
 * A parselet declines by returning `undefined`, and the parser then puts back
 * every item it consumed and tries the next parselet. Parselets are plain
 * objects with no names, and {@link parse} tries them in the order they're
 * listed. Make one with the define function for its kind, such as
 * {@link defineLeafParselet} or {@link defineInfixParselet}.
 *
 * `Item` is what the source is a list of, `Result` is what parselets build,
 * and `Context` is the type of the value passed to {@link parse}.
 */
export type Parselet<Item, Result, Context> =
  | LeafParselet<Item, Result, Context>
  | PrefixParselet<Item, Result, Context>
  | InfixParselet<Item, Result, Context>
  | PostfixParselet<Item, Result, Context>
  | JuxtapositionParselet<Item, Result, Context>;

/**
 * AI-GENERATED DESCRIPTION: A parselet for something that stands on its own,
 * such as a number, a letter, a bead with slots, or a pair of brackets and
 * what's between them. It's tried wherever an operand can start.
 */
export interface LeafParselet<Item, Result, Context> {
  /** AI-GENERATED DESCRIPTION: Marks this as a leaf parselet. */
  readonly kind: "leaf";
  /**
   * AI-GENERATED DESCRIPTION: Consumes items through `reader` and builds a
   * result from them, or returns `undefined` to decline.
   */
  parse(reader: Reader<Item, Result, Context>): Result | undefined;
}

/**
 * AI-GENERATED DESCRIPTION: A parselet for something written before what it
 * applies to, such as a negative sign. It's tried wherever an operand can
 * start, in the same list as leaf parselets.
 */
export interface PrefixParselet<Item, Result, Context> {
  /** AI-GENERATED DESCRIPTION: Marks this as a prefix parselet. */
  readonly kind: "prefix";
  /**
   * AI-GENERATED DESCRIPTION: How tightly it holds its operand. Higher
   * numbers bind tighter. {@link Reader.parseRight} parses the operand at
   * this binding power unless it's given another.
   */
  readonly bindingPower: number;
  /**
   * AI-GENERATED DESCRIPTION: Consumes the prefix through `reader`, usually
   * calls {@link Reader.parseRight} for the operand, and builds a result, or
   * returns `undefined` to decline.
   */
  parse(reader: Reader<Item, Result, Context>): Result | undefined;
}

/**
 * AI-GENERATED DESCRIPTION: Which way a chain of infix operators at the same
 * binding power groups. With `"left"`, `a - b - c` is `(a - b) - c`. With
 * `"right"`, `a ^ b ^ c` is `a ^ (b ^ c)`.
 */
export type Associativity = "left" | "right";

/**
 * AI-GENERATED DESCRIPTION: A parselet for something written between two
 * operands, such as `+` or `=`. It's tried once there's a result on its left,
 * and only if its binding power is high enough to take that result.
 */
export interface InfixParselet<Item, Result, Context> {
  /** AI-GENERATED DESCRIPTION: Marks this as an infix parselet. */
  readonly kind: "infix";
  /**
   * AI-GENERATED DESCRIPTION: How tightly it holds its operands. Higher
   * numbers bind tighter.
   */
  readonly bindingPower: number;
  /**
   * AI-GENERATED DESCRIPTION: How a chain of this operator, or of others at
   * the same binding power, groups.
   */
  readonly associativity: Associativity;
  /**
   * AI-GENERATED DESCRIPTION: Which items are this parselet's operator, if
   * it has one written as a single item, such as `+`.
   *
   * When it's given, the parser consumes the operator before calling
   * `parse`, and passes it as `operator`. Where no operand can start, as at
   * the `×` of `×3`, the parser also uses it to report an operator with
   * nothing on its left as a `missingOperand` issue. Without it, `parse`
   * consumes the operator itself and no such issue is reported for it.
   */
  readonly operator?: (item: Item) => boolean;
  /**
   * AI-GENERATED DESCRIPTION: Usually calls {@link Reader.parseRight} for
   * the right operand, and builds a result with `left`, or returns
   * `undefined` to decline. With an {@link InfixParselet.operator} test,
   * `operator` is the item the parser consumed for it. Without one,
   * `operator` is `undefined` and `parse` consumes the operator through
   * `reader` itself.
   */
  parse(
    reader: Reader<Item, Result, Context>,
    left: Result,
    operator?: Item,
  ): Result | undefined;
}

/**
 * AI-GENERATED DESCRIPTION: A parselet for something written after what it
 * applies to, such as `!` or a superscript after its base. It's tried once
 * there's a result on its left, and only if its binding power is high enough
 * to take that result.
 */
export interface PostfixParselet<Item, Result, Context> {
  /** AI-GENERATED DESCRIPTION: Marks this as a postfix parselet. */
  readonly kind: "postfix";
  /**
   * AI-GENERATED DESCRIPTION: How tightly it holds its operand. Higher
   * numbers bind tighter.
   */
  readonly bindingPower: number;
  /**
   * AI-GENERATED DESCRIPTION: Consumes the postfix through `reader` and
   * builds a result with `left`, or returns `undefined` to decline.
   */
  parse(
    reader: Reader<Item, Result, Context>,
    left: Result,
  ): Result | undefined;
}

/**
 * AI-GENERATED DESCRIPTION: A parselet for two things written side by side
 * with nothing between them, such as `2x` or `f(x)`.
 *
 * It doesn't read the source itself. Once there's a result on the left, the
 * parser parses the next operand at this parselet's binding power, taking only
 * what binds tighter, and passes both to `combine`. When several
 * juxtaposition parselets share a binding power, the right operand is parsed
 * once and offered to each in the order given until one combines them.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- Item keeps every parselet kind's parameters the same, for the Parselet union
export interface JuxtapositionParselet<Item, Result, Context> {
  /** AI-GENERATED DESCRIPTION: Marks this as a juxtaposition parselet. */
  readonly kind: "juxtaposition";
  /**
   * AI-GENERATED DESCRIPTION: How tightly it holds its operands. Higher
   * numbers bind tighter.
   */
  readonly bindingPower: number;
  /**
   * AI-GENERATED DESCRIPTION: Builds a result from the operand on the left
   * and the one written right after it, or returns `undefined` to decline.
   * `context` is the value passed to {@link parse}.
   */
  combine(left: Result, right: Result, context: Context): Result | undefined;
}

/**
 * AI-GENERATED DESCRIPTION: Makes a {@link LeafParselet}.
 *
 * @example
 * ```ts
 * import { defineLeafParselet, parse } from "@math-libraries/parse";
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

/** AI-GENERATED DESCRIPTION: Makes a {@link PrefixParselet}. */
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
 * AI-GENERATED DESCRIPTION: Makes an {@link InfixParselet}.
 *
 * Give `operator` for an operator written as one item: the parser consumes
 * it before calling `parse`, passes it as `parse`'s third argument, and
 * reports it as a `missingOperand` issue when nothing is on its left, as in
 * `-4`. Leave it out to consume the operator in `parse`.
 *
 * @example
 * ```ts
 * import {
 *   defineInfixParselet,
 *   defineLeafParselet,
 *   parse,
 * } from "@math-libraries/parse";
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
 *     return right === undefined ? undefined : left - right;
 *   },
 * });
 *
 * parse([..."9-4-2"], [digit, minus], null).result; // → 3
 * parse([..."-4"], [digit, minus], null).issues[0]?.kind; // → "missingOperand"
 * ```
 */
export function defineInfixParselet<Item, Result, Context>(definition: {
  readonly bindingPower: number;
  readonly associativity: Associativity;
  readonly operator: (item: Item) => boolean;
  readonly parse: (
    reader: Reader<Item, Result, Context>,
    left: Result,
    operator: Item,
  ) => Result | undefined;
}): InfixParselet<Item, Result, Context>;
/**
 * AI-GENERATED DESCRIPTION: Makes an {@link InfixParselet} whose `parse`
 * consumes its operator through `reader` itself. No `missingOperand` issue is
 * reported for it when nothing is on its left.
 */
export function defineInfixParselet<Item, Result, Context>(definition: {
  readonly bindingPower: number;
  readonly associativity: Associativity;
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

/** AI-GENERATED DESCRIPTION: Makes a {@link PostfixParselet}. */
export function definePostfixParselet<Item, Result, Context>(
  definition: Omit<PostfixParselet<Item, Result, Context>, "kind">,
): PostfixParselet<Item, Result, Context> {
  return {
    kind: "postfix",
    bindingPower: definition.bindingPower,
    parse: definition.parse,
  };
}

/** AI-GENERATED DESCRIPTION: Makes a {@link JuxtapositionParselet}. */
export function defineJuxtapositionParselet<Item, Result, Context>(
  definition: Omit<JuxtapositionParselet<Item, Result, Context>, "kind">,
): JuxtapositionParselet<Item, Result, Context> {
  return {
    kind: "juxtaposition",
    bindingPower: definition.bindingPower,
    combine: definition.combine,
  };
}
