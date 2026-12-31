import type { SlotContents } from "./layout.js";

/**
 * A `Strand` holds math as it was typed. It's an array much like a list of
 * characters, except that an item can also be a whole structure, such as a
 * fraction. Each item is called a bead.
 *
 * Strands are how a math input stores its contents. Use one to give an input
 * its contents, to save what someone typed, or to build typed math in code. For
 * plain characters, {@link chars} is the shortest way: `chars("x+1")`.
 *
 * Math nests because a bead can hold more strands. A fraction bead has one for
 * its numerator and one for its denominator, and each of those places is called
 * a slot. The outermost strand, which isn't in any slot, is called the root
 * strand.
 *
 * A strand says nothing about what the math means, so unfinished math such as
 * `x+` is fine. To find out what it means, pass it to {@link parseStructs}.
 *
 * @example
 * ```ts
 * import { bead, char, fraction, type Strand } from "@bamboo-math/strands";
 *
 * // x + 1/2
 * const strand: Strand = [
 *   bead(char, { value: "x" }),
 *   bead(char, { value: "+" }),
 *   bead(fraction, {}, {
 *     numerator: [bead(char, { value: "1" })],
 *     denominator: [bead(char, { value: "2" })],
 *   }),
 * ];
 * ```
 */
export type Strand = Bead[];

// Beads are plain data: strands ADR 0001.
/**
 * A `Bead` is one item in a {@link Strand}, which is a piece of math as it was
 * typed. Most beads are single characters. Others are whole structures, such as
 * a fraction with its numerator and denominator inside.
 *
 * Make beads with the {@link bead} function rather than by hand, because it
 * fills in any parts you leave out. You'll mostly use this type for beads you
 * receive, such as when you loop over the contents of an input.
 *
 * A bead is plain data that survives `JSON.stringify` and `JSON.parse`
 * unchanged, so you can store strands and send them to a server as they are.
 *
 * @example
 * ```ts
 * import { chars, type Bead } from "@bamboo-math/strands";
 *
 * const isDigit = (bead: Bead) =>
 *   bead.type === "char" && /[0-9]/.test(String(bead.properties.value));
 *
 * chars("12+x").filter(isDigit).length; // → 2
 * ```
 */
export interface Bead {
  /**
   * What kind of bead this is, such as `"char"` or `"fraction"`. It's the
   * `name` of the bead's {@link BeadType}.
   */
  type: string;
  /**
   * Details about the bead other than the math inside it, such as a character's
   * `value`. Which properties there are depends on the kind of bead. Many
   * kinds, such as fractions, have none, and then this is an empty object.
   */
  properties: Record<string, unknown>;
  /**
   * The math inside the bead, keyed by the name of each place that holds some.
   * A fraction has `numerator` and `denominator`, for example, each holding a
   * strand.
   *
   * An optional slot the bead doesn't have is `null`, such as the index of a
   * plain square root. A repeating group of slots, such as the cells of a
   * matrix, is an array of items. See {@link SlotContents} for each shape.
   */
  slots: Record<string, SlotContents>;
}
