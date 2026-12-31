import type { Parselet, Reader } from "@bamboo-math/parse";
import type { Bracket, Context, Node } from "@bamboo-math/structs";
import type { BeadOf, BeadType } from "../bead-type.js";
import { slotStrand, type PathStep, type SlotAddress } from "../position.js";
import type { Bead, Strand } from "../strand.js";

/**
 * The type of one parsing rule, or parselet. Each rule recognizes one piece of
 * notation, such as a fraction or a `+`, and says what it means.
 * {@link parseStructs} takes a list of them.
 *
 * You only need this type when you add notation of your own. Make a rule with
 * `defineLeafParselet`, `defineInfixParselet` or a similar function from
 * `@bamboo-math/parse`, or with {@link definePairParselet} for brackets. Then
 * add it to a grammar with {@link defineGrammarPiece}.
 *
 * The type fixes what the rule works with: it reads beads (the items of typed
 * math), returns structs (objects describing what math means), and receives the
 * `context` given to `parseStructs`, which says what names stand for.
 */
export type StructsParselet = Parselet<Bead, Node, Context>;

// Binding powers of the built-in levels, from loosest to tightest. Leave room
// between them so a parselet author can place a level in between.

/**
 * Sets the order of operations. Each number says how tightly a kind of operator
 * holds the things next to it. A higher number goes first: `product` is above
 * `sum`, so `1+2×3` is 1 + (2×3).
 *
 * You need these when you add an operator of your own, to say where it falls in
 * the order. Use one of these numbers, or a number between two of them. For
 * example, `(bindingPowers.sum + bindingPowers.product) / 2` goes after
 * multiplication and before addition.
 *
 * From last to first:
 *
 * - `comma`: commas, which make a list, as in `1, 2`.
 * - `relation`: `=`, `≠`, `<`, `≤`, `>` and `≥`.
 * - `sum`: `+`, `−` and `±` between two things.
 * - `product`: `×`, `·` and `÷`.
 * - `implicitProduct`: multiplication without a sign, as in `2x`. It's
 *   tighter than `product`, so `6÷2x` is 6÷(2x).
 * - `unaryMinus`: a `−` or `±` in front of something, so `-2²` is −(2²) and
 *   `-2x` is (−2)·x.
 * - `mixedNumber`: a whole number followed by a fraction, as in 3⅝, so `-3⅝`
 *   is −(3⅝).
 * - `script`: a superscript or subscript, and `!`.
 *
 * @example
 * ```ts
 * import { defineInfixParselet } from "@bamboo-math/parse";
 * import { apply } from "@bamboo-math/structs";
 * import {
 *   bindingPowers,
 *   isChar,
 *   type StructsParselet,
 * } from "@bamboo-math/strands";
 *
 * // Make `%` an operator that goes after products and before sums.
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
 * The character a char bead holds, or `undefined`
 * for a bead of any other type or no bead at all.
 */
export function charOf(bead: Bead | undefined): string | undefined {
  return bead?.type === "char" ? (bead.properties.value as string) : undefined;
}

/**
 * Checks whether a bead (one item of typed math) is a certain character. You
 * need it when writing your own parsing rule, to say which character the rule
 * looks for.
 *
 * It doesn't check a bead right away. It returns a test function, which you
 * pass to `reader.consume`. `reader.consume(isChar("?"))` moves past the next
 * bead if it's a `?`, and otherwise does nothing.
 *
 * @param values The characters to accept. With several, as in
 *   `isChar("×", "*")`, any one of them passes.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import { symbol } from "@bamboo-math/structs";
 * import { isChar, type StructsParselet } from "@bamboo-math/strands";
 *
 * // Make `?` a variable named "unknown".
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
 * Checks whether a bead (one item of typed math) is a certain kind of
 * structure, such as a fraction or a radical. You need it when writing your own
 * parsing rule for a structure. For plain characters, use {@link isChar}.
 *
 * It returns a test function, which you pass to `reader.consume`.
 * `reader.consume(isBead(radical))` moves past the next bead if it's a radical,
 * and returns it. TypeScript then knows which slots the bead has, so you can go
 * on to parse them with {@link parseSlot}.
 *
 * @param type The bead type to accept, such as `radical`, or one of your own
 *   from {@link defineBeadType}. Pass the type itself, not its name.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import { sqrt } from "@bamboo-math/structs";
 * import {
 *   isBead,
 *   parseSlot,
 *   radical,
 *   type StructsParselet,
 * } from "@bamboo-math/strands";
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

/**
 * The names in `Slots` other than an index
 * signature's.
 */
type KnownNames<Slots> = keyof {
  [Name in keyof Slots as string extends Name ? never : Name]: true;
} &
  string;

/**
 * The address of any slot in a bead whose `slots` are
 * `Slots`, or any address when its slots aren't known.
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
 * Works out what's inside a structure, such as the numerator of a fraction. You
 * need it when writing your own parsing rule for a structure: take the bead
 * with `reader.consume`, then call this for each of its slots (the places that
 * hold more math).
 *
 * The slot's contents are parsed with the same grammar and context as
 * everything else. If they're incomplete, the problem is added to the parse
 * result's `issues` for you, so your rule can just return `undefined`.
 *
 * @param reader The reader that your rule's `parse` function was given.
 * @param bead The structure whose slot to parse. It must be the bead that
 *   `reader.consume` returned last.
 * @param address Which slot, such as `{ slot: "numerator" }`. For a slot that
 *   repeats, such as a cell of a matrix, say which one:
 *   `{ array: "cells", row: 0, col: 1, slot: "entry" }`. TypeScript reports a
 *   name that the bead doesn't have.
 * @returns What the slot's contents mean, or `undefined` when they couldn't
 *   be understood or when the slot is optional and absent.
 *
 * @throws {Error} If `bead` isn't the bead that `reader` consumed last.
 *
 * @example
 * ```ts
 * import { defineLeafParselet } from "@bamboo-math/parse";
 * import { divide } from "@bamboo-math/structs";
 * import {
 *   fraction,
 *   isBead,
 *   parseSlot,
 *   type StructsParselet,
 * } from "@bamboo-math/strands";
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
