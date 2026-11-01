import type { SlotAddress } from "./position.js";
import type { Strand } from "./strand.js";

/** A single slot, which may be optional. */
export interface SlotNode<
  Name extends string = string,
  Optional extends boolean = boolean,
> {
  kind: "slot";
  name: Name;
  optional: Optional;
}

/** Where reading starts in a row or a row slot array. */
export type RowReadFrom = "left" | "right";

/** Where reading starts in a column or a column slot array. */
export type ColReadFrom = "top" | "bottom";

/** The corner of a grid where reading starts. */
export type GridReadFrom =
  "top-left" | "top-right" | "bottom-left" | "bottom-right";

/** Whether a grid is read a row at a time or a column at a time. */
export type GridReadBy = "rows" | "columns";

/** Children arranged left to right. */
export interface RowNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> {
  kind: "row";
  /** Where reading starts (ADR 0014). */
  readFrom: RowReadFrom;
  children: Children;
}

/** Children arranged top to bottom. */
export interface ColNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> {
  kind: "col";
  /** Where reading starts (ADR 0014). */
  readFrom: ColReadFrom;
  children: Children;
}

/** A slot array whose items are arranged left to right. */
export interface RowArrayNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  kind: "rowArray";
  name: Name;
  template: Template;
  /** Where reading starts among the items (ADR 0014). */
  readFrom: RowReadFrom;
  min: number;
  max: number | null;
}

/** A slot array whose items are arranged top to bottom. */
export interface ColArrayNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  kind: "colArray";
  name: Name;
  template: Template;
  /** Where reading starts among the items (ADR 0014). */
  readFrom: ColReadFrom;
  min: number;
  max: number | null;
}

/** A rectangular slot array whose items are arranged in rows and columns. */
export interface GridNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> {
  kind: "grid";
  name: Name;
  template: Template;
  /** The corner where reading starts (ADR 0014). */
  readFrom: GridReadFrom;
  /** Whether reading goes a row at a time or a column at a time. */
  readBy: GridReadBy;
  minRows: number;
  maxRows: number | null;
  minCols: number;
  maxCols: number | null;
}

/** A normalized layout. Plain data, with exactly one shape for each `kind`. */
export type LayoutNode =
  SlotNode | RowNode | ColNode | RowArrayNode | ColArrayNode | GridNode;

/** A layout that can appear inside a slot array's template: no slot arrays. */
export type TemplateNode =
  | SlotNode
  | RowNode<readonly TemplateNode[]>
  | ColNode<readonly TemplateNode[]>;

/** A slot array's template: a template node that isn't an optional slot. */
export type ArrayTemplate =
  | SlotNode<string, false>
  | RowNode<readonly TemplateNode[]>
  | ColNode<readonly TemplateNode[]>;

/** A required slot. */
export function slot<const Name extends string>(
  name: Name,
): SlotNode<Name, false> {
  return { kind: "slot", name, optional: false };
}

/** A slot that may be absent, which is stored as `null`. */
export function optional<const Name extends string>(
  name: Name,
): SlotNode<Name, true> {
  return { kind: "slot", name, optional: true };
}

export interface RowOptions {
  /** Where reading starts. Defaults to `"left"`. */
  readFrom?: RowReadFrom;
}

export interface ColOptions {
  /** Where reading starts. Defaults to `"top"`. */
  readFrom?: ColReadFrom;
}

/**
 * Children arranged left to right, read from the left unless options, given
 * before the children, say otherwise.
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
 * Children arranged top to bottom, read from the top unless options, given
 * before the children, say otherwise.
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

export interface ArrayLimits {
  /** Defaults to 1. */
  min?: number;
  max?: number;
}

export interface RowArrayOptions extends ArrayLimits {
  /** Where reading starts among the items. Defaults to `"left"`. */
  readFrom?: RowReadFrom;
}

export interface ColArrayOptions extends ArrayLimits {
  /** Where reading starts among the items. Defaults to `"top"`. */
  readFrom?: ColReadFrom;
}

export interface GridLimits {
  /** Defaults to 1. */
  minRows?: number;
  maxRows?: number;
  /** Defaults to 1. */
  minCols?: number;
  maxCols?: number;
}

export interface GridOptions extends GridLimits {
  /** The corner where reading starts. Defaults to `"top-left"`. */
  readFrom?: GridReadFrom;
  /** Whether reading goes a row or a column at a time. Defaults to `"rows"`. */
  readBy?: GridReadBy;
}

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

/** The contents of an item in a slot array. */
export type SlotArrayItem = Record<string, Strand | null>;

/** The contents of a bead's slot or slot array. */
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

/** The stored `slots` of a bead whose bead type has the given layout. */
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

/** The `slots` accepted by `bead()`, where anything left out is filled in. */
export type SlotsInputOf<L> = [InputEntries<L>] extends [never]
  ? Record<string, never>
  : { [E in InputEntries<L> as E["name"]]?: E["value"] };

type GivenSlots = Record<string, unknown>;

/** Fills in everything the given slots leave out, following the layout. */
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
 * The slot node at `address` in a layout: one of its own slots, or a slot of
 * the template of the slot array the address names.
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

/** The slot array with the given name in a layout. */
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

/** The slot address of each slot a bead of the given layout can have. */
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

/** The names of a layout's slots, those in slot arrays' templates included. */
export type SlotNamesOf<L> = Extract<SlotNameOf<L>, string>;

/** The names of a layout's slot arrays. */
export type ArrayNamesOf<L> =
  SlotAddressOf<L> extends infer A
    ? A extends { array: infer Name }
      ? Name
      : never
    : never;
