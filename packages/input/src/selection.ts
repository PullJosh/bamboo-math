import type { InputConfig } from "./config.js";
import {
  beadType,
  isPresent,
  navTree,
  sameSlotIn,
  trailTo,
  findSlot,
  type NavGroup,
  type NavNode,
} from "./nav-tree.js";
import {
  checkPosition,
  samePath,
  samePosition,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
} from "./position.js";
import { rangeOf } from "./range.js";
import type { Bead, Strand } from "./strand.js";

/**
 * What the user has selected in caret editing: an anchor, where the selection
 * began, and a head, which the user moves and where the caret is drawn. A
 * selection whose anchor and head are the same position is "just a caret".
 * Plain data.
 */
export interface Selection {
  anchor: Position;
  head: Position;
}

/** An input's contents and its selection. */
export interface InputState {
  root: Strand;
  selection: Selection;
}

/** The keys that move the selection, named as in `KeyboardEvent.key`. */
export type MoveKey =
  "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

/**
 * A press of a move key. An object so that more modifiers can be added
 * later.
 */
export interface KeyPress {
  key: MoveKey;
  /** Whether Shift is held, which extends the selection. */
  shift?: boolean;
}

/**
 * Moves the selection in response to a key press. Contents are returned
 * unchanged. Throws if the anchor or head doesn't point into the contents, or
 * if the move meets a bead whose type isn't among the given bead types.
 */
export function moveSelection(
  state: InputState,
  press: KeyPress,
  config: InputConfig,
): InputState {
  const { root, selection } = state;
  checkPosition(root, selection.anchor);
  checkPosition(root, selection.head);
  if (press.shift) {
    // The head never goes into a bead off the anchor's path (ADR 0005).
    const { anchor } = selection;
    const canEnter: CanEnter = (path, index) =>
      onPath(anchor.path, path, index);
    const head = moveHead(root, selection.head, press.key, config, canEnter);
    return { root, selection: { anchor, head } };
  }
  const { key } = press;
  if (
    (key === "ArrowLeft" || key === "ArrowRight") &&
    !samePosition(selection.anchor, selection.head)
  ) {
    // Left and Right collapse a selection to the edges of its range, the way
    // they do in a text field.
    const { path, start, end } = rangeOf(root, selection, config);
    const edge = { path, gap: key === "ArrowLeft" ? start : end };
    return { root, selection: { anchor: edge, head: edge } };
  }
  const head = moveHead(root, selection.head, key, config);
  return { root, selection: { anchor: head, head } };
}

/** Whether a move may go into the bead at `index` in the strand at `path`. */
type CanEnter = (path: readonly PathStep[], index: number) => boolean;

const anyBead: CanEnter = () => true;

/**
 * Whether `steps` passes through the bead at `index` in the strand at `path`.
 */
function onPath(
  steps: readonly PathStep[],
  path: readonly PathStep[],
  index: number,
): boolean {
  return (
    steps.length > path.length &&
    samePath(steps.slice(0, path.length), path) &&
    steps[path.length].bead === index
  );
}

/**
 * Where a key moves the head by the caret rules, going only into beads that
 * `canEnter` allows.
 */
function moveHead(
  root: Strand,
  head: Position,
  key: MoveKey,
  config: InputConfig,
  canEnter: CanEnter = anyBead,
): Position {
  switch (key) {
    case "ArrowLeft":
      return moveHorizontally(root, head, -1, config, canEnter);
    case "ArrowRight":
      return moveHorizontally(root, head, 1, config, canEnter);
    case "ArrowUp":
      return moveVertically(root, head, -1, config, canEnter);
    case "ArrowDown":
      return moveVertically(root, head, 1, config, canEnter);
    case "Home":
      return moveToEdge(root, head, -1);
    case "End":
      return moveToEdge(root, head, 1);
  }
}

/**
 * Moves to the start (direction -1) or end (1) of the position's strand. If
 * it's already there, it moves to the start or end of the root strand.
 */
function moveToEdge(root: Strand, from: Position, direction: 1 | -1): Position {
  const strand = strandAt(root, from.path);
  const edge = direction === 1 ? strand.length : 0;
  if (from.gap !== edge) return { path: from.path, gap: edge };
  return { path: [], gap: direction === 1 ? root.length : 0 };
}

function moveHorizontally(
  root: Strand,
  from: Position,
  direction: 1 | -1,
  config: InputConfig,
  canEnter: CanEnter,
): Position {
  const strand = strandAt(root, from.path);
  const index = direction === 1 ? from.gap : from.gap - 1;
  // The bead the move would pass, if any.
  const next = strand[index];
  if (next) {
    const tree = navTree(beadType(next, config).layout, next.slots);
    if (!isPresent(tree) || !canEnter(from.path, index)) {
      return { path: from.path, gap: from.gap + direction };
    }
    return enter(from.path, index, tree, direction, throughColumns(config));
  }
  if (from.path.length === 0) {
    // At an edge of the input.
    return from;
  }
  return leave(root, from.path, direction, config);
}

/**
 * Moves out past the edge of the strand at `path`, trying each group that
 * encloses its slot, innermost first, as if moving from that group as a
 * whole. If none can take the move, it goes to the gap beside the bead.
 */
function leave(
  root: Strand,
  path: readonly PathStep[],
  direction: 1 | -1,
  config: InputConfig,
): Position {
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
 * Moves up (direction -1) or down (1). Only columns take the move, to their
 * nearest present child above or below. Between the items of a slot array,
 * that's the same slot in the adjacent item. The move is offered to each
 * group enclosing the position's slot, innermost first, then to the groups of
 * each enclosing bead in turn. If none takes it, the position stays where it
 * is, unless the input author chose `upDownToEdges`: then Up goes to the
 * start of the root strand and Down to the end.
 *
 * Within the child that takes it, the move lands at the gap whose estimated
 * horizontal position (see `geometry`) is nearest its own. It may land in a
 * strand nested in that child, through rows side by side and, from a column,
 * the child nearest the side it comes from. On a tie, the gap in the less
 * nested strand wins, then the later gap. Only gaps that don't go into a bead
 * `canEnter` disallows count, unless there are none.
 */
function moveVertically(
  root: Strand,
  from: Position,
  direction: 1 | -1,
  config: InputConfig,
  canEnter: CanEnter,
): Position {
  const geo = geometry(config);
  const x = geo.positionX(root, from);
  for (let depth = from.path.length; depth > 0; depth--) {
    const path = from.path.slice(0, depth);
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
      // The move keeps to the same slot of a slot array when it's present.
      const same = sameSlotIn(target, address);
      const landing = same && isPresent(same) ? same : target;
      const placed = geo.place(tree, geo.beadX(root, outer, index));
      const candidates: Candidate[] = [];
      geo.collect(landing, placed, outer, index, direction, candidates);
      const allowed = candidates.filter(({ position }) =>
        position.path.every((step, i) =>
          canEnter(position.path.slice(0, i), step.bead),
        ),
      );
      return nearest(allowed.length > 0 ? allowed : candidates, x);
    }
  }
  if (!config.options?.upDownToEdges) return from;
  return { path: [], gap: direction === 1 ? root.length : 0 };
}

/** A gap a move could land on, with its estimated horizontal position. */
interface Candidate {
  position: Position;
  x: number;
}

const EPSILON = 1e-9;

/**
 * The candidate nearest `x`. Ties go to the less nested strand, then to the
 * candidate later in reading order.
 */
function nearest(candidates: readonly Candidate[], x: number): Position {
  let best = candidates[0];
  for (const c of candidates.slice(1)) {
    const d = Math.abs(c.x - x) - Math.abs(best.x - x);
    if (
      d < -EPSILON ||
      (d <= EPSILON && c.position.path.length <= best.position.path.length)
    ) {
      best = c;
    }
  }
  return best.position;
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

  /** The left edge of the strand at the end of a path. */
  function strandX(root: Strand, path: readonly PathStep[]): number {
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
    path: readonly PathStep[],
    index: number,
  ): number {
    return strandX(root, path) + widthBefore(strandAt(root, path), index);
  }

  function positionX(root: Strand, position: Position): number {
    const strand = strandAt(root, position.path);
    const x = strandX(root, position.path);
    return strand.length === 0
      ? x + 0.5
      : x + widthBefore(strand, position.gap);
  }

  /**
   * Gathers the gaps a move can land on in `node`, part of the bead at
   * `index` in the strand at `path`, coming from above (direction 1) or
   * below (-1). From a row, every child; from a column, the present child
   * nearest the side the move comes from.
   */
  function collect(
    node: NavNode,
    placed: Map<NavNode, number>,
    path: readonly PathStep[],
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
    path: PathStep[],
    direction: 1 | -1,
    out: Candidate[],
  ): void {
    if (strand.length === 0) {
      out.push({ position: { path, gap: 0 }, x: x + 0.5 });
      return;
    }
    let left = x;
    strand.forEach((bead, i) => {
      out.push({ position: { path, gap: i }, x: left });
      const tree = treeOf(bead);
      if (isPresent(tree)) {
        collect(tree, place(tree, left), path, i, direction, out);
      }
      left += beadWidth(bead);
    });
    out.push({ position: { path, gap: strand.length }, x: left });
  }

  return { place, beadX, positionX, collect };
}

function sum(values: readonly number[]): number {
  return values.reduce((a, b) => a + b, 0);
}

/**
 * The bead holding the slot at the end of a path, the slot's address
 * within it, and the groups of its layout that enclose that slot, outermost
 * first.
 */
function enclosingGroups(
  root: Strand,
  path: readonly PathStep[],
  config: InputConfig,
): {
  /** The path to the strand holding the bead. */
  outer: PathStep[];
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
 * Moves into a slot of the bead at `index` in the strand at `path`,
 * chosen recursively down `node`, a present part of the bead's layout. The
 * move comes from the left (direction 1) or the right (-1).
 */
function enter(
  path: readonly PathStep[],
  index: number,
  node: NavNode,
  direction: 1 | -1,
  throughColumns: boolean,
): Position {
  while (node.kind !== "slot") {
    // A row is entered from the side the move comes from. A column is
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
