import type { StandardSchemaV1 } from "@standard-schema/spec";
import type { Strand } from "./strand.js";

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
  Slots extends readonly string[] = readonly string[],
> {
  name: Name;
  properties: Properties;
  slots: Slots;
}

export function defineBeadType<
  const Name extends string,
  Properties extends PropertiesSchema | undefined = undefined,
  const Slots extends readonly string[] = [],
>(definition: {
  name: Name;
  properties?: Properties;
  slots?: Slots;
}): BeadType<Name, Properties, Slots> {
  return {
    name: definition.name,
    properties: definition.properties as Properties,
    slots: definition.slots ?? ([] as readonly string[] as Slots),
  };
}

/** The shape of a bead of the given bead type. Slot contents are untyped strands. */
export type BeadOf<T extends BeadType> = {
  type: T["name"];
  properties: T["properties"] extends PropertiesSchema
    ? StandardSchemaV1.InferOutput<T["properties"]>
    : Record<string, never>;
  slots: Record<T["slots"][number], Strand>;
};

type SlotsInput<T extends BeadType> = [T["slots"][number]] extends [never]
  ? Record<string, never>
  : Partial<Record<T["slots"][number], Strand>>;

/**
 * Creates a bead of the given bead type. Slots that are left out get an empty
 * strand.
 */
export function bead<T extends BeadType>(
  type: T,
  properties: NoInfer<BeadOf<T>["properties"]> = {},
  slots: NoInfer<SlotsInput<T>> = {},
): BeadOf<T> {
  const filledSlots: Record<string, Strand> = {};
  for (const name of type.slots) {
    filledSlots[name] =
      (slots as Record<string, Strand | undefined>)[name] ?? [];
  }
  return { type: type.name, properties, slots: filledSlots } as BeadOf<T>;
}
