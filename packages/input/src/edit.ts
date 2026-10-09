import type { NavigationConfig } from "./config.js";
import type { SlotArrayItem } from "./layout.js";
import {
  slotStrand,
  type PathStep,
  type Position,
  type SlotAddress,
} from "./position.js";
import { rangeOf, type Range } from "./range.js";
import type { Selection } from "./selection.js";
import type { Snapshot } from "./state.js";
import type { Bead, Strand } from "./strand.js";

// Edit helpers: pure functions that key handlers build edits from. Each takes
// a state and returns a new one, sharing whatever didn't change.

/** A selection that's just a caret at `position`. */
export function caretAt(position: Position): Selection {
  return {
    anchor: { path: [...position.path], gap: position.gap },
    head: { path: [...position.path], gap: position.gap },
  };
}

/**
 * The contents with the strand at `path` replaced by `update(strand)`.
 * Throws if the path doesn't lead into the contents.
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
/**
 * Deletes what a range covers: the beads of a strand range, or the contents
 * of every slot in a slot range, leaving the slots empty. The selection
 * becomes a caret where the range started: at its start gap, or at the start
 * of its first slot.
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
 * Inserts beads at the selection, replacing what its range covers (see
 * `deleteRange`), and leaves a caret just after them.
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
