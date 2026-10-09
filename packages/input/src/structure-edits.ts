import type { NavigationConfig } from "./config.js";
import { caretAt, updateStrand } from "./edit.js";
import type { LayoutNode, SlotArrayItem, SlotNode } from "./layout.js";
import { beadType, navTree, type NavNode, type NavSlot } from "./nav-tree.js";
import {
  sameAddress,
  samePath,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
} from "./position.js";
import type { Selection } from "./selection.js";
import type { Snapshot } from "./state.js";
import type { Bead, Strand } from "./strand.js";

// Edit helpers that change a bead's structure: unwrapping it, and removing
// an optional slot or a slot-array item. Like the other edit helpers, each
// takes a state and returns a new one.

/** A bead's present slots, in reading order. */
export function presentSlots(bead: Bead, config: NavigationConfig): NavSlot[] {
  const leaves = (node: NavNode): NavSlot[] =>
    node.kind === "slot" ? [node] : node.children.flatMap(leaves);
  const tree = navTree(beadType(bead, config).layout, bead.slots);
  return leaves(tree).filter((slot) => slot.strand !== null);
}

/** Which way an edit leans: back toward the start, or forward toward the end. */
export type EditDirection = "backward" | "forward";

/** The slot node with the given name in a layout, outside its slot arrays. */
function findSlotNode(
  node: LayoutNode,
  address: SlotAddress,
): SlotNode | undefined {
  switch (node.kind) {
    case "slot":
      return !("array" in address) && node.name === address.slot
        ? node
        : undefined;
    case "row":
    case "col":
      for (const child of node.children) {
        const found = findSlotNode(child, address);
        if (found) return found;
      }
      return undefined;
    default:
      if (!("array" in address) || node.name !== address.array) {
        return undefined;
      }
      return findSlotNode(node.template, { slot: address.slot });
  }
}

/** A copy of the bead with the slot at `address` holding `strand`. */
function withSlot(
  bead: Bead,
  address: SlotAddress,
  strand: Strand | null,
): Bead {
  if (!("array" in address)) {
    return { ...bead, slots: { ...bead.slots, [address.slot]: strand } };
  }
  const setIn = (item: SlotArrayItem) => ({ ...item, [address.slot]: strand });
  const contents =
    "item" in address
      ? (bead.slots[address.array] as SlotArrayItem[]).map((item, i) =>
          i === address.item ? setIn(item) : item,
        )
      : (bead.slots[address.array] as SlotArrayItem[][]).map((r, i) =>
          i === address.row
            ? r.map((item, j) => (j === address.col ? setIn(item) : item))
            : r,
        );
  return { ...bead, slots: { ...bead.slots, [address.array]: contents } };
}

/** The path to the bead a slot path leads into, and the slot's address. */
function splitSlotPath(slotPath: readonly PathStep[]) {
  const step = slotPath.at(-1);
  if (!step) throw new Error("The path leads to the root strand, not a slot.");
  const { bead: index, ...address } = step;
  return {
    outer: slotPath.slice(0, -1),
    index,
    address: address as SlotAddress,
  };
}

/**
 * The caret after a slot of a bead is removed: at the near end of the
 * nearest slot that's left in the given direction, in reading order, or else
 * beside the bead on that side. `survivor` gives the address a slot of the
 * bead has afterwards, or `undefined` for a slot that was removed.
 */
export function caretAfterRemoving(
  before: Bead,
  after: Strand,
  outer: readonly PathStep[],
  index: number,
  from: SlotAddress,
  survivor: (address: SlotAddress) => SlotAddress | undefined,
  direction: EditDirection,
  config: NavigationConfig,
): Selection {
  const forward = direction === "forward";
  const slots = presentSlots(before, config);
  const at = slots.findIndex((slot) => sameAddress(slot.address, from));
  const toward = forward ? slots.slice(at + 1) : slots.slice(0, at).reverse();
  for (const slot of toward) {
    const address = survivor(slot.address);
    if (!address) continue;
    const path = [...outer, { bead: index, ...address } as PathStep];
    const gap = forward ? 0 : strandAt(after, path).length;
    return caretAt({ path, gap });
  }
  return caretAt({ path: [...outer], gap: forward ? index + 1 : index });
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
  const { outer, index, address } = splitSlotPath(slotPath);
  const target = strandAt(state.root, outer)[index];
  if (!target) throw new Error(`The path has no bead at index ${index}.`);
  const node = findSlotNode(beadType(target, config).layout, address);
  if (!node?.optional) return undefined;
  const updated = withSlot(target, address, null);
  const root = updateStrand(state.root, outer, (strand) =>
    strand.map((b, i) => (i === index ? updated : b)),
  );
  const selection = caretAfterRemoving(
    target,
    root,
    outer,
    index,
    address,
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
  const spilled = slots.flatMap((slot) => slot.strand!);
  const root = updateStrand(state.root, path, (strand) => [
    ...strand.slice(0, index),
    ...spilled,
    ...strand.slice(index + 1),
  ]);

  // Where each slot's contents start in the strand the bead was in.
  let offset = index;
  const offsets = slots.map((slot) => {
    const start = offset;
    offset += slot.strand!.length;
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
