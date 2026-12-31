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
 * Lets {@link latex} convert fractions, such as `\frac{x}{2}`. It's part of
 * {@link defaultLatex}, so you need it only when you're choosing pieces
 * yourself.
 *
 * `\dfrac`, `\tfrac` and `\cfrac` are accepted too, and so is the short form
 * `\frac12` for ½. All of them become the same kind of fraction, which is
 * written back as `\frac{…}{…}`.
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
