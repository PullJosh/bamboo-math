import type { NavigationConfig } from "./config.js";
import {
  type SlotArrayItem,
  type PathStep,
  type Position,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import { sameAddress, slotStrand } from "./strand-helpers.js";
import { rangeOf, type Range } from "./range.js";
import type { Selection } from "./selection.js";
import type { Snapshot } from "./state.js";

// Edit helpers: pure functions that key handlers build edits from. Each takes
// a state and returns a new one, sharing whatever didn't change.

/**
 * Makes a selection that's just a caret at
 * `position`, with the anchor and head both there. The position is copied.
 */
export function caretAt(position: Position): Selection {
  return {
    anchor: { path: [...position.path], gap: position.gap },
    head: { path: [...position.path], gap: position.gap },
  };
}

/**
 * Returns new contents in which the strand at
 * `path` is replaced by `update(strand)`. Everything off that path is shared
 * with `root`, not copied.
 *
 * @throws If `path` passes through a bead that isn't there or a slot that's
 *   absent.
 */
export function updateStrand(
  root: Strand,
  path: readonly PathStep[],
  update: (strand: Strand) => Strand,
): Strand {
  if (path.length === 0) return update(root);
  const [step, ...rest] = path as [PathStep, ...PathStep[]];
  const { bead: index, ...address } = step;
  return updateBead(root, [], index, (bead) => {
    const strand = slotStrand(bead, address);
    if (!strand) throw new Error(`The path leads to a missing slot.`);
    return setSlot(bead, address, updateStrand(strand, rest, update));
  });
}

/**
 * The contents with the bead at `index`, in the strand at `path`, replaced by
 * `update(bead)`.
 */
export function updateBead(
  root: Strand,
  path: readonly PathStep[],
  index: number,
  update: (bead: Bead) => Bead,
): Strand {
  return updateStrand(root, path, (strand) => {
    const bead = strand[index];
    if (!bead) throw new Error(`The path has no bead at index ${index}.`);
    return strand.map((b, i) => (i === index ? update(bead) : b));
  });
}

/**
 * A copy of the bead with the slot at `address` holding `contents`, or absent
 * for `null`.
 */
export function setSlot(
  bead: Bead,
  address: SlotAddress,
  contents: Strand | null,
): Bead {
  if (!("array" in address)) {
    return { ...bead, slots: { ...bead.slots, [address.slot]: contents } };
  }
  const setIn = (item: SlotArrayItem) => ({
    ...item,
    [address.slot]: contents,
  });
  const array =
    "item" in address
      ? (bead.slots[address.array] as SlotArrayItem[]).map((item, i) =>
          i === address.item ? setIn(item) : item,
        )
      : (bead.slots[address.array] as SlotArrayItem[][]).map((cells, r) =>
          r === address.row
            ? cells.map((cell, c) => (c === address.col ? setIn(cell) : cell))
            : cells,
        );
  return { ...bead, slots: { ...bead.slots, [address.array]: array } };
}

/** Whether a range covers nothing, as a caret's does. */
export const isEmptyRange = (range: Range): boolean =>
  range.kind === "strand" && range.start === range.end;

/**
 * Deletes what a range covers and leaves a caret
 * where the range started.
 *
 * A strand range's beads are removed. A slot range's slots stay in place
 * but are emptied, and the caret goes to the start of the first one.
 */
export function deleteRange<S extends Snapshot>(state: S, range: Range): S {
  if (range.kind === "strand") {
    const root = updateStrand(state.root, range.path, (strand) => [
      ...strand.slice(0, range.start),
      ...strand.slice(range.end),
    ]);
    return {
      ...state,
      root,
      selection: caretAt({ path: range.path, gap: range.start }),
    };
  }
  let root = state.root;
  for (const address of range.slots) {
    const step = { bead: range.bead, ...address } as PathStep;
    root = updateStrand(root, [...range.path, step], () => []);
  }
  const first = { bead: range.bead, ...range.slots[0] } as PathStep;
  return {
    ...state,
    root,
    selection: caretAt({ path: [...range.path, first], gap: 0 }),
  };
}

/**
 * Inserts beads at the selection, replacing what it
 * covers as {@link deleteRange} does, and leaves a caret just after them.
 *
 * Inside a key handler, prefer the transaction's `insert` action, which can
 * also trigger shorthands.
 */
export function insert<S extends Snapshot>(
  state: S,
  beads: readonly Bead[],
  config: NavigationConfig,
): S {
  // A caret's range is empty, so deleting it changes nothing.
  const cleared = deleteRange(
    state,
    rangeOf(state.root, state.selection, config),
  );
  const { path, gap } = cleared.selection.head;
  const root = updateStrand(cleared.root, path, (strand) => [
    ...strand.slice(0, gap),
    ...beads,
    ...strand.slice(gap),
  ]);
  return {
    ...state,
    root,
    selection: caretAt({ path, gap: gap + beads.length }),
  };
}

// ADR 0032.
/**
 * Replaces the beads from gap `range.start` to gap
 * `range.end` in the strand at `range.path`, leaving the selection where it
 * was in the surrounding contents.
 *
 * Unlike {@link insert}, the selection doesn't move to the new beads. This is
 * for edits the user isn't typing, such as a drag on a number or a slider
 * elsewhere on the page, which change the contents while the caret stays
 * put. A selection end before the range stays where it is. One after the
 * range, in the same strand or inside a later bead, shifts by the change in
 * length. One inside the range moves to the end of the new beads.
 *
 * @throws If `range.end` is before `range.start` or past the end of the
 *   strand.
 */
export function replaceRange<S extends Snapshot>(
  state: S,
  range: { path: readonly PathStep[]; start: number; end: number },
  beads: readonly Bead[],
): S {
  const { path, start, end } = range;
  if (start > end) {
    throw new Error(
      `replaceRange was given a range that ends (${end}) before it starts (${start}).`,
    );
  }
  const root = updateStrand(state.root, path, (strand) => {
    if (end > strand.length) {
      throw new Error(
        `replaceRange was given a range that ends at gap ${end}, past the end of its strand, which has ${strand.length} beads.`,
      );
    }
    return [...strand.slice(0, start), ...beads, ...strand.slice(end)];
  });
  const shift = beads.length - (end - start);
  const map = (position: Position): Position => {
    if (!startsWith(position.path, path)) return position;
    const depth = path.length;
    if (position.path.length === depth) {
      const { gap } = position;
      if (gap <= start) return position;
      if (gap >= end) return { path: position.path, gap: gap + shift };
      return { path: position.path, gap: start + beads.length };
    }
    const step = position.path[depth]!;
    if (step.bead < start) return position;
    if (step.bead >= end) {
      const moved = [...position.path];
      moved[depth] = { ...step, bead: step.bead + shift };
      return { path: moved, gap: position.gap };
    }
    return { path: [...path], gap: start + beads.length };
  };
  const { anchor, head } = state.selection;
  return {
    ...state,
    root,
    selection: { anchor: map(anchor), head: map(head) },
  };
}

/** Whether `path` begins with every step of `prefix`. */
function startsWith(
  path: readonly PathStep[],
  prefix: readonly PathStep[],
): boolean {
  return (
    path.length >= prefix.length &&
    prefix.every((step, i) => sameAddress(step, path[i]!))
  );
}
