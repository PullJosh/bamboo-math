import type { NavigationConfig } from "./config.js";
import type { Preferences } from "./preferences.js";
import {
  beadType,
  isPresent,
  navTree,
  readingChildren,
  readingOrder,
  sameSlotIn,
  trailTo,
  findSlot,
  type NavGroup,
  type NavNode,
  type NavSlot,
} from "./nav-tree.js";
import {
  samePath,
  strandAt,
  type PathStep,
  type Position,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@bamboo-math/strands";
import {
  checkPosition,
  sameAddress,
  samePosition,
  sharedDepth,
} from "./strand-helpers.js";
import { rangeOf, sameCoverage, type Range } from "./range.js";
import type { Snapshot } from "./state.js";

/**
 * A `Selection` records what the user has selected in a math input. It stores
 * two positions: where the user began selecting (the anchor) and where the
 * selection currently reaches (the head).
 *
 * When the two are the same, nothing is selected and there's just a caret at
 * that position. If the user selects from right to left, the head comes before
 * the anchor.
 *
 * You can read it from {@link Input.state}, and change it with
 * {@link Transaction.select}. To find out which items it covers, use
 * {@link Transaction.range}, which works that out for you.
 *
 * @example
 * ```ts
 * import { createInput } from "@bamboo-math/input/dom";
 *
 * const input = createInput("#answer");
 *
 * // Select everything, from the start to the end of the main line of math.
 * input.act((tx) => {
 *   tx.select({
 *     anchor: { path: [], gap: 0 },
 *     head: { path: [], gap: tx.state.root.length },
 *   });
 * });
 * ```
 */
export interface Selection {
  /**
   * Where the selection began. It stays put while the user extends the
   * selection.
   */
  anchor: Position;
  /**
   * Where the selection currently reaches. This is the end that moves as the
   * user extends the selection.
   */
  head: Position;
}

/**
 * The user preferences that {@link moveSelection}
 * follows. One left out has its value from {@link defaultPreferences}.
 */
export type MovePreferences = Partial<
  Pick<Preferences, "arrowMovementStyle" | "upDownToEdges">
>;

/** A config together with the preferences a move follows. */
type MoveConfig = NavigationConfig & MovePreferences;

/**
 * Names a key that you can pass to {@link Transaction.move} to move the caret:
 * an arrow key, Home or End. They're named as in the browser's
 * `KeyboardEvent.key`.
 */
export type MoveKey =
  "ArrowLeft" | "ArrowRight" | "ArrowUp" | "ArrowDown" | "Home" | "End";

/**
 * Moves the selection as pressing an arrow key,
 * Home or End would, and returns the new state. With `press.shift`, it
 * extends the selection instead.
 *
 * The contents don't change. Left and Right on a selection that covers
 * something collapse it to the start or end of its range, as in a text
 * field.
 *
 * @throws If the anchor or head isn't a position in the contents, or if the
 *   move reaches a bead whose bead type isn't in `navigation.beadTypes`.
 */
export function moveSelection<S extends Snapshot>(
  state: S,
  press: { key: MoveKey; shift?: boolean },
  navigation: NavigationConfig,
  preferences: MovePreferences = {},
): S {
  const config: MoveConfig = {
    beadTypes: navigation.beadTypes,
    ...preferences,
  };
  const { root, selection } = state;
  checkPosition(root, selection.anchor);
  checkPosition(root, selection.head);
  if (press.shift) {
    const head = extend(root, selection, press.key, config);
    return { ...state, root, selection: { anchor: selection.anchor, head } };
  }
  const { key } = press;
  if (
    (key === "ArrowLeft" || key === "ArrowRight") &&
    !samePosition(selection.anchor, selection.head)
  ) {
    // Left and Right collapse a selection to the edges of its range, the way
    // they do in a text field.
    const edge = rangeEdge(root, rangeOf(root, selection, config), key);
    return { ...state, root, selection: { anchor: edge, head: edge } };
  }
  const head = moveHead(root, selection.head, key, config);
  return { ...state, root, selection: { anchor: head, head } };
}

/**
 * The start (Left) or end (Right) of a range: for a slot range, the start of
 * its first slot or the end of its last, in reading order.
 */
function rangeEdge(
  root: Strand,
  range: Range,
  key: "ArrowLeft" | "ArrowRight",
): Position {
  if (range.kind === "strand") {
    return {
      path: range.path,
      gap: key === "ArrowLeft" ? range.start : range.end,
    };
  }
  const address =
    key === "ArrowLeft" ? range.slots[0] : range.slots[range.slots.length - 1];
  const path = [...range.path, { bead: range.bead, ...address }];
  return { path, gap: key === "ArrowLeft" ? 0 : strandAt(root, path).length };
}

/**
 * Where a Shift move takes the head. Every Shift press changes what the range
 * covers, unless the move has nowhere to go (ADR 0006), and the head keeps to
 * the anchor's path (ADR 0005). While the head is in a different slot of a
 * bead from the anchor, it moves from slot to slot, Left and Right along rows
 * and Up and Down along columns, as far as it takes to change the range. Past
 * the last slot that way, Left and Right go out into the strand holding the
 * bead. Home and End go to the edge of the head's strand, or of the strand
 * holding the bead, and on to the edge of the input if that changes nothing.
 */
function extend(
  root: Strand,
  selection: Selection,
  key: MoveKey,
  config: MoveConfig,
): Position {
  const { anchor, head } = selection;
  const covered = rangeOf(root, selection, config);
  /** Whether the head at `to` would change what the range covers. */
  const changes = (to: Position) =>
    !sameCoverage(covered, rangeOf(root, { anchor, head: to }, config));
  const direction =
    key === "ArrowRight" || key === "ArrowDown" || key === "End" ? 1 : -1;
  // Where the head is in a different slot of a bead from the anchor: the
  // path to the strand holding that bead.
  const depth = sharedDepth(anchor.path, head.path);
  const parted =
    depth < anchor.path.length &&
    depth < head.path.length &&
    anchor.path[depth].bead === head.path[depth].bead;
  const outer = head.path.slice(0, depth);

  if (key === "Home" || key === "End") {
    const edge = parted
      ? { path: outer, gap: direction === 1 ? strandAt(root, outer).length : 0 }
      : moveToEdge(root, head, direction);
    return changes(edge) ? edge : moveToEdge(root, edge, direction);
  }
  if (key === "ArrowUp" || key === "ArrowDown") {
    for (let at = head; ;) {
      const next = moveVertically(root, at, direction, config, anchor);
      if (samePosition(next, at)) return head;
      if (changes(next)) return next;
      at = next;
    }
  }
  if (!parted) return moveHorizontally(root, head, direction, config, anchor);
  for (let at = head; ;) {
    const next = nextSlotAcross(root, at, depth, direction, anchor, config);
    if (!next) {
      const index = head.path[depth].bead;
      const beside = { path: outer, gap: direction === 1 ? index + 1 : index };
      if (changes(beside)) return beside;
      return moveHorizontally(root, beside, direction, config, anchor);
    }
    if (changes(next)) return next;
    at = next;
  }
}

/**
 * The slot left (direction -1) or right (1) of the one `at` is in, within
 * the bead its step at `depth` goes into: the nearest present one along the
 * rows that hold it, at its near edge, and the anchor's slot where the move
 * goes into a group that holds it. `undefined` if there's none.
 */
function nextSlotAcross(
  root: Strand,
  at: Position,
  depth: number,
  direction: 1 | -1,
  anchor: Position,
  config: MoveConfig,
): Position | undefined {
  const outer = at.path.slice(0, depth);
  const { bead: index, ...address } = at.path[depth];
  const { bead: _index, ...anchorSlot } = anchor.path[depth];
  const bead = strandAt(root, outer)[index];
  const tree = navTree(beadType(bead, config).layout, bead.slots);
  const trail = trailTo(tree, address) ?? [];
  for (let i = trail.length - 1; i >= 0; i--) {
    const { group, child } = trail[i];
    if (group.kind !== "row") continue;
    const target = nextPresent(group.children, child, direction);
    if (target) {
      const byReading = readingOrderStyle(config);
      return enter(outer, index, target, direction, byReading, anchorSlot);
    }
  }
  return undefined;
}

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

/** Where a key moves the head by the caret rules. */
function moveHead(
  root: Strand,
  head: Position,
  key: MoveKey,
  config: MoveConfig,
): Position {
  switch (key) {
    case "ArrowLeft":
      return moveHorizontally(root, head, -1, config);
    case "ArrowRight":
      return moveHorizontally(root, head, 1, config);
    case "ArrowUp":
      return moveVertically(root, head, -1, config);
    case "ArrowDown":
      return moveVertically(root, head, 1, config);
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

/**
 * Moves left (direction -1) or right (1) by the caret rules. Given an anchor,
 * a bead off its path is stepped over in one move, and a bead on it is
 * entered at the anchor's slot.
 */
function moveHorizontally(
  root: Strand,
  from: Position,
  direction: 1 | -1,
  config: MoveConfig,
  anchor?: Position,
): Position {
  const strand = strandAt(root, from.path);
  const index = direction === 1 ? from.gap : from.gap - 1;
  // The bead the move would pass, if any.
  const next = strand[index];
  if (next) {
    const tree = navTree(beadType(next, config).layout, next.slots);
    const offPath = anchor && !onPath(anchor.path, from.path, index);
    if (!isPresent(tree) || offPath) {
      return { path: from.path, gap: from.gap + direction };
    }
    const byReading = readingOrderStyle(config);
    if (!anchor) return enter(from.path, index, tree, direction, byReading);
    const { bead: _index, ...anchorSlot } = anchor.path[from.path.length];
    return enter(from.path, index, tree, direction, byReading, anchorSlot);
  }
  if (from.path.length === 0) {
    // At an edge of the input.
    return from;
  }
  return leave(root, from.path, direction, config, anchor !== undefined);
}

/**
 * Moves out past the edge of the strand at `path`. In the `"reading-order"`
 * arrow style, that's to the next present slot of the bead in reading
 * order. Otherwise, it tries each row that encloses the slot, innermost
 * first, as if moving from that row's child as a whole, and a column is left
 * at once. If nothing can take the move, it goes to the gap beside the bead.
 * A Shift move leaves the anchor's slot, so it lands at the far edge of the
 * next one (ADR 0006).
 */
function leave(
  root: Strand,
  path: readonly PathStep[],
  direction: 1 | -1,
  config: MoveConfig,
  shift = false,
): Position {
  const { outer, index, address, tree, trail } = enclosingGroups(
    root,
    path,
    config,
  );
  const toward = shift ? address : undefined;
  const beside = { path: outer, gap: direction === 1 ? index + 1 : index };
  if (readingOrderStyle(config)) {
    const slots = readingOrder(tree).filter((slot) => slot.strand);
    const at = slots.findIndex((slot) => sameAddress(slot.address, address));
    const target = slots[at + direction];
    if (!target) return beside;
    return enter(outer, index, target, direction, true, toward);
  }
  for (let i = trail.length - 1; i >= 0; i--) {
    const { group, child } = trail[i];
    if (group.kind === "col") continue;
    const target = nextPresent(group.children, child, direction);
    if (target) return enter(outer, index, target, direction, false, toward);
  }
  return beside;
}

/**
 * Moves up (direction -1) or down (1). Only columns take the move, to their
 * nearest present child above or below. Between the items of a slot array,
 * that's the same slot in the adjacent item. The move is offered to each
 * group enclosing the position's slot, innermost first, then to the groups of
 * each enclosing bead in turn. If none takes it, the position stays where it
 * is, unless the user chose `upDownToEdges`: then Up goes to the
 * start of the root strand and Down to the end.
 *
 * Within the child that takes it, the move lands at the gap whose estimated
 * horizontal position (see `geometry`) is nearest its own. It may land in a
 * strand nested in that child, through rows side by side and, from a column,
 * the child nearest the side it comes from. On a tie, the gap in the less
 * nested strand wins, then the later gap. Given an anchor, only gaps
 * that don't go into a bead off its path count, unless there are none.
 */
function moveVertically(
  root: Strand,
  from: Position,
  direction: 1 | -1,
  config: MoveConfig,
  anchor?: Position,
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
      const allowed = anchor
        ? candidates.filter(({ position }) =>
            keepsToAnchor(
              root,
              position,
              anchor,
              outer.length,
              landing,
              direction,
              config,
            ),
          )
        : candidates;
      return nearest(allowed.length > 0 ? allowed : candidates, x);
    }
  }
  if (!config.upDownToEdges) return from;
  return { path: [], gap: direction === 1 ? root.length : 0 };
}

/**
 * Whether an Up or Down move landing at `position` keeps to the anchor (ADRs
 * 0005 and 0006): it goes into no bead off the anchor's path, and in each
 * bead on it from `depth` down, `landing` first, only into a slot that
 * `verticalEntry` allows.
 */
function keepsToAnchor(
  root: Strand,
  position: Position,
  anchor: Position,
  depth: number,
  landing: NavNode,
  direction: 1 | -1,
  config: MoveConfig,
): boolean {
  const { path } = position;
  let strand = root;
  for (let i = 0; i < path.length; i++) {
    const { bead: index, ...address } = path[i];
    const outer = path.slice(0, i);
    if (!onPath(anchor.path, outer, index)) return false;
    if (i >= depth) {
      const bead = strand[index];
      const node =
        i === depth
          ? landing
          : navTree(beadType(bead, config).layout, bead.slots);
      const { bead: _index, ...toward } = anchor.path[i];
      const slots = verticalEntry(node, toward, direction);
      if (!slots.some((slot) => sameAddress(slot.address, address))) {
        return false;
      }
    }
    strand = strandAt(strand, [path[i]]);
  }
  return true;
}

/**
 * The slots that Up (direction -1) or Down (1) may land in within `node`, a
 * present part of a bead's layout, keeping to the anchor's column where
 * `node` holds the anchor's slot `toward` (ADR 0006): a row takes the child
 * holding it, or in a slot array or grid the same slot of another item, and
 * a column its child nearest the side the move comes from. Elsewhere, a row
 * takes every child and a column its child nearest that side, as plain moves
 * do.
 */
function verticalEntry(
  node: NavNode,
  toward: SlotAddress,
  direction: 1 | -1,
): NavSlot[] {
  if (node.kind === "slot") return [node];
  if (node.kind === "col") {
    const start = direction === 1 ? -1 : node.children.length;
    const edge = nextPresent(node.children, start, direction);
    return edge ? verticalEntry(edge, toward, direction) : [];
  }
  const holding =
    node.children.find((child) => findSlot(child, toward)) ??
    node.children.find((child) => {
      const same = sameSlotIn(child, toward);
      return same && isPresent(same);
    });
  if (holding) return verticalEntry(holding, toward, direction);
  return node.children.flatMap((child) =>
    verticalEntry(child, toward, direction),
  );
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
function geometry(config: MoveConfig) {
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
  config: MoveConfig,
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
 * move comes from the left (direction 1) or the right (-1). With
 * `byReading`, it lands in the first present slot in reading order, or the
 * last from the right. Given the anchor's slot `toward`, a column that holds
 * it is entered at the child holding it, keeping to the anchor's row, and a
 * slot other than the anchor's is entered at its far edge (ADR 0006).
 */
function enter(
  path: readonly PathStep[],
  index: number,
  node: NavNode,
  direction: 1 | -1,
  byReading: boolean,
  toward?: SlotAddress,
): Position {
  while (node.kind !== "slot") {
    const holding =
      toward &&
      node.kind === "col" &&
      node.children.find((child) => findSlot(child, toward));
    if (holding) {
      node = holding;
      continue;
    }
    if (byReading && !toward) {
      const slots = readingOrder(node).filter((slot) => slot.strand);
      node = (direction === 1 ? slots[0] : slots.at(-1))!;
      break;
    }
    if (byReading) {
      // Group by group, so a column holding the anchor is still found.
      const children = readingChildren(node);
      const start = direction === 1 ? -1 : children.length;
      node = nextPresent(children, start, direction)!;
      continue;
    }
    // A row is entered from the side the move comes from, and a column at
    // its first present child.
    const from = node.kind === "row" ? direction : 1;
    const start = from === 1 ? -1 : node.children.length;
    node = nextPresent(node.children, start, from)!;
  }
  // A Shift move lands at the far edge of a slot other than the anchor's,
  // where the gap doesn't change the range (ADR 0006).
  const far = toward !== undefined && !sameAddress(node.address, toward);
  return {
    path: [...path, { bead: index, ...node.address }],
    gap: (direction === 1) !== far ? 0 : node.strand!.length,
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

/** Whether Left and Right follow reading order (`arrowMovementStyle`). */
function readingOrderStyle(config: MoveConfig): boolean {
  return config.arrowMovementStyle === "reading-order";
}
