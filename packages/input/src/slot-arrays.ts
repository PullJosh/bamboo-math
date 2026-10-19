import type { NavigationConfig } from "./config.js";
import { caretAt, updateBead } from "./edit.js";
import {
  fillSlots,
  findArray,
  type ArrayTemplate,
  type SlotArrayItem,
  type SlotContents,
  type TemplateNode,
} from "./layout.js";
import { beadType } from "./nav-tree.js";
import { locateSlot, type PathStep, type SlotAddress } from "./position.js";
import type { Snapshot } from "./state.js";
import { caretAfterRemoving, type EditDirection } from "./structure-edits.js";

/**
 * Which way to grow a slot array. `"item"` adds an item to a row or column
 * slot array; `"row"` and `"col"` add a row or a column to a grid.
 */
export type SlotArrayGrowth = "item" | "row" | "col";

/**
 * Adds an empty item to a slot array, after the item holding the slot that
 * `slotPath` leads to, and puts the caret at the start of the new item: in its
 * first slot, or for a new grid column, in its cell in the same row. Returns
 * `undefined` if the slot isn't in a slot array that grows that way, or if
 * the slot array is already at its maximum.
 */
export function addSlotArrayItem<S extends Snapshot>(
  state: S,
  slotPath: readonly PathStep[],
  growth: SlotArrayGrowth,
  config: NavigationConfig,
): S | undefined {
  const slot = locateSlot(state.root, slotPath);
  if (!slot || !("array" in slot.address)) return undefined;
  const { path, index, bead, address } = slot;
  const array = findArray(beadType(bead, config).layout, address.array);
  if (!array) return undefined;
  const contents = bead.slots[address.array];
  const blank = () => fillSlots(array.template, {}) as SlotArrayItem;
  const first = firstSlot(array.template);

  let slots: SlotContents;
  let added: SlotAddress;
  if (array.kind === "grid" && "row" in address) {
    const rows = contents as SlotArrayItem[][];
    if (growth === "row") {
      if (array.maxRows !== null && rows.length >= array.maxRows) {
        return undefined;
      }
      const at = address.row + 1;
      slots = [...rows.slice(0, at), rows[0]!.map(blank), ...rows.slice(at)];
      added = { ...address, row: at, col: 0, slot: first };
    } else if (growth === "col") {
      if (array.maxCols !== null && rows[0]!.length >= array.maxCols) {
        return undefined;
      }
      const at = address.col + 1;
      slots = rows.map((r) => [...r.slice(0, at), blank(), ...r.slice(at)]);
      added = { ...address, col: at, slot: first };
    } else {
      return undefined;
    }
  } else if (array.kind !== "grid" && "item" in address && growth === "item") {
    const items = contents as SlotArrayItem[];
    if (array.max !== null && items.length >= array.max) return undefined;
    const at = address.item + 1;
    slots = [...items.slice(0, at), blank(), ...items.slice(at)];
    added = { ...address, item: at, slot: first };
  } else {
    return undefined;
  }

  const root = updateBead(state.root, path, index, (b) => ({
    ...b,
    slots: { ...b.slots, [address.array]: slots },
  }));
  const step = { bead: index, ...added } as PathStep;
  return {
    ...state,
    root,
    selection: caretAt({ path: [...path, step], gap: 0 }),
  };
}

/**
 * Which slot-array item to remove: `"item"` for an item of a row or column
 * slot array, and `"row"` or `"col"` for a row or column of a grid.
 */
export type SlotArrayRemoval = SlotArrayGrowth;

/**
 * Whether the slot at `other` is in the item of a slot array that holds the
 * slot at `address`: for a grid, in its row for `"row"` or its column for
 * `"col"`.
 */
export function inSameItem(
  address: SlotAddress,
  other: SlotAddress,
  removal: SlotArrayRemoval,
): boolean {
  if (!("array" in address) || !("array" in other)) return false;
  if (address.array !== other.array) return false;
  if ("item" in address) {
    return removal === "item" && "item" in other && other.item === address.item;
  }
  if (!("row" in other)) return false;
  if (removal === "row") return other.row === address.row;
  if (removal === "col") return other.col === address.col;
  return false;
}

/**
 * Removes the item of a slot array that holds the slot `slotPath` leads to,
 * contents and all: for a grid, the row or column holding it. Puts the caret
 * at the near end of the nearest slot left in the given direction, in reading
 * order, or else beside the bead. Returns `undefined` if the slot isn't in a
 * slot array that has items of that kind, or if the slot array is already at
 * its minimum.
 */
export function removeSlotArrayItem<S extends Snapshot>(
  state: S,
  slotPath: readonly PathStep[],
  removal: SlotArrayRemoval,
  direction: EditDirection,
  config: NavigationConfig,
): S | undefined {
  const slot = locateSlot(state.root, slotPath);
  if (!slot || !("array" in slot.address)) return undefined;
  const { path, index, bead, address } = slot;
  const array = findArray(beadType(bead, config).layout, address.array);
  if (!array) return undefined;
  const contents = bead.slots[address.array];

  let slots: SlotContents;
  // The index along the removed axis that each later item shifts down from.
  let removed: number;
  let shift: (address: SlotAddress) => SlotAddress;
  if (array.kind === "grid" && "row" in address) {
    const rows = contents as SlotArrayItem[][];
    if (removal === "row") {
      if (rows.length <= array.minRows) return undefined;
      removed = address.row;
      slots = rows.filter((_, r) => r !== removed);
      shift = (a) =>
        "row" in a && a.row > removed ? { ...a, row: a.row - 1 } : a;
    } else if (removal === "col") {
      if (rows[0]!.length <= array.minCols) return undefined;
      removed = address.col;
      slots = rows.map((r) => r.filter((_, c) => c !== removed));
      shift = (a) =>
        "col" in a && a.col > removed ? { ...a, col: a.col - 1 } : a;
    } else {
      return undefined;
    }
  } else if (array.kind !== "grid" && "item" in address && removal === "item") {
    const items = contents as SlotArrayItem[];
    if (items.length <= array.min) return undefined;
    removed = address.item;
    slots = items.filter((_, i) => i !== removed);
    shift = (a) =>
      "item" in a && a.item > removed ? { ...a, item: a.item - 1 } : a;
  } else {
    return undefined;
  }

  const root = updateBead(state.root, path, index, (b) => ({
    ...b,
    slots: { ...b.slots, [address.array]: slots },
  }));
  const selection = caretAfterRemoving(
    slot,
    root,
    (other) =>
      inSameItem(address, other, removal)
        ? undefined
        : "array" in other && other.array === address.array
          ? shift(other)
          : other,
    direction,
    config,
  );
  return { ...state, root, selection };
}

/** The name of a template's first slot in reading order. */
function firstSlot(node: ArrayTemplate | TemplateNode): string {
  if (node.kind === "slot") return node.name;
  const { children, readFrom } = node;
  const reversed = readFrom === "right" || readFrom === "bottom";
  return firstSlot((reversed ? children.at(-1) : children[0])!);
}
