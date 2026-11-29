import type { SlotArrayItem } from "./layout.js";
import type { Bead, Strand } from "./strand.js";

/**
 * AI-GENERATED DESCRIPTION: One step down into the contents: the index of a
 * bead in its strand, and which of the bead's slots to enter. A slot in a
 * slot array is named by the array, the item (or the row and column, in a
 * grid) and the slot's name in the array's template. It is a
 * {@link SlotAddress} with the bead's index added.
 *
 * @example
 * ```ts
 * import type { PathStep } from "@math-libraries/strands";
 *
 * // Into the denominator of the fraction at index 2.
 * const intoDenominator: PathStep = { bead: 2, slot: "denominator" };
 *
 * // Into the entry in row 0, column 1 of the matrix at index 0.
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
 * AI-GENERATED DESCRIPTION: A gap before, between or after the beads of one
 * strand, anywhere in the contents. A caret sits at a position, and a
 * selection runs between two. Positions are plain data, so they are compared
 * by their `path` and `gap` rather than with `===`.
 */
export interface Position {
  /**
   * AI-GENERATED DESCRIPTION: The steps from the root strand down to the
   * strand the gap is in. Empty for the root strand.
   */
  path: PathStep[];
  /**
   * AI-GENERATED DESCRIPTION: Which gap of the strand: 0 is before the first
   * bead, and the strand's length is after the last.
   */
  gap: number;
}

/**
 * AI-GENERATED DESCRIPTION: Which slot of a bead: a slot's name, or for a
 * slot in a slot array, the array's name, the item (or the row and column,
 * in a grid) and the slot's name in the template. A {@link PathStep} is a
 * slot address with the bead's index added.
 */
export type SlotAddress =
  | { slot: string }
  | { array: string; item: number; slot: string }
  | { array: string; row: number; col: number; slot: string };

/**
 * AI-GENERATED DESCRIPTION: The strand at the end of `path`, starting from
 * `root`. An empty path returns `root` itself. The strand returned is the
 * one inside the contents, not a copy.
 *
 * @throws {Error} If a step names a bead that isn't there, or a slot that
 * the bead doesn't have or that is an absent optional slot.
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
 * AI-GENERATED DESCRIPTION: Checks that a position is in the contents, and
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
 * AI-GENERATED DESCRIPTION: The strand in one of a bead's slots. Returns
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
 * AI-GENERATED DESCRIPTION: A slot and the bead that holds it, as
 * {@link locateSlot} finds them.
 */
export interface SlotLocation {
  /** AI-GENERATED DESCRIPTION: The path to the strand that holds the bead. */
  path: PathStep[];
  /** AI-GENERATED DESCRIPTION: The bead's index in that strand. */
  index: number;
  /** AI-GENERATED DESCRIPTION: The bead that holds the slot. */
  bead: Bead;
  /** AI-GENERATED DESCRIPTION: Which of the bead's slots it is. */
  address: SlotAddress;
}

/**
 * AI-GENERATED DESCRIPTION: Finds the slot that a path ends in, and the bead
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

/** AI-GENERATED DESCRIPTION: Whether two positions are the same gap in the same strand. */
export function samePosition(a: Position, b: Position): boolean {
  return a.gap === b.gap && samePath(a.path, b.path);
}

/**
 * AI-GENERATED DESCRIPTION: How many steps two paths have in common from the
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

/** AI-GENERATED DESCRIPTION: Whether two paths lead to the same strand. */
export function samePath(
  a: readonly PathStep[],
  b: readonly PathStep[],
): boolean {
  return a.length === b.length && a.every((step, i) => sameAddress(step, b[i]));
}

/**
 * AI-GENERATED DESCRIPTION: Whether two path steps, or two slot addresses,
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
