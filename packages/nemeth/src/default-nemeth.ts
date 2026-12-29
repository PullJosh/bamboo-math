import type { BrailleToken } from "@bamboo-math/braille";
import type { Format, FormatPiece } from "@bamboo-math/strands";
import {
  defineNemethPreset,
  nemethFormat,
  type NemethSlotOptions,
} from "./format.js";
import type { NemethText } from "./parts.js";
import {
  integralsNemeth,
  limitsNemeth,
  productsNemeth,
  sumsNemeth,
} from "./pieces/big-operators.js";
import { fractionsNemeth } from "./pieces/fractions.js";
import { functionsNemeth } from "./pieces/functions.js";
import { matricesNemeth } from "./pieces/matrices.js";
import { piecewiseNemeth } from "./pieces/piecewise.js";
import { radicalsNemeth } from "./pieces/radicals.js";
import { scriptsNemeth } from "./pieces/scripts.js";
import { symbolsNemeth } from "./pieces/symbols.js";
import { systemsNemeth } from "./pieces/systems.js";

/**
 * All of Bamboo's Nemeth pieces, which read and write every built-in bead
 * type. Its options have one key per piece, and `false` leaves a piece out, as
 * in `defaultNemeth({ matrices: false })`.
 */
export const defaultNemeth = defineNemethPreset("defaultNemeth", [
  // First, so it's tried last: a symbol on its own is what's left when nothing
  // else reads it.
  symbolsNemeth,
  functionsNemeth,
  fractionsNemeth,
  scriptsNemeth,
  radicalsNemeth,
  sumsNemeth,
  productsNemeth,
  integralsNemeth,
  limitsNemeth,
  matricesNemeth,
  piecewiseNemeth,
  systemsNemeth,
]);

/**
 * Nemeth braille, such as `⠹⠂⠌⠆⠼` for ½, as a format that reads braille into
 * beads and writes beads as braille.
 *
 * It writes Unicode braille, and reads that and Braille ASCII, even mixed.
 * It follows the Nemeth code of 2022. Where the code depends on what's around a
 * symbol, that's worked out for the whole expression: numeric indicators, the
 * return to the baseline after a script, spaces around signs of comparison,
 * and the depth of fractions and radicals. Reading is more lenient: any form
 * with only one possible meaning reads.
 *
 * Give `read` and `write` the names of functions, so that `sin x` has its
 * space. An input does this by itself.
 *
 * The code writes grids over several lines. Here they're on one, with each row
 * in its own brackets, which is Bamboo's own convention and may change.
 *
 * @param pieces What it reads and writes. Later pieces win. Without a list,
 *   it's `[defaultNemeth()]`.
 * @throws {Error} If two pieces, presets included, have the same name.
 *
 * @example
 * ```ts
 * import { nemeth } from "@bamboo-math/nemeth";
 *
 * const { result } = nemeth().read('x^2"+1 .k #5');
 * if (result) nemeth().write(result).result; // → "⠭⠘⠆⠐⠬⠂⠀⠨⠅⠀⠼⠢"
 * ```
 */
export function nemeth(
  pieces: readonly FormatPiece<
    "nemeth",
    string,
    BrailleToken,
    NemethText,
    NemethSlotOptions
  >[] = [defaultNemeth()],
): Format {
  return nemethFormat(pieces);
}
