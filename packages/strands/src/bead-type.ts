import type { StandardSchemaV1 } from "@standard-schema/spec";
import {
  fillSlots,
  row,
  validateLayout,
  type LayoutNode,
  type RowNode,
  type SlotAddressOf,
  type SlotsInputOf,
  type SlotsOf,
} from "./layout.js";
import type { PlainText } from "./serialize.js";

/**
 * AI-GENERATED DESCRIPTION: A [Standard Schema](https://standardschema.dev)
 * for a bead type's properties, such as a Zod object schema. Its output must
 * be a JSON-serializable object, because beads are stored and sent as plain
 * data.
 */
export type PropertiesSchema = StandardSchemaV1<
  unknown,
  Record<string, unknown>
>;

/**
 * AI-GENERATED DESCRIPTION: The definition of a kind of bead: its name, the
 * properties its beads carry, the slots they contain, and how they are
 * written as plain text and LaTeX. Make one with {@link defineBeadType}.
 */
export interface BeadType<
  Name extends string = string,
  Properties extends PropertiesSchema | undefined =
    PropertiesSchema | undefined,
  Layout extends LayoutNode = LayoutNode,
> {
  /**
   * AI-GENERATED DESCRIPTION: The name every bead of this type carries as its
   * `type`. It must be unique among the bead types an input or a grammar
   * knows.
   */
  name: Name;
  /**
   * AI-GENERATED DESCRIPTION: The schema for the beads' properties, or
   * `undefined` when they have none.
   */
  properties: Properties;
  /**
   * AI-GENERATED DESCRIPTION: How the beads' slots and slot arrays are
   * arranged and read. A bead type with no slots has an empty {@link row}.
   */
  layout: Layout;
  // Bead types serialize themselves: root ADR 0003.
  /** AI-GENERATED DESCRIPTION: How the beads are written as plain text and LaTeX. */
  serialize: BeadSerializers<Name, Properties, Layout>;
}

/** What a bead's type gives it: its name, properties and layout. */
interface BeadShape {
  name: string;
  properties: PropertiesSchema | undefined;
  layout: LayoutNode;
}

/**
 * AI-GENERATED DESCRIPTION: How the beads of one bead type are written as
 * plain text and as LaTeX, for {@link serializePlainText} and
 * {@link serializeLatex}. Each serializer receives the bead and a `write`
 * function that returns one of its slots already written; an absent
 * optional slot is written as empty. A bead is written as it was typed,
 * whether or not its contents parse.
 */
export interface BeadSerializers<
  Name extends string = string,
  Properties extends PropertiesSchema | undefined =
    PropertiesSchema | undefined,
  Layout extends LayoutNode = LayoutNode,
> {
  /**
   * AI-GENERATED DESCRIPTION: Writes the bead as ASCII plain text using
   * AsciiMath's spellings, and says whether the result is closed. The caller
   * wraps a bead that isn't closed in parentheses when the beads beside it
   * would otherwise stick to it, as in `(1/2)x`. Slots written inside the
   * bead are not wrapped for you: where one needs parentheses, wrap its
   * `text` in them unless it's `closed`.
   */
  plainText(
    bead: BeadOf<{ name: Name; properties: Properties; layout: Layout }>,
    write: (address: SlotAddressOf<Layout>) => PlainText,
  ): PlainText;
  /** AI-GENERATED DESCRIPTION: Writes the bead as LaTeX, such as `\frac{1}{2}`. */
  latex(
    bead: BeadOf<{ name: Name; properties: Properties; layout: Layout }>,
    write: (address: SlotAddressOf<Layout>) => string,
  ): string;
}

/**
 * AI-GENERATED DESCRIPTION: Defines a bead type from its name, properties
 * schema, layout and serializers. Without a `layout`, its beads have no
 * slots. The slot names in the layout carry through the types to
 * {@link bead} and to the serializers' `write`, so a misspelled slot name is
 * a type error.
 *
 * @throws {Error} If the layout uses a name twice, has a slot whose name
 * isn't a string, puts an {@link optional} slot directly in a slot array,
 * nests one slot array inside another, or reads a group from a side it
 * doesn't have.
 *
 * @example
 * ```ts
 * import { defineBeadType, row, slot } from "@math-libraries/strands";
 *
 * const absoluteValue = defineBeadType({
 *   name: "absoluteValue",
 *   layout: row(slot("body")),
 *   serialize: {
 *     plainText: (_bead, write) => ({
 *       text: `abs(${write({ slot: "body" }).text})`,
 *       closed: true,
 *     }),
 *     latex: (_bead, write) => `\\left|${write({ slot: "body" })}\\right|`,
 *   },
 * });
 * ```
 */
export function defineBeadType<
  const Name extends string,
  Properties extends PropertiesSchema | undefined = undefined,
  Layout extends LayoutNode = RowNode<[]>,
>(definition: {
  name: Name;
  properties?: Properties;
  layout?: Layout;
  serialize: NoInfer<BeadSerializers<Name, Properties, Layout>>;
}): BeadType<Name, Properties, Layout> {
  const layout = definition.layout ?? (row() as LayoutNode as Layout);
  validateLayout(layout);
  return {
    name: definition.name,
    properties: definition.properties as Properties,
    layout,
    serialize: definition.serialize,
  };
}

/**
 * AI-GENERATED DESCRIPTION: The type of a bead of the given bead type. Its
 * `type` is the bead type's name, its `properties` are the schema's output,
 * and its `slots` are keyed by the layout's slot and slot array names. The
 * strands inside the slots are untyped.
 *
 * @example
 * ```ts
 * import { fraction, type BeadOf } from "@math-libraries/strands";
 *
 * type FractionBead = BeadOf<typeof fraction>;
 * ```
 */
export type BeadOf<T extends BeadShape> = {
  /** AI-GENERATED DESCRIPTION: The bead type's name. */
  type: T["name"];
  /**
   * AI-GENERATED DESCRIPTION: The output type of the bead type's properties
   * schema, or an empty object when it has none.
   */
  properties: T["properties"] extends PropertiesSchema
    ? StandardSchemaV1.InferOutput<T["properties"]>
    : Record<string, never>;
  /** AI-GENERATED DESCRIPTION: The bead's slots, keyed by the layout's names. */
  slots: SlotsOf<T["layout"]>;
};

/**
 * AI-GENERATED DESCRIPTION: Makes a bead of the given bead type. Slots left
 * out of `slots` are filled in: a required slot with an empty strand, an
 * optional slot with `null`, and a slot array with its minimum number of
 * items. The properties are not checked against the bead type's schema.
 *
 * @example
 * ```ts
 * import { bead, char, fraction } from "@math-libraries/strands";
 *
 * const half = bead(fraction, {}, {
 *   numerator: [bead(char, { value: "1" })],
 *   denominator: [bead(char, { value: "2" })],
 * });
 * ```
 */
export function bead<T extends BeadType>(
  type: T,
  properties: NoInfer<BeadOf<T>["properties"]> = {},
  slots: NoInfer<SlotsInputOf<T["layout"]>> = {} as never,
): BeadOf<T> {
  return {
    type: type.name,
    properties,
    slots: fillSlots(type.layout, slots),
  } as BeadOf<T>;
}
