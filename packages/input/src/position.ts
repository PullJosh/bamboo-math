import type { SlotArrayItem } from "./layout.js";
import type { Bead, Strand } from "./strand.js";

/**
 * One step of a path: a bead's index in its strand and one of its slots. A
 * slot in a slot array is named by the array, the item (its row and column in
 * a grid) and the slot's name within the template.
 */
export type PathStep =
  | { bead: number; slot: string }
  | { bead: number; array: string; item: number; slot: string }
  | { bead: number; array: string; row: number; col: number; slot: string };

/**
 * A gap before, between or after the beads of one strand, anywhere in the
 * input. Plain data: a path from the root strand to the strand, and a gap in
 * that strand, from 0 (before the first bead) to the strand's length (after
 * the last).
 */
export interface Position {
  path: PathStep[];
  gap: number;
}

/** Where a slot is within its bead: a path step without the bead's index. */
export type SlotAddress =
  | { slot: string }
  | { array: string; item: number; slot: string }
  | { array: string; row: number; col: number; slot: string };

/** The strand a path leads to. Throws if it doesn't lead into the contents. */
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
 * Throws if the position doesn't point into the contents: its path must lead
 * to a strand, and its gap must lie within that strand.
 */
export function checkPosition(root: Strand, position: Position): void {
  const strand = strandAt(root, position.path);
  const { gap } = position;
  if (!Number.isInteger(gap) || gap < 0 || gap > strand.length) {
    throw new Error(`The position's gap ${gap} isn't in its strand.`);
  }
}

function slotStrand(bead: Bead, step: PathStep): Strand | null | undefined {
  if (!("array" in step)) return bead.slots[step.slot] as Strand | null;
  const items = bead.slots[step.array] as
    SlotArrayItem[] | SlotArrayItem[][] | undefined;
  const item =
    "item" in step
      ? (items as SlotArrayItem[] | undefined)?.[step.item]
      : (items as SlotArrayItem[][] | undefined)?.[step.row]?.[step.col];
  return item?.[step.slot];
}

export function samePosition(a: Position, b: Position): boolean {
  return a.gap === b.gap && samePath(a.path, b.path);
}

/**
 * How many steps two paths share from the root: a step is shared only if it
 * names the same bead and the same slot.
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

export function samePath(
  a: readonly PathStep[],
  b: readonly PathStep[],
): boolean {
  return a.length === b.length && a.every((step, i) => sameAddress(step, b[i]));
}

/** Whether two path steps, or two slot addresses, name the same thing. */
export function sameAddress(a: object, b: object): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(
    (key) =>
      (a as Record<string, unknown>)[key] ===
      (b as Record<string, unknown>)[key],
  );
}
