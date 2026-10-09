import type { NavigationConfig } from "./config.js";
import type { SlotArrayItem, SlotContents } from "./layout.js";
import type { PathStep, Position } from "./position.js";
import { rangeOf, type Range } from "./range.js";
import type { Selection } from "./selection.js";
import type { Snapshot } from "./state.js";
import type { Bead, Strand } from "./strand.js";

// Edit helpers: pure functions that key handlers build edits from. Each takes
// a state and returns a new one, sharing whatever didn't change.

/** A selection that's just a caret at `position`. */
export function caretAt(position: Position): Selection {
  return {
    anchor: position,
    head: { path: [...position.path], gap: position.gap },
  };
}

/** The contents with the strand at `path` replaced by `update(strand)`. */
export function updateStrand(
  root: Strand,
  path: readonly PathStep[],
  update: (strand: Strand) => Strand,
): Strand {
  if (path.length === 0) return update(root);
  const [step, ...rest] = path;
  const bead = root[step.bead];
  if (!bead) throw new Error(`The path has no bead at index ${step.bead}.`);
  const updated: Bead = {
    ...bead,
    slots: updateSlot(bead.slots, step, (strand) =>
      updateStrand(strand, rest, update),
    ),
  };
  return root.map((b, i) => (i === step.bead ? updated : b));
}

/** A bead's slots with the slot that `step` names replaced by `update(strand)`. */
function updateSlot(
  slots: Record<string, SlotContents>,
  step: PathStep,
  update: (strand: Strand) => Strand,
): Record<string, SlotContents> {
  const inItem = (item: SlotArrayItem | undefined): SlotArrayItem => {
    const strand = item?.[step.slot];
    if (!strand) throw new Error(`The path leads to a missing slot.`);
    return { ...item, [step.slot]: update(strand) };
  };
  if (!("array" in step)) {
    const strand = slots[step.slot] as Strand | null | undefined;
    if (!strand) throw new Error(`The path leads to a missing slot.`);
    return { ...slots, [step.slot]: update(strand) };
  }
  if ("item" in step) {
    const items = (slots[step.array] ?? []) as SlotArrayItem[];
    return {
      ...slots,
      [step.array]: items.map((item, i) =>
        i === step.item ? inItem(item) : item,
      ),
    };
  }
  const rows = (slots[step.array] ?? []) as SlotArrayItem[][];
  return {
    ...slots,
    [step.array]: rows.map((cells, r) =>
      r === step.row
        ? cells.map((cell, c) => (c === step.col ? inItem(cell) : cell))
        : cells,
    ),
  };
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
