import type { NavigationConfig } from "./config.js";
import {
  beadType,
  navTree,
  readingOrder,
  trailTo,
  type NavGroup,
  type NavNode,
  type NavSlot,
} from "./nav-tree.js";
import {
  samePath,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
  type Strand,
} from "@bamboo-math/strands";
import { checkPosition, sameAddress, sharedDepth } from "./strand-helpers.js";
import type { Selection } from "./selection.js";

/**
 * What a selection covers. Usually it's a {@link StrandRange}: neighboring
 * items in one line of math, or just a caret. When the selection goes from one
 * part of a structure to another, such as between two cells of a matrix, it's a
 * block of those parts instead, with `kind: "slots"`.
 */
export type Range = StrandRange | SlotRange;

/**
 * A `StrandRange` says which items the user has selected, when they're
 * neighbors in one line of math, such as the `x+1` in `2(x+1)`. It's what
 * {@link Transaction.range} usually gives, and what {@link Transaction.wrap}
 * and {@link Transaction.delete} take.
 *
 * Bamboo calls each item a bead, and a list of them a strand. `start` and `end`
 * are gaps, the places between beads where a caret can go. When they're equal,
 * nothing is selected and there's just a caret. The beads are
 * `strand.slice(start, end)`.
 *
 * A structure is never partly covered. If the user drags from before a fraction
 * to the middle of its numerator, the range covers the whole fraction. If a
 * selection stays within one structure but spans several of its parts, such as
 * matrix cells, `tx.range` isn't a `StrandRange` but a block of parts, with
 * `kind: "slots"`. So check `kind` first.
 *
 * @example
 * ```ts
 * import { createInput } from "@bamboo-math/input/dom";
 * import { bead, fraction } from "@bamboo-math/strands";
 *
 * const input = createInput("#answer");
 *
 * // Turns what's selected into the numerator of a new fraction.
 * input.act((tx) => {
 *   const { range } = tx;
 *   if (range.kind !== "strand" || range.start === range.end) return;
 *   tx.wrap(range, bead(fraction), "numerator", "denominator");
 * });
 * ```
 */
export interface StrandRange {
  /** Always `"strand"`. It tells this apart from a block of slots. */
  kind: "strand";
  /**
   * The way to the strand the range is in, starting from the main line of math.
   * Each step names a bead and one of its slots (places that hold math), such
   * as `{ bead: 0, slot: "numerator" }`. Empty for the main line itself.
   */
  path: PathStep[];
  /**
   * The gap where the range starts, which is the same number as its first
   * bead's index.
   */
  start: number;
  /**
   * The gap where the range ends, which is one more than its last bead's index.
   * It's never before `start`, and equals `start` when there's just a caret.
   */
  end: number;
  /**
   * Which way the user selected: `"ltr"` from left to right, or `"rtl"` from
   * right to left. The range covers the same beads either way.
   */
  direction: "ltr" | "rtl";
}

// ADR 0007.
/**
 * A range that is a block of slots within one bead,
 * when the anchor and head are in different slots of that bead.
 *
 * The block is the run of children from the anchor's slot to the head's in
 * the deepest row, column, grid or slot array of the bead's layout that holds
 * both. In a grid it's a rectangle of cells. A slot range can cover every
 * slot of the bead, which is still different from covering the bead itself.
 */
export interface SlotRange {
  /** Always `"slots"`. */
  kind: "slots";
  /**
   * The path from the root strand to the strand
   * holding the bead.
   */
  path: PathStep[];
  /** The bead's index in that strand. */
  bead: number;
  /**
   * The covered slots that are present, in reading
   * order.
   */
  slots: SlotAddress[];
  /**
   * The direction from the anchor's slot to the
   * head's, on each axis of the row, column or grid that holds them.
   */
  direction: SlotRangeDirection;
}

/**
 * The direction of a {@link SlotRange} on each axis
 * it has: a row has only `horizontal`, a column only `vertical`, and a grid
 * both. When the anchor and head are level on an axis, the direction is
 * forward (`"ltr"` or `"ttb"`).
 */
export interface SlotRangeDirection {
  /** Left to right or right to left. */
  horizontal?: "ltr" | "rtl";
  /** Top to bottom or bottom to top. */
  vertical?: "ttb" | "btt";
}

/**
 * Works out what a selection covers.
 *
 * @throws If the anchor or head isn't a position in `root`.
 */
export function rangeOf(
  root: Strand,
  selection: Selection,
  config: NavigationConfig,
): Range {
  const { anchor, head } = selection;
  checkPosition(root, anchor);
  checkPosition(root, head);
  // The range's strand is the deepest one on both paths.
  const depth = sharedDepth(anchor.path, head.path);
  // Where the anchor and head go into different slots of one bead, the range
  // is a block of its slots (see ADR 0007).
  const stepA = anchor.path[depth];
  const stepB = head.path[depth];
  if (stepA && stepB && stepA.bead === stepB.bead) {
    const path = anchor.path.slice(0, depth);
    return slotRangeOf(root, path, stepA, stepB, config);
  }
  // An end in the range's strand contributes its gap; one deeper, the bead
  // it goes into.
  const [a, b] = [anchor, head].map((position): [number, number] => {
    if (position.path.length === depth) return [position.gap, position.gap];
    const { bead } = position.path[depth];
    return [bead, bead + 1];
  });
  return {
    kind: "strand",
    path: anchor.path.slice(0, depth),
    start: Math.min(a[0], b[0]),
    end: Math.max(a[1], b[1]),
    direction: compare(anchor, head, depth) > 0 ? "rtl" : "ltr",
  };
}

/**
 * Compares two positions in reading order, where their paths share the first
 * `depth` steps and don't go into the same bead after that: by bead, then by
 * gap. Negative if `a` comes first, positive if `b` does, 0 if they're the
 * same position.
 */
export function compare(a: Position, b: Position, depth: number): number {
  const stepA = a.path[depth];
  const stepB = b.path[depth];
  if (!stepA && !stepB) return a.gap - b.gap;
  // A gap comes before the bead at its index and after the one before it.
  if (!stepA) return a.gap <= stepB.bead ? -1 : 1;
  if (!stepB) return stepA.bead < b.gap ? -1 : 1;
  return stepA.bead - stepB.bead;
}

/**
 * The slot range of an anchor in slot `a` and a head in slot `b` of the bead
 * that both steps name, in the strand at `path`: the run of children from one
 * to the other in the deepest group of its layout holding both, or the
 * rectangle of cells in a grid.
 */
function slotRangeOf(
  root: Strand,
  path: PathStep[],
  a: PathStep,
  b: PathStep,
  config: NavigationConfig,
): SlotRange {
  const { bead: index, ...addressA } = a;
  const { bead: _index, ...addressB } = b;
  const bead = strandAt(root, path)[index];
  const tree = navTree(beadType(bead, config).layout, bead.slots);
  const trailA = trailTo(tree, addressA)!;
  const trailB = trailTo(tree, addressB)!;
  // The trails part at the deepest group holding both slots.
  let i = 0;
  while (trailA[i].child === trailB[i].child) i++;
  const { group } = trailA[i];
  let covered: NavNode[];
  let direction: SlotRangeDirection;
  // A grid is a column of rows of cells; a run within one of its rows is a
  // rectangle of the grid too.
  const gridAt = group.grid
    ? i
    : i > 0 && trailA[i - 1].group.grid
      ? i - 1
      : -1;
  if (gridAt >= 0) {
    const [rowA, rowB] = [trailA[gridAt].child, trailB[gridAt].child];
    const [colA, colB] = [trailA[gridAt + 1].child, trailB[gridAt + 1].child];
    const rows = trailA[gridAt].group.children as NavGroup[];
    covered = between(rowA, rowB).flatMap((r) =>
      between(colA, colB).map((c) => rows[r].children[c]),
    );
    direction = {
      horizontal: colA <= colB ? "ltr" : "rtl",
      vertical: rowA <= rowB ? "ttb" : "btt",
    };
  } else {
    const [childA, childB] = [trailA[i].child, trailB[i].child];
    covered = between(childA, childB).map((c) => group.children[c]);
    direction =
      group.kind === "row"
        ? { horizontal: childA <= childB ? "ltr" : "rtl" }
        : { vertical: childA <= childB ? "ttb" : "btt" };
  }
  const inside = new Set(covered.flatMap(leaves));
  const slots = readingOrder(tree)
    .filter((slot) => slot.strand && inside.has(slot))
    .map((slot) => slot.address);
  return { kind: "slots", path, bead: index, slots, direction };
}

/** The indices from `a` to `b`, in increasing order. */
function between(a: number, b: number): number[] {
  const from = Math.min(a, b);
  return Array.from({ length: Math.abs(a - b) + 1 }, (_, i) => from + i);
}

/** A node's slots, present or not. */
function leaves(node: NavNode): NavSlot[] {
  return node.kind === "slot" ? [node] : node.children.flatMap(leaves);
}

/**
 * Whether two ranges cover the same beads or slots
 * in the same direction.
 */
export function sameRange(a: Range, b: Range): boolean {
  if (!sameCoverage(a, b)) return false;
  if (a.kind === "strand" || b.kind === "strand") {
    return a.direction === b.direction;
  }
  return (
    a.direction.horizontal === b.direction.horizontal &&
    a.direction.vertical === b.direction.vertical
  );
}

/** Whether two ranges cover the same things, whatever their direction. */
export function sameCoverage(a: Range, b: Range): boolean {
  if (a.kind === "strand" || b.kind === "strand") {
    return (
      a.kind === "strand" &&
      b.kind === "strand" &&
      a.start === b.start &&
      a.end === b.end &&
      samePath(a.path, b.path)
    );
  }
  return (
    a.bead === b.bead &&
    samePath(a.path, b.path) &&
    a.slots.length === b.slots.length &&
    a.slots.every((slot, i) => sameAddress(slot, b.slots[i]))
  );
}
