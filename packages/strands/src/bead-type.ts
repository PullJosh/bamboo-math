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

/**
 * A [Standard Schema](https://standardschema.dev) that describes a kind of
 * bead's properties, such as a Zod object schema. Its output must be an object
 * that can be written as JSON, because beads are stored and sent as plain data.
 */
export type PropertiesSchema = StandardSchemaV1<
  unknown,
  Record<string, unknown>
>;

/**
 * A `BeadType` describes one kind of bead. A bead is an item in typed math: a
 * character, or a structure such as a fraction. Its type says what the bead is
 * called, what details it carries, and which places inside it hold more math.
 *
 * Bamboo has bead types for common notation, such as {@link char},
 * {@link fraction} and {@link matrix}. To add notation of your own, make a new
 * one with {@link defineBeadType}.
 *
 * @typeParam Name The bead type's name, as a literal type such as `"fraction"`.
 * @typeParam Properties The type of the schema for the beads' properties, or
 *   `undefined` when they have none.
 * @typeParam Layout The type of the bead type's layout, which carries the names
 *   of its slots.
 */
export interface BeadType<
  Name extends string = string,
  Properties extends PropertiesSchema | undefined =
    PropertiesSchema | undefined,
  Layout extends LayoutNode = LayoutNode,
> {
  /**
   * The name of this kind of bead, such as `"fraction"`. Every bead of the type
   * carries it as its `type`. It must be unique among the bead types you use
   * together in an input or a grammar.
   */
  name: Name;
  /**
   * The schema for the beads' properties, such as a character's `value`, or
   * `undefined` when they have none.
   */
  properties: Properties;
  /**
   * Which slots the beads have, meaning places that hold more math, and how
   * those are arranged. A fraction's layout is a column with the numerator
   * above the denominator. A bead type with no slots, such as {@link char}, has
   * an empty {@link row}.
   */
  layout: Layout;
}

/** What a bead's type gives it: its name, properties and layout. */
interface BeadShape {
  name: string;
  properties: PropertiesSchema | undefined;
  layout: LayoutNode;
}

/**
 * Creates a new kind of bead, so that typed math can include notation Bamboo
 * doesn't have, such as absolute value bars drawn as one structure.
 *
 * A bead is one item in typed math. Yours can have slots, which are places
 * inside it where someone can type more math, and properties, which are details
 * such as a color or a style. The result works with {@link bead}, which makes
 * beads of the new type.
 *
 * This only describes the data. To make the bead appear in a math input, also
 * give it a drawing and a spoken reading with `defineBead` from
 * `@bamboo-math/input`. To give it a mathematical meaning, add a parsing rule
 * with {@link defineGrammarPiece}.
 *
 * TypeScript remembers the slot names, so misspelling one later is a type
 * error.
 *
 * @param definition What the new kind of bead is called and what it holds.
 * @param definition.name A name for this kind of bead, such as
 *   `"absoluteValue"`. It's stored in every bead, so changing it later breaks
 *   saved math. It must differ from the names of the other bead types you use.
 * @param definition.properties A [Standard Schema](https://standardschema.dev),
 *   such as a Zod object schema, for details each bead carries besides its
 *   slots. Leave it out if there are none.
 * @param definition.layout The bead's slots and how they're arranged, built
 *   with {@link slot}, {@link optional}, {@link row}, {@link col} and the other
 *   layout functions. Leave it out for a bead with nothing inside it.
 * @returns The bead type, to pass to {@link bead}, or to `defineBead` for
 *   drawing.
 *
 * @throws {Error} If the layout can't work: it uses a name twice, has a slot
 *   whose name isn't a string, puts an {@link optional} slot directly in a slot
 *   array, puts one slot array inside another, or sets `readFrom` or `readBy`
 *   to a value that doesn't fit.
 *
 * @example
 * ```ts
 * import { bead, chars, defineBeadType, row, slot } from "@bamboo-math/strands";
 *
 * const absoluteValue = defineBeadType({
 *   name: "absoluteValue",
 *   layout: row(slot("body")),
 * });
 *
 * // |x+1|
 * const strand = [bead(absoluteValue, {}, { body: chars("x+1") })];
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
}): BeadType<Name, Properties, Layout> {
  const layout = definition.layout ?? (row() as LayoutNode as Layout);
  validateLayout(layout);
  return {
    name: definition.name,
    properties: definition.properties as Properties,
    layout,
  };
}

/**
 * `BeadOf` gives you the precise TypeScript type of one kind of bead. The
 * general {@link Bead} type knows nothing about what's inside.
 * `BeadOf<typeof fraction>` knows that there's a `numerator` and a
 * `denominator`, so your editor can complete the names and catch mistakes.
 *
 * You need it when you write a function that takes one kind of bead. The
 * {@link bead} function already returns this type.
 *
 * The strands inside the slots are plain {@link Strand}s: their beads can be of
 * any type.
 *
 * @typeParam T The bead type, usually written `typeof` its constant, as in
 *   `typeof fraction`.
 *
 * @example
 * ```ts
 * import { fraction, type BeadOf } from "@bamboo-math/strands";
 *
 * function hasEmptyPart(bead: BeadOf<typeof fraction>): boolean {
 *   const { numerator, denominator } = bead.slots;
 *   return numerator.length === 0 || denominator.length === 0;
 * }
 * ```
 */
export type BeadOf<T extends BeadShape> = {
  /** The bead type's name, such as `"fraction"`. */
  type: T["name"];
  /**
   * The bead's properties, as the bead type's schema outputs them, or an empty
   * object when it has no schema.
   */
  properties: T["properties"] extends PropertiesSchema
    ? StandardSchemaV1.InferOutput<T["properties"]>
    : Record<string, never>;
  /** The math inside the bead, keyed by the names in the bead type's layout. */
  slots: SlotsOf<T["layout"]>;
};

/**
 * Makes a bead, which is one item in a piece of typed math, such as a character
 * or a fraction. Put beads in an array to get a {@link Strand}, which a math
 * input can show and {@link parseStructs} can parse.
 *
 * For a run of plain characters, {@link chars} is shorter: `chars("12")` makes
 * two beads.
 *
 * You can leave out slots, which are the places inside a bead that hold more
 * math. A required slot starts empty, an optional one is `null`, meaning it
 * isn't there, and a repeating group, such as the cells of a matrix, starts at
 * its smallest allowed size.
 *
 * @param type The kind of bead to make, such as {@link char} or
 *   {@link fraction}, or one of your own from {@link defineBeadType}.
 * @param properties The bead's details, such as `{ value: "x" }` for a
 *   character. Pass `{}` for a kind with no properties when you need to give
 *   `slots` after it. They aren't checked against the bead type's schema when
 *   the code runs.
 * @param slots The math to put inside the bead, as a strand for each slot by
 *   name. Anything you leave out is filled in.
 *
 * @example
 * ```ts
 * import { bead, char, chars, fraction } from "@bamboo-math/strands";
 *
 * const x = bead(char, { value: "x" });
 *
 * // 1/2, as a fraction
 * const half = bead(fraction, {}, {
 *   numerator: chars("1"),
 *   denominator: chars("2"),
 * });
 *
 * const strand = [x, half];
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
