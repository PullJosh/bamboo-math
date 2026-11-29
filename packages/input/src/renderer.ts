import type {
  BeadType,
  SlotAddress,
  ColArrayNode,
  ColNode,
  GridNode,
  RowArrayNode,
  RowNode,
  SlotNode,
} from "@math-libraries/strands";
import type { PropertiesSchema } from "./strand-helpers.js";
import type { StandardSchemaV1 } from "@standard-schema/spec";

// Bead renderers return plain data (ADR 0012): an element description with
// slot markers where the bead's slots go. The input turns it into DOM.

/**
 * AI-GENERATED DESCRIPTION: The value of one attribute in an
 * {@link ElementDescription}. `true` writes the attribute with no value;
 * `false`, `null` and `undefined` leave it off. Numbers are written as text.
 */
export type AttributeValue = string | number | boolean | null | undefined;

/**
 * AI-GENERATED DESCRIPTION: An element's attributes by name, including
 * `class`.
 */
export type Attributes = Record<string, AttributeValue>;

/**
 * AI-GENERATED DESCRIPTION: Marks where one of a bead's slots goes in its
 * drawing. Make one with {@link renderSlot}.
 *
 * The input puts its own element at the marker and fills it with the slot's
 * strand.
 */
export interface SlotMarker<A extends SlotAddress = SlotAddress> {
  /** AI-GENERATED DESCRIPTION: Always `"slot"`. */
  kind: "slot";
  /** AI-GENERATED DESCRIPTION: The slot that goes here. */
  address: A;
  /** AI-GENERATED DESCRIPTION: Attributes for the slot's element. */
  attributes: Attributes;
}

// Bead renderers return plain data (ADR 0012).
/**
 * AI-GENERATED DESCRIPTION: An HTML element described as plain data, which
 * the input turns into DOM. Bead renderers return one. Make it with
 * {@link h}.
 */
export interface ElementDescription<A extends SlotAddress = SlotAddress> {
  /** AI-GENERATED DESCRIPTION: Always `"element"`. */
  kind: "element";
  /** AI-GENERATED DESCRIPTION: The tag name, such as `"span"`. */
  tag: string;
  /** AI-GENERATED DESCRIPTION: The element's attributes. */
  attributes: Attributes;
  /** AI-GENERATED DESCRIPTION: The element's children, in order. */
  children: Child<A>[];
}

/**
 * AI-GENERATED DESCRIPTION: One child of an {@link ElementDescription}: text,
 * another element, or a {@link SlotMarker}.
 */
export type Child<A extends SlotAddress = SlotAddress> =
  string | ElementDescription<A> | SlotMarker<A>;

/**
 * AI-GENERATED DESCRIPTION: Which of a bead's slots are present, by name, for
 * a layout `L`.
 *
 * A required slot is always `true` and an optional slot is `true` when
 * present. A row or column slot array gives its number of items, and a grid
 * gives `{ rows, cols }`. Slots inside a slot array's items are always
 * present, so they're `true`.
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

/**
 * AI-GENERATED DESCRIPTION: Whether one slot is present, or the size of one
 * slot array. See {@link SlotShapeOf}.
 */
export type SlotShape = boolean | number | { rows: number; cols: number };

/**
 * AI-GENERATED DESCRIPTION: The bead a {@link BeadRender} draws.
 *
 * It holds the bead type's name, the properties and which slots are present,
 * but not what the slots hold. A renderer can't see the selection or focus
 * either, so it draws a bead the same way wherever the bead is.
 */
export interface RenderedBead<T extends BeadType = BeadType> {
  /** AI-GENERATED DESCRIPTION: The name of the bead's bead type. */
  type: T["name"];
  /** AI-GENERATED DESCRIPTION: The bead's properties. */
  properties: T["properties"] extends PropertiesSchema
    ? StandardSchemaV1.InferOutput<T["properties"]>
    : Record<string, never>;
  /**
   * AI-GENERATED DESCRIPTION: Which slots are present and the size of each
   * slot array. See {@link SlotShapeOf}.
   */
  slots: BeadType extends T
    ? Record<string, SlotShape>
    : SlotShapeOf<T["layout"]>;
}

/**
 * AI-GENERATED DESCRIPTION: Describes an element for a bead renderer to
 * return: a tag, optional attributes, then children.
 *
 * The attributes can be left out, so `h("span", "x")` is a span holding the
 * text "x".
 *
 * @example
 * ```ts
 * import { h, renderSlot } from "@math-libraries/input";
 *
 * h("span", { class: "math-overline" }, renderSlot("body"));
 * ```
 */
export function h<const C extends readonly Child[]>(
  tag: string,
  attributes: Attributes,
  ...children: C
): ElementDescription<AddressIn<C>>;
export function h<const C extends readonly Child[]>(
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
export type AddressIn<C extends readonly unknown[]> =
  C[number] extends infer Item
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
 * AI-GENERATED DESCRIPTION: A smaller size to draw a slot at. The actual sizes
 * come from the input's `--math-input-*` CSS custom properties.
 */
export type SlotSize = "script" | "fraction";

/**
 * AI-GENERATED DESCRIPTION: Options for {@link renderSlot}: an optional `size`
 * for a slot drawn smaller than the text around it. Every other entry is an
 * attribute of the slot's element.
 */
export type SlotOptions = { size?: SlotSize } & Attributes;

/**
 * AI-GENERATED DESCRIPTION: Marks where a slot goes in a bead's drawing.
 *
 * Pass the slot's name, or its full slot address for a slot inside a slot
 * array. The input puts the slot's contents in an element of its own at the
 * marker. `options.size` sets a `data-size` attribute on that element, which
 * the input's stylesheet uses to shrink it. Any other options become
 * attributes of the element.
 */
export function renderSlot<const A extends SlotAddress | string>(
  address: A,
  options: SlotOptions = {},
): SlotMarker<A extends string ? { slot: A } : Extract<A, SlotAddress>> {
  const { size, ...attributes } = options;
  return {
    kind: "slot",
    address: (typeof address === "string"
      ? { slot: address }
      : address) as never,
    attributes: size ? { ...attributes, "data-size": size } : attributes,
  };
}
