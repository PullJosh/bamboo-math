import type { Format, FormatPiece } from "@bamboo-math/strands";
import { defineLatexPreset, latexFormat, type LatexPart } from "./format.js";
import {
  integralsLatex,
  limitsLatex,
  productsLatex,
  sumsLatex,
} from "./pieces/big-operators.js";
import { fractionsLatex } from "./pieces/fractions.js";
import { groupsLatex } from "./pieces/groups.js";
import { matricesLatex } from "./pieces/matrices.js";
import { namesLatex } from "./pieces/names.js";
import { piecewiseLatex } from "./pieces/piecewise.js";
import { radicalsLatex } from "./pieces/radicals.js";
import { scriptsLatex } from "./pieces/scripts.js";
import { symbolsLatex } from "./pieces/symbols.js";
import { systemsLatex } from "./pieces/systems.js";
import type { LatexToken } from "./tokens.js";

/**
 * All of Bamboo's LaTeX pieces, which read and write every built-in bead type.
 * Its options have one key per piece: `false` leaves a piece out, so its
 * commands are `unsupported` and its beads are written as their contents, and
 * anything else is passed to the piece, as in
 * `defaultLatex({ symbols: { "\\degree": "°" } })`.
 */
export const defaultLatex = defineLatexPreset("defaultLatex", [
  groupsLatex,
  // First of those that read commands, so it's tried last: a symbol given for
  // a command another piece reads doesn't replace it.
  symbolsLatex,
  namesLatex,
  fractionsLatex,
  scriptsLatex,
  radicalsLatex,
  sumsLatex,
  productsLatex,
  integralsLatex,
  limitsLatex,
  matricesLatex,
  piecewiseLatex,
  systemsLatex,
]);

/**
 * LaTeX, as a format that reads text into beads and writes beads as text.
 *
 * The beads it reads are the ones a math input would hold had someone typed
 * the same math, so they can go into an input as its value, or to
 * `parseStructs` from `@bamboo-math/strands` to get structs. The LaTeX is
 * bare, with no `$` around it. When reading, whitespace, comments, spacing
 * commands such as `\,` and sizing commands such as `\left` don't change the
 * beads, and no range starts or ends on them.
 *
 * Give `write` the `names` to find in runs of letters. A function is written as
 * `\sin` when LaTeX has a command for it and as `\operatorname{lcm}` when it
 * doesn't, and a symbol as `\mathrm{cost}`.
 *
 * @param pieces What it reads and writes. Later pieces win. Without a list,
 *   it's `[defaultLatex()]`.
 * @throws {Error} If two pieces, presets included, have the same name.
 *
 * @example
 * ```ts
 * import { latex } from "@bamboo-math/latex";
 *
 * const { result, issues } = latex().read("\\frac{1}{2}\\sin x");
 * if (result) {
 *   latex().write(result, { names: { functions: ["sin"] } }).result;
 *   // → "\\frac{1}{2}\\sin x"
 * }
 * ```
 */
export function latex(
  pieces: readonly FormatPiece<"latex", string, LatexToken, LatexPart>[] = [
    defaultLatex(),
  ],
): Format {
  return latexFormat(pieces);
}
