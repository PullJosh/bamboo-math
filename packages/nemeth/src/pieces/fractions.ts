import { take } from "@bamboo-math/braille";
import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, fraction } from "@bamboo-math/strands";
import { defineNemethPiece, defineNemethWriter } from "../format.js";
import {
  closes,
  parseIn,
  takePrefixed,
  type NemethParselet,
} from "../reading.js";

const fractionParselet: NemethParselet = defineLeafParselet({
  parse(reader) {
    if (!takePrefixed(reader, ",", "?") && !take(reader, "_?")) {
      return undefined;
    }
    const numerator = parseIn(reader, "numerator");
    if (!closes(reader, takePrefixed(reader, ",", "/"))) return undefined;
    const denominator = parseIn(reader, "denominator");
    const ended = takePrefixed(reader, ",", "#") || take(reader, "_#");
    if (!closes(reader, ended)) return undefined;
    return [bead(fraction, {}, { numerator, denominator })];
  },
});

/**
 * Fraction beads, written `?1/2#`. One with fractions inside it has a capital
 * indicator before each of its own for every level of them, as in
 * `,??1/2#,/3#`, and one that makes a mixed number is written `#3_?1/2_#`.
 */
export const fractionsNemeth = defineNemethPiece("fractions", () => ({
  parselets: [fractionParselet],
  writers: {
    fraction: defineNemethWriter(fraction, (_, write) => [
      {
        kind: "fraction",
        numerator: write("numerator"),
        denominator: write("denominator"),
        mixed: false,
      },
    ]),
  },
}));
