import type { BrailleToken } from "@bamboo-math/braille";
import type { Format, FormatPiece } from "@bamboo-math/strands";
import { defineUebPreset, uebFormat, type UebSlotOptions } from "./format.js";
import type { UebText } from "./parts.js";
import {
  integralsUeb,
  limitsUeb,
  productsUeb,
  sumsUeb,
} from "./pieces/big-operators.js";
import { fractionsUeb } from "./pieces/fractions.js";
import { functionsUeb } from "./pieces/functions.js";
import { matricesUeb } from "./pieces/matrices.js";
import { piecewiseUeb } from "./pieces/piecewise.js";
import { radicalsUeb } from "./pieces/radicals.js";
import { scriptsUeb } from "./pieces/scripts.js";
import { symbolsUeb } from "./pieces/symbols.js";
import { systemsUeb } from "./pieces/systems.js";

/**
 * All of Bamboo's UEB pieces, which read and write every built-in bead type.
 * Its options have one key per piece, and `false` leaves a piece out, as in
 * `defaultUeb({ matrices: false })`.
 */
export const defaultUeb = defineUebPreset("defaultUeb", [
  // First, so it's tried last: a symbol on its own is what's left when nothing
  // else reads it.
  symbolsUeb,
  functionsUeb,
  fractionsUeb,
  scriptsUeb,
  radicalsUeb,
  sumsUeb,
  productsUeb,
  integralsUeb,
  limitsUeb,
  matricesUeb,
  piecewiseUeb,
  systemsUeb,
]);

/**
 * Unified English Braille, such as `⠼⠁⠌⠃` for ½, as a format that reads
 * braille into beads and writes beads as braille.
 *
 * It writes Unicode braille, and reads that and Braille ASCII, even mixed.
 * It follows the Guidelines for Technical Material of 2014. The math is all in
 * grade 1, so there are no contractions, and it's written without the
 * indicators that say so. Pasted into other UEB, it needs them added.
 * Reading is more lenient: any form with only one possible meaning reads, with
 * grade 1 indicators and spaces or without.
 *
 * Give `read` and `write` the names of functions, so that `a cos t` has its
 * spaces. An input does this by itself.
 *
 * The guidelines write grids over several lines. Here they're on one, with
 * each row in its own brackets, which is Bamboo's own convention and may
 * change.
 *
 * @param pieces What it reads and writes. Later pieces win. Without a list,
 *   it's `[defaultUeb()]`.
 * @throws {Error} If two pieces, presets included, have the same name.
 *
 * @example
 * ```ts
 * import { ueb } from "@bamboo-math/ueb";
 *
 * const { result } = ueb().read('x9#b"6#a "7 #e');
 * if (result) ueb().write(result).result; // → "⠭⠔⠼⠃⠐⠖⠼⠁⠐⠶⠼⠑"
 * ```
 */
export function ueb(
  pieces: readonly FormatPiece<
    "ueb",
    string,
    BrailleToken,
    UebText,
    UebSlotOptions
  >[] = [defaultUeb()],
): Format {
  return uebFormat(pieces);
}
