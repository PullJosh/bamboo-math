import type { Bead } from "./strand.js";

/**
 * AI-GENERATED DESCRIPTION: The longest of `names` spelled by the char beads
 * starting at index `start`, or `undefined` when none is. Of names with the
 * same length, the one listed first wins. Matching is case-sensitive and
 * ignores what comes before `start`, so `sin` is found at index 1 of
 * `xsiny`.
 *
 * @example
 * ```ts
 * import { longestNameAt } from "@math-libraries/strands";
 * import { chars } from "@math-libraries/strands/fixtures";
 *
 * longestNameAt(chars("xsinhy"), 1, ["sin", "sinh"]); // → "sinh"
 * longestNameAt(chars("xsinhy"), 0, ["sin", "sinh"]); // → undefined
 * ```
 */
export function longestNameAt(
  strand: readonly Bead[],
  start: number,
  names: readonly string[],
): string | undefined {
  let found: string | undefined;
  let foundLength = 0;
  for (const name of names) {
    const letters = [...name];
    if (letters.length <= foundLength) continue;
    const spelled = letters.every((letter, i) => {
      const bead = strand[start + i];
      return bead?.type === "char" && bead.properties.value === letter;
    });
    if (spelled) {
      found = name;
      foundLength = letters.length;
    }
  }
  return found;
}
