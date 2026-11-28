import type { Parselet, Reader } from "@math-libraries/parse";
import type { Bracket, Context, Node } from "@math-libraries/structs";
import type { BeadOf, BeadType } from "../bead-type.js";
import type { SlotAddressOf } from "../layout.js";
import { slotStrand, type PathStep, type SlotAddress } from "../position.js";
import type { Bead, Strand } from "../strand.js";

/**
 * AI-GENERATED DESCRIPTION: A parselet that reads beads and builds structs.
 * Every parselet in a {@link Grammar} has this type. The parse core passes
 * each one the structs `Context`, which says what symbols mean, such as
 * which names are functions.
 */
export type StructsParselet = Parselet<Bead, Node, Context>;

// Binding powers of the built-in levels, from loosest to tightest. Leave room
// between them so a parselet author can place a level in between.

/**
 * AI-GENERATED DESCRIPTION: The binding powers of the built-in levels, in
 * scale order from loosest to tightest. A higher binding power binds
 * tighter. The levels leave room between them, so a parselet of your own
 * can sit between two, as `(bindingPowers.sum + bindingPowers.product) / 2`
 * does.
 *
 * - `comma`: commas, which join a list into a tuple, as in `1, 2`.
 * - `relation`: `=`, `≠`, `<`, `≤`, `>` and `≥`.
 * - `sum`: `+`, `−` and `±` between two operands.
 * - `product`: `×`, `·` and `÷`.
 * - `implicitProduct`: operands written side by side, as in `2x`. It's
 *   tighter than `product`, so `6÷2x` is 6÷(2x).
 * - `unaryMinus`: a leading `−` or `±`, so `-2²` is −(2²) and `-2x` is
 *   (−2)·x.
 * - `mixedNumber`: digits followed by a fraction bead, as in 3⅝, so `-3⅝`
 *   is −(3⅝).
 * - `script`: a superscript or subscript on what comes before it, and `!`.
 *
 * @example
 * ```ts
 * import { defineInfixParselet } from "@math-libraries/parse";
 * import { apply } from "@math-libraries/structs";
 * import {
 *   bindingPowers,
 *   isChar,
 *   type StructsParselet,
 * } from "@math-libraries/strands";
 *
 * // `%` as an operator between sums and products.
 * const modParselet: StructsParselet = defineInfixParselet({
 *   bindingPower: (bindingPowers.sum + bindingPowers.product) / 2,
 *   associativity: "left",
 *   operator: isChar("%"),
 *   parse(reader, left) {
 *     const right = reader.parseRight();
 *     return right && apply("mod", [left, right]);
 *   },
 * });
 * ```
 */
export const bindingPowers = Object.freeze({
  comma: 10,
  relation: 20,
  sum: 30,
  product: 40,
  implicitProduct: 45,
  unaryMinus: 50,
  mixedNumber: 55,
  script: 60,
} as const);

/**
 * AI-GENERATED DESCRIPTION: The binding power of commas, which join a list
 * into a tuple, as in `1, 2`. The same as `bindingPowers.comma`.
 */
export const commaBindingPower = bindingPowers.comma;

/**
 * AI-GENERATED DESCRIPTION: The binding power of relations: `=`, `≠`, `<`,
 * `≤`, `>` and `≥`. The same as `bindingPowers.relation`.
 */
export const relationBindingPower = bindingPowers.relation;

/**
 * AI-GENERATED DESCRIPTION: The binding power of `+`, `−` and `±` between
 * two operands. The same as `bindingPowers.sum`.
 */
export const sumBindingPower = bindingPowers.sum;

/**
 * AI-GENERATED DESCRIPTION: The binding power of `×`, `·` and `÷`. The same
 * as `bindingPowers.product`.
 */
export const productBindingPower = bindingPowers.product;

/**
 * AI-GENERATED DESCRIPTION: The binding power of operands written side by
 * side, as in `2x`. The same as `bindingPowers.implicitProduct`.
 */
export const implicitProductBindingPower = bindingPowers.implicitProduct;

/**
 * AI-GENERATED DESCRIPTION: The binding power of a leading `−` or `±`, as
 * in `-x` and `±x`. The same as `bindingPowers.unaryMinus`.
 */
export const unaryMinusBindingPower = bindingPowers.unaryMinus;

/**
 * AI-GENERATED DESCRIPTION: The binding power of a mixed number, digits
 * followed by a fraction bead as in 3⅝. The same as
 * `bindingPowers.mixedNumber`.
 */
export const mixedNumberBindingPower = bindingPowers.mixedNumber;

/**
 * AI-GENERATED DESCRIPTION: The binding power of a superscript or subscript
 * on what comes before it, and of `!`. The same as `bindingPowers.script`.
 */
export const scriptBindingPower = bindingPowers.script;

/**
 * AI-GENERATED DESCRIPTION: The character a char bead holds, or `undefined`
 * for a bead of any other type or no bead at all.
 */
export function charOf(bead: Bead | undefined): string | undefined {
  return bead?.type === "char" ? (bead.properties.value as string) : undefined;
}

/**
 * AI-GENERATED DESCRIPTION: Makes a test that passes a char bead holding any
 * of `values`, for a reader's `consume` or `peek`.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@math-libraries/parse";
 * import { symbol } from "@math-libraries/structs";
 * import { isChar, type StructsParselet } from "@math-libraries/strands";
 *
 * // `?` is a symbol named "unknown".
 * const unknownParselet: StructsParselet = defineLeafParselet({
 *   parse: (reader) =>
 *     reader.consume(isChar("?")) ? symbol("unknown") : undefined,
 * });
 * ```
 */
export function isChar(...values: string[]): (bead: Bead) => boolean {
  return (bead) => values.includes(charOf(bead) as string);
}

/**
 * AI-GENERATED DESCRIPTION: Makes a test that passes a bead of `type`, for a
 * reader's `consume` or `peek`. It's a type guard, so
 * `reader.consume(isBead(radical))` returns the bead typed with its slots,
 * ready for {@link parseSlot}.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@math-libraries/parse";
 * import { sqrt } from "@math-libraries/structs";
 * import {
 *   isBead,
 *   parseSlot,
 *   radical,
 *   type StructsParselet,
 * } from "@math-libraries/strands";
 *
 * const squareRootParselet: StructsParselet = defineLeafParselet({
 *   parse(reader) {
 *     const taken = reader.consume(isBead(radical));
 *     if (taken === undefined) return undefined;
 *     const radicand = parseSlot(reader, taken, { slot: "radicand" });
 *     return radicand && sqrt(radicand);
 *   },
 * });
 * ```
 */
export function isBead<T extends BeadType>(
  type: T,
): (bead: Bead) => bead is Bead & BeadOf<T> {
  return (bead): bead is Bead & BeadOf<T> => bead.type === type.name;
}

/** The names in `Slots` other than an index signature's. */
type KnownNames<Slots> = keyof {
  [Name in keyof Slots as string extends Name ? never : Name]: true;
} &
  string;

/**
 * The address of any slot in a bead whose `slots` are `Slots`, or any
 * address when its slots aren't known.
 */
type SlotAddressIn<Slots> = [KnownNames<Slots>] extends [never]
  ? SlotAddress
  : {
      [Name in KnownNames<Slots>]: Slots[Name] extends Strand | null
        ? { slot: Name }
        : Slots[Name] extends (infer Item)[][]
          ? { array: Name; row: number; col: number; slot: keyof Item & string }
          : Slots[Name] extends (infer Item)[]
            ? { array: Name; item: number; slot: keyof Item & string }
            : never;
    }[KnownNames<Slots>];

/**
 * AI-GENERATED DESCRIPTION: Parses the whole strand in one of `bead`'s
 * slots, with the same parselets and context, and returns it. `bead` must be
 * the bead `reader` consumed last, as {@link isBead} takes it. Returns
 * `undefined` when the slot is absent or its strand doesn't parse; the
 * issues are reported in the parse result. Source ranges inside the result
 * point into the slot's strand. A misspelled slot name is a type error.
 *
 * @throws {Error} If `bead` isn't the bead `reader` consumed last.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@math-libraries/parse";
 * import { divide } from "@math-libraries/structs";
 * import {
 *   fraction,
 *   isBead,
 *   parseSlot,
 *   type StructsParselet,
 * } from "@math-libraries/strands";
 *
 * const divisionParselet: StructsParselet = defineLeafParselet({
 *   parse(reader) {
 *     const taken = reader.consume(isBead(fraction));
 *     if (taken === undefined) return undefined;
 *     const top = parseSlot(reader, taken, { slot: "numerator" });
 *     const bottom = parseSlot(reader, taken, { slot: "denominator" });
 *     return top && bottom && divide(top, bottom);
 *   },
 * });
 * ```
 */
export function parseSlot<B extends Bead>(
  reader: Reader<Bead, Node, Context>,
  bead: B,
  address: NoInfer<SlotAddressIn<B["slots"]>>,
): Node | undefined {
  if (reader.peek(-1) !== bead) {
    throw new Error(
      `parseSlot: the ${bead.type} bead isn't the bead the reader consumed last`,
    );
  }
  const strand = slotStrand(bead, address as SlotAddress);
  if (!strand) return undefined;
  const step: PathStep = { bead: reader.gap - 1, ...(address as SlotAddress) };
  return reader.parseChild(strand, step);
}

/**
 * AI-GENERATED DESCRIPTION: A bead taken by {@link consumeBead}, with a way
 * to parse what's in its slots.
 */
export interface ConsumedBead<T extends BeadType> {
  /** AI-GENERATED DESCRIPTION: The bead that was taken. */
  bead: BeadOf<T>;
  /**
   * AI-GENERATED DESCRIPTION: Parses the whole strand in one of the bead's
   * slots, with the same parselets and context. Returns `undefined` when the
   * slot is absent or its strand doesn't parse; the issues are reported in
   * the parse result. Source ranges inside the result point into the slot's
   * strand.
   */
  parseSlot(address: SlotAddressOf<T["layout"]>): Node | undefined;
}

/**
 * AI-GENERATED DESCRIPTION: Takes the next bead if it's of `type` and
 * returns it with a way to parse its slots. When the next bead is of
 * another type, or there is none, nothing is taken and it returns
 * `undefined`. Use it in a parselet for your own bead type.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@math-libraries/parse";
 * import { sqrt } from "@math-libraries/structs";
 * import {
 *   consumeBead,
 *   radical,
 *   type StructsParselet,
 * } from "@math-libraries/strands";
 *
 * const squareRootParselet: StructsParselet = defineLeafParselet({
 *   parse(reader) {
 *     const consumed = consumeBead(reader, radical);
 *     const radicand = consumed?.parseSlot({ slot: "radicand" });
 *     return radicand && sqrt(radicand);
 *   },
 * });
 * ```
 */
export function consumeBead<T extends BeadType>(
  reader: Reader<Bead, Node, Context>,
  type: T,
): ConsumedBead<T> | undefined {
  const index = reader.gap;
  const taken = reader.consume((bead) => bead.type === type.name);
  if (taken === undefined) return undefined;
  return {
    bead: taken as BeadOf<T>,
    parseSlot(address) {
      const strand = slotStrand(taken, address);
      if (!strand) return undefined;
      const step: PathStep = { bead: index, ...address };
      return reader.parseChild(strand, step);
    },
  };
}

export const isDigit = (bead: Bead) => /^[0-9]$/.test(charOf(bead) ?? "");

export const isLetter = (bead: Bead) => /^\p{L}$/u.test(charOf(bead) ?? "");

/** Takes the run of digits that's next, and returns them: none if there are none. */
export function consumeDigits(reader: Reader<Bead, Node, Context>): string {
  let digits = "";
  let digit;
  while ((digit = reader.consume(isDigit)) !== undefined) {
    digits += charOf(digit);
  }
  return digits;
}

/**
 * Whether a node is an integer written as one, with no brackets: a rational
 * with denominator 1 and no style, which is how the integer parselet (and a
 * minus on it) builds one.
 */
export function isPlainInteger(
  node: Node,
): node is Node & { kind: "rational" } {
  return (
    node.kind === "rational" &&
    node.denominator === "1" &&
    node.style === undefined
  );
}

/** Whether a node is a comma list with no brackets: a bare tuple. */
export function isBareTuple(node: Node): node is Node & { kind: "tuple" } {
  return node.kind === "tuple" && node.style?.brackets === "none";
}

/**
 * Declines for a bracket or bar whose inside didn't parse: if nothing
 * follows, the bracket has no partner, and that's an `unmatchedBracket`.
 * Otherwise what follows didn't parse, and that's the issue.
 */
export function declineUnclosed(
  reader: Reader<Bead, Node, Context>,
): undefined {
  return reader.peek() === undefined
    ? reader.decline("unmatchedBracket")
    : undefined;
}

/** Each opening bracket, with its partner and the bracket it writes. */
export const brackets: Record<string, { close: string; grouping: Bracket }> = {
  "(": { close: ")", grouping: "round" },
  "[": { close: "]", grouping: "square" },
  "{": { close: "}", grouping: "curly" },
};

export const openingBrackets = Object.keys(brackets);

export const closingBrackets = Object.values(brackets).map(
  ({ close }) => close,
);

/** The characters `-` and `−`, which subtract or negate. */
export const minusChars = ["−", "-"];
