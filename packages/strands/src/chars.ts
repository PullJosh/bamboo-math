import { bead } from "./bead-type.js";
import { char } from "./bead-types.js";
import type { Strand } from "./strand.js";

/**
 * Turns a string into typed math, with one item for each character. It's the
 * quickest way to build a {@link Strand}, which is how Bamboo stores math as it
 * was typed.
 *
 * Every character stays a character. `chars("1/2")` gives a `1`, a slash and a
 * `2`, not a fraction, because nothing in the text is interpreted. To turn text
 * into structures such as fractions, read it with a format instead, such as
 * `plainText()` from `@bamboo-math/plain-text` or `latex()` from
 * `@bamboo-math/latex`. You can also build a structure with {@link bead}, using
 * `chars` for the parts inside it.
 *
 * @param text The characters to use, in order. Spaces become beads too.
 * @returns A strand of {@link char} beads.
 *
 * @example
 * ```ts
 * import { bead, chars, fraction } from "@bamboo-math/strands";
 *
 * const strand = chars("2x+1"); // four char beads
 *
 * const half = bead(fraction, {}, {
 *   numerator: chars("1"),
 *   denominator: chars("2"),
 * });
 * ```
 */
export function chars(text: string): Strand {
  return [...text].map((value) => bead(char, { value }));
}
