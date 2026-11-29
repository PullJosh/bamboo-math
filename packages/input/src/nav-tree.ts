import {
  type BeadType,
  type LayoutNode,
  type SlotArrayItem,
  type SlotAddress,
  type Bead,
  type Strand,
} from "@math-libraries/strands";
import { sameAddress } from "./strand-helpers.js";
/** A bead's bead type in the config. Throws if the config has none. */
export function beadType<T extends BeadType>(
  bead: Bead,
  config: { beadTypes: readonly T[] },
): T {
  const type = config.beadTypes.find((t) => t.name === bead.type);
  if (!type) throw new Error(`Unknown bead type "${bead.type}".`);
  return type;
}

/**
 * A bead's layout as navigation sees it: slot arrays are expanded into rows
 * and columns of their items, and each slot carries its address and strand.
 */
export type NavNode = NavSlot | NavGroup;

export interface NavSlot {
  kind: "slot";
  address: SlotAddress;
  /** `null` if the slot is absent. */
  strand: Strand | null;
}

export interface NavGroup {
  kind: "row" | "col";
  children: NavNode[];
  /**
   * Whether reading goes against the layout's order: a row read from the
   * right, or a column from the bottom (ADR 0014).
   */
  reversed: boolean;
  /** Set on the column a grid becomes, whose children are rows of cells. */
  grid?: true;
  /** Set on the column of a grid that is read a column at a time. */
  byColumns?: true;
}

/**
 * Builds the navigation tree of a bead's layout and slots. A `rowArray` is a
 * row of its items, a `colArray` is a column of its items, and a grid is a
 * column whose children are rows of cells.
 */
export function navTree(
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
        reversed: reversedFrom(layout.readFrom),
        children: layout.children.map((child) => navTree(child, slots, at)),
      };
    case "rowArray":
    case "colArray": {
      const { name: array, template } = layout;
      const items = slots[array] as SlotArrayItem[];
      return {
        kind: layout.kind === "rowArray" ? "row" : "col",
        reversed: reversedFrom(layout.readFrom),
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
        reversed: layout.readFrom.startsWith("bottom"),
        ...(layout.readBy === "columns" && { byColumns: true }),
        children: rows.map((cells, r) => ({
          kind: "row",
          reversed: layout.readFrom.endsWith("right"),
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

function reversedFrom(readFrom: string): boolean {
  return readFrom === "right" || readFrom === "bottom";
}

/**
 * The slots of a node in reading order, present or not: each group's
 * children from where its reading starts, and a grid read by columns a
 * column at a time. It never cuts across a group (ADR 0014).
 */
export function readingOrder(node: NavNode): NavSlot[] {
  if (node.kind === "slot") return [node];
  if (node.byColumns) {
    const rows = readingChildren(node) as NavGroup[];
    const first = rows[0];
    if (!first) return [];
    const columns = readingChildren(first).map((cell) =>
      first.children.indexOf(cell),
    );
    return columns.flatMap((c) =>
      rows.flatMap((r) => readingOrder(r.children[c]!)),
    );
  }
  return readingChildren(node).flatMap(readingOrder);
}

/** A group's children, from where its reading starts. */
export function readingChildren(group: NavGroup): NavNode[] {
  return group.reversed ? [...group.children].reverse() : group.children;
}

/** Whether a node is a present slot or contains one. */
export function isPresent(node: NavNode): boolean {
  return node.kind === "slot"
    ? node.strand !== null
    : node.children.some(isPresent);
}

/**
 * The groups enclosing the slot at `address`, outermost first, each with the
 * index of its child that leads to the slot. `null` if there's no such slot.
 */
export function trailTo(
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
export function findSlot(
  node: NavNode,
  address: SlotAddress,
): NavSlot | undefined {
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
export function sameSlotIn(
  node: NavNode,
  address: SlotAddress,
): NavSlot | undefined {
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
