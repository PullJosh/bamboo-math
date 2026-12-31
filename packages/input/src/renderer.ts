import type {
  BeadType,
  SlotAddress,
  ColArrayNode,
  ColNode,
  GridNode,
  RowArrayNode,
  RowNode,
  SlotNode,
} from "@bamboo-math/strands";
import type { PropertiesSchema } from "./strand-helpers.js";
import type { StandardSchemaV1 } from "@standard-schema/spec";

// Bead renderers return plain data (ADR 0012): an element description with
// slot markers where the bead's slots go. The input turns it into DOM.

/**
 * The value of one attribute in an
 * {@link ElementDescription}. `true` writes the attribute with no value;
 * `false`, `null` and `undefined` leave it off. Numbers are written as text.
 */
export type AttributeValue = string | number | boolean | null | undefined;

/**
 * `true` adds an attribute with no value. `false`, `null` and `undefined` leave
 * one off.
 */
export type Attributes = Record<string, AttributeValue>;

/**
 * Marks where one of a bead's slots goes in its
 * drawing. Make one with {@link renderSlot}.
 *
 * The input puts its own element at the marker and fills it with the slot's
 * strand.
 */
export interface SlotMarker<A extends SlotAddress = SlotAddress> {
  /** Always `"slot"`. */
  kind: "slot";
  /** The slot that goes here. */
  address: A;
  /** Attributes for the slot's element. */
  attributes: Attributes;
}

// Bead renderers return plain data (ADR 0012).
/**
 * An HTML element described as plain data, which
 * the input turns into DOM. Bead renderers return one. Make it with
 * {@link h}.
 */
export interface ElementDescription<A extends SlotAddress = SlotAddress> {
  /** Always `"element"`. */
  kind: "element";
  /** The tag name, such as `"span"`. */
  tag: string;
  /** The element's attributes. */
  attributes: Attributes;
  /** The element's children, in order. */
  children: Child<A>[];
}

/**
 * One child of an {@link ElementDescription}: text,
 * another element, or a {@link SlotMarker}.
 */
export type Child<A extends SlotAddress = SlotAddress> =
  string | ElementDescription<A> | SlotMarker<A>;

/**
 * Which of a bead's slots are present, by name, for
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
 * Whether one slot is present, or the size of one
 * slot array. See {@link SlotShapeOf}.
 */
export type SlotShape = boolean | number | { rows: number; cols: number };

/**
 * The bead a {@link BeadRender} draws.
 *
 * It holds the bead type's name, the properties and which slots are present,
 * but not what the slots hold. A renderer can't see the selection or focus
 * either, so it draws a bead the same way wherever the bead is.
 */
export interface RenderedBead<T extends BeadType = BeadType> {
  /** The name of the bead's bead type. */
  type: T["name"];
  /** The bead's properties. */
  properties: T["properties"] extends PropertiesSchema
    ? StandardSchemaV1.InferOutput<T["properties"]>
    : Record<string, never>;
  /**
   * Which slots are present and the size of each
   * slot array. See {@link SlotShapeOf}.
   */
  slots: BeadType extends T
    ? Record<string, SlotShape>
    : SlotShapeOf<T["layout"]>;
}

/**
 * Describes an HTML element, for drawing a new kind of notation in a math
 * input. You use it in the `render` function of {@link defineBead}. It returns
 * plain data, and the input creates the real element from it.
 *
 * To lay out several parts, such as one above another, {@link stack},
 * {@link beside} and {@link cells} are often easier, since they line things up
 * with the text around them.
 *
 * You can leave out the attributes: `h("span", "x")` is a span with the text
 * "x" in it.
 *
 * @param tag - The element's tag name, such as `"span"`.
 * @param attributes - The element's HTML attributes, such as
 *   `{ class: "overline" }`.
 * @param children - What goes inside the element, in order: text, other
 *   elements, or a place for the user to type, made with {@link renderSlot}.
 *
 * @returns A description of the element, to return from `render` or use inside
 *   another one.
 *
 * @example
 * ```ts
 * import { h, renderSlot } from "@bamboo-math/input";
 *
 * // A place to type, in an element that your CSS draws a bar over.
 * h("span", { class: "overline" }, renderSlot("body"));
 * ```
 */
export function h<const C extends readonly Child[]>(
  tag: string,
  attributes: Attributes,
  ...children: C
): ElementDescription<AddressIn<C>>;
/**
 * Describes an element with no attributes.
 *
 * @param tag - The element's tag name, such as `"span"`.
 * @param children - What goes inside the element, in order: text, other
 *   elements, or a place for the user to type, made with {@link renderSlot}.
 *
 * @returns A description of the element, to return from `render` or use inside
 *   another one.
 */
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
 * Draws the slot smaller than the text around it: `"script"` for something like
 * an exponent, or `"fraction"` for something like a numerator, which is only a
 * little smaller. The exact sizes come from the CSS custom properties
 * `--bamboo-script-scale` and `--bamboo-fraction-scale`. Leave it out for the
 * same size as the text around it.
 */
export type SlotSize = "script" | "fraction";

/**
 * Options for {@link renderSlot}: an optional `size`
 * for a slot drawn smaller than the text around it. Every other entry is an
 * attribute of the slot's element.
 */
export type SlotOptions = { size?: SlotSize } & Attributes;

/**
 * Marks where the user can type inside a new kind of notation, such as under
 * the bar of an overline. Use it in the `render` function of
 * {@link defineBead}, once for each slot in the bead's layout. A slot is a
 * place inside a bead that holds more math. The input fills in what's been
 * typed there.
 *
 * @param address - The slot's name from the layout, such as `"numerator"`. For
 *   a slot that repeats, say which one:
 *   `{ array: "equations", item: 0, slot: "equation" }` in a list, or
 *   `{ array: "cells", row: 0, col: 1, slot: "entry" }` in a grid.
 * @param options - A smaller `size`, if you want one. Anything else you give
 *   becomes an HTML attribute of the slot's element, such as `class`.
 *
 * @returns A marker for the slot, to put inside {@link h}, {@link stack},
 *   {@link beside} or {@link cells}.
 *
 * @example
 * ```ts
 * import { h, renderSlot } from "@bamboo-math/input";
 *
 * // The base at normal size, with a small label after it.
 * h("span", renderSlot("base"), renderSlot("label", { size: "script" }));
 * ```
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
