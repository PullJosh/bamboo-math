import type { SlotArrayItem } from "./layout.js";
import type { Bead, Strand } from "./strand.js";

/**
 * A `PathStep` is one step from a piece of typed math into the math nested
 * inside it, such as "go into the denominator of the item at index 2". A list
 * of steps, called a path, leads to math at any depth. You'll see paths in a
 * {@link Position}, and you can follow one with {@link strandAt}.
 *
 * A step has the index of a bead, which is an item in the typed math, and the
 * name of the slot to enter, which is a place inside that bead.
 *
 * Some beads repeat a group of slots, such as the cells of a matrix. The step
 * then also names that group, as `array`, and says which one of the group to
 * enter: an `item` index, or a `row` and `col` in a grid. All indexes start at
 * 0.
 *
 * @example
 * ```ts
 * import type { PathStep } from "@bamboo-math/strands";
 *
 * // Into the denominator of the fraction at index 2.
 * const intoDenominator: PathStep = { bead: 2, slot: "denominator" };
 *
 * // Into the condition of the second case of the piecewise function at index 0.
 * const intoCondition: PathStep = {
 *   bead: 0,
 *   array: "cases",
 *   item: 1,
 *   slot: "condition",
 * };
 *
 * // Into the entry in the first row, second column of the matrix at index 0.
 * const intoCell: PathStep = {
 *   bead: 0,
 *   array: "cells",
 *   row: 0,
 *   col: 1,
 *   slot: "entry",
 * };
 * ```
 */
export type PathStep =
  | { bead: number; slot: string }
  | { bead: number; array: string; item: number; slot: string }
  | { bead: number; array: string; row: number; col: number; slot: string };

/**
 * A `Position` is a place where the cursor could go in typed math. That's
 * always a gap: before, between or after the items of one {@link Strand},
 * either the outermost one or one nested inside, such as a numerator.
 *
 * In a math input, the caret is at one position, and a selection runs between
 * two. Problems found by {@link parseStructs} also use positions to say which
 * part of the math they're about.
 *
 * Positions are plain data, so two that mean the same place aren't `===`.
 * Compare their `gap` numbers, and their paths with {@link samePath}.
 *
 * @example
 * ```ts
 * import { bead, chars, fraction, type Position } from "@bamboo-math/strands";
 *
 * // x+1/2, with the 1/2 as a fraction
 * const root = [
 *   ...chars("x+"),
 *   bead(fraction, {}, { numerator: chars("1"), denominator: chars("2") }),
 * ];
 *
 * // Between the x and the +
 * const afterX: Position = { path: [], gap: 1 };
 *
 * // In the numerator, after the 1
 * const afterOne: Position = { path: [{ bead: 2, slot: "numerator" }], gap: 1 };
 * ```
 */
export interface Position {
  /**
   * The steps from the outermost strand down to the strand the gap is in. It's
   * empty when the gap is in the outermost strand.
   */
  path: PathStep[];
  /**
   * Which gap in that strand: 0 is before the first bead, 1 is after it, and so
   * on. The strand's length is the gap after the last bead.
   */
  gap: number;
}

/**
 * A `SlotAddress` says which of a bead's slots you mean. A bead is an item in
 * typed math, such as a fraction, and its slots are the places inside it that
 * hold more math, such as the numerator.
 *
 * For most slots it's only a name. Some beads repeat a group of slots, such as
 * the cells of a matrix. For those, the address also names the group, as
 * `array`, and says which one: an `item` index, or a `row` and `col` in a grid.
 * Indexes start at 0.
 *
 * You'll use one when you write a bead's slots as text, with {@link WriteSlot},
 * or parse them, with {@link parseSlot}. To say which bead as well, use a
 * {@link PathStep}, which is a slot address with the bead's index added.
 *
 * @example
 * ```ts
 * import type { SlotAddress } from "@bamboo-math/strands";
 *
 * const numerator: SlotAddress = { slot: "numerator" };
 *
 * // The condition of a piecewise function's second case
 * const condition: SlotAddress = { array: "cases", item: 1, slot: "condition" };
 *
 * // The top left cell of a matrix
 * const corner: SlotAddress = { array: "cells", row: 0, col: 0, slot: "entry" };
 * ```
 */
export type SlotAddress =
  | { slot: string }
  | { array: string; item: number; slot: string }
  | { array: string; row: number; col: number; slot: string };

/**
 * Gets the piece of typed math that a path leads to, such as the numerator of a
 * certain fraction. Use it when you have a {@link Position}, such as where the
 * caret is, and want the math around it.
 *
 * @param root The whole of the math, which the path starts from.
 * @param path The steps to follow, usually a position's `path`. An empty path
 *   gives you `root` itself.
 * @returns The strand at the end of the path. It's the one inside `root`, not a
 *   copy, so changing it changes `root`.
 *
 * @throws {Error} If the path doesn't fit the math: a step names a bead that
 *   isn't there, a slot the bead doesn't have, or an optional slot that's
 *   absent.
 *
 * @example
 * ```ts
 * import { bead, chars, fraction, strandAt } from "@bamboo-math/strands";
 *
 * // x+12/y, with the 12/y as a fraction
 * const root = [
 *   ...chars("x+"),
 *   bead(fraction, {}, { numerator: chars("12"), denominator: chars("y") }),
 * ];
 *
 * strandAt(root, [{ bead: 2, slot: "numerator" }]); // the strand for 12
 * ```
 */
export function strandAt(root: Strand, path: readonly PathStep[]): Strand {
  let strand = root;
  for (const step of path) {
    const bead = strand[step.bead];
    if (!bead) {
      throw new Error(`The path has no bead at index ${step.bead}.`);
    }
    const inner = slotStrand(bead, step);
    if (!inner) {
      throw new Error(`The path leads to a missing slot.`);
    }
    strand = inner;
  }
  return strand;
}

/**
 * Checks that a position is in the contents, and
 * throws if it isn't. Use it on a position from outside, such as one stored
 * with an older version of the contents, before using it.
 *
 * @throws {Error} If the path doesn't lead to a strand (see
 * {@link strandAt}), or the gap isn't a whole number from 0 to the strand's
 * length.
 */
export function checkPosition(root: Strand, position: Position): void {
  const strand = strandAt(root, position.path);
  const { gap } = position;
  if (!Number.isInteger(gap) || gap < 0 || gap > strand.length) {
    throw new Error(`The position's gap ${gap} isn't in its strand.`);
  }
}

/**
 * The strand in one of a bead's slots. Returns
 * `null` for an absent optional slot, and `undefined` when the bead has no
 * slot at `address`, including a slot array item past the end.
 */
export function slotStrand(
  bead: Bead,
  address: SlotAddress,
): Strand | null | undefined {
  if (!("array" in address)) return bead.slots[address.slot] as Strand | null;
  const items = bead.slots[address.array] as
    SlotArrayItem[] | SlotArrayItem[][] | undefined;
  const item =
    "item" in address
      ? (items as SlotArrayItem[] | undefined)?.[address.item]
      : (items as SlotArrayItem[][] | undefined)?.[address.row]?.[address.col];
  return item?.[address.slot];
}

/**
 * A slot and the bead that holds it, as
 * {@link locateSlot} finds them.
 */
export interface SlotLocation {
  /** The path to the strand that holds the bead. */
  path: PathStep[];
  /** The bead's index in that strand. */
  index: number;
  /** The bead that holds the slot. */
  bead: Bead;
  /** Which of the bead's slots it is. */
  address: SlotAddress;
}

/**
 * Finds the slot that a path ends in, and the bead
 * that holds it. Pass a position's `path` to find the slot the position is
 * in. Returns `undefined` for an empty path, since the root strand isn't in
 * a slot.
 *
 * @throws {Error} If the path doesn't lead to a bead in the contents.
 */
export function locateSlot(
  root: Strand,
  slotPath: readonly PathStep[],
): SlotLocation | undefined {
  const step = slotPath.at(-1);
  if (!step) return undefined;
  const path = slotPath.slice(0, -1);
  const { bead: index, ...address } = step;
  const bead = strandAt(root, path)[index];
  if (!bead) throw new Error(`The path has no bead at index ${index}.`);
  return { path, index, bead, address };
}

/** Whether two positions are the same gap in the same strand. */
export function samePosition(a: Position, b: Position): boolean {
  return a.gap === b.gap && samePath(a.path, b.path);
}

/**
 * How many steps two paths have in common from the
 * root, counting until the first step where they name a different bead or
 * slot. The result is the depth of the deepest strand both paths go
 * through.
 */
export function sharedDepth(
  a: readonly PathStep[],
  b: readonly PathStep[],
): number {
  let depth = 0;
  while (
    depth < a.length &&
    depth < b.length &&
    sameAddress(a[depth], b[depth])
  ) {
    depth++;
  }
  return depth;
}

/**
 * Checks whether two paths lead to the same place in typed math, such as the
 * same numerator. Paths are arrays, so `===` can't tell you.
 *
 * To check whether two {@link Position}s are the same, compare their `gap` as
 * well.
 *
 * @param a A path, such as a position's `path`.
 * @param b The path to compare it with.
 *
 * @example
 * ```ts
 * import { samePath, type Position } from "@bamboo-math/strands";
 *
 * const samePosition = (a: Position, b: Position) =>
 *   a.gap === b.gap && samePath(a.path, b.path);
 * ```
 */
export function samePath(
  a: readonly PathStep[],
  b: readonly PathStep[],
): boolean {
  return a.length === b.length && a.every((step, i) => sameAddress(step, b[i]));
}

/**
 * Whether two path steps, or two slot addresses,
 * have the same fields with the same values.
 */
export function sameAddress(a: object, b: object): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(
    (key) =>
      (a as Record<string, unknown>)[key] ===
      (b as Record<string, unknown>)[key],
  );
}
