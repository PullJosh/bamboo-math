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
 * Includes everything Bamboo can convert to and from Unified English Braille
 * (UEB). {@link ueb} uses it unless you say otherwise, so you only need it to
 * leave something out or to add notation of your own.
 *
 * To add notation, list it after this: `ueb([defaultUeb(), myPiece()])`. To
 * leave something out, set its key to `false`, as in
 * `defaultUeb({ matrices: false })`. The keys are `symbols`, `functions`,
 * `fractions`, `scripts`, `radicals`, `sums`, `products`, `integrals`,
 * `limits`, `matrices`, `piecewise` and `systems`.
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
 * Turns Unified English Braille into Bamboo math, and Bamboo math into Unified
 * English Braille. UEB is the standard braille code in most English-speaking
 * countries, and has its own rules for math. In it, ½ is `⠼⠁⠌⠃`. For Nemeth,
 * the other braille code for math that's common in the United States, use
 * `nemeth` from `@bamboo-math/nemeth`.
 *
 * Call `ueb()` to get a format, an object whose `read` turns braille into math
 * and whose `write` does the reverse. Bamboo's math inputs already have an
 * editing mode that uses it. The math is a strand: a list of characters and
 * structures such as fractions, just as someone would have typed it into a math
 * input. Each item of a strand is called a bead. To find out what the math
 * means, so you can calculate with it, give the strand to `parseStructs` from
 * `@bamboo-math/strands`.
 *
 * `read` accepts Unicode braille, such as `⠼`, and Braille ASCII, an older
 * spelling with a keyboard character for each braille cell, such as `#` for
 * that one. They can be mixed. If the braille can't be read, `result` is
 * `undefined` and `issues` says what's wrong. `write` always gives Unicode
 * braille. To get Braille ASCII, pass that to `toBrailleAscii` from
 * `@bamboo-math/braille`.
 *
 * UEB needs a space where a letter is right beside a function's name, as in
 * `a cos t`. Neither `read` nor `write` knows which letters are a name unless
 * you say so, with an option such as `{ names: { functions: ["cos"] } }`. A
 * math input does this for you.
 *
 * What `write` gives follows UEB's Guidelines for Technical Material, from
 * 2014. All of it is grade 1 braille, which has no contractions, but it doesn't
 * include the indicators that say so. If you paste it into other UEB text, add
 * them yourself. `read` is more forgiving, and accepts any braille that has
 * only one possible meaning, with or without grade 1 indicators and extra
 * spaces.
 *
 * Matrices, systems of equations and piecewise functions are an exception. The
 * guidelines write them over several lines, but `write` puts them on one line,
 * with each row in its own brackets. That's Bamboo's own convention, and it may
 * change.
 *
 * @param pieces The kinds of notation to read and write, each made by a
 *   function such as {@link fractionsUeb}. Leave it out to get everything
 *   Bamboo has built in, which is `[defaultUeb()]`. If two pieces handle the
 *   same notation, the later one wins.
 * @throws {Error} If two pieces have the same name, counting the ones inside
 *   {@link defaultUeb}.
 *
 * @example
 * ```ts
 * import { ueb } from "@bamboo-math/ueb";
 *
 * // x² + 1 = 5, in Braille ASCII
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
