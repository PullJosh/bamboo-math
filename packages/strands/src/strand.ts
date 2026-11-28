import type { SlotContents } from "./layout.js";

/**
 * AI-GENERATED DESCRIPTION: An ordered list of beads. The root strand holds an
 * input's whole contents, and every slot holds one strand of its own.
 *
 * @example
 * ```ts
 * import { bead, char, fraction, type Strand } from "@math-libraries/strands";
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
 * AI-GENERATED DESCRIPTION: One item in a strand, such as a character or a
 * fraction. A bead is plain data that survives `JSON.stringify` and
 * `JSON.parse` unchanged, so strands can be stored and sent as they are.
 * Make one with {@link bead} rather than by hand, so that its slots are
 * filled in.
 */
export interface Bead {
  /** AI-GENERATED DESCRIPTION: The `name` of the bead's {@link BeadType}. */
  type: string;
  /**
   * AI-GENERATED DESCRIPTION: The values the bead type's properties schema
   * describes, such as a char's `value`. Empty for a bead type with no
   * properties.
   */
  properties: Record<string, unknown>;
  /**
   * AI-GENERATED DESCRIPTION: The contents of every slot and slot array in
   * the bead type's layout, keyed by name: a strand for a slot, `null` for an
   * absent optional slot, and an array of items for a slot array.
   */
  slots: Record<string, SlotContents>;
}
