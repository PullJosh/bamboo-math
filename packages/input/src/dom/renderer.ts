import type { BeadType, PropertiesSchema } from "../bead-type.js";
import type {
  ColArrayNode,
  ColNode,
  GridNode,
  RowArrayNode,
  RowNode,
  SlotNode,
} from "../layout.js";
import type { SlotAddress } from "../position.js";
import type { StandardSchemaV1 } from "@standard-schema/spec";

// Bead renderers return plain data (ADR 0012): an element description with
// slot markers where the bead's slots go. The input turns it into DOM.

/**
 * An attribute's value. `true` writes the attribute with no value, and
 * `false`, `null` and `undefined` leave it out.
 */
export type AttributeValue = string | number | boolean | null | undefined;

/** An element's attributes, `class` among them. */
export type Attributes = Record<string, AttributeValue>;

/**
 * Marks where one of a bead's slots goes. The input puts an element of its
 * own there and fills it with the slot's strand. `attributes` go on that
 * element.
 */
export interface SlotMarker<A extends SlotAddress = SlotAddress> {
  kind: "slot";
  address: A;
  attributes: Attributes;
}

/** A plain-data element: its tag, attributes and children. */
export interface ElementDescription<A extends SlotAddress = SlotAddress> {
  kind: "element";
  tag: string;
  attributes: Attributes;
  children: Child<A>[];
}

/** A child of an element: text, another element, or a slot marker. */
export type Child<A extends SlotAddress = SlotAddress> =
  string | ElementDescription<A> | SlotMarker<A>;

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

/**
 * Whether each of a bead's slots is there, by the shape of its layout: `true`
 * for a required slot, whether it's present for an optional one, the number
 * of items for a slot array, and the rows and columns for a grid. Within a
 * slot array's item, its slots are always present.
 */
export type SlotShapeOf<L> = {
  [E in ShapeEntries<L> as E["name"]]: E["value"];
};

type ShapeEntries<L> =
  L extends SlotNode<infer Name, infer Optional>
    ? { name: Name; value: Optional extends true ? boolean : true }
    : L extends RowNode<infer Children> | ColNode<infer Children>
      ? number extends Children["length"]
        ? { name: string; value: SlotShape }
        : ShapeEntries<Children[number]>
      : L extends RowArrayNode<infer Name> | ColArrayNode<infer Name>
        ? { name: Name; value: number }
        : L extends GridNode<infer Name>
          ? { name: Name; value: { rows: number; cols: number } }
          : never;

/** The shape of one slot or slot array (see `SlotShapeOf`). */
export type SlotShape = boolean | number | { rows: number; cols: number };

/**
 * What a bead renderer is given: the bead's bead type name, its properties,
 * and the shape of its slots, but never what the slots hold, the selection
 * or focus.
 */
export interface RenderedBead<T extends BeadType = BeadType> {
  type: T["name"];
  properties: T["properties"] extends PropertiesSchema
    ? StandardSchemaV1.InferOutput<T["properties"]>
    : Record<string, never>;
  slots: BeadType extends T
    ? Record<string, SlotShape>
    : SlotShapeOf<T["layout"]>;
}

/** How the beads of one bead type are drawn (see `defineRenderer`). */
export interface BeadRenderer<T extends BeadType = BeadType> {
  /** The name of the bead type this bead renderer draws. */
  beadType: T["name"];
  render: (
    bead: RenderedBead<T>,
  ) => ElementDescription<SlotAddressOf<T["layout"]>>;
}

/** Bead renderers keyed by the name of the bead type each one draws. */
export type BeadRenderers = Readonly<Record<string, BeadRenderer<any>>>;

/**
 * Defines how the beads of a bead type are drawn. `render` is given only the
 * bead (see `RenderedBead`) and returns one element, which becomes the bead
 * in the page, built with `h` and `slot`. Slot names and properties are
 * checked against the bead type.
 */
export function defineRenderer<T extends BeadType>(
  beadType: T,
  render: (
    bead: RenderedBead<T>,
  ) => ElementDescription<SlotAddressOf<T["layout"]>>,
): BeadRenderer<T> {
  return { beadType: beadType.name, render };
}

/**
 * Builds an element description: its tag, then optionally its attributes,
 * then its children. A child is text, an element, or a slot marker.
 */
export function h<const C extends readonly Child<any>[]>(
  tag: string,
  attributes: Attributes,
  ...children: C
): ElementDescription<AddressIn<C>>;
export function h<const C extends readonly Child<any>[]>(
  tag: string,
  ...children: C
): ElementDescription<AddressIn<C>>;
export function h(
  tag: string,
  attributes?: Attributes | Child,
  ...children: Child[]
): ElementDescription {
  if (attributes === undefined) {
    return { kind: "element", tag, attributes: {}, children };
  }
  if (typeof attributes === "string" || isDescription(attributes)) {
    return {
      kind: "element",
      tag,
      attributes: {},
      children: [attributes, ...children],
    };
  }
  return { kind: "element", tag, attributes, children };
}

/** The slot addresses placed anywhere in some children. */
type AddressIn<C extends readonly unknown[]> = C[number] extends infer Item
  ? Item extends SlotMarker<infer A>
    ? A
    : Item extends ElementDescription<infer A>
      ? A
      : never
  : never;

function isDescription(
  value: Attributes | ElementDescription | SlotMarker,
): value is ElementDescription | SlotMarker {
  return (
    (value.kind === "element" && "tag" in value) ||
    (value.kind === "slot" && "address" in value)
  );
}

/**
 * Marks where a slot goes: by its name, or by its slot address for a slot in
 * a slot array. `attributes` go on the slot's element.
 */
export function slot<const A extends SlotAddress | string>(
  address: A,
  attributes: Attributes = {},
): SlotMarker<A extends string ? { slot: A } : Extract<A, SlotAddress>> {
  return {
    kind: "slot",
    address: (typeof address === "string"
      ? { slot: address }
      : address) as never,
    attributes,
  };
}
