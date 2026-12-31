import type { Format, FormatPiece } from "@bamboo-math/strands";
import {
  definePlainTextPreset,
  plainTextFormat,
  type PlainTextPart,
} from "./format.js";
import {
  integralsPlainText,
  limitsPlainText,
  productsPlainText,
  sumsPlainText,
} from "./pieces/big-operators.js";
import { fractionsPlainText } from "./pieces/fractions.js";
import { functionsPlainText } from "./pieces/functions.js";
import { groupsPlainText } from "./pieces/groups.js";
import { matricesPlainText } from "./pieces/matrices.js";
import { piecewisePlainText } from "./pieces/piecewise.js";
import { radicalsPlainText } from "./pieces/radicals.js";
import { scriptsPlainText } from "./pieces/scripts.js";
import { symbolsPlainText } from "./pieces/symbols.js";
import { systemsPlainText } from "./pieces/systems.js";
import type { PlainTextToken } from "./tokens.js";

/**
 * Includes everything Bamboo can convert to and from plain text, such as
 * fractions typed as `(x+1)/2`. {@link plainText} uses it unless you say
 * otherwise, so you only need it to leave something out or to add notation of
 * your own.
 *
 * To add notation, list it after this:
 * `plainText([defaultPlainText(), myPiece()])`. To leave something out, set its
 * key to `false`, as in `defaultPlainText({ matrices: false })`. The keys are
 * `symbols`, `groups`, `functions`, `fractions`, `scripts`, `radicals`, `sums`,
 * `products`, `integrals`, `limits`, `matrices`, `piecewise` and `systems`.
 */
export const defaultPlainText = definePlainTextPreset("defaultPlainText", [
  // First, so it's tried last: a character on its own is what's left when
  // nothing else reads it.
  symbolsPlainText,
  groupsPlainText,
  functionsPlainText,
  fractionsPlainText,
  scriptsPlainText,
  radicalsPlainText,
  sumsPlainText,
  productsPlainText,
  integralsPlainText,
  limitsPlainText,
  matricesPlainText,
  piecewisePlainText,
  systemsPlainText,
]);

/**
 * Turns math typed as plain text, such as `(x+1)/2`, `x^2` or `sqrt(x)`, into
 * Bamboo math, and turns Bamboo math back into plain text. Use it to accept
 * math from an ordinary text box, or to put math somewhere that only takes
 * text.
 *
 * Call `plainText()` to get a format, an object whose `read` turns text into
 * math and whose `write` does the reverse. Bamboo's math inputs already use it
 * for copying and pasting, and have an editing mode for it. The math is a
 * strand: a list of characters and structures such as fractions, just as
 * someone would have typed it into a math input. Each item of a strand is
 * called a bead. To find out what the math means, so you can calculate with it,
 * give the strand to `parseStructs` from `@bamboo-math/strands`, as in the
 * second example.
 *
 * If the text can't be read, `result` is `undefined` and `issues` says what's
 * wrong. That's rare. It happens for empty text, a slash with nothing on one
 * side, and `^` or `_` with nothing after it. An unfinished `x+` or a lone
 * bracket is read as the characters it is.
 *
 * It reads what it writes, and also what people type into calculators and
 * spreadsheets:
 *
 * - A slash takes everything before it, back to an operator such as `+`, but
 *   only one number, name or group after it. So `2x/3` is all one fraction, and
 *   `1/2x` is ½ times x.
 * - Parentheses that are only there to group a fraction's parts or an exponent
 *   are dropped.
 * - Greek letters are read by name, as in `pi`, but only where the name stands
 *   alone. `pix` is three letters.
 * - Small raised and lowered characters are superscripts and subscripts, so
 *   `x²` is the same as `x^2`. Other special characters work too: `√x` is
 *   `sqrt(x)`, `∛x` is a cube root and `½` is a fraction.
 * - Spaces are dropped. The positions reported in `issues` and `sourceMap`
 *   never start or end on one.
 *
 * What it writes is plain ASCII wherever it can be. The spellings are those of
 * AsciiMath, a common way of typing math, such as `<=` for ≤. It adds
 * parentheses wherever something would otherwise run into what's beside it.
 *
 * @param pieces The kinds of notation to read and write, each made by a
 *   function such as {@link fractionsPlainText}. Leave it out to get everything
 *   Bamboo has built in, which is `[defaultPlainText()]`. If two pieces handle
 *   the same notation, the later one wins.
 * @throws {Error} If two pieces have the same name, counting the ones inside
 *   {@link defaultPlainText}.
 *
 * @example
 * ```ts
 * import { plainText } from "@bamboo-math/plain-text";
 *
 * const { result } = plainText().read("(x + 1)/2 >= √x");
 * if (result) plainText().write(result).result; // → "(x+1)/2>=sqrt(x)"
 * ```
 *
 * @example
 * ```ts
 * import { plainText } from "@bamboo-math/plain-text";
 * import {
 *   defaultGrammar,
 *   parseStructs,
 *   resolveGrammar,
 * } from "@bamboo-math/strands";
 *
 * const { parselets } = resolveGrammar([defaultGrammar()]);
 * const { result } = plainText().read("(x+1)/2");
 * if (result) parseStructs(result, parselets, {}).result; // x plus 1, divided by 2
 * ```
 */
export function plainText(
  pieces: readonly FormatPiece<
    "plainText",
    string,
    PlainTextToken,
    PlainTextPart
  >[] = [defaultPlainText()],
): Format {
  return plainTextFormat(pieces);
}
