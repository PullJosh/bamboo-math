import type { ConstantName } from "@math-libraries/structs";
import type { Bead } from "./strand.js";

/**
 * The function names typed as letters, each the name of the known constant it
 * means: `sin` is the constant `sin`. Parsing finds them with
 * `longestNameAt`, and the input's function-name run reader reads them, so
 * what's read as "sine" is what's parsed as sine.
 */
export const functionNames = [
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "arcsin",
  "arccos",
  "arctan",
  "log",
  "ln",
  "exp",
] as const satisfies readonly ConstantName[];

/** One of the `functionNames`. */
export type FunctionName = (typeof functionNames)[number];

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
