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
  /**
   * Whether Up and Down that no column takes move to the start and end of
   * the root strand. Otherwise, they leave the caret where it is. Off by
   * default.
   */
  upDownToEdges?: boolean;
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
    return {
      root,
      caret: enter(caret.path, index, tree, direction, throughColumns(config)),
    };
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
  const through = throughColumns(config);
  for (let i = trail.length - 1; i >= 0; i--) {
    const { group, child } = trail[i];
    // A column is left at once unless the input author chose to move
    // through columns. Then its children are taken from top to bottom, the
    // way a row's are from left to right.
    if (group.kind === "col" && !through) continue;
    const target = nextPresent(group.children, child, direction);
    if (target) return enter(outer, index, target, direction, through);
  }
  return { path: outer, gap: direction === 1 ? index + 1 : index };
}

/**
 * Moves the caret up (direction -1) or down (1). Only columns take the move,
 * to their nearest present child above or below. Between the items of a slot
 * array, that's the same slot in the adjacent item. The move is offered to
 * each group enclosing the caret's slot, innermost first, then to the groups
 * of each enclosing bead in turn. If none takes it, the caret stays where it
 * is, unless the input author chose `upDownToEdges`: then Up goes to the
 * start of the root strand and Down to the end.
 *
 * Within the child that takes it, the caret lands at the gap whose estimated
 * horizontal position (see `geometry`) is nearest its own. It may land in a
 * strand nested in that child, through rows side by side and, from a column,
 * the child nearest the side it comes from. On a tie, the gap in the less
 * nested strand wins, then the later gap.
 */
function moveVertically(
  state: InputState,
  direction: 1 | -1,
  config: InputConfig,
): InputState {
  const { root, caret } = state;
  // Throws if the caret doesn't point into the contents.
  strandAt(root, caret.path);
  const geo = geometry(config);
  const x = geo.caretX(root, caret);
  for (let depth = caret.path.length; depth > 0; depth--) {
    const path = caret.path.slice(0, depth);
    const { outer, index, address, tree, trail } = enclosingGroups(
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
      const same = sameSlotIn(target, address);
      const landing = same && isPresent(same) ? same : target;
      const placed = geo.place(tree, geo.beadX(root, outer, index));
      const candidates: Candidate[] = [];
      geo.collect(landing, placed, outer, index, direction, candidates);
      return { root, caret: nearest(candidates, x) };
    }
  }
  if (!config.options?.upDownToEdges) return state;
  return { root, caret: { path: [], gap: direction === 1 ? root.length : 0 } };
}

/** A gap the caret could land on, with its estimated horizontal position. */
interface Candidate {
  caret: Caret;
  x: number;
}

const EPSILON = 1e-9;

/**
 * The candidate nearest `x`. Ties go to the less nested strand, then to the
 * candidate later in reading order.
 */
function nearest(candidates: readonly Candidate[], x: number): Caret {
  let best = candidates[0];
  for (const c of candidates.slice(1)) {
    const d = Math.abs(c.x - x) - Math.abs(best.x - x);
    if (
      d < -EPSILON ||
      (d <= EPSILON && c.caret.path.length <= best.caret.path.length)
    ) {
      best = c;
    }
  }
  return best.caret;
}

/**
 * Estimates where contents sit horizontally, from layouts alone (see ADR
 * 0004). A bead with no present slots is 1 wide, an empty strand is 1 wide
 * with its gap in the middle, and an absent slot is 0 wide. A strand or row
 * is as wide as its parts together and a column as its widest child, with
 * narrower children centered. A grid's columns line up, each as wide as its
 * widest cell, with cells centered in them.
 */
function geometry(config: InputConfig) {
  const treeOf = (bead: Bead) =>
    navTree(beadType(bead, config).layout, bead.slots);

  function beadWidth(bead: Bead): number {
    const tree = treeOf(bead);
    return isPresent(tree) ? width(tree) : 1;
  }

  function strandWidth(strand: Strand): number {
    return strand.length === 0 ? 1 : widthBefore(strand, strand.length);
  }

  /** The width of the first `count` beads of a strand. */
  function widthBefore(strand: Strand, count: number): number {
    let total = 0;
    for (let i = 0; i < count; i++) total += beadWidth(strand[i]);
    return total;
  }

  function width(node: NavNode): number {
    if (node.kind === "slot") return node.strand ? strandWidth(node.strand) : 0;
    if (node.grid) return sum(gridColumns(node));
    const widths = node.children.map(width);
    return node.kind === "row" ? sum(widths) : Math.max(0, ...widths);
  }

  /** The width of each column of a grid. */
  function gridColumns(grid: NavGroup): number[] {
    const columns: number[] = [];
    for (const row of grid.children as NavGroup[]) {
      row.children.forEach((cell, c) => {
        columns[c] = Math.max(columns[c] ?? 0, width(cell));
      });
    }
    return columns;
  }

  /** The left edge of every node in a tree whose left edge is at `x`. */
  function place(
    node: NavNode,
    x: number,
    placed = new Map<NavNode, number>(),
  ): Map<NavNode, number> {
    placed.set(node, x);
    if (node.kind === "slot") return placed;
    if (node.grid) {
      const columns = gridColumns(node);
      for (const row of node.children as NavGroup[]) {
        placed.set(row, x);
        let left = x;
        row.children.forEach((cell, c) => {
          place(cell, left + (columns[c] - width(cell)) / 2, placed);
          left += columns[c];
        });
      }
    } else if (node.kind === "row") {
      let left = x;
      for (const child of node.children) {
        place(child, left, placed);
        left += width(child);
      }
    } else {
      const outer = width(node);
      for (const child of node.children) {
        place(child, x + (outer - width(child)) / 2, placed);
      }
    }
    return placed;
  }

  /** The left edge of the strand at the end of a caret path. */
  function strandX(root: Strand, path: readonly CaretStep[]): number {
    let x = 0;
    let strand = root;
    for (const { bead: index, ...address } of path) {
      const bead = strand[index];
      const tree = treeOf(bead);
      const slot = findSlot(tree, address)!;
      x = place(tree, x + widthBefore(strand, index)).get(slot)!;
      strand = slot.strand!;
    }
    return x;
  }

  function beadX(
    root: Strand,
    path: readonly CaretStep[],
    index: number,
  ): number {
    return strandX(root, path) + widthBefore(strandAt(root, path), index);
  }

  function caretX(root: Strand, caret: Caret): number {
    const strand = strandAt(root, caret.path);
    const x = strandX(root, caret.path);
    return strand.length === 0 ? x + 0.5 : x + widthBefore(strand, caret.gap);
  }

  /**
   * Gathers the gaps the caret can land on in `node`, part of the bead at
   * `index` in the strand at `path`, coming from above (direction 1) or
   * below (-1). From a row, every child; from a column, the present child
   * nearest the side the caret comes from.
   */
  function collect(
    node: NavNode,
    placed: Map<NavNode, number>,
    path: readonly CaretStep[],
    index: number,
    direction: 1 | -1,
    out: Candidate[],
  ): void {
    if (node.kind === "slot") {
      if (!node.strand) return;
      const inner = [...path, { bead: index, ...node.address }];
      collectStrand(node.strand, placed.get(node)!, inner, direction, out);
    } else if (node.kind === "row") {
      for (const child of node.children) {
        collect(child, placed, path, index, direction, out);
      }
    } else {
      const start = direction === 1 ? -1 : node.children.length;
      const child = nextPresent(node.children, start, direction);
      if (child) collect(child, placed, path, index, direction, out);
    }
  }

  function collectStrand(
    strand: Strand,
    x: number,
    path: CaretStep[],
    direction: 1 | -1,
    out: Candidate[],
  ): void {
    if (strand.length === 0) {
      out.push({ caret: { path, gap: 0 }, x: x + 0.5 });
      return;
    }
    let left = x;
    strand.forEach((bead, i) => {
      out.push({ caret: { path, gap: i }, x: left });
      const tree = treeOf(bead);
      if (isPresent(tree)) {
        collect(tree, place(tree, left), path, i, direction, out);
      }
      left += beadWidth(bead);
    });
    out.push({ caret: { path, gap: strand.length }, x: left });
  }

  return { place, beadX, caretX, collect };
}

function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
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
  /** The bead's navigation tree. */
  tree: NavNode;
  trail: { group: NavGroup; child: number }[];
} {
  const outer = path.slice(0, -1);
  const { bead: index, ...address } = path[path.length - 1];
  const bead = strandAt(root, outer)[index];
  const tree = navTree(beadType(bead, config).layout, bead.slots);
  return { outer, index, address, tree, trail: trailTo(tree, address) ?? [] };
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
  throughColumns: boolean,
): Caret {
  while (node.kind !== "slot") {
    // A row is entered from the side the caret comes from. A column is
    // entered at its first present child, unless Left and Right move through
    // columns: then from the right it's entered at its last, the way a row is.
    const from = node.kind === "row" || throughColumns ? direction : 1;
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

function throughColumns(config: InputConfig): boolean {
  return config.options?.leftRightThroughColumns ?? false;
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
  /** Set on the column a grid becomes, whose children are rows of cells. */
  grid?: true;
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
        grid: true,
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

/** The slot at `address` within `node`. */
function findSlot(node: NavNode, address: SlotAddress): NavSlot | undefined {
  if (node.kind === "slot") {
    return sameAddress(node.address, address) ? node : undefined;
  }
  for (const child of node.children) {
    const slot = findSlot(child, address);
    if (slot) return slot;
  }
  return undefined;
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
