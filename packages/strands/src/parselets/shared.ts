import type { Parselet, Reader } from "@math-libraries/parse";
import type { Context, GroupingBrackets, Node } from "@math-libraries/structs";
import type { BeadOf, BeadType } from "../bead-type.js";
import type { SlotAddressOf } from "../layout.js";
import { slotStrand, type PathStep } from "../position.js";
import type { Bead } from "../strand.js";

/**
 * A parselet that reads beads and builds structs, given the structs `Context`
 * that says what symbols mean.
 */
export type StructsParselet = Parselet<Bead, Node, Context>;

// Binding powers of the built-in levels, from loosest to tightest. Leave room
// between them so a parselet author can place a level in between.

/** Comma lists: `1, 2` is a tuple. The loosest built-in level. */
export const commaBindingPower = 10;

/** Relations: `=`, `≠`, `<`, `≤`, `>` and `≥`. */
export const relationBindingPower = 20;

/** Sums: `+`, `−` and `±`. */
export const sumBindingPower = 30;

/** Written products: `×`, `·` and `÷`. */
export const productBindingPower = 40;

/**
 * Implicit products: operands side by side, as in `2x`. Tighter than written
 * products, so `6÷2x` is 6÷(2x) and `2×3x` is 2×(3x).
 */
export const implicitProductBindingPower = 45;

/**
 * Unary minus and unary `±`: `-x` and `±x`, which take scripts but not
 * products, as in `-2²` and `-2x`.
 */
export const unaryMinusBindingPower = 50;

/**
 * Mixed numbers: digits followed by a fraction bead, as in 3⅝. Tighter than
 * unary minus, so `-3⅝` is −(3⅝), and looser than scripts.
 */
export const mixedNumberBindingPower = 55;

/** Scripts: a superscript or subscript on what comes before it. */
export const scriptBindingPower = 60;

/** The character a char bead holds, or nothing for any other bead or none. */
export function charOf(bead: Bead | undefined): string | undefined {
  return bead?.type === "char" ? (bead.properties.value as string) : undefined;
}

/** A test for `consume` that passes char beads holding one of `values`. */
export function isChar(...values: string[]): (bead: Bead) => boolean {
  return (bead) => values.includes(charOf(bead) as string);
}

/** A bead taken by `consumeBead`, with a way to parse its slots. */
export interface ConsumedBead<T extends BeadType> {
  bead: BeadOf<T>;
  /**
   * Parses the strand in one of the bead's slots as a whole, and returns the
   * result, or nothing if the slot is absent or doesn't parse. Source ranges
   * in it point into the slot's strand.
   */
  parseSlot(address: SlotAddressOf<T["layout"]>): Node | undefined;
}

/**
 * Takes the next bead if it's of `type`, and returns it with a way to parse
 * its slots. Returns nothing, and takes nothing, otherwise.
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

/** Whether a node is a comma list with no brackets. */
export function isBareTuple(node: Node): node is Node & { kind: "tuple" } {
  return node.kind === "tuple" && node.style?.grouped === undefined;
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

/** Each opening bracket, with its partner and the grouping it writes. */
export const brackets: Record<
  string,
  { close: string; grouping: GroupingBrackets }
> = {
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
