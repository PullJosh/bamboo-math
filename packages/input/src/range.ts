import type { InputConfig } from "./config.js";
import { beadType, navTree, type NavNode } from "./nav-tree.js";
import {
  checkPosition,
  sameAddress,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
} from "./position.js";
import type { Selection } from "./selection.js";
import type { Strand } from "./strand.js";

/**
 * The part of one strand that a selection covers: the smallest run of gaps and
 * beads in a single strand that contains both the anchor and the head. Plain
 * data, worked out from a selection by `rangeOf` and never stored.
 */
export interface Range {
  /** The path from the root strand to the range's strand. */
  path: PathStep[];
  /** The gap where the range starts. */
  start: number;
  /** The gap where the range ends, never before `start`. */
  end: number;
  /** From the anchor to the head, in reading order. */
  direction: "ltr" | "rtl";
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
  // The range's strand is the deepest one on both paths: a step is shared
  // only if it names the same bead and the same slot.
  let depth = 0;
  while (
    depth < anchor.path.length &&
    depth < head.path.length &&
    sameAddress(anchor.path[depth], head.path[depth])
  ) {
    depth++;
  }
  // An end in the range's strand contributes its gap; one deeper, the bead
  // it goes into.
  const [a, b] = [anchor, head].map((position): [number, number] => {
    if (position.path.length === depth) return [position.gap, position.gap];
    const { bead } = position.path[depth];
    return [bead, bead + 1];
  });
  return {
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
