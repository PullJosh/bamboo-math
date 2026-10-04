import type { StandardSchemaV1 } from "@standard-schema/spec";
import {
  fillSlots,
  row,
  validateLayout,
  type LayoutNode,
  type RowNode,
  type SlotsInputOf,
  type SlotsOf,
} from "./layout.js";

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
}

/**
 * Throws if the layout reuses a name, has a slot that isn't named by a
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
}): BeadType<Name, Properties, Layout> {
  const layout = definition.layout ?? (row() as LayoutNode as Layout);
  validateLayout(layout);
  return {
    name: definition.name,
    properties: definition.properties as Properties,
    layout,
  };
}

/** The shape of a bead of the given bead type. Slot contents are untyped strands. */
export type BeadOf<T extends BeadType> = {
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
