import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, fraction } from "@bamboo-math/strands";
import { defineLatexPiece, defineLatexWriter } from "../format.js";
import { isCommand, parseArgument, type LatexParselet } from "../reading.js";

const fractionParselet: LatexParselet = defineLeafParselet({
  parse(reader) {
    const command = isCommand("frac", "dfrac", "tfrac", "cfrac");
    if (reader.consume(command) === undefined) return undefined;
    const numerator = parseArgument(reader);
    if (numerator === undefined) return undefined;
    const denominator = parseArgument(reader);
    if (denominator === undefined) return undefined;
    return [bead(fraction, {}, { numerator, denominator })];
  },
});

/**
 * Fraction beads, written `\frac{x}{2}`. `\dfrac`, `\tfrac` and `\cfrac` read
 * as the same fraction, and so does `\frac12` as ½.
 */
export const fractionsLatex = defineLatexPiece("fractions", () => ({
  parselets: [fractionParselet],
  writers: {
    fraction: defineLatexWriter(fraction, (_, write) => [
      "\\frac{",
      write("numerator"),
      "}{",
      write("denominator"),
      "}",
    ]),
  },
}));
