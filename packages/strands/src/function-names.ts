import type { Bead } from "./strand.js";

/**
 * The longest of `names` spelled by the char beads from `start` in a strand,
 * or nothing if none is. Of names the same length, the first given wins.
 * Names are matched case-sensitively, and anywhere in a run of chars: in
 * `xsiny`, `sin` is spelled from 1.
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
