import { char } from "../bead-types.js";
import { bead } from "../bead-type.js";
import type { BeadSerializers } from "../bead-type.js";
import type { Bead } from "../strand.js";

export { bindersGrammar } from "./binders.js";

/**
 * AI-GENERATED DESCRIPTION: Bead serializers for bead types made in tests,
 * which write every bead as its bead type's name: `\text{name}` in LaTeX.
 * Use them where a test needs a bead type but doesn't care how it's
 * written.
 */
export const testSerializers = {
  plainText: ({ type }: { type: string }) => ({ text: type, closed: true }),
  latex: ({ type }: { type: string }) => `\\text{${type}}`,
} satisfies BeadSerializers;

/**
 * AI-GENERATED DESCRIPTION: A strand of char beads, one for each character
 * of `text`, as if it were typed.
 *
 * @example
 * ```ts
 * import { chars } from "@math-libraries/strands/fixtures";
 *
 * const strand = chars("2x+1"); // four char beads
 * ```
 */
export function chars(text: string): Bead[] {
  return [...text].map((value) => bead(char, { value }));
}
