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

/** Children arranged left to right. */
export interface RowNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> {
  kind: "row";
  children: Children;
}

/** Children arranged top to bottom. */
export interface ColNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> {
  kind: "col";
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

export function row<const Children extends readonly LayoutNode[]>(
  ...children: Children
): RowNode<Children> {
  return { kind: "row", children };
}

export function col<const Children extends readonly LayoutNode[]>(
  ...children: Children
): ColNode<Children> {
  return { kind: "col", children };
}

export interface ArrayLimits {
  /** Defaults to 1. */
  min?: number;
  max?: number;
}

export interface GridLimits {
  /** Defaults to 1. */
  minRows?: number;
  maxRows?: number;
  /** Defaults to 1. */
  minCols?: number;
  maxCols?: number;
}

export function rowArray<
  const Name extends string,
  const Template extends ArrayTemplate,
>(
  name: Name,
  template: Template,
  limits: ArrayLimits = {},
): RowArrayNode<Name, Template> {
  return {
    kind: "rowArray",
    name,
    template,
    min: limits.min ?? 1,
    max: limits.max ?? null,
  };
}

export function colArray<
  const Name extends string,
  const Template extends ArrayTemplate,
>(
  name: Name,
  template: Template,
  limits: ArrayLimits = {},
): ColArrayNode<Name, Template> {
  return {
    kind: "colArray",
    name,
    template,
    min: limits.min ?? 1,
    max: limits.max ?? null,
  };
}

export function grid<
  const Name extends string,
  const Template extends ArrayTemplate,
>(
  name: Name,
  template: Template,
  limits: GridLimits = {},
): GridNode<Name, Template> {
  return {
    kind: "grid",
    name,
    template,
    minRows: limits.minRows ?? 1,
    maxRows: limits.maxRows ?? null,
    minCols: limits.minCols ?? 1,
    maxCols: limits.maxCols ?? null,
  };
}

/**
 * Throws if the layout reuses a name, has a slot that isn't named by a
 * string, puts `optional` directly in a slot array, or nests slot arrays.
 */
export function validateLayout(layout: LayoutNode): void {
  visit(layout, new Set(), false, false);
}

const groupKinds = new Set(["row", "col"]);
const arrayKinds = new Set(["rowArray", "colArray", "grid"]);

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
