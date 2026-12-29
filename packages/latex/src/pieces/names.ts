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
 * `\operatorname{…}` and `\mathrm{…}`, which read as the beads of what's in
 * them, so `\operatorname{sin}` is the letters `sin`, read as sine, and
 * `\mathrm{d}x` is `dx`. It has no writers: the format itself writes the names
 * it's given, as `\sin`, `\operatorname{lcm}` or `\mathrm{cost}`.
 */
export const namesLatex = defineLatexPiece("names", () => ({
  parselets: [uprightParselet],
}));
