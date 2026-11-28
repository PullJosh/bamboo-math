import type { NavigationConfig } from "./config.js";
import { caretAt, updateBead } from "./edit.js";
import {
  samePath,
  strandAt,
  type Position,
  type SlotArrayItem,
  type SlotContents,
  type PathStep,
  type SlotAddress,
} from "@math-libraries/strands";
import {
  fillSlots,
  findArray,
  locateSlot,
  type ArrayTemplate,
  type TemplateNode,
} from "./strand-helpers.js";
import { beadType } from "./nav-tree.js";
import type { Snapshot } from "./state.js";
import { caretAfterRemoving, type EditDirection } from "./structure-edits.js";

/**
 * AI-GENERATED DESCRIPTION: What {@link addSlotArrayItem} adds: an `"item"`
 * to a row or column slot array, or a `"row"` or `"col"` to a grid.
 */
export type SlotArrayGrowth = "item" | "row" | "col";

/**
 * AI-GENERATED DESCRIPTION: Adds an empty item, row or column to a slot array
 * just after the one holding the slot at `slotPath`, and puts the caret at
 * its start.
 *
 * The caret goes to the new item's first slot in reading order. For a new
 * grid row or column, it goes to the new cell in the same column or row as
 * the slot at `slotPath`. Returns `undefined` if that slot isn't in a slot
 * array that grows the way `growth` asks, or if the array already has as
 * many items as its layout allows.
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
 * AI-GENERATED DESCRIPTION: What {@link removeSlotArrayItem} removes: an
 * `"item"` of a row or column slot array, or a `"row"` or `"col"` of a grid.
 */
export type SlotArrayRemoval = SlotArrayGrowth;

/**
 * AI-GENERATED DESCRIPTION: Whether removing the item, row or column that
 * holds the slot at `address` would also remove the slot at `other`.
 *
 * Both addresses are within the same bead. Returns `false` when either slot
 * isn't in a slot array, or they're in different arrays.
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
 * AI-GENERATED DESCRIPTION: Removes the item, row or column of a slot array
 * that holds the slot at `slotPath`, along with its contents.
 *
 * The caret goes to the nearest remaining slot in `direction`, in reading
 * order, at the end nearest the removed item, or beside the bead if there's
 * none. Returns `undefined` if the slot isn't in a slot array with that kind
 * of item, or if the array already has as few items as its layout allows.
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

/**
 * AI-GENERATED DESCRIPTION: Where a grid slot array is in the contents, for
 * {@link resizeGrid}.
 */
export interface GridLocation {
  /** AI-GENERATED DESCRIPTION: The path to the strand holding the bead. */
  path: readonly PathStep[];
  /** AI-GENERATED DESCRIPTION: The bead's index in that strand. */
  bead: number;
  /**
   * AI-GENERATED DESCRIPTION: The grid's name in the bead's layout, such as a
   * matrix's `"cells"`.
   */
  array: string;
}

/** AI-GENERATED DESCRIPTION: The size of a grid. */
export interface GridSize {
  /** AI-GENERATED DESCRIPTION: The number of rows. */
  rows: number;
  /** AI-GENERATED DESCRIPTION: The number of columns. */
  cols: number;
}

// ADR 0032.
/**
 * AI-GENERATED DESCRIPTION: Resizes a grid by adding or removing rows and
 * columns at the bottom and right, as dragging a matrix's resize handle
 * does.
 *
 * `size` is rounded to whole numbers and kept within the grid's layout
 * limits. New cells are empty. Removed cells are removed whatever they hold.
 * The selection keeps its place, except that a position in a removed cell
 * moves to the end of the nearest cell that's kept.
 *
 * Returns `undefined` if there's no grid at `grid`, or if it's already the
 * requested size after rounding and limiting.
 */
export function resizeGrid<S extends Snapshot>(
  state: S,
  grid: GridLocation,
  size: GridSize,
  config: NavigationConfig,
): S | undefined {
  const bead = strandAt(state.root, grid.path)[grid.bead];
  if (!bead) return undefined;
  const array = findArray(beadType(bead, config).layout, grid.array);
  if (array?.kind !== "grid") return undefined;
  const cells = bead.slots[grid.array] as SlotArrayItem[][];
  const within = (value: number, min: number, max: number | null) =>
    Math.max(min, max === null ? value : Math.min(value, max));
  const rows = within(Math.round(size.rows), array.minRows, array.maxRows);
  const cols = within(Math.round(size.cols), array.minCols, array.maxCols);
  if (rows === cells.length && cols === (cells[0]?.length ?? 0)) {
    return undefined;
  }
  const blank = () => fillSlots(array.template, {}) as SlotArrayItem;
  const resized = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (__, c) => cells[r]?.[c] ?? blank()),
  );
  const root = updateBead(state.root, grid.path, grid.bead, (b) => ({
    ...b,
    slots: { ...b.slots, [grid.array]: resized },
  }));
  const depth = grid.path.length;
  const map = (position: Position): Position => {
    const step = position.path[depth];
    if (
      !step ||
      step.bead !== grid.bead ||
      !("row" in step) ||
      step.array !== grid.array ||
      !samePath(position.path.slice(0, depth), grid.path)
    ) {
      return position;
    }
    if (step.row < rows && step.col < cols) return position;
    const kept = {
      ...step,
      row: Math.min(step.row, rows - 1),
      col: Math.min(step.col, cols - 1),
    };
    const path = [...grid.path, kept];
    return { path, gap: strandAt(root, path).length };
  };
  const { anchor, head } = state.selection;
  return {
    ...state,
    root,
    selection: { anchor: map(anchor), head: map(head) },
  };
}
