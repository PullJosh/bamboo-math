import type { NavigationConfig } from "./config.js";
import { caretAt, setSlot, updateBead, updateStrand } from "./edit.js";
import { findSlotNode } from "./layout.js";
import { beadType, navTree, type NavNode } from "./nav-tree.js";
import {
  locateSlot,
  sameAddress,
  samePath,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
  type SlotLocation,
} from "./position.js";
import type { Selection } from "./selection.js";
import type { Snapshot } from "./state.js";
import type { Bead, Strand } from "./strand.js";

// Edit helpers that change a bead's structure: unwrapping it, and removing
// an optional slot or a slot-array item. Like the other edit helpers, each
// takes a state and returns a new one.

/** A present slot of a bead: where it is in the bead, and its strand. */
export interface PresentSlot {
  address: SlotAddress;
  strand: Strand;
}

/** A bead's present slots, in reading order. */
export function presentSlots(
  bead: Bead,
  config: NavigationConfig,
): PresentSlot[] {
  const leaves = (node: NavNode): PresentSlot[] => {
    if (node.kind !== "slot") return node.children.flatMap(leaves);
    const { address, strand } = node;
    return strand ? [{ address, strand }] : [];
  };
  return leaves(navTree(beadType(bead, config).layout, bead.slots));
}

/** Which way an edit leans: back toward the start, or forward toward the end. */
export type EditDirection = "backward" | "forward";

/**
 * The caret after a slot of a bead is removed: at the near end of the
 * nearest slot that's left in the given direction, in reading order, or else
 * beside the bead on that side. `removed` is the slot, as it was before, and
 * `after` the contents afterwards. `survivor` gives the address a slot of the
 * bead has afterwards, or `undefined` for a slot that was removed.
 */
export function caretAfterRemoving(
  removed: SlotLocation,
  after: Strand,
  survivor: (address: SlotAddress) => SlotAddress | undefined,
  direction: EditDirection,
  config: NavigationConfig,
): Selection {
  const { path, index, bead, address: from } = removed;
  const forward = direction === "forward";
  const slots = presentSlots(bead, config);
  const at = slots.findIndex((slot) => sameAddress(slot.address, from));
  const toward = forward ? slots.slice(at + 1) : slots.slice(0, at).reverse();
  for (const slot of toward) {
    const address = survivor(slot.address);
    if (!address) continue;
    const inside = [...path, { bead: index, ...address } as PathStep];
    const gap = forward ? 0 : strandAt(after, inside).length;
    return caretAt({ path: inside, gap });
  }
  return caretAt({ path, gap: forward ? index + 1 : index });
}

/**
 * Removes the optional slot that `slotPath` leads to, contents and all, and
 * puts the caret at the near end of the nearest slot left in the given
 * direction, or else beside the bead. Returns `undefined` if the slot isn't
 * optional.
 */
export function removeOptionalSlot<S extends Snapshot>(
  state: S,
  slotPath: readonly PathStep[],
  direction: EditDirection,
  config: NavigationConfig,
): S | undefined {
  const slot = locateSlot(state.root, slotPath);
  if (!slot) return undefined;
  const { path, index, bead, address } = slot;
  const node = findSlotNode(beadType(bead, config).layout, address);
  if (!node?.optional) return undefined;
  const root = updateBead(state.root, path, index, (b) =>
    setSlot(b, address, null),
  );
  const selection = caretAfterRemoving(
    slot,
    root,
    (other) => (sameAddress(other, address) ? undefined : other),
    direction,
    config,
  );
  return { ...state, root, selection };
}

/**
 * Unwraps the bead at `index` in the strand at `path`: replaces it with the
 * contents of its present slots, one after another in reading order. The
 * selection keeps its place in the contents, so a caret at the start of a
 * slot ends up just before what that slot held.
 */
export function unwrap<S extends Snapshot>(
  state: S,
  path: readonly PathStep[],
  index: number,
  config: NavigationConfig,
): S {
  const target = strandAt(state.root, path)[index];
  if (!target) throw new Error(`The path has no bead at index ${index}.`);
  const slots = presentSlots(target, config);
  const spilled = slots.flatMap((slot) => slot.strand);
  const root = updateStrand(state.root, path, (strand) => [
    ...strand.slice(0, index),
    ...spilled,
    ...strand.slice(index + 1),
  ]);

  // Where each slot's contents start in the strand the bead was in.
  let offset = index;
  const offsets = slots.map((slot) => {
    const start = offset;
    offset += slot.strand.length;
    return { address: slot.address, start };
  });
  const shift = spilled.length - 1;
  const depth = path.length;

  const map = (position: Position): Position => {
    if (!samePath(position.path.slice(0, depth), path)) return position;
    if (position.path.length === depth) {
      const gap = position.gap > index ? position.gap + shift : position.gap;
      return { path: [...position.path], gap };
    }
    const [step, ...rest] = position.path.slice(depth) as [
      PathStep,
      ...PathStep[],
    ];
    if (step.bead !== index) {
      const bead = step.bead > index ? step.bead + shift : step.bead;
      return { path: [...path, { ...step, bead }, ...rest], gap: position.gap };
    }
    const { bead: _bead, ...address } = step;
    const { start } = offsets.find((o) => sameAddress(o.address, address))!;
    const [next, ...deeper] = rest;
    if (!next) return { path: [...path], gap: start + position.gap };
    return {
      path: [...path, { ...next, bead: start + next.bead }, ...deeper],
      gap: position.gap,
    };
  };

  return {
    ...state,
    root,
    selection: {
      anchor: map(state.selection.anchor),
      head: map(state.selection.head),
    },
  };
}
