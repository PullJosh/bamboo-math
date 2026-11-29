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
} from "@math-libraries/strands";
import { checkPosition, sameAddress, sharedDepth } from "./strand-helpers.js";
import type { Selection } from "./selection.js";

/**
 * AI-GENERATED DESCRIPTION: What a selection covers: a {@link StrandRange} or
 * a {@link SlotRange}. Work it out from a selection with {@link rangeOf}; it
 * isn't stored on the state.
 */
export type Range = StrandRange | SlotRange;

/**
 * AI-GENERATED DESCRIPTION: A range that is a run of beads in one strand: the
 * smallest run that contains both the anchor and the head.
 *
 * When the anchor or head is inside a bead, that whole bead is covered.
 */
export interface StrandRange {
  /** AI-GENERATED DESCRIPTION: Always `"strand"`. */
  kind: "strand";
  /** AI-GENERATED DESCRIPTION: The path from the root strand to the range's strand. */
  path: PathStep[];
  /** AI-GENERATED DESCRIPTION: The gap where the range starts. */
  start: number;
  /**
   * AI-GENERATED DESCRIPTION: The gap where the range ends, never before
   * `start`. Equal to `start` for a selection that's just a caret.
   */
  end: number;
  /**
   * AI-GENERATED DESCRIPTION: The direction from the anchor to the head in
   * reading order.
   */
  direction: "ltr" | "rtl";
}

// ADR 0007.
/**
 * AI-GENERATED DESCRIPTION: A range that is a block of slots within one bead,
 * when the anchor and head are in different slots of that bead.
 *
 * The block is the run of children from the anchor's slot to the head's in
 * the deepest row, column, grid or slot array of the bead's layout that holds
 * both. In a grid it's a rectangle of cells. A slot range can cover every
 * slot of the bead, which is still different from covering the bead itself.
 */
export interface SlotRange {
  /** AI-GENERATED DESCRIPTION: Always `"slots"`. */
  kind: "slots";
  /**
   * AI-GENERATED DESCRIPTION: The path from the root strand to the strand
   * holding the bead.
   */
  path: PathStep[];
  /** AI-GENERATED DESCRIPTION: The bead's index in that strand. */
  bead: number;
  /**
   * AI-GENERATED DESCRIPTION: The covered slots that are present, in reading
   * order.
   */
  slots: SlotAddress[];
  /**
   * AI-GENERATED DESCRIPTION: The direction from the anchor's slot to the
   * head's, on each axis of the row, column or grid that holds them.
   */
  direction: SlotRangeDirection;
}

/**
 * AI-GENERATED DESCRIPTION: The direction of a {@link SlotRange} on each axis
 * it has: a row has only `horizontal`, a column only `vertical`, and a grid
 * both. When the anchor and head are level on an axis, the direction is
 * forward (`"ltr"` or `"ttb"`).
 */
export interface SlotRangeDirection {
  /** AI-GENERATED DESCRIPTION: Left to right or right to left. */
  horizontal?: "ltr" | "rtl";
  /** AI-GENERATED DESCRIPTION: Top to bottom or bottom to top. */
  vertical?: "ttb" | "btt";
}

/**
 * AI-GENERATED DESCRIPTION: Works out what a selection covers.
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
 * AI-GENERATED DESCRIPTION: Whether two ranges cover the same beads or slots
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
