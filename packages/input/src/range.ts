import type { InputConfig } from "./config.js";
import {
  beadType,
  navTree,
  trailTo,
  type NavGroup,
  type NavNode,
} from "./nav-tree.js";
import {
  checkPosition,
  sameAddress,
  samePath,
  sharedDepth,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
} from "./position.js";
import type { Selection } from "./selection.js";
import type { Strand } from "./strand.js";

/**
 * What a selection covers: a strand range or a slot range. Plain data, worked
 * out from a selection by `rangeOf` and never stored.
 */
export type Range = StrandRange | SlotRange;

/**
 * A run of gaps and beads in one strand: the smallest such run that contains
 * both the anchor and the head.
 */
export interface StrandRange {
  kind: "strand";
  /** The path from the root strand to the range's strand. */
  path: PathStep[];
  /** The gap where the range starts. */
  start: number;
  /** The gap where the range ends, never before `start`. */
  end: number;
  /** From the anchor to the head, in reading order. */
  direction: "ltr" | "rtl";
}

/**
 * A block of slots within one bead, when the anchor and head are in different
 * slots of that bead and the block doesn't cover all of it (see ADR 0007).
 */
export interface SlotRange {
  kind: "slots";
  /** The path from the root strand to the strand holding the bead. */
  path: PathStep[];
  /** The bead's index in that strand. */
  bead: number;
  /** The present slots covered, in reading order. */
  slots: SlotAddress[];
  /**
   * From the anchor's slot to the head's, along each axis of the row, column
   * or grid that holds them. Forward where they're level on an axis.
   */
  direction: SlotRangeDirection;
}

export interface SlotRangeDirection {
  horizontal?: "ltr" | "rtl";
  vertical?: "ttb" | "btt";
}

/** The range of a selection. Throws if the anchor or head doesn't point into the contents. */
export function rangeOf(
  root: Strand,
  selection: Selection,
  config: InputConfig,
): Range {
  const { anchor, head } = selection;
  checkPosition(root, anchor);
  checkPosition(root, head);
  // The range's strand is the deepest one on both paths.
  const depth = sharedDepth(anchor.path, head.path);
  // Where the anchor and head go into different slots of one bead, the range
  // may be a block of its slots (see ADR 0007).
  const stepA = anchor.path[depth];
  const stepB = head.path[depth];
  if (stepA && stepB && stepA.bead === stepB.bead) {
    const path = anchor.path.slice(0, depth);
    const slots = slotRangeOf(root, path, stepA, stepB, config);
    if (slots) return slots;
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
    direction: compare(root, anchor, head, config) > 0 ? "rtl" : "ltr",
  };
}

/**
 * Compares two positions in reading order: by bead, then by the order a
 * bead's slots appear in its layout, then by gap. Negative if `a` comes first,
 * positive if `b` does, 0 if they're the same position.
 */
function compare(
  root: Strand,
  a: Position,
  b: Position,
  config: InputConfig,
): number {
  let strand = root;
  for (let i = 0; ; i++) {
    const stepA = a.path[i];
    const stepB = b.path[i];
    if (!stepA && !stepB) return a.gap - b.gap;
    // A gap comes before the bead at its index and after the one before it.
    if (!stepA) return a.gap <= stepB.bead ? -1 : 1;
    if (!stepB) return stepA.bead < b.gap ? -1 : 1;
    if (stepA.bead !== stepB.bead) return stepA.bead - stepB.bead;
    const bead = strand[stepA.bead];
    const order = slotOrder(navTree(beadType(bead, config).layout, bead.slots));
    const { bead: _a, ...addressA } = stepA;
    const { bead: _b, ...addressB } = stepB;
    const slotA = order.findIndex((slot) => sameAddress(slot, addressA));
    const slotB = order.findIndex((slot) => sameAddress(slot, addressB));
    if (slotA !== slotB) return slotA - slotB;
    strand = strandAt(strand, [stepA]);
  }
}

/**
 * The addresses of a navigation tree's slots, depth first: a slot array's
 * items and a grid's cells come in order, row by row.
 */
function slotOrder(node: NavNode): SlotAddress[] {
  if (node.kind === "slot") return [node.address];
  return node.children.flatMap(slotOrder);
}

/**
 * The slot range of an anchor in slot `a` and a head in slot `b` of the bead
 * that both steps name, in the strand at `path`: the run of children from one
 * to the other in the deepest group of its layout holding both, or the
 * rectangle of cells in a grid. `undefined` if that covers every present slot
 * of the bead, which makes the range the bead itself.
 */
function slotRangeOf(
  root: Strand,
  path: PathStep[],
  a: PathStep,
  b: PathStep,
  config: InputConfig,
): SlotRange | undefined {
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
  const slots = covered.flatMap(presentSlots);
  if (slots.length === presentSlots(tree).length) return undefined;
  return { kind: "slots", path, bead: index, slots, direction };
}

/** The indices from `a` to `b`, in increasing order. */
function between(a: number, b: number): number[] {
  const from = Math.min(a, b);
  return Array.from({ length: Math.abs(a - b) + 1 }, (_, i) => from + i);
}

/** The addresses of a node's present slots, depth first. */
function presentSlots(node: NavNode): SlotAddress[] {
  if (node.kind === "slot") return node.strand ? [node.address] : [];
  return node.children.flatMap(presentSlots);
}

/** Whether two ranges cover the same things in the same direction. */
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
