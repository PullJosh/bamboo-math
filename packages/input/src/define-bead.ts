import {
  defineBeadType,
  type ArrayNamesOf,
  type BeadType,
  type LayoutNode,
  type PropertiesSchema,
  type RowNode,
  type SlotAddressOf,
  type SlotNamesOf,
} from "@math-libraries/beads";
import type { BeadReader, BeadReaders, SlotNames } from "./reading.js";
import type {
  BeadRenderers,
  ElementDescription,
  RenderedBead,
} from "./renderer.js";

// A bead type defined together with how it's drawn and read aloud (ADR
// 0029), so neither takes a reference to it.

/**
 * How the beads of a bead type are read aloud, as `defineBead` takes it:
 * the bead's spoken name, a name for every slot, a name for each slot
 * array's items, and optionally `speech`. `slots` may be left out only for
 * a bead type with no slots, and `arrays` for one with no slot arrays.
 */
export type BeadReading<T extends BeadType = BeadType> = {
  /** The bead's spoken name, such as "fraction". */
  name: string;
  /** How one bead reads at a verbosity, with slot markers for its slots. */
  speech?: BeadReader<T>["speech"];
} & ([SlotNamesOf<T["layout"]>] extends [never]
  ? { slots?: Readonly<Record<string, never>> }
  : { slots: Readonly<Record<SlotNamesOf<T["layout"]>, SlotNames>> }) &
  ([ArrayNamesOf<T["layout"]>] extends [never]
    ? { arrays?: Readonly<Record<string, never>> }
    : {
        arrays: Readonly<Record<ArrayNamesOf<T["layout"]>, { item: string }>>;
      });

/**
 * How the beads of a bead type are drawn, given only the bead (see
 * `RenderedBead`): one element, built with `h` and `renderSlot`.
 */
export type BeadRender<T extends BeadType = BeadType> = (
  bead: RenderedBead<T>,
) => ElementDescription<SlotAddressOf<T["layout"]>>;

/**
 * A bead type that carries how its beads are drawn (`render`) and read
 * aloud (`read`). It's a bead type, so it goes anywhere one does.
 */
export interface BeadDefinition<
  Name extends string = string,
  Properties extends PropertiesSchema | undefined =
    PropertiesSchema | undefined,
  Layout extends LayoutNode = LayoutNode,
> extends BeadType<Name, Properties, Layout> {
  render: BeadRender<BeadType<Name, Properties, Layout>>;
  read: BeadReading<BeadType<Name, Properties, Layout>>;
}

/**
 * Defines a bead type with how its beads are drawn and read aloud. `render`
 * is given only the bead and returns one element, built with `h` and
 * `renderSlot`; `read` names the bead, every slot and each slot array's
 * items, as a bead reader does. Slot names and properties in both are
 * checked against the layout and properties schema. Throws as
 * `defineBeadType` does.
 */
export function defineBead<
  const Name extends string,
  Properties extends PropertiesSchema | undefined = undefined,
  Layout extends LayoutNode = RowNode<[]>,
>(definition: {
  name: Name;
  properties?: Properties;
  layout?: Layout;
  render: NoInfer<BeadRender<BeadType<Name, Properties, Layout>>>;
  read: NoInfer<BeadReading<BeadType<Name, Properties, Layout>>>;
}): BeadDefinition<Name, Properties, Layout> {
  const { render, read, ...type } = definition;
  return { ...defineBeadType<Name, Properties, Layout>(type), render, read };
}

/**
 * The bead renderers, with the own `render` of each bead type in
 * `beadTypes` that has one in place of any listed for it.
 */
export function withOwnRenderers(
  beadTypes: readonly BeadType[],
  renderers: BeadRenderers,
): BeadRenderers {
  const own = beadTypes.filter(isBeadDefinition);
  if (own.length === 0) return renderers;
  return {
    ...renderers,
    ...Object.fromEntries(
      own.map(({ name, render }) => [name, { beadType: name, render }]),
    ),
  };
}

/**
 * The bead readers, with the own `read` of each bead type in `beadTypes`
 * that has one in place of any listed for it.
 */
export function withOwnReaders(
  beadTypes: readonly BeadType[],
  readers: BeadReaders,
): BeadReaders {
  const own = beadTypes.filter(isBeadDefinition);
  if (own.length === 0) return readers;
  return {
    ...readers,
    ...Object.fromEntries(
      own.map(({ name, read }): [string, BeadReader] => [
        name,
        {
          beadType: name,
          name: read.name,
          slots: read.slots ?? {},
          arrays: read.arrays ?? {},
          ...(read.speech && { speech: read.speech }),
        },
      ]),
    ),
  };
}

/** Whether a bead type was defined with `defineBead`. */
function isBeadDefinition(type: BeadType): type is BeadDefinition {
  return "render" in type && "read" in type;
}
