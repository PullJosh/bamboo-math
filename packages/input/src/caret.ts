import type { BeadType } from "./bead-type.js";
import type { LayoutNode, SlotArrayItem } from "./layout.js";
import type { Bead, Strand } from "./strand.js";

/**
 * One step of a caret's path: a bead's index in its strand and one of its
 * slots. A slot in a slot array is named by the array, the item (its row and
 * column in a grid) and the slot's name within the template.
 */
export type CaretStep =
  | { bead: number; slot: string }
  | { bead: number; array: string; item: number; slot: string }
  | { bead: number; array: string; row: number; col: number; slot: string };

/**
 * The position where the user is editing in caret editing. Plain data: a path
 * from the root strand to the caret's strand, and a gap in that strand, from
 * 0 (before the first bead) to the strand's length (after the last).
 */
export interface Caret {
  path: CaretStep[];
  gap: number;
}

/** An input's contents and its caret. */
export interface InputState {
  root: Strand;
  caret: Caret;
}

/** The keys that move the caret, named as in `KeyboardEvent.key`. */
export type CaretKey =
  "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

/**
 * Editing options chosen by the input author. They apply to every bead type
 * in the input.
 */
export interface InputOptions {
  /**
   * Whether Left and Right move through the children of columns: Right past
   * the end of a child moves to the next present child below, and Left past
   * the start to the next present child above. Otherwise, Left and Right past
   * either edge of a column's child leave the column. Off by default.
   */
  leftRightThroughColumns?: boolean;
}

export interface InputConfig {
  /** The input's bead types. Beads refer to them by name. */
  beadTypes: readonly BeadType[];
  options?: InputOptions;
}

/**
 * Moves the caret in response to a key. Contents are returned unchanged.
 * Throws if the caret doesn't point into the contents, or if it meets a bead
 * whose type isn't among the given bead types.
 */
export function moveCaret(
  state: InputState,
  key: CaretKey,
  config: InputConfig,
): InputState {
  switch (key) {
    case "ArrowLeft":
      return moveHorizontally(state, -1, config);
    case "ArrowRight":
      return moveHorizontally(state, 1, config);
    case "ArrowUp":
      return moveVertically(state, -1, config);
    case "ArrowDown":
      return moveVertically(state, 1, config);
    case "Home":
      return moveToEdge(state, -1);
    case "End":
      return moveToEdge(state, 1);
  }
}

/**
 * Moves the caret to the start (direction -1) or end (1) of its strand. If
 * it's already there, it moves to the start or end of the root strand.
 */
function moveToEdge(state: InputState, direction: 1 | -1): InputState {
  const { root, caret } = state;
  const strand = strandAt(root, caret.path);
  const edge = direction === 1 ? strand.length : 0;
  if (caret.gap !== edge) {
    return { root, caret: { path: caret.path, gap: edge } };
  }
  return { root, caret: { path: [], gap: direction === 1 ? root.length : 0 } };
}

function moveHorizontally(
  state: InputState,
  direction: 1 | -1,
  config: InputConfig,
): InputState {
  const { root, caret } = state;
  const strand = strandAt(root, caret.path);
  const index = direction === 1 ? caret.gap : caret.gap - 1;
  // The bead the caret would move past, if any.
  const next = strand[index];
  if (next) {
    const tree = navTree(beadType(next, config).layout, next.slots);
    if (!isPresent(tree)) {
      return { root, caret: { path: caret.path, gap: caret.gap + direction } };
    }
    return { root, caret: enter(caret.path, index, tree, direction) };
  }
  if (caret.path.length === 0) {
    // At an edge of the input.
    return state;
  }
  return { root, caret: leave(root, caret.path, direction, config) };
}

/**
 * Moves the caret out past the edge of its strand, trying each group that
 * encloses the slot, innermost first, as if moving from that group as a
 * whole. If none can take the caret, it goes to the gap beside the bead.
 */
function leave(
  root: Strand,
  path: readonly CaretStep[],
  direction: 1 | -1,
  config: InputConfig,
): Caret {
  const { outer, index, trail } = enclosingGroups(root, path, config);
  const throughColumns = config.options?.leftRightThroughColumns ?? false;
  for (let i = trail.length - 1; i >= 0; i--) {
    const { group, child } = trail[i];
    // A column is left at once unless the input author chose to move
    // through columns. Then its children are taken from top to bottom, the
    // way a row's are from left to right.
    if (group.kind === "col" && !throughColumns) continue;
    const target = nextPresent(group.children, child, direction);
    if (target) return enter(outer, index, target, direction);
  }
  return { path: outer, gap: direction === 1 ? index + 1 : index };
}

/**
 * Moves the caret up (direction -1) or down (1). Only columns take the move,
 * to their nearest present child above or below. Between the items of a slot
 * array, that's the same slot in the adjacent item. The move is offered to
 * each group enclosing the caret's slot, innermost first, then to the groups
 * of each enclosing bead in turn. If none takes it, Up goes to the start of
 * the root strand and Down to the end.
 */
function moveVertically(
  state: InputState,
  direction: 1 | -1,
  config: InputConfig,
): InputState {
  const { root, caret } = state;
  // Throws if the caret doesn't point into the contents.
  strandAt(root, caret.path);
  for (let depth = caret.path.length; depth > 0; depth--) {
    const path = caret.path.slice(0, depth);
    const { outer, index, address, trail } = enclosingGroups(
      root,
      path,
      config,
    );
    for (let i = trail.length - 1; i >= 0; i--) {
      const { group, child } = trail[i];
      if (group.kind !== "col") continue;
      const target = nextPresent(group.children, child, direction);
      if (!target) continue;
      // The caret keeps to the same slot of a slot array when it's present.
      // Otherwise it lands at the end of the target, so a group is entered
      // as if from the right.
      const same = sameSlotIn(target, address);
      const landing = same && isPresent(same) ? same : target;
      return { root, caret: enter(outer, index, landing, -1) };
    }
  }
  return { root, caret: { path: [], gap: direction === 1 ? root.length : 0 } };
}

/**
 * The bead holding the slot at the end of a caret path, the slot's address
 * within it, and the groups of its layout that enclose that slot, outermost
 * first.
 */
function enclosingGroups(
  root: Strand,
  path: readonly CaretStep[],
  config: InputConfig,
): {
  /** The path to the strand holding the bead. */
  outer: CaretStep[];
  /** The bead's index in that strand. */
  index: number;
  address: SlotAddress;
  trail: { group: NavGroup; child: number }[];
} {
  const outer = path.slice(0, -1);
  const { bead: index, ...address } = path[path.length - 1];
  const bead = strandAt(root, outer)[index];
  const tree = navTree(beadType(bead, config).layout, bead.slots);
  return { outer, index, address, trail: trailTo(tree, address) ?? [] };
}

/**
 * Puts the caret into a slot of the bead at `index` in the strand at `path`,
 * chosen recursively down `node`, a present part of the bead's layout. The
 * caret comes from the left (direction 1) or the right (-1).
 */
function enter(
  path: readonly CaretStep[],
  index: number,
  node: NavNode,
  direction: 1 | -1,
): Caret {
  while (node.kind !== "slot") {
    // A row is entered from the side the caret comes from, and a column
    // always at its first present child.
    const from = node.kind === "row" ? direction : 1;
    const start = from === 1 ? -1 : node.children.length;
    node = nextPresent(node.children, start, from)!;
  }
  return {
    path: [...path, { bead: index, ...node.address }],
    gap: direction === 1 ? 0 : node.strand!.length,
  };
}

/** The first present node after index `from` in the given direction. */
function nextPresent(
  nodes: readonly NavNode[],
  from: number,
  direction: 1 | -1,
): NavNode | undefined {
  for (let i = from + direction; i >= 0 && i < nodes.length; i += direction) {
    if (isPresent(nodes[i])) return nodes[i];
  }
  return undefined;
}

function beadType(bead: Bead, config: InputConfig): BeadType {
  const type = config.beadTypes.find((t) => t.name === bead.type);
  if (!type) throw new Error(`Unknown bead type "${bead.type}".`);
  return type;
}

/** The strand a caret path leads to. */
function strandAt(root: Strand, path: readonly CaretStep[]): Strand {
  let strand = root;
  for (const step of path) {
    const bead = strand[step.bead];
    if (!bead) {
      throw new Error(`The caret's path has no bead at index ${step.bead}.`);
    }
    const inner = slotStrand(bead, step);
    if (!inner) {
      throw new Error(`The caret's path leads to a missing slot.`);
    }
    strand = inner;
  }
  return strand;
}

function slotStrand(bead: Bead, step: CaretStep): Strand | null | undefined {
  if (!("array" in step)) return bead.slots[step.slot] as Strand | null;
  const items = bead.slots[step.array] as
    SlotArrayItem[] | SlotArrayItem[][] | undefined;
  const item =
    "item" in step
      ? (items as SlotArrayItem[] | undefined)?.[step.item]
      : (items as SlotArrayItem[][] | undefined)?.[step.row]?.[step.col];
  return item?.[step.slot];
}

/** Where a slot is within its bead: a caret step without the bead's index. */
type SlotAddress =
  | { slot: string }
  | { array: string; item: number; slot: string }
  | { array: string; row: number; col: number; slot: string };

/**
 * A bead's layout as navigation sees it: slot arrays are expanded into rows
 * and columns of their items, and each slot carries its address and strand.
 */
type NavNode = NavSlot | NavGroup;

interface NavSlot {
  kind: "slot";
  address: SlotAddress;
  /** `null` if the slot is absent. */
  strand: Strand | null;
}

interface NavGroup {
  kind: "row" | "col";
  children: NavNode[];
}

/**
 * Builds the navigation tree of a bead's layout and slots. A `rowArray` is a
 * row of its items, a `colArray` is a column of its items, and a grid is a
 * column whose children are rows of cells.
 */
function navTree(
  layout: LayoutNode,
  slots: Record<string, unknown>,
  at: (slot: string) => SlotAddress = (slot) => ({ slot }),
): NavNode {
  switch (layout.kind) {
    case "slot": {
      const strand = (slots[layout.name] as Strand | null | undefined) ?? null;
      return { kind: "slot", address: at(layout.name), strand };
    }
    case "row":
    case "col":
      return {
        kind: layout.kind,
        children: layout.children.map((child) => navTree(child, slots, at)),
      };
    case "rowArray":
    case "colArray": {
      const { name: array, template } = layout;
      const items = slots[array] as SlotArrayItem[];
      return {
        kind: layout.kind === "rowArray" ? "row" : "col",
        children: items.map((item, i) =>
          navTree(template, item, (slot) => ({ array, item: i, slot })),
        ),
      };
    }
    case "grid": {
      const { name: array, template } = layout;
      const rows = slots[array] as SlotArrayItem[][];
      return {
        kind: "col",
        children: rows.map((cells, r) => ({
          kind: "row",
          children: cells.map((item, c) =>
            navTree(template, item, (slot) => ({
              array,
              row: r,
              col: c,
              slot,
            })),
          ),
        })),
      };
    }
  }
}

/** Whether a node is a present slot or contains one. */
function isPresent(node: NavNode): boolean {
  return node.kind === "slot"
    ? node.strand !== null
    : node.children.some(isPresent);
}

/**
 * The groups enclosing the slot at `address`, outermost first, each with the
 * index of its child that leads to the slot. `null` if there's no such slot.
 */
function trailTo(
  node: NavNode,
  address: SlotAddress,
): { group: NavGroup; child: number }[] | null {
  if (node.kind === "slot") {
    return sameAddress(node.address, address) ? [] : null;
  }
  for (const [child, inner] of node.children.entries()) {
    const trail = trailTo(inner, address);
    if (trail) return [{ group: node, child }, ...trail];
  }
  return null;
}

/**
 * The slot within `node` that's the same slot as `address` in another item of
 * its slot array: the same template slot, and in a grid the same column.
 * `undefined` if `address` isn't in a slot array or `node` has no such slot.
 */
function sameSlotIn(node: NavNode, address: SlotAddress): NavSlot | undefined {
  if (!("array" in address)) return undefined;
  if (node.kind === "slot") {
    const same = sameAddress(withoutItem(node.address), withoutItem(address));
    return same ? node : undefined;
  }
  for (const child of node.children) {
    const slot = sameSlotIn(child, address);
    if (slot) return slot;
  }
  return undefined;
}

/** A slot's address without the item, or the row of a grid, it's in. */
function withoutItem(address: SlotAddress): object {
  const {
    item: _item,
    row: _row,
    ...rest
  } = address as SlotAddress & {
    item?: number;
    row?: number;
  };
  return rest;
}

function sameAddress(a: object, b: object): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(
    (key) =>
      (a as Record<string, unknown>)[key] ===
      (b as Record<string, unknown>)[key],
  );
}
