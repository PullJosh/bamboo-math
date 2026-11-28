import {
  samePath,
  strandAt,
  unknownBeadType,
  type Bead,
  type BeadType,
  type LayoutNode,
  type PathStep,
  type Position,
  type SlotAddress,
  type SlotArrayItem,
  type SlotContents,
  type Strand,
} from "@math-libraries/strands";

// Private copies of helpers strands keeps private (root ADR 0004): plain code
// over strands' public data, which any plugin author could write. Strands has
// its own copies; the two needn't stay in step.

// --- Beads -----------------------------------------------------------------

/** AI-GENERATED DESCRIPTION: A bead type's properties schema. */
export type PropertiesSchema = NonNullable<BeadType["properties"]>;

/**
 * AI-GENERATED DESCRIPTION: The character a char bead holds, or `undefined`
 * for a bead of any other type or no bead at all.
 */
export function charOf(bead: Bead | undefined): string | undefined {
  return bead?.type === "char" ? (bead.properties.value as string) : undefined;
}

// Input ADR 0011.
/**
 * AI-GENERATED DESCRIPTION: Checks that every bead, at any depth, has one of
 * `beadTypes`, and throws if one doesn't, naming the type.
 */
export function checkKnownBeadTypes(
  beads: readonly Bead[],
  beadTypes: readonly BeadType[],
): void {
  const type = unknownBeadType(beads, beadTypes);
  if (type !== undefined) {
    throw new Error(
      `The bead type "${type}" isn't in the config's bead types.`,
    );
  }
}

/**
 * AI-GENERATED DESCRIPTION: The longest of `names` spelled by the char beads
 * starting at index `start`, or `undefined` when none is. Of names with the
 * same length, the one listed first wins.
 */
export function longestNameAt(
  strand: readonly Bead[],
  start: number,
  names: readonly string[],
): string | undefined {
  let found: string | undefined;
  let foundLength = 0;
  for (const name of names) {
    const letters = [...name];
    if (letters.length <= foundLength) continue;
    const spelled = letters.every((letter, i) => {
      const bead = strand[start + i];
      return bead?.type === "char" && bead.properties.value === letter;
    });
    if (spelled) {
      found = name;
      foundLength = letters.length;
    }
  }
  return found;
}

/**
 * AI-GENERATED DESCRIPTION: Written plain text in parentheses unless it's
 * closed, for a slot that must read as one unit. Empty text becomes `()`.
 */
export function grouped(written: { text: string; closed: boolean }): string {
  return written.closed && written.text !== ""
    ? written.text
    : `(${written.text})`;
}

// --- Positions ---------------------------------------------------------------

/**
 * AI-GENERATED DESCRIPTION: Checks that a position is in the contents, and
 * throws if it isn't.
 */
export function checkPosition(root: Strand, position: Position): void {
  const strand = strandAt(root, position.path);
  const { gap } = position;
  if (!Number.isInteger(gap) || gap < 0 || gap > strand.length) {
    throw new Error(`The position's gap ${gap} isn't in its strand.`);
  }
}

/**
 * AI-GENERATED DESCRIPTION: The strand in one of a bead's slots: `null` for
 * an absent optional slot, and `undefined` when the bead has no slot at
 * `address`, including a slot array item past the end.
 */
export function slotStrand(
  bead: Bead,
  address: SlotAddress,
): Strand | null | undefined {
  if (!("array" in address)) return bead.slots[address.slot] as Strand | null;
  const items = bead.slots[address.array] as
    SlotArrayItem[] | SlotArrayItem[][] | undefined;
  const item =
    "item" in address
      ? (items as SlotArrayItem[] | undefined)?.[address.item]
      : (items as SlotArrayItem[][] | undefined)?.[address.row]?.[address.col];
  return item?.[address.slot];
}

/** AI-GENERATED DESCRIPTION: A slot and the bead that holds it. */
export interface SlotLocation {
  /** AI-GENERATED DESCRIPTION: The path to the strand that holds the bead. */
  path: PathStep[];
  /** AI-GENERATED DESCRIPTION: The bead's index in that strand. */
  index: number;
  /** AI-GENERATED DESCRIPTION: The bead that holds the slot. */
  bead: Bead;
  /** AI-GENERATED DESCRIPTION: Which of the bead's slots it is. */
  address: SlotAddress;
}

/**
 * AI-GENERATED DESCRIPTION: The slot a path ends in, and the bead that holds
 * it, or `undefined` for an empty path.
 */
export function locateSlot(
  root: Strand,
  slotPath: readonly PathStep[],
): SlotLocation | undefined {
  const step = slotPath.at(-1);
  if (!step) return undefined;
  const path = slotPath.slice(0, -1);
  const { bead: index, ...address } = step;
  const bead = strandAt(root, path)[index];
  if (!bead) throw new Error(`The path has no bead at index ${index}.`);
  return { path, index, bead, address };
}

/** AI-GENERATED DESCRIPTION: Whether two positions are the same gap in the same strand. */
export function samePosition(a: Position, b: Position): boolean {
  return a.gap === b.gap && samePath(a.path, b.path);
}

/**
 * AI-GENERATED DESCRIPTION: How many steps two paths have in common from the
 * root: the depth of the deepest strand both go through.
 */
export function sharedDepth(
  a: readonly PathStep[],
  b: readonly PathStep[],
): number {
  let depth = 0;
  while (
    depth < a.length &&
    depth < b.length &&
    sameAddress(a[depth]!, b[depth]!)
  ) {
    depth++;
  }
  return depth;
}

/**
 * AI-GENERATED DESCRIPTION: Whether two path steps, or two slot addresses,
 * have the same fields with the same values.
 */
export function sameAddress(a: object, b: object): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every(
    (key) =>
      (a as Record<string, unknown>)[key] ===
      (b as Record<string, unknown>)[key],
  );
}

// --- Layouts -----------------------------------------------------------------

/** AI-GENERATED DESCRIPTION: A slot in a layout. */
export type SlotNode<
  Name extends string = string,
  Optional extends boolean = boolean,
> = Extract<LayoutNode, { kind: "slot" }> & {
  name: Name;
  optional: Optional;
};

/** AI-GENERATED DESCRIPTION: Layout children arranged left to right. */
export type RowNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> = Omit<Extract<LayoutNode, { kind: "row" }>, "children"> & {
  children: Children;
};

/** AI-GENERATED DESCRIPTION: Layout children arranged top to bottom. */
export type ColNode<
  Children extends readonly LayoutNode[] = readonly LayoutNode[],
> = Omit<Extract<LayoutNode, { kind: "col" }>, "children"> & {
  children: Children;
};

/** AI-GENERATED DESCRIPTION: A layout inside a slot array's template. */
export type TemplateNode =
  | SlotNode
  | RowNode<readonly TemplateNode[]>
  | ColNode<readonly TemplateNode[]>;

/** AI-GENERATED DESCRIPTION: The layout of each item in a slot array. */
export type ArrayTemplate =
  | SlotNode<string, false>
  | RowNode<readonly TemplateNode[]>
  | ColNode<readonly TemplateNode[]>;

/** AI-GENERATED DESCRIPTION: A slot array whose items run left to right. */
export type RowArrayNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> = Omit<Extract<LayoutNode, { kind: "rowArray" }>, "name" | "template"> & {
  name: Name;
  template: Template;
};

/** AI-GENERATED DESCRIPTION: A slot array whose items run top to bottom. */
export type ColArrayNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> = Omit<Extract<LayoutNode, { kind: "colArray" }>, "name" | "template"> & {
  name: Name;
  template: Template;
};

/** AI-GENERATED DESCRIPTION: A slot array whose items form rows and columns. */
export type GridNode<
  Name extends string = string,
  Template extends ArrayTemplate = ArrayTemplate,
> = Omit<Extract<LayoutNode, { kind: "grid" }>, "name" | "template"> & {
  name: Name;
  template: Template;
};

type GivenSlots = Record<string, unknown>;

/**
 * AI-GENERATED DESCRIPTION: A complete `slots` object for a bead with the
 * given layout: a missing required slot gets an empty strand, a missing
 * optional slot `null`, and a missing slot array its minimum number of
 * items.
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
 * AI-GENERATED DESCRIPTION: The slot in a layout that a slot address names,
 * or `undefined`. For an address in a slot array, this is the slot in the
 * array's template.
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
 * AI-GENERATED DESCRIPTION: The slot address of every slot a bead with
 * layout `L` can have, as a union.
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
