import { defineLeafParselet } from "@bamboo-math/parse";
import { defineLatexPiece } from "../format.js";
import { isCommand, parseGroup, type LatexParselet } from "../reading.js";

const uprightParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const command = reader.consume(isCommand("operatorname", "mathrm"));
    if (command === undefined) return undefined;
    return (
      parseGroup(reader) ??
      reader.context.recovering?.unread(command) ??
      reader.decline("missingOperand")
    );
  },
});

/**
 * Lets {@link latex} parse names written with `\operatorname{…}` or
 * `\mathrm{…}`, such as `\operatorname{lcm}` or the d in `\mathrm{d}x`. It's
 * part of {@link defaultLatex}, so you need it only when you're choosing pieces
 * yourself.
 *
 * Only what's in the braces is kept, as if someone had typed it. So
 * `\operatorname{sin}` becomes the letters `sin`, and `\mathrm{d}x` becomes
 * `dx`.
 *
 * This piece affects only parsing. When math is written as LaTeX, names come
 * from the `names` option of `write`, which {@link latex} describes. They're
 * written as `\sin`, `\operatorname{lcm}` or `\mathrm{cost}` even without this
 * piece.
 */
export const namesLatex = defineLatexPiece("names", () => ({
  parselets: [uprightParselet],
}));
