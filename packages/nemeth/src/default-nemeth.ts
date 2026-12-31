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
 * Includes everything Bamboo can convert to and from Nemeth, a braille code for
 * math. {@link nemeth} uses it unless you say otherwise, so you only need it to
 * leave something out or to add notation of your own.
 *
 * To add notation, list it after this: `nemeth([defaultNemeth(), myPiece()])`.
 * To leave something out, set its key to `false`, as in
 * `defaultNemeth({ matrices: false })`. The keys are `symbols`, `functions`,
 * `fractions`, `scripts`, `radicals`, `sums`, `products`, `integrals`,
 * `limits`, `matrices`, `piecewise` and `systems`.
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
 * Turns Nemeth braille into Bamboo math, and Bamboo math into Nemeth braille.
 * Nemeth is a braille code made for math and science, used mostly in the United
 * States. In it, ½ is `⠹⠂⠌⠆⠼`. For the math of Unified English Braille, use
 * `ueb` from `@bamboo-math/ueb`.
 *
 * Call `nemeth()` to get a format, an object whose `read` turns braille into
 * math and whose `write` does the reverse. Bamboo's math inputs already have an
 * editing mode that uses it. The math is a strand: a list of characters and
 * structures such as fractions, just as someone would have typed it into a math
 * input. Each item of a strand is called a bead. To find out what the math
 * means, so you can calculate with it, give the strand to `parseStructs` from
 * `@bamboo-math/strands`.
 *
 * `read` accepts Unicode braille, such as `⠹`, and Braille ASCII, an older
 * spelling with a keyboard character for each braille cell, such as `?` for
 * that one. They can be mixed. If the braille can't be read, `result` is
 * `undefined` and `issues` says what's wrong. `write` always gives Unicode
 * braille. To get Braille ASCII, pass that to `toBrailleAscii` from
 * `@bamboo-math/braille`.
 *
 * Nemeth puts a space after a function's name, as in `sin x`. Neither `read`
 * nor `write` knows which letters are a name unless you say so, with an option
 * such as `{ names: { functions: ["sin"] } }`. A math input does this for you.
 *
 * What `write` gives follows the 2022 edition of the Nemeth code. It works out
 * everything that depends on the rest of the expression, such as where numbers
 * need a sign before them, where spaces go around an equals sign, and where a
 * superscript ends. `read` is more forgiving, and accepts any braille that has
 * only one possible meaning. Spaces still matter where they change the meaning:
 * `.k` in Braille ASCII is an equals sign with spaces around it, and the Greek
 * letter κ without.
 *
 * Matrices, systems of equations and piecewise functions are an exception. The
 * code writes them over several lines, but `write` puts them on one line, with
 * each row in its own brackets. That's Bamboo's own convention, and it may
 * change.
 *
 * @param pieces The kinds of notation to read and write, each made by a
 *   function such as {@link fractionsNemeth}. Leave it out to get everything
 *   Bamboo has built in, which is `[defaultNemeth()]`. If two pieces handle the
 *   same notation, the later one wins.
 * @throws {Error} If two pieces have the same name, counting the ones inside
 *   {@link defaultNemeth}.
 *
 * @example
 * ```ts
 * import { nemeth } from "@bamboo-math/nemeth";
 *
 * // x² + 1 = 5, in Braille ASCII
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
