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

/** A Standard Schema describing a bead's properties. Its output must be JSON-serializable. */
export type PropertiesSchema = StandardSchemaV1<
  unknown,
  Record<string, unknown>
>;

/** The definition of a kind of bead. */
export interface BeadType<
  Name extends string = string,
  Properties extends PropertiesSchema | undefined =
    PropertiesSchema | undefined,
  Layout extends LayoutNode = LayoutNode,
> {
  name: Name;
  properties: Properties;
  /** The normalized layout. A bead type with no slots has an empty row. */
  layout: Layout;
  /** How its beads are written as plain text and LaTeX (root ADR 0003). */
  serialize: BeadSerializers<Name, Properties, Layout>;
}

/** What a bead's type gives it: its name, properties and layout. */
interface BeadShape {
  name: string;
  properties: PropertiesSchema | undefined;
  layout: LayoutNode;
}

/**
 * How the beads of a bead type are written out, as plain text and as LaTeX
 * (see `serializePlainText` and `serializeLatex`). Each is given the bead
 * and `write`, which writes one of its slots, an absent one as empty. A bead
 * is written as typed, whether or not it parses.
 */
export interface BeadSerializers<
  Name extends string = string,
  Properties extends PropertiesSchema | undefined =
    PropertiesSchema | undefined,
  Layout extends LayoutNode = LayoutNode,
> {
  /**
   * The bead as ASCII plain text, in AsciiMath's spellings, and whether it's
   * closed. A bead that isn't is written in parentheses where what's beside
   * it would stick to it: `(1/2)x`. Put a slot that isn't closed in
   * parentheses with `grouped`.
   */
  plainText(
    bead: BeadOf<{ name: Name; properties: Properties; layout: Layout }>,
    write: (address: SlotAddressOf<Layout>) => PlainText,
  ): PlainText;
  /** The bead as LaTeX: `\frac{1}{2}`. */
  latex(
    bead: BeadOf<{ name: Name; properties: Properties; layout: Layout }>,
    write: (address: SlotAddressOf<Layout>) => string,
  ): string;
}

/**
 * Defines a bead type: its name, properties, layout and serializers. Throws
 * if the layout reuses a name, has a slot that isn't named by a
 * string, puts `optional` directly in a slot array, or nests slot arrays.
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

/** The shape of a bead of the given bead type. Slot contents are untyped strands. */
export type BeadOf<T extends BeadShape> = {
  type: T["name"];
  properties: T["properties"] extends PropertiesSchema
    ? StandardSchemaV1.InferOutput<T["properties"]>
    : Record<string, never>;
  slots: SlotsOf<T["layout"]>;
};

/**
 * Creates a bead of the given bead type. Anything left out of `slots` is
 * filled in: a required slot with an empty strand, an optional slot with
 * `null`, and a slot array with its minimum number of empty items.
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
