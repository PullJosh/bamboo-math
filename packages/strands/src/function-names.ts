import type { ConstantName } from "@math-libraries/structs";
import type { Bead } from "./strand.js";

/**
 * The functions structs knows, each typed as the name of its constant: `sin`
 * is the constant `sin`. They're the name parselet's `functions` by default,
 * and the input's `names` plugin gives the same names to parsing and reading
 * aloud, so what's read as "sine" is what's parsed as sine.
 */
export const knownFunctions = [
  "sin",
  "cos",
  "tan",
  "sec",
  "csc",
  "cot",
  "arcsin",
  "arccos",
  "arctan",
  "sinh",
  "cosh",
  "tanh",
  "sech",
  "csch",
  "coth",
  "log",
  "ln",
  "exp",
] as const satisfies readonly ConstantName[];

/** One of the `knownFunctions`: a function name that's a known constant. */
export type KnownFunction = (typeof knownFunctions)[number];

/** Whether `name` is one of the `knownFunctions`. */
export function isKnownFunction(name: string): name is KnownFunction {
  return (knownFunctions as readonly string[]).includes(name);
}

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
