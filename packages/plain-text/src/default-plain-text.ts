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
 * All of Bamboo's plain text pieces, which read and write every built-in bead
 * type. Its options have one key per piece, and `false` leaves a piece out, as
 * in `defaultPlainText({ matrices: false })`.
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
 * Plain text math, such as `(x+1)/2`, `x^2` or `sqrt(x)`, as a format that
 * reads text into beads and writes beads as text.
 *
 * The beads it reads are the ones a math input would hold had someone typed the
 * same math, so they can go into an input as its value, or to `parseStructs`
 * from `@bamboo-math/strands` to get structs. It reads what it writes and what
 * people type into calculators and spreadsheets.
 *
 * A slash takes everything before it back to an operator, and one number,
 * name or group after it, so `2x/3` is all one fraction, and `1/2x` is ½
 * times x. Parentheses that only group a fraction's parts or a script are
 * dropped. Greek letters are read by name, as `pi`, and only where the name
 * stands alone, so `pix` is three letters. Raised and lowered characters are
 * scripts, so `x²` is `x^2`, and `√` is `sqrt`. Other characters with one
 * reading get it: `½` is a fraction, and `∛x` a cube root. Whitespace is
 * dropped, and no range starts or ends on it.
 *
 * It writes ASCII, in AsciiMath's spellings, with parentheses where a bead
 * would otherwise run into its neighbors.
 *
 * @param pieces What it reads and writes. Later pieces win. Without a list,
 *   it's `[defaultPlainText()]`.
 * @throws {Error} If two pieces, presets included, have the same name.
 *
 * @example
 * ```ts
 * import { plainText } from "@bamboo-math/plain-text";
 *
 * const { result } = plainText().read("(x + 1)/2 >= √x");
 * if (result) plainText().write(result).result; // → "(x+1)/2>=sqrt(x)"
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
