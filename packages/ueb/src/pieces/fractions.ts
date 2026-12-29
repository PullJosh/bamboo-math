import { take } from "@bamboo-math/braille";
import { defineLeafParselet } from "@bamboo-math/parse";
import { bead, fraction } from "@bamboo-math/strands";
import { defineUebPiece, defineUebWriter } from "../format.js";
import { closes, parseIn, type UebParselet } from "../reading.js";

const fractionParselet: UebParselet = defineLeafParselet({
  parse(reader) {
    if (!take(reader, "(")) return undefined;
    const numerator = parseIn(reader, "slot");
    if (!closes(reader, take(reader, "./"))) return undefined;
    const denominator = parseIn(reader, "slot");
    if (!closes(reader, take(reader, ")"))) return undefined;
    return [bead(fraction, {}, { numerator, denominator })];
  },
});

/**
 * Fraction beads, written `(x"6#a./#b)`, or `#a/b` if both parts are numbers.
 * The second form is read with numbers, by `symbolsUeb`.
 */
export const fractionsUeb = defineUebPiece("fractions", () => ({
  parselets: [fractionParselet],
  writers: {
    fraction: defineUebWriter(fraction, (_, write) => [
      {
        kind: "fraction",
        numerator: write("numerator"),
        denominator: write("denominator"),
      },
    ]),
  },
}));
