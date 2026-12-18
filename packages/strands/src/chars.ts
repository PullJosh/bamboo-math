import { bead } from "./bead-type.js";
import { char } from "./bead-types.js";
import type { Strand } from "./strand.js";

/**
 * A strand of {@link char} beads, one for each
 * character of `text`, as if it were typed.
 *
 * @example
 * ```ts
 * import { chars } from "@bamboo-math/strands";
 *
 * const strand = chars("2x+1"); // four char beads
 * ```
 */
export function chars(text: string): Strand {
  return [...text].map((value) => bead(char, { value }));
}
