import type { SlotAddress } from "./position.js";
import type { Strand } from "./strand.js";

/**
 * AI-GENERATED DESCRIPTION: A slot in a layout, as {@link slot} and
 * {@link optional} make it.
 */
export interface SlotNode<
  Name extends string = string,
  Optional extends boolean = boolean,
> {
  /** AI-GENERATED DESCRIPTION: Always `"slot"`. */
  kind: "slot";
  /**
   * AI-GENERATED DESCRIPTION: The slot's name, the key of its strand in a
   * bead's `slots`.
   */
  name: Name;
  /**
   * AI-GENERATED DESCRIPTION: Whether the slot may be absent, in which case
   * its contents are `null`.
   */
  optional: Optional;
}

/** AI-GENERATED DESCRIPTION: The side a row, or a row slot array, is read from. */
export type RowReadFrom = "left" | "right";

/** AI-GENERATED DESCRIPTION: The side a column, or a column slot array, is read from. */
export type ColReadFrom = "top" | "bottom";

/** AI-GENERATED DESCRIPTION: The corner a grid is read from. */
export type GridReadFrom =
  "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** AI-GENERATED DESCRIPTION: Whether a grid is read a row at a time or a column at a time. */
export type GridReadBy = "rows" | "columns";

// Reading order: input ADR 0014.
/**
 * AI-GENERATED DESCRIPTION: Layout children arranged left to right, as
 * {@link row} makes them.
 */
export interface RowNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> {
  /** AI-GENERATED DESCRIPTION: Always `"row"`. */
  kind: "row";
  /**
   * AI-GENERATED DESCRIPTION: The side the children are read from, as by a
   * screen reader or when moving through the slots with the keyboard.
   */
  readFrom: RowReadFrom;
  /** AI-GENERATED DESCRIPTION: The children, from left to right. */
  children: Children;
}

/**
 * AI-GENERATED DESCRIPTION: Layout children arranged top to bottom, as
 * {@link col} makes them.
 */
export interface ColNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> {
  /** AI-GENERATED DESCRIPTION: Always `"col"`. */
  kind: "col";
  /** AI-GENERATED DESCRIPTION: The side the children are read from. */
  readFrom: ColReadFrom;
  /** AI-GENERATED DESCRIPTION: The children, from top to bottom. */
  children: Children;
}

/**
 * AI-GENERATED DESCRIPTION: A slot array whose items are arranged left to
 * right, as {@link rowArray} makes it.
 */
export interface RowArrayNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  /** AI-GENERATED DESCRIPTION: Always `"rowArray"`. */
  kind: "rowArray";
  /**
   * AI-GENERATED DESCRIPTION: The array's name, the key of its items in a
   * bead's `slots`.
   */
  name: Name;
  /** AI-GENERATED DESCRIPTION: The layout of each item. */
  template: Template;
  /** AI-GENERATED DESCRIPTION: The side the items are read from. */
  readFrom: RowReadFrom;
  /** AI-GENERATED DESCRIPTION: The fewest items the array may have. */
  min: number;
  /** AI-GENERATED DESCRIPTION: The most items it may have, or `null` for no limit. */
  max: number | null;
}

/**
 * AI-GENERATED DESCRIPTION: A slot array whose items are arranged top to
 * bottom, as {@link colArray} makes it.
 */
export interface ColArrayNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  /** AI-GENERATED DESCRIPTION: Always `"colArray"`. */
  kind: "colArray";
  /**
   * AI-GENERATED DESCRIPTION: The array's name, the key of its items in a
   * bead's `slots`.
   */
  name: Name;
  /** AI-GENERATED DESCRIPTION: The layout of each item. */
  template: Template;
  /** AI-GENERATED DESCRIPTION: The side the items are read from. */
  readFrom: ColReadFrom;
  /** AI-GENERATED DESCRIPTION: The fewest items the array may have. */
  min: number;
  /** AI-GENERATED DESCRIPTION: The most items it may have, or `null` for no limit. */
  max: number | null;
}

/**
 * AI-GENERATED DESCRIPTION: A slot array whose items form a rectangle of
 * rows and columns, as {@link grid} makes it.
 */
export interface GridNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  /** AI-GENERATED DESCRIPTION: Always `"grid"`. */
  kind: "grid";
  /**
   * AI-GENERATED DESCRIPTION: The grid's name, the key of its rows of items
   * in a bead's `slots`.
   */
  name: Name;
  /** AI-GENERATED DESCRIPTION: The layout of each item. */
  template: Template;
  /** AI-GENERATED DESCRIPTION: The corner the items are read from. */
  readFrom: GridReadFrom;
  /** AI-GENERATED DESCRIPTION: Whether the items are read a row or a column at a time. */
  readBy: GridReadBy;
  /** AI-GENERATED DESCRIPTION: The fewest rows the grid may have. */
  minRows: number;
  /** AI-GENERATED DESCRIPTION: The most rows it may have, or `null` for no limit. */
  maxRows: number | null;
  /** AI-GENERATED DESCRIPTION: The fewest columns the grid may have. */
  minCols: number;
  /** AI-GENERATED DESCRIPTION: The most columns it may have, or `null` for no limit. */
  maxCols: number | null;
}

/**
 * AI-GENERATED DESCRIPTION: A bead type's layout: how its slots and slot
 * arrays are arranged into rows, columns and grids, and the order they are
 * read in. Keyboard navigation and reading aloud follow it, but it doesn't
 * say how the bead is drawn. Build one with {@link row}, {@link col},
 * {@link slot}, {@link optional}, {@link rowArray}, {@link colArray} and
 * {@link grid}.
 *
 * How a layout is arranged doesn't change the shape of the beads it
 * stores, so rearranging a bead type's layout doesn't affect beads that are
 * already stored.
 */
export type LayoutNode =
  SlotNode | RowNode | ColNode | RowArrayNode | ColArrayNode | GridNode;

/**
 * AI-GENERATED DESCRIPTION: A layout that can go inside a slot array's
 * template. It is any layout without slot arrays, since slot arrays can't
 * be nested.
 */
export type TemplateNode =
  | SlotNode
  | RowNode<readonly TemplateNode[]>
  | ColNode<readonly TemplateNode[]>;

/**
 * AI-GENERATED DESCRIPTION: The layout of each item in a slot array. It's a
 * {@link TemplateNode}, but can't be an optional slot on its own.
 */
export type ArrayTemplate =
  | SlotNode<string, false>
  | RowNode<readonly TemplateNode[]>
  | ColNode<readonly TemplateNode[]>;

/**
 * AI-GENERATED DESCRIPTION: A required slot named `name`. Every bead of the
 * type has it, though its strand may be empty.
 */
export function slot<const Name extends string>(
  name: Name,
): SlotNode<Name, false> {
  return { kind: "slot", name, optional: false };
}

/**
 * AI-GENERATED DESCRIPTION: An optional slot named `name`. A bead may leave
 * it out, and then its contents are `null`, which is different from an
 * empty strand. An optional slot can't be a slot array's whole template.
 */
export function optional<const Name extends string>(
  name: Name,
): SlotNode<Name, true> {
  return { kind: "slot", name, optional: true };
}

/** AI-GENERATED DESCRIPTION: Options for {@link row}. */
export interface RowOptions {
  /** AI-GENERATED DESCRIPTION: The side the children are read from. Defaults to `"left"`. */
  readFrom?: RowReadFrom;
}

/** AI-GENERATED DESCRIPTION: Options for {@link col}. */
export interface ColOptions {
  /** AI-GENERATED DESCRIPTION: The side the children are read from. Defaults to `"top"`. */
  readFrom?: ColReadFrom;
}

/**
 * AI-GENERATED DESCRIPTION: Arranges layout children left to right. They
 * are read from the left unless an options object, given before the
 * children, says otherwise.
 *
 * @example
 * ```ts
 * import { optional, row, slot } from "@math-libraries/strands";
 *
 * // A root's index, then its radicand.
 * const layout = row(optional("index"), slot("radicand"));
 * ```
 */
export function row<const Children extends readonly LayoutNode[]>(
  ...children: Children
): RowNode<Children>;
export function row<const Children extends readonly LayoutNode[]>(
  options: RowOptions,
  ...children: Children
): RowNode<Children>;
export function row(...args: unknown[]): RowNode {
  const [options, children] = splitOptions<RowOptions>(args);
  return { kind: "row", readFrom: options.readFrom ?? "left", children };
}

/**
 * AI-GENERATED DESCRIPTION: Arranges layout children top to bottom. They
 * are read from the top unless an options object, given before the
 * children, says otherwise.
 *
 * @example
 * ```ts
 * import { col, optional } from "@math-libraries/strands";
 *
 * // Limits above and below a big operator, read lower limit first.
 * const layout = col({ readFrom: "bottom" }, optional("upper"), optional("lower"));
 * ```
 */
export function col<const Children extends readonly LayoutNode[]>(
  ...children: Children
): ColNode<Children>;
export function col<const Children extends readonly LayoutNode[]>(
  options: ColOptions,
  ...children: Children
): ColNode<Children>;
export function col(...args: unknown[]): ColNode {
  const [options, children] = splitOptions<ColOptions>(args);
  return { kind: "col", readFrom: options.readFrom ?? "top", children };
}

/** Options given before a group's children: an object that isn't a node. */
function splitOptions<O>(args: unknown[]): [O, LayoutNode[]] {
  const [first, ...rest] = args;
  if (typeof first === "object" && first !== null && !("kind" in first)) {
    return [first as O, rest as LayoutNode[]];
  }
  return [{} as O, args as LayoutNode[]];
}

/**
 * AI-GENERATED DESCRIPTION: How many items a {@link rowArray} or
 * {@link colArray} may have.
 */
export interface ArrayLimits {
  /**
   * AI-GENERATED DESCRIPTION: The fewest items. A new bead starts with this
   * many. Defaults to 1.
   */
  min?: number;
  /** AI-GENERATED DESCRIPTION: The most items. No limit when left out. */
  max?: number;
}

/** AI-GENERATED DESCRIPTION: Options for {@link rowArray}. */
export interface RowArrayOptions extends ArrayLimits {
  /** AI-GENERATED DESCRIPTION: The side the items are read from. Defaults to `"left"`. */
  readFrom?: RowReadFrom;
}

/** AI-GENERATED DESCRIPTION: Options for {@link colArray}. */
export interface ColArrayOptions extends ArrayLimits {
  /** AI-GENERATED DESCRIPTION: The side the items are read from. Defaults to `"top"`. */
  readFrom?: ColReadFrom;
}

/** AI-GENERATED DESCRIPTION: How many rows and columns a {@link grid} may have. */
export interface GridLimits {
  /**
   * AI-GENERATED DESCRIPTION: The fewest rows. A new bead starts with this
   * many. Defaults to 1.
   */
  minRows?: number;
  /** AI-GENERATED DESCRIPTION: The most rows. No limit when left out. */
  maxRows?: number;
  /**
   * AI-GENERATED DESCRIPTION: The fewest columns. A new bead starts with
   * this many. Defaults to 1.
   */
  minCols?: number;
  /** AI-GENERATED DESCRIPTION: The most columns. No limit when left out. */
  maxCols?: number;
}

/** AI-GENERATED DESCRIPTION: Options for {@link grid}. */
export interface GridOptions extends GridLimits {
  /** AI-GENERATED DESCRIPTION: The corner the items are read from. Defaults to `"top-left"`. */
  readFrom?: GridReadFrom;
  /**
   * AI-GENERATED DESCRIPTION: Whether the items are read a row or a column
   * at a time. Defaults to `"rows"`.
   */
  readBy?: GridReadBy;
}

/**
 * AI-GENERATED DESCRIPTION: A slot array named `name` whose items are
 * arranged left to right, each laid out by `template`. The number of items
 * is part of each bead's contents, between `min` and `max`.
 *
 * @example
 * ```ts
 * import { rowArray, slot } from "@math-libraries/strands";
 *
 * // A list of two to five entries side by side.
 * const layout = rowArray("entries", slot("entry"), { min: 2, max: 5 });
 * ```
 */
export function rowArray<
  const Name extends string,
  const Template extends ArrayTemplate,
>(
  name: Name,
  template: Template,
  options: RowArrayOptions = {},
): RowArrayNode<Name, Template> {
  return {
    kind: "rowArray",
    name,
    template,
    readFrom: options.readFrom ?? "left",
    min: options.min ?? 1,
    max: options.max ?? null,
  };
}

/**
 * AI-GENERATED DESCRIPTION: A slot array named `name` whose items are
 * arranged top to bottom, each laid out by `template`. The number of items
 * is part of each bead's contents, between `min` and `max`.
 *
 * @example
 * ```ts
 * import { colArray, row, slot } from "@math-libraries/strands";
 *
 * // The cases of a piecewise function, each a value and a condition.
 * const layout = colArray("cases", row(slot("value"), slot("condition")));
 * ```
 */
export function colArray<
  const Name extends string,
  const Template extends ArrayTemplate,
>(
  name: Name,
  template: Template,
  options: ColArrayOptions = {},
): ColArrayNode<Name, Template> {
  return {
    kind: "colArray",
    name,
    template,
    readFrom: options.readFrom ?? "top",
    min: options.min ?? 1,
    max: options.max ?? null,
  };
}

/**
 * AI-GENERATED DESCRIPTION: A slot array named `name` whose items form a
 * rectangle of rows and columns, each laid out by `template`. The number of
 * rows and columns is part of each bead's contents. In a bead, the grid's
 * items are stored as an array of rows.
 *
 * @example
 * ```ts
 * import { grid, slot } from "@math-libraries/strands";
 *
 * const layout = grid("cells", slot("entry"), { maxRows: 10, maxCols: 10 });
 * ```
 */
export function grid<
  const Name extends string,
  const Template extends ArrayTemplate,
>(
  name: Name,
  template: Template,
  options: GridOptions = {},
): GridNode<Name, Template> {
  return {
    kind: "grid",
    name,
    template,
    readFrom: options.readFrom ?? "top-left",
    readBy: options.readBy ?? "rows",
    minRows: options.minRows ?? 1,
    maxRows: options.maxRows ?? null,
    minCols: options.minCols ?? 1,
    maxCols: options.maxCols ?? null,
  };
}

/**
 * Throws if the layout reuses a name, has a slot that isn't named by a
 * string, puts `optional` directly in a slot array, nests slot arrays, or
 * says to read a group from a side it doesn't have.
 */
export function validateLayout(layout: LayoutNode): void {
  visit(layout, new Set(), false, false);
}

const groupKinds = new Set(["row", "col"]);
const arrayKinds = new Set(["rowArray", "colArray", "grid"]);

/** Where each kind of group can be read from. */
const readFroms: Record<string, readonly string[]> = {
  row: ["left", "right"],
  rowArray: ["left", "right"],
  col: ["top", "bottom"],
  colArray: ["top", "bottom"],
  grid: ["top-left", "top-right", "bottom-left", "bottom-right"],
};

function checkReadingOrder(node: Exclude<LayoutNode, SlotNode>): void {
  const allowed = readFroms[node.kind]!;
  if (!allowed.includes(node.readFrom)) {
    const sides = allowed.map((side) => `"${side}"`).join(" or ");
    throw new Error(
      `A ${node.kind} reads from ${sides}, not ${JSON.stringify(node.readFrom)}.`,
    );
  }
  if (node.kind === "grid" && !["rows", "columns"].includes(node.readBy)) {
    throw new Error(
      `A grid reads by "rows" or "columns", not ${JSON.stringify(node.readBy)}.`,
    );
  }
}

function visit(
  node: unknown,
  names: Set<string>,
  inTemplate: boolean,
  isTemplateRoot: boolean,
): void {
  if (typeof node !== "object" || node === null || !("kind" in node)) {
    throw new Error(
      `Expected a layout node, got ${JSON.stringify(node)}. Use slot(name) for a slot.`,
    );
  }
  const n = node as LayoutNode;
  if (n.kind === "slot") {
    if (typeof n.name !== "string") {
      throw new Error(
        `${n.optional ? "optional" : "slot"}() takes a single slot name.`,
      );
    }
    if (n.optional && isTemplateRoot) {
      throw new Error(
        `optional("${n.name}") can't be the direct child of a slot array.`,
      );
    }
    claim(names, n.name);
  } else if (groupKinds.has(n.kind)) {
    checkReadingOrder(n as RowNode | ColNode);
    for (const child of (n as RowNode | ColNode).children) {
      visit(child, names, inTemplate, false);
    }
  } else if (arrayKinds.has(n.kind)) {
    const array = n as RowArrayNode | ColArrayNode | GridNode;
    if (inTemplate) {
      throw new Error(
        `Slot array "${array.name}" can't be inside another slot array's template.`,
      );
    }
    checkReadingOrder(array);
    claim(names, array.name);
    visit(array.template, new Set(), true, true);
  } else {
    throw new Error(`Unknown layout node kind "${String(n.kind)}".`);
  }
}

function claim(names: Set<string>, name: string): void {
  if (names.has(name)) {
    throw new Error(`The name "${name}" is used more than once in a layout.`);
  }
  names.add(name);
}

/**
 * AI-GENERATED DESCRIPTION: One item of a slot array: the strand in each of
 * the template's slots, keyed by slot name.
 */
export type SlotArrayItem = Record<string, Strand | null>;

/**
 * AI-GENERATED DESCRIPTION: What a bead's `slots` holds under one name: a
 * strand for a slot, `null` for an absent optional slot, an array of items
 * for a row or column slot array, or an array of rows of items for a grid.
 */
export type SlotContents = Strand | null | SlotArrayItem[] | SlotArrayItem[][];

/** Stands in for the slots of a layout whose shape isn't known statically. */
type WideEntry = { name: string; value: SlotContents };

type Entries<L> =
  L extends SlotNode<infer Name, infer Optional>
    ? { name: Name; value: Optional extends true ? Strand | null : Strand }
    : L extends RowNode<infer Children> | ColNode<infer Children>
      ? number extends Children["length"]
        ? WideEntry
        : Entries<Children[number]>
      : L extends
            | RowArrayNode<infer Name, infer Template>
            | ColArrayNode<infer Name, infer Template>
        ? { name: Name; value: Item<Template>[] }
        : L extends GridNode<infer Name, infer Template>
          ? { name: Name; value: Item<Template>[][] }
          : never;

type Item<Template> = SlotsOf<Template>;

/** AI-GENERATED DESCRIPTION: The type of a bead's `slots` for a bead type with layout `L`. */
export type SlotsOf<L> = {
  [E in Entries<L> as E["name"]]: E["value"];
};

type InputEntries<L> =
  L extends SlotNode<infer Name, infer Optional>
    ? { name: Name; value: Optional extends true ? Strand | null : Strand }
    : L extends RowNode<infer Children> | ColNode<infer Children>
      ? number extends Children["length"]
        ? WideEntry
        : InputEntries<Children[number]>
      : L extends
            | RowArrayNode<infer Name, infer Template>
            | ColArrayNode<infer Name, infer Template>
        ? { name: Name; value: Partial<Item<Template>>[] }
        : L extends GridNode<infer Name, infer Template>
          ? { name: Name; value: Partial<Item<Template>>[][] }
          : never;

/**
 * AI-GENERATED DESCRIPTION: The type of the `slots` argument to
 * {@link bead} for a layout `L`, in which every slot and item field is
 * optional.
 */
export type SlotsInputOf<L> = [InputEntries<L>] extends [never]
  ? Record<string, never>
  : { [E in InputEntries<L> as E["name"]]?: E["value"] };

type GivenSlots = Record<string, unknown>;

/**
 * AI-GENERATED DESCRIPTION: Returns a complete `slots` object for a bead
 * with the given layout, filling in what `given` leaves out. A missing
 * required slot gets an empty strand, a missing optional slot gets `null`,
 * and a missing slot array gets its minimum number of items. A slot array
 * that `given` includes keeps exactly the items given, each filled in the
 * same way. {@link bead} calls this for you.
 */
export function fillSlots(
  layout: LayoutNode,
  given: GivenSlots,
): Record<string, SlotContents> {
  const filled: Record<string, SlotContents> = {};
  fill(layout, given, filled);
  return filled;
}

function fill(
  node: LayoutNode,
  given: GivenSlots,
  filled: Record<string, unknown>,
): void {
  switch (node.kind) {
    case "slot":
      filled[node.name] = given[node.name] ?? (node.optional ? null : []);
      break;
    case "row":
    case "col":
      for (const child of node.children) fill(child, given, filled);
      break;
    case "rowArray":
    case "colArray": {
      const items = given[node.name] as GivenSlots[] | undefined;
      filled[node.name] = items
        ? items.map((item) => fillSlots(node.template, item))
        : times(node.min, () => fillSlots(node.template, {}));
      break;
    }
    case "grid": {
      const rows = given[node.name] as GivenSlots[][] | undefined;
      filled[node.name] = rows
        ? rows.map((r) => r.map((item) => fillSlots(node.template, item)))
        : times(node.minRows, () =>
            times(node.minCols, () => fillSlots(node.template, {})),
          );
      break;
    }
  }
}

function times<T>(count: number, make: () => T): T[] {
  return Array.from({ length: count }, make);
}

/**
 * AI-GENERATED DESCRIPTION: The slot in a layout that a slot address
 * names, or `undefined` when there's no such slot. For an address in a slot
 * array, this is the slot in the array's template; the item index isn't
 * checked.
 */
export function findSlotNode(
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

/**
 * AI-GENERATED DESCRIPTION: The slot array named `name` in a layout, or
 * `undefined` when there isn't one.
 */
export function findArray(
  node: LayoutNode,
  name: string,
): RowArrayNode | ColArrayNode | GridNode | undefined {
  switch (node.kind) {
    case "slot":
      return undefined;
    case "row":
    case "col":
      for (const child of node.children) {
        const found = findArray(child, name);
        if (found) return found;
      }
      return undefined;
    default:
      return node.name === name ? node : undefined;
  }
}

/**
 * AI-GENERATED DESCRIPTION: The {@link SlotAddress} of every slot that a
 * bead with layout `L` can have, as a union. A serializer's `write` takes
 * one, so a slot name that isn't in the layout is a type error.
 */
export type SlotAddressOf<L> =
  L extends SlotNode<infer Name>
    ? { slot: Name }
    : L extends RowNode<infer Children> | ColNode<infer Children>
      ? number extends Children["length"]
        ? SlotAddress
        : SlotAddressOf<Children[number]>
      : L extends RowArrayNode<infer Name, infer Template>
        ? { array: Name; item: number; slot: SlotNameOf<Template> }
        : L extends ColArrayNode<infer Name, infer Template>
          ? { array: Name; item: number; slot: SlotNameOf<Template> }
          : L extends GridNode<infer Name, infer Template>
            ? {
                array: Name;
                row: number;
                col: number;
                slot: SlotNameOf<Template>;
              }
            : never;

type SlotNameOf<L> =
  SlotAddressOf<L> extends { slot: infer Name } ? Name : never;

/**
 * AI-GENERATED DESCRIPTION: The names of a layout's slots, as a union,
 * including the slots in slot arrays' templates.
 */
export type SlotNamesOf<L> = Extract<SlotNameOf<L>, string>;

/** AI-GENERATED DESCRIPTION: The names of a layout's slot arrays, as a union. */
export type ArrayNamesOf<L> =
  SlotAddressOf<L> extends infer A
    ? A extends { array: infer Name }
      ? Name
      : never
    : never;
