import type { SlotAddress } from "./position.js";
import type { Strand } from "./strand.js";

/**
 * A `SlotNode` is what {@link slot} and {@link optional} return: one place in a
 * bead that holds more math, such as a fraction's numerator. You pass it
 * straight into a layout function such as {@link row}, and only need this type
 * if you write code that inspects layouts.
 *
 * @typeParam Name The slot's name, as a literal type such as `"numerator"`.
 * @typeParam Optional `true` for a slot from `optional`, `false` for one from
 *   `slot`.
 */
export interface SlotNode<
  Name extends string = string,
  Optional extends boolean = boolean,
> {
  /**
   * Always `"slot"`, which tells it apart from the other kinds of
   * {@link LayoutNode}.
   */
  kind: "slot";
  /**
   * The slot's name. A bead's `slots` object holds the slot's math under this
   * key.
   */
  name: Name;
  /**
   * Whether a bead can go without the slot. When it does, the slot's contents
   * are `null`.
   */
  optional: Optional;
}

/**
 * `"left"` starts with the leftmost and goes right. `"right"` starts with the
 * rightmost and goes left.
 */
export type RowReadFrom = "left" | "right";

/**
 * `"top"` starts at the top and goes down. `"bottom"` starts at the bottom and
 * goes up.
 */
export type ColReadFrom = "top" | "bottom";

/**
 * The first word says whether reading starts with the top or the bottom row,
 * and the second whether it starts from the left or the right.
 */
export type GridReadFrom =
  "top-left" | "top-right" | "bottom-left" | "bottom-right";

/**
 * `"rows"` finishes a row before going to the next. `"columns"` finishes a
 * column before going to the next.
 */
export type GridReadBy = "rows" | "columns";

// Reading order: input ADR 0014.
/**
 * A `RowNode` is what {@link row} returns: parts of a bead arranged side by
 * side, such as a root's index and the math under the root sign. You use it as
 * a bead type's layout or inside another layout. You only need this type if you
 * write code that inspects layouts.
 *
 * @typeParam Children The types of the parts, as a tuple in order from left to
 *   right.
 */
export interface RowNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> {
  /**
   * Always `"row"`, which tells it apart from the other kinds of
   * {@link LayoutNode}.
   */
  kind: "row";
  /**
   * Which side comes first when a screen reader reads the parts, or when
   * someone moves through them with the keyboard.
   */
  readFrom: RowReadFrom;
  /** The parts, in order from left to right. */
  children: Children;
}

/**
 * A `ColNode` is what {@link col} returns: parts of a bead stacked in a column,
 * such as a fraction's numerator above its denominator. You use it as a bead
 * type's layout or inside another layout. You only need this type if you write
 * code that inspects layouts.
 *
 * @typeParam Children The types of the parts, as a tuple in order from top to
 *   bottom.
 */
export interface ColNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> {
  /**
   * Always `"col"`, which tells it apart from the other kinds of
   * {@link LayoutNode}.
   */
  kind: "col";
  /**
   * Which end comes first when a screen reader reads the parts, or when someone
   * moves through them with the keyboard.
   */
  readFrom: ColReadFrom;
  /** The parts, in order from top to bottom. */
  children: Children;
}

/**
 * A `RowArrayNode` is what {@link rowArray} returns: a group of slots that
 * repeats from left to right, as many times as each bead needs. You use it as a
 * bead type's layout or inside another layout. You only need this type if you
 * write code that inspects layouts.
 *
 * @typeParam Name The group's name, as a literal type.
 * @typeParam Template The type of the layout that each item has.
 */
export interface RowArrayNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  /**
   * Always `"rowArray"`, which tells it apart from the other kinds of
   * {@link LayoutNode}.
   */
  kind: "rowArray";
  /**
   * The group's name. A bead's `slots` object holds the array of items under
   * this key.
   */
  name: Name;
  /** The layout that every item has. */
  template: Template;
  /**
   * Which side comes first when the items are read aloud or moved through with
   * the keyboard.
   */
  readFrom: RowReadFrom;
  /** The fewest items a bead can have. */
  min: number;
  /** The most items a bead can have, or `null` for no limit. */
  max: number | null;
}

/**
 * A `ColArrayNode` is what {@link colArray} returns: a group of slots that
 * repeats from top to bottom, such as the equations of a system. You use it as
 * a bead type's layout or inside another layout. You only need this type if you
 * write code that inspects layouts.
 *
 * @typeParam Name The group's name, as a literal type such as `"equations"`.
 * @typeParam Template The type of the layout that each item has.
 */
export interface ColArrayNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  /**
   * Always `"colArray"`, which tells it apart from the other kinds of
   * {@link LayoutNode}.
   */
  kind: "colArray";
  /**
   * The group's name. A bead's `slots` object holds the array of items under
   * this key.
   */
  name: Name;
  /** The layout that every item has. */
  template: Template;
  /**
   * Which end comes first when the items are read aloud or moved through with
   * the keyboard.
   */
  readFrom: ColReadFrom;
  /** The fewest items a bead can have. */
  min: number;
  /** The most items a bead can have, or `null` for no limit. */
  max: number | null;
}

/**
 * A `GridNode` is what {@link grid} returns: a group of slots that repeats in
 * rows and columns, such as the cells of a matrix. You use it as a bead type's
 * layout or inside another layout. You only need this type if you write code
 * that inspects layouts.
 *
 * @typeParam Name The grid's name, as a literal type such as `"cells"`.
 * @typeParam Template The type of the layout that each cell has.
 */
export interface GridNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  /**
   * Always `"grid"`, which tells it apart from the other kinds of
   * {@link LayoutNode}.
   */
  kind: "grid";
  /**
   * The grid's name. A bead's `slots` object holds the grid's rows under this
   * key.
   */
  name: Name;
  /** The layout that every cell has. */
  template: Template;
  /**
   * Which corner comes first when the cells are read aloud or moved through
   * with the keyboard.
   */
  readFrom: GridReadFrom;
  /** Whether the cells are read a row at a time or a column at a time. */
  readBy: GridReadBy;
  /** The fewest rows a bead can have. */
  minRows: number;
  /** The most rows a bead can have, or `null` for no limit. */
  maxRows: number | null;
  /** The fewest columns a bead can have. */
  minCols: number;
  /** The most columns a bead can have, or `null` for no limit. */
  maxCols: number | null;
}

/**
 * A `LayoutNode` describes the places inside a kind of bead where math can go,
 * and how they're arranged. A bead is one item in typed math, such as a
 * fraction, and each place inside it is called a slot. A fraction's layout is a
 * column of two slots, with the numerator on top.
 *
 * You need a layout when you create your own notation with
 * {@link defineBeadType}. Build it from these functions, which can go inside
 * each other:
 *
 * - {@link slot} and {@link optional} make a single place for math.
 * - {@link row} and {@link col} arrange parts side by side or stacked.
 * - {@link rowArray}, {@link colArray} and {@link grid} repeat a part as many
 *   times as each bead needs, such as the cells of a matrix.
 *
 * The arrangement decides how the arrow keys move between slots and the order a
 * screen reader reads them in. It doesn't decide how the bead looks, which is
 * up to the code that draws it.
 *
 * You can rearrange a layout later without breaking saved math, as long as the
 * names stay the same, because beads store their slots by name.
 *
 * @example
 * ```ts
 * import {
 *   defineBeadType,
 *   optional,
 *   row,
 *   slot,
 *   type LayoutNode,
 * } from "@bamboo-math/strands";
 *
 * // A root: a small optional index, then the math under the root sign.
 * const layout = row(optional("index"), slot("radicand")) satisfies LayoutNode;
 *
 * const root = defineBeadType({ name: "root", layout });
 * ```
 */
export type LayoutNode =
  SlotNode | RowNode | ColNode | RowArrayNode | ColArrayNode | GridNode;

/**
 * Any layout without a repeating group in it, because one repeating group can't
 * go inside another.
 */
export type TemplateNode =
  | SlotNode
  | RowNode<readonly TemplateNode[]>
  | ColNode<readonly TemplateNode[]>;

/**
 * An `ArrayTemplate` is the layout of one item in a repeating group, such as
 * one cell of a matrix. You pass it as the second argument of {@link rowArray},
 * {@link colArray} or {@link grid}.
 *
 * It can be a single {@link slot}, or a {@link row} or {@link col} with several
 * parts. Two things aren't allowed: an {@link optional} slot on its own, though
 * one inside a row or column is fine, and another repeating group.
 */
export type ArrayTemplate =
  | SlotNode<string, false>
  | RowNode<readonly TemplateNode[]>
  | ColNode<readonly TemplateNode[]>;

/**
 * Makes a place inside a bead that holds more math, such as the numerator of a
 * fraction. Use it in the layout of your own kind of bead, which you create
 * with {@link defineBeadType}.
 *
 * Every bead of that kind has this slot, though it can be empty. For a part
 * that might not be there at all, such as the index of a root, use
 * {@link optional}.
 *
 * @param name What to call the slot, such as `"numerator"`. You'll use the name
 *   to fill in the slot and to get its contents from a bead. It must be unique
 *   within the layout.
 *
 * @example
 * ```ts
 * import { col, defineBeadType, slot } from "@bamboo-math/strands";
 *
 * const binomial = defineBeadType({
 *   name: "binomial",
 *   layout: col(slot("total"), slot("chosen")),
 * });
 * ```
 */
export function slot<const Name extends string>(
  name: Name,
): SlotNode<Name, false> {
  return { kind: "slot", name, optional: false };
}

/**
 * Makes a place for math that a bead can go without, such as the small index of
 * a root: ∛x has one and √x doesn't. Use it in the layout of your own kind of
 * bead, which you create with {@link defineBeadType}.
 *
 * When a bead doesn't have the slot, its contents are `null`. That's different
 * from an empty strand, which means that the slot is there with nothing typed
 * in it yet.
 *
 * An optional slot can't be the only thing in each item of a repeating group,
 * such as {@link colArray}. Put it in a {@link row} or {@link col} with
 * something else.
 *
 * @param name What to call the slot, such as `"index"`. You'll use the name to
 *   fill in the slot and to get its contents from a bead. It must be unique
 *   within the layout.
 *
 * @example
 * ```ts
 * import {
 *   bead,
 *   chars,
 *   defineBeadType,
 *   optional,
 *   row,
 *   slot,
 * } from "@bamboo-math/strands";
 *
 * const root = defineBeadType({
 *   name: "root",
 *   layout: row(optional("index"), slot("radicand")),
 * });
 *
 * bead(root, {}, { radicand: chars("x") }).slots.index; // → null
 * ```
 */
export function optional<const Name extends string>(
  name: Name,
): SlotNode<Name, true> {
  return { kind: "slot", name, optional: true };
}

/** Options for {@link row}. */
export interface RowOptions {
  /**
   * Which side comes first when a screen reader reads the parts, or when
   * someone moves through them with the keyboard. Defaults to `"left"`.
   */
  readFrom?: RowReadFrom;
}

/** Options for {@link col}. */
export interface ColOptions {
  /**
   * Which end comes first when a screen reader reads the parts, or when someone
   * moves through them with the keyboard. Defaults to `"top"`.
   */
  readFrom?: ColReadFrom;
}

/**
 * Arranges the parts of a bead side by side, such as the index of a root and
 * the math under the root sign. Use it to describe the layout of your own kind
 * of bead, which you create with {@link defineBeadType}.
 *
 * The order you list the parts in is how they sit from left to right. That's
 * also the order that the keyboard and screen readers go through them, unless
 * you say otherwise in an options object before the first part.
 *
 * @param children The parts, from left to right. Each is a {@link slot}, an
 *   {@link optional} slot, or another row, column or repeating group.
 *
 * @example
 * ```ts
 * import { defineBeadType, optional, row, slot } from "@bamboo-math/strands";
 *
 * // A root's index, then the math under the root sign.
 * const root = defineBeadType({
 *   name: "root",
 *   layout: row(optional("index"), slot("radicand")),
 * });
 * ```
 */
export function row<const Children extends readonly LayoutNode[]>(
  ...children: Children
): RowNode<Children>;
/**
 * Arranges the parts of a bead side by side. It takes an options object first,
 * to change where reading starts.
 *
 * @param options Where reading starts. Leave it out for the usual left to
 *   right.
 * @param children The parts, from left to right.
 */
export function row<const Children extends readonly LayoutNode[]>(
  options: RowOptions,
  ...children: Children
): RowNode<Children>;
export function row(...args: unknown[]): RowNode {
  const [options, children] = splitOptions<RowOptions>(args);
  return { kind: "row", readFrom: options.readFrom ?? "left", children };
}

/**
 * Stacks the parts of a bead in a column, such as the numerator and denominator
 * of a fraction. Use it to describe the layout of your own kind of bead, which
 * you create with {@link defineBeadType}.
 *
 * The order you list the parts in is how they sit from top to bottom. That's
 * also the order that the keyboard and screen readers go through them, unless
 * you say otherwise in an options object before the first part.
 *
 * @param children The parts, from top to bottom. Each is a {@link slot}, an
 *   {@link optional} slot, or another row, column or repeating group.
 *
 * @example
 * ```ts
 * import { col, optional, slot } from "@bamboo-math/strands";
 *
 * const fraction = col(slot("numerator"), slot("denominator"));
 *
 * // The limits of a ∑ sign, where the lower one is read first.
 * const limits = col(
 *   { readFrom: "bottom" },
 *   optional("upper"),
 *   optional("lower"),
 * );
 * ```
 */
export function col<const Children extends readonly LayoutNode[]>(
  ...children: Children
): ColNode<Children>;
/**
 * Stacks the parts of a bead in a column. It takes an options object first, to
 * change where reading starts.
 *
 * @param options Where reading starts. Leave it out for the usual top to
 *   bottom.
 * @param children The parts, from top to bottom.
 */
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

/** How many items a {@link rowArray} or {@link colArray} can have. */
export interface ArrayLimits {
  /**
   * The fewest items a bead can have. A new bead starts with this many. A math
   * input stops people from removing more. Defaults to 1.
   */
  min?: number;
  /**
   * The most items a bead can have. A math input stops people from adding more.
   * There's no limit if you leave it out.
   */
  max?: number;
}

/** Options for {@link rowArray}. */
export interface RowArrayOptions extends ArrayLimits {
  /**
   * Which side comes first when the items are read aloud or moved through with
   * the keyboard. Defaults to `"left"`.
   */
  readFrom?: RowReadFrom;
}

/** Options for {@link colArray}. */
export interface ColArrayOptions extends ArrayLimits {
  /**
   * Which end comes first when the items are read aloud or moved through with
   * the keyboard. Defaults to `"top"`.
   */
  readFrom?: ColReadFrom;
}

/** How many rows and columns a {@link grid} may have. */
export interface GridLimits {
  /**
   * The fewest rows a bead can have. A new bead starts with this many. A math
   * input stops people from removing more. Defaults to 1.
   */
  minRows?: number;
  /**
   * The most rows a bead can have. A math input stops people from adding more.
   * There's no limit if you leave it out.
   */
  maxRows?: number;
  /**
   * The fewest columns a bead can have. A new bead starts with this many. A
   * math input stops people from removing more. Defaults to 1.
   */
  minCols?: number;
  /**
   * The most columns a bead can have. A math input stops people from adding
   * more. There's no limit if you leave it out.
   */
  maxCols?: number;
}

/** Options for {@link grid}. */
export interface GridOptions extends GridLimits {
  /**
   * Which corner comes first when the cells are read aloud or moved through
   * with the keyboard. Defaults to `"top-left"`.
   */
  readFrom?: GridReadFrom;
  /**
   * Whether the cells are read a row at a time or a column at a time. Defaults
   * to `"rows"`.
   */
  readBy?: GridReadBy;
}

/**
 * Repeats a part of a bead from left to right, as many times as each bead
 * needs. Use it for your own kind of bead, created with {@link defineBeadType},
 * when the number of places for math can change. For a fixed number, use
 * {@link row}.
 *
 * In a bead, the group is an array with one object per item, which holds that
 * item's math by slot name.
 *
 * @param name What to call the whole group, such as `"entries"`. A bead's
 *   `slots` holds the items under this name.
 * @param template The layout of one item: a {@link slot}, or a {@link row} or
 *   {@link col} of several.
 * @param options How many items are allowed, and which side is read first. By
 *   default there's at least one, with no upper limit, read from the left.
 *
 * @example
 * ```ts
 * import { bead, chars, defineBeadType, rowArray, slot } from "@bamboo-math/strands";
 *
 * // Two to five entries side by side.
 * const list = defineBeadType({
 *   name: "list",
 *   layout: rowArray("entries", slot("entry"), { min: 2, max: 5 }),
 * });
 *
 * const pair = bead(list, {}, {
 *   entries: [{ entry: chars("x") }, { entry: chars("y") }],
 * });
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
 * Repeats a part of a bead from top to bottom, as many times as each bead
 * needs, such as the equations of a system or the cases of a piecewise
 * function. Use it for your own kind of bead, created with
 * {@link defineBeadType}, when the number of lines can change. For a fixed
 * number, use {@link col}.
 *
 * In a bead, the group is an array with one object per item, which holds that
 * item's math by slot name.
 *
 * @param name What to call the whole group, such as `"cases"`. A bead's `slots`
 *   holds the items under this name.
 * @param template The layout of one item: a {@link slot}, or a {@link row} or
 *   {@link col} of several.
 * @param options How many items are allowed, and which end is read first. By
 *   default there's at least one, with no upper limit, read from the top.
 *
 * @example
 * ```ts
 * import {
 *   bead,
 *   chars,
 *   colArray,
 *   defineBeadType,
 *   row,
 *   slot,
 * } from "@bamboo-math/strands";
 *
 * // Lines of a proof, each with a statement and a reason.
 * const proof = defineBeadType({
 *   name: "proof",
 *   layout: colArray("steps", row(slot("statement"), slot("reason"))),
 * });
 *
 * const oneStep = bead(proof, {}, {
 *   steps: [{ statement: chars("a=b"), reason: chars("1") }],
 * });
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
 * Repeats a part of a bead in rows and columns, such as the cells of a matrix.
 * Use it for your own kind of bead, created with {@link defineBeadType}, when
 * it holds a table whose size can change. For ordinary matrices, use the
 * built-in {@link matrix}.
 *
 * In a bead, the grid is an array of rows. Each row is an array with one object
 * per cell, which holds that cell's math by slot name.
 *
 * @param name What to call the whole grid, such as `"cells"`. A bead's `slots`
 *   holds the rows under this name.
 * @param template The layout of one cell: usually a {@link slot}, or a
 *   {@link row} or {@link col} of several.
 * @param options How many rows and columns are allowed, and the order that
 *   cells are read in. By default there's at least one of each, with no upper
 *   limit, read a row at a time from the top left.
 *
 * @example
 * ```ts
 * import { bead, chars, defineBeadType, grid, slot } from "@bamboo-math/strands";
 *
 * const table = defineBeadType({
 *   name: "table",
 *   layout: grid("cells", slot("entry"), { maxRows: 10, maxCols: 10 }),
 * });
 *
 * // One row with two cells
 * const row = bead(table, {}, {
 *   cells: [[{ entry: chars("1") }, { entry: chars("2") }]],
 * });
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
 * A `SlotArrayItem` is one item of a repeating part of a bead, such as one cell
 * of a matrix or one case of a piecewise function. It's an object that holds
 * the item's math by slot name. A matrix cell is `{ entry: strand }`, and a
 * case is `{ value: strand, condition: strand }`.
 *
 * An optional slot that isn't there is `null`.
 */
export type SlotArrayItem = Record<string, Strand | null>;

/**
 * `SlotContents` is the type of each value in a {@link Bead}'s `slots`, which
 * holds the math inside the bead. It takes one of four forms:
 *
 * - A {@link Strand}, for a single place such as a fraction's numerator.
 * - `null`, for an optional place that isn't there, such as the index of a
 *   plain square root.
 * - An array of items, for a part that repeats in a line, such as the cases of
 *   a piecewise function.
 * - An array of rows, each an array of items, for a part that repeats in a
 *   grid, such as the cells of a matrix.
 *
 * You need to tell these apart only when you handle beads of any kind. For a
 * kind you know, {@link BeadOf} gives each slot its exact type.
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

/** The type of a bead's `slots` for a bead type with layout `L`. */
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
 * The type of the `slots` argument to
 * {@link bead} for a layout `L`, in which every slot and item field is
 * optional.
 */
export type SlotsInputOf<L> = [InputEntries<L>] extends [never]
  ? Record<string, never>
  : { [E in InputEntries<L> as E["name"]]?: E["value"] };

type GivenSlots = Record<string, unknown>;

/**
 * Returns a complete `slots` object for a bead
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
 * The slot in a layout that a slot address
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
 * The slot array named `name` in a layout, or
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
 * The {@link SlotAddress} of every slot that a
 * bead with layout `L` can have, as a union. A writer's `write` takes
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
 * The names of a layout's slots, as a union,
 * including the slots in slot arrays' templates.
 */
export type SlotNamesOf<L> = Extract<SlotNameOf<L>, string>;

/** The names of a layout's slot arrays, as a union. */
export type ArrayNamesOf<L> =
  SlotAddressOf<L> extends infer A
    ? A extends { array: infer Name }
      ? Name
      : never
    : never;
