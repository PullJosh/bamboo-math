import {
  defineBeadType,
  type BeadOf,
  type BeadType,
  type LayoutNode,
  type RowNode,
} from "@bamboo-math/strands";
import {
  type ArrayNamesOf,
  type PropertiesSchema,
  type SlotAddressOf,
  type SlotNamesOf,
} from "./strand-helpers.js";
import type { BeadReader, SlotNames } from "./reading.js";
import type { ElementDescription, RenderedBead } from "./renderer.js";

// A bead type defined together with how it's drawn and read aloud (ADR
// 0029), so neither takes a reference to it.

/**
 * How the beads of a bead type are read aloud: the
 * `read` part of a {@link defineBead} definition.
 *
 * It names the bead, every slot (`slots`) and one item of each slot array
 * (`arrays`, such as `{ rows: { item: "row" } }`). `slots` can be left out
 * only when the layout has no slots, and `arrays` only when it has no slot
 * arrays. Without `speech`, beads are read in a generic form built from
 * these names.
 */
export type BeadReading<T extends BeadType = BeadType> = {
  /** The bead's spoken name, such as "fraction". */
  name: string;
  /**
   * Reads one bead as words with
   * {@link readSlot} markers where its slots are read. The context gives the
   * verbosity and what the bead is nested in.
   */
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
 * Draws the beads of a bead type: the `render` part
 * of a {@link defineBead} definition.
 *
 * It returns one element built with {@link h} and the drawing helpers, with a
 * {@link renderSlot} marker for each slot. It's given only the bead's type,
 * properties and which slots are present, never their contents, so the same
 * bead always draws the same way.
 */
export type BeadRender<T extends BeadType = BeadType> = (
  bead: RenderedBead<T>,
) => ElementDescription<SlotAddressOf<T["layout"]>>;

// Input ADR 0042.
/**
 * What part a bead plays among the beads beside it
 * in its strand, which decides how much `/` takes into a numerator:
 *
 * - `"operand"`: something with a value, or part of it, such as a digit, a
 *   root or an exponent. `/` takes it.
 * - `"operator"`: something that applies to what's after it or on both sides
 *   of it, such as `+`, `=`, `,` or `∑`. `/` stops after it.
 * - `"opening"` and `"closing"`: brackets. `/` takes a pair whole, and stops
 *   after an opening bracket that isn't closed yet.
 */
export type BeadRole = "operand" | "operator" | "opening" | "closing";

/** Says what role a bead plays, for a bead type whose beads differ. */
export type BeadRoleOf<T extends BeadType = BeadType> = (
  bead: BeadOf<T>,
) => BeadRole;

/**
 * A bead type together with how its beads are drawn
 * and read aloud, as made by {@link defineBead}. It can be used anywhere a
 * plain {@link BeadType} can.
 */
export interface BeadDefinition<
  Name extends string = string,
  Properties extends PropertiesSchema | undefined =
    PropertiesSchema | undefined,
  Layout extends LayoutNode = LayoutNode,
> extends BeadType<Name, Properties, Layout> {
  /** Draws a bead of this type. */
  render: BeadRender<BeadType<Name, Properties, Layout>>;
  /** How a bead of this type is read aloud. */
  read: BeadReading<BeadType<Name, Properties, Layout>>;
  /**
   * What part a bead of this type plays among the
   * beads beside it, `"operand"` by default.
   */
  role?: BeadRole | BeadRoleOf<BeadType<Name, Properties, Layout>>;
}

/**
 * Defines a bead type along with how its beads are
 * drawn and read aloud, ready to put in a plugin's `beads`.
 *
 * `name`, `properties` and `layout` are the same as for
 * {@link defineBeadType}. `render` draws a bead and `read` says how it's read
 * aloud. How a bead is written as text, in formats such as LaTeX, is up to
 * format pieces, which go in the plugin's `formatPieces` beside it. TypeScript
 * checks the slot names and properties used in all of them
 * against the layout and the properties schema.
 *
 * `role` says what part a bead plays among the beads beside it, which decides
 * how much `/` takes into a numerator. Leave it out for something with a
 * value, such as a root. Give `"operator"` for a sign that applies to the
 * beads after it, as `∑` does, so that `/` after `∑ n` takes only the `n`. An
 * operator between two operands that your grammar piece reads with an infix
 * parselet that has an `operator` test needs no role: the grammar's word is
 * taken over the role.
 *
 * @throws The same errors as {@link defineBeadType}, for a layout that reuses
 *   a name or is otherwise malformed.
 *
 * @example
 * ```ts
 * import { defineLatexPiece } from "@bamboo-math/latex";
 * import {
 *   defineBead,
 *   definePlugin,
 *   h,
 *   readSlot,
 *   renderSlot,
 * } from "@bamboo-math/input";
 * import { definePlainTextPiece } from "@bamboo-math/plain-text";
 * import { row, slot } from "@bamboo-math/strands";
 *
 * const overline = defineBead({
 *   name: "overline",
 *   layout: row(slot("body")),
 *   render: () => h("span", { class: "overline" }, renderSlot("body")),
 *   read: {
 *     name: "overline",
 *     slots: { body: { name: "body" } },
 *     speech: () => ["overline", readSlot("body"), "end overline"],
 *   },
 * });
 *
 * const overlineLatex = defineLatexPiece("overline", () => ({
 *   writers: {
 *     overline: (_, write) => ["\\overline{", write("body"), "}"],
 *   },
 * }));
 *
 * const overlinePlainText = definePlainTextPiece("overline", () => ({
 *   writers: {
 *     overline: (_, write) => ({
 *       text: `bar(${write("body").text})`,
 *       closed: true,
 *     }),
 *   },
 * }));
 *
 * const overlines = definePlugin("overlines", () => ({
 *   beads: [overline],
 *   formatPieces: [overlineLatex(), overlinePlainText()],
 * }));
 * ```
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
  role?: NoInfer<BeadRole | BeadRoleOf<BeadType<Name, Properties, Layout>>>;
}): BeadDefinition<NoInfer<Name>, NoInfer<Properties>, NoInfer<Layout>> {
  // The return type is NoInfer: inside a plugin's `beads`, the contextual
  // type (any bead definition) would otherwise infer the layout and
  // properties as `any`.
  const { render, read, role, ...type } = definition;
  return {
    ...defineBeadType<Name, Properties, Layout>(type),
    render,
    read,
    ...(role && { role }),
  };
}
