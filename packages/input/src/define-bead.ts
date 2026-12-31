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
 * Tells an input how a structure behaves when the user types `/` after it.
 * Pressing `/` makes a fraction, and turns what's just before the caret into
 * its numerator. The role says whether to take the structure into the numerator
 * or stop there.
 *
 * - `"operand"`: `/` takes it. This suits anything that has a value or is part
 *   of one, such as a digit, a root or an exponent.
 * - `"operator"`: `/` stops after it. This suits anything that applies to
 *   what's around it, such as `+`, `=`, `,` or ∑.
 * - `"opening"` and `"closing"`: a bracket. `/` takes a matching pair whole,
 *   with everything inside. It stops after an opening bracket that hasn't been
 *   closed yet.
 *
 * You give a role in the `role` option of {@link defineBead}. Most structures
 * are operands, which is the default.
 */
export type BeadRole = "operand" | "operator" | "opening" | "closing";

/** Says what role a bead plays, for a bead type whose beads differ. */
export type BeadRoleOf<T extends BeadType = BeadType> = (
  bead: BeadOf<T>,
) => BeadRole;

/**
 * A `BeadDefinition` describes one kind of thing that can appear in a math
 * input, such as a fraction: what it's called, where the user can type in it,
 * how it's drawn, and how it's read aloud. Bamboo calls each thing in an input
 * a "bead", so this is the definition of a kind of bead.
 *
 * You get one from {@link defineBead}, and pass it in the `beads` of a plugin.
 * You can also use it anywhere that takes a {@link BeadType}, such as
 * `bead(…)`, which makes a bead of that kind.
 *
 * @typeParam Name - The bead's name, as a string literal type.
 * @typeParam Properties - The type of the schema for the bead's extra data, or
 *   `undefined` if it has none.
 * @typeParam Layout - The type of the bead's layout, which TypeScript uses to
 *   check slot names.
 */
export interface BeadDefinition<
  Name extends string = string,
  Properties extends PropertiesSchema | undefined =
    PropertiesSchema | undefined,
  Layout extends LayoutNode = LayoutNode,
> extends BeadType<Name, Properties, Layout> {
  /** Draws a bead of this kind, as described on {@link defineBead}. */
  render: BeadRender<BeadType<Name, Properties, Layout>>;
  /**
   * Says how a bead of this kind is read aloud: the names of its parts and, if
   * there's a `speech` function, the words to say.
   */
  read: BeadReading<BeadType<Name, Properties, Layout>>;
  /**
   * How a bead of this kind behaves when the user types `/` after it: one
   * {@link BeadRole}, or a function that picks one for each bead. Defaults to
   * `"operand"`, which `/` takes into the numerator.
   */
  role?: BeadRole | BeadRoleOf<BeadType<Name, Properties, Layout>>;
}

/**
 * Creates a new kind of thing that can appear in a math input, such as a bar
 * drawn over an expression. Bamboo calls each item in an input a "bead": a
 * plain character is a bead, and so is a whole fraction.
 *
 * You describe four main things:
 *
 * - `name`: a unique name for this kind of bead
 * - `layout`: the places inside it where the user can type, called "slots". A
 *   fraction has two: its numerator and denominator.
 * - `render`: how it looks on the page
 * - `read`: how a screen reader says it
 *
 * To use the bead in an input, add it to a plugin with {@link definePlugin}. To
 * support copying it as LaTeX or plain text, also give the plugin
 * `formatPieces`, as in the example below. To let people type it, give the
 * plugin a shorthand ({@link defineShorthand}) or a key handler
 * ({@link defineKeyHandler}) that inserts it.
 *
 * TypeScript checks the slot and property names you use in each of these
 * against the layout and properties you gave.
 *
 * @param definition - The description of the bead.
 *
 * @returns The definition, ready for a plugin's `beads`. It also works as a
 *   bead type, so you can make one of these beads with `bead(overline)`.
 *
 * @throws The same errors as {@link defineBeadType}, for a layout that reuses a
 *   name or is otherwise malformed.
 *
 * @example
 * ```ts
 * import { defineLatexPiece } from "@bamboo-math/latex";
 * import {
 *   defineBead,
 *   definePlugin,
 *   defineShorthand,
 *   h,
 *   readSlot,
 *   renderSlot,
 * } from "@bamboo-math/input";
 * import { definePlainTextPiece } from "@bamboo-math/plain-text";
 * import { bead, row, slot } from "@bamboo-math/strands";
 *
 * const overline = defineBead({
 *   name: "overline",
 *   layout: row(slot("body")),
 *   // Your CSS draws the bar, such as with `border-top`.
 *   render: () => h("span", { class: "overline" }, renderSlot("body")),
 *   read: {
 *     name: "overline",
 *     slots: { body: { name: "body" } },
 *     speech: () => ["overline", readSlot("body"), "end overline"],
 *   },
 * });
 *
 * // How to write it as LaTeX: \overline{x}
 * const overlineLatex = defineLatexPiece("overline", () => ({
 *   writers: {
 *     overline: (_, write) => ["\\overline{", write("body"), "}"],
 *   },
 * }));
 *
 * // How to write it as plain text: bar(x)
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
 *   // Typing "bar" makes one, with the caret inside it.
 *   shorthands: [
 *     defineShorthand({
 *       match: "bar",
 *       replace: [bead(overline)],
 *       caret: { path: [{ bead: 0, slot: "body" }], gap: 0 },
 *     }),
 *   ],
 * }));
 * ```
 */
export function defineBead<
  const Name extends string,
  Properties extends PropertiesSchema | undefined = undefined,
  Layout extends LayoutNode = RowNode<[]>,
>(definition: {
  /**
   * A unique name for this kind of bead, such as `"overline"`. If you publish
   * your plugin, put a name of your own in front, as in `"acme/overline"`, so
   * it can't clash with anyone else's.
   */
  name: Name;
  /**
   * A schema for extra data that each bead carries, such as which separator a
   * piecewise function is drawn with. It can come from any library that
   * supports Standard Schema, such as Zod. Leave it out if there's no extra
   * data. What the user types goes in slots, not here.
   */
  properties?: Properties;
  /**
   * The places inside the bead where the user can type, called slots, and how
   * they're arranged, so that the arrow keys know where to go. Build it with
   * functions from `@bamboo-math/strands`:
   *
   * - `row(slot("body"))` has one slot.
   * - `col(slot("numerator"), slot("denominator"))` has one above the other.
   * - `optional("index")` makes a slot that can be missing.
   *
   * Leave it out for something with nothing to type in, such as a special
   * symbol.
   */
  layout?: Layout;
  /**
   * Draws the bead. Return an element made with {@link h}, or with a helper
   * such as {@link stack}, {@link beside}, {@link cells} or {@link mark}. Put
   * {@link renderSlot} wherever a slot goes, and the input fills in what the
   * user has typed there.
   *
   * The function receives an object with the bead's `type` (its name),
   * `properties` and `slots`. `slots` says which slots there are, but not
   * what's in them: `true` or `false` for a single slot, the number of items
   * for a list of slots, and `{ rows, cols }` for a grid.
   */
  render: NoInfer<BeadRender<BeadType<Name, Properties, Layout>>>;
  /**
   * Says how a screen reader reads the bead. It's an object with these entries:
   *
   * - `name`: what the bead is called, such as `"fraction"`.
   * - `slots`: a spoken name for each slot, such as
   *   `{ numerator: { name: "numerator", short: "num" } }`. `short` is for
   *   users who choose to hear less detail, and can be left out. Every slot
   *   needs a name.
   * - `arrays`: for each list or grid of slots, what one item is called, such
   *   as `{ rows: { item: "row" } }`.
   * - `speech`: a function that returns the words to say, as an array of
   *   strings with {@link readSlot} wherever a slot's contents are read. It
   *   receives the bead and a context whose `verbosity` says how much detail
   *   the user wants.
   *
   * Without `speech`, the bead is read using its names, as in "Start ratio,
   * antecedent, 1, consequent, x, End ratio".
   */
  read: NoInfer<BeadReading<BeadType<Name, Properties, Layout>>>;
  /**
   * How this bead behaves when the user types `/` after it. Pressing `/` turns
   * what's just before the cursor into a numerator, and `role` tells it where
   * to stop. Most beads can leave this out. Use `"operator"` for symbols like
   * `∑`, so that typing `/` after `∑ n` puts only the `n` in the numerator. See
   * {@link BeadRole} for the other values. Pass a function if it depends on the
   * bead.
   *
   * You don't need a role for an operator that goes between two things, such as
   * `+`, if your input's grammar already reads it that way, using an infix
   * parselet with an `operator` test. The grammar's answer is used instead of
   * the role.
   */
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
